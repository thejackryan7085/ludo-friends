import {
  Timestamp,
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/firebase';
import {
  applyDiceRoll,
  applyPlayerForfeit,
  applyTokenMove,
  type AvatarId,
  type LudoGameState,
  type LudoPlayerState,
  type PlayerColor,
  type TurnPhase,
} from '../engine/ludoEngine';

export interface GameDoc {
  gameId: string;
  roomId: string;
  hostUid: string;
  status: 'playing' | 'finished' | 'abandoned';
  playerOrder: PlayerColor[];
  playerUids: string[];
  currentTurnColor: PlayerColor;
  currentTurnUid: string;
  turnPhase: TurnPhase;
  diceValue: number;
  consecutiveSixes: number;
  turnSequence: number;
  lastActionText: string;
  lastRollNonce: string;
  winnerColor: PlayerColor | '';
  winnerUid: string;
  rankings: PlayerColor[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GamePlayerDoc {
  gameId: string;
  uid: string;
  username: string;
  avatarId: AvatarId;
  color: PlayerColor;
  tokens: [number, number, number, number];
  finishedCount: number;
  connected: boolean;
  forfeited: boolean;
  lastSeenAt: Timestamp;
}

export interface GameMessageDoc {
  id?: string;
  gameId: string;
  participantUids: string[];
  senderUid: string;
  senderName: string;
  senderColor: PlayerColor;
  kind: 'chat' | 'quick' | 'emoji';
  text: string;
  createdAt: Timestamp;
}

export function buildEngineStateFromDocs(
  game: GameDoc,
  playerDocs: GamePlayerDoc[]
): LudoGameState {
  const players: Record<PlayerColor, LudoPlayerState | undefined> = {
    red: undefined,
    green: undefined,
    yellow: undefined,
    blue: undefined,
  };
  for (const pd of playerDocs) {
    players[pd.color] = {
      uid: pd.uid,
      username: pd.username,
      avatarId: pd.avatarId,
      color: pd.color,
      isBot: false,
      tokens: [...pd.tokens] as [number, number, number, number],
      forfeited: pd.forfeited,
      connected: pd.connected,
    };
  }
  return {
    status: game.status,
    playerOrder: game.playerOrder,
    players,
    currentTurnColor: game.currentTurnColor,
    turnPhase: game.turnPhase,
    diceValue: game.diceValue,
    consecutiveSixes: game.consecutiveSixes,
    turnSequence: game.turnSequence,
    lastActionText: game.lastActionText,
    winnerColor: game.winnerColor,
    rankings: game.rankings,
  };
}

/**
 * Local fallback roll for environments where the server dice endpoint
 * is unavailable (e.g. static hosting on GitHub Pages, which has no
 * /api/dice/roll route). Uses the Web Crypto API; rejection sampling
 * removes the tiny modulo bias of `value % 6`.
 */
function rollLocalDice(): { roll: number; rollNonce: string } {
  const values = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(values);
    value = values[0];
  } while (value >= 4294967292);
  const nonceValues = new Uint32Array(4);
  crypto.getRandomValues(nonceValues);
  return {
    roll: (value % 6) + 1,
    rollNonce: `local-${Array.from(nonceValues, (v) => v.toString(16).padStart(8, '0')).join('')}`,
  };
}

async function requestServerDiceRoll(): Promise<{ roll: number; rollNonce: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in to roll online.');
  const idToken = await user.getIdToken();
  try {
    const res = await fetch('/api/dice/roll', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Server dice generation failed.');
    }

    const data = (await res.json()) as { roll: number; rollNonce: string };
    if (!Number.isInteger(data.roll) || data.roll < 1 || data.roll > 6) {
      throw new Error('Invalid dice result returned from server.');
    }
    return data;
  } catch (err) {
    // Static hosting (GitHub Pages) has no /api/dice/roll endpoint, so
    // the server roll fails there. Fall back to a local secure roll and
    // continue through the same commit path as a server roll.
    console.warn('Server dice unavailable; falling back to local secure roll.', err);
    return rollLocalDice();
  }
}

export async function commitOnlineDiceRoll(
  gameId: string,
  uid: string
): Promise<{ roll: number; autoPassed: boolean; forfeitedThreeSixes: boolean }> {
  const { roll, rollNonce } = await requestServerDiceRoll();
  const gameRef = doc(db, 'games', gameId);

  try {
    return await runTransaction(db, async (tx) => {
      const gameSnap = await tx.get(gameRef);
      if (!gameSnap.exists()) throw new Error('Match not found.');
      const game = gameSnap.data() as GameDoc;

      if (game.status !== 'playing') throw new Error('Match already finished.');
      if (game.currentTurnUid !== uid) throw new Error('It is not your turn.');
      if (game.turnPhase !== 'ROLL') throw new Error('Dice already rolled for this turn.');

      const playerDocs: GamePlayerDoc[] = [];
      for (const pUid of game.playerUids) {
        const pSnap = await tx.get(doc(db, 'gamePlayers', `${gameId}_${pUid}`));
        if (pSnap.exists()) playerDocs.push(pSnap.data() as GamePlayerDoc);
      }

      const engineState = buildEngineStateFromDocs(game, playerDocs);
      const outcome = applyDiceRoll(engineState, roll);
      const nextPlayer = outcome.nextState.players[outcome.nextState.currentTurnColor]!;

      tx.update(gameRef, {
        currentTurnColor: outcome.nextState.currentTurnColor,
        currentTurnUid: nextPlayer.uid,
        turnPhase: outcome.nextState.turnPhase,
        diceValue: outcome.nextState.diceValue,
        consecutiveSixes: outcome.nextState.consecutiveSixes,
        turnSequence: game.turnSequence + 1,
        lastActionText: outcome.nextState.lastActionText.slice(0, 160),
        lastRollNonce: rollNonce,
        updatedAt: serverTimestamp(),
      });

      return {
        roll,
        autoPassed: outcome.autoPassed,
        forfeitedThreeSixes: outcome.forfeitedThreeSixes,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.toLowerCase().includes('missing or insufficient permissions')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function commitOnlineTokenMove(
  gameId: string,
  uid: string,
  tokenIndex: number
): Promise<{
  captured: boolean;
  reachedHome: boolean;
  bonusTurn: boolean;
  gameFinished: boolean;
}> {
  const gameRef = doc(db, 'games', gameId);

  try {
    return await runTransaction(db, async (tx) => {
      const gameSnap = await tx.get(gameRef);
      if (!gameSnap.exists()) throw new Error('Match not found.');
      const game = gameSnap.data() as GameDoc;

      if (game.status !== 'playing') throw new Error('Match already finished.');
      if (game.currentTurnUid !== uid) throw new Error('It is not your turn.');
      if (game.turnPhase !== 'MOVE') throw new Error('Roll the dice before moving.');

      const playerDocs: GamePlayerDoc[] = [];
      for (const pUid of game.playerUids) {
        const pSnap = await tx.get(doc(db, 'gamePlayers', `${gameId}_${pUid}`));
        if (pSnap.exists()) playerDocs.push(pSnap.data() as GamePlayerDoc);
      }

      const engineState = buildEngineStateFromDocs(game, playerDocs);
      const outcome = applyTokenMove(engineState, tokenIndex);
      const nextTurnPlayer = outcome.nextState.players[outcome.nextState.currentTurnColor]!;
      const winnerPlayer = outcome.nextState.winnerColor
        ? outcome.nextState.players[outcome.nextState.winnerColor]
        : undefined;

      // Update moved player's tokens & any captured opponent tokens
      for (const color of outcome.nextState.playerOrder) {
        const oldP = engineState.players[color];
        const newP = outcome.nextState.players[color];
        if (!oldP || !newP) continue;
        const changed = oldP.tokens.some((t, idx) => t !== newP.tokens[idx]);
        if (changed) {
          tx.update(doc(db, 'gamePlayers', `${gameId}_${newP.uid}`), {
            tokens: newP.tokens,
            finishedCount: newP.tokens.filter((t) => t === 56).length,
          });
        }
      }

      tx.update(gameRef, {
        status: outcome.nextState.status,
        currentTurnColor: outcome.nextState.currentTurnColor,
        currentTurnUid: nextTurnPlayer.uid,
        turnPhase: outcome.nextState.turnPhase,
        consecutiveSixes: outcome.nextState.consecutiveSixes,
        turnSequence: game.turnSequence + 1,
        lastActionText: outcome.nextState.lastActionText.slice(0, 160),
        winnerColor: outcome.nextState.winnerColor,
        winnerUid: winnerPlayer?.uid ?? '',
        rankings: outcome.nextState.rankings,
        updatedAt: serverTimestamp(),
      });

      return {
        captured: outcome.capturedTokens.length > 0,
        reachedHome: outcome.reachedHome,
        bonusTurn: outcome.bonusTurn,
        gameFinished: outcome.gameFinished,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.toLowerCase().includes('missing or insufficient permissions')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function forfeitOnlineMatch(gameId: string, uid: string): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  const selfPlayerRef = doc(db, 'gamePlayers', `${gameId}_${uid}`);

  try {
    await runTransaction(db, async (tx) => {
      const gameSnap = await tx.get(gameRef);
      if (!gameSnap.exists()) return;
      const game = gameSnap.data() as GameDoc;
      if (game.status !== 'playing') return;

      const playerDocs: GamePlayerDoc[] = [];
      for (const pUid of game.playerUids) {
        const pSnap = await tx.get(doc(db, 'gamePlayers', `${gameId}_${pUid}`));
        if (pSnap.exists()) playerDocs.push(pSnap.data() as GamePlayerDoc);
      }

      const selfDoc = playerDocs.find((p) => p.uid === uid);
      if (!selfDoc || selfDoc.forfeited) return;

      const engineState = buildEngineStateFromDocs(game, playerDocs);
      const nextState = applyPlayerForfeit(engineState, selfDoc.color);
      const nextTurnPlayer = nextState.players[nextState.currentTurnColor]!;
      const winnerPlayer = nextState.winnerColor
        ? nextState.players[nextState.winnerColor]
        : undefined;

      tx.update(selfPlayerRef, {
        forfeited: true,
        connected: false,
        lastSeenAt: serverTimestamp(),
      });

      if (game.currentTurnUid === uid) {
        tx.update(gameRef, {
          status: nextState.status,
          currentTurnColor: nextState.currentTurnColor,
          currentTurnUid: nextTurnPlayer.uid,
          turnPhase: nextState.turnPhase,
          diceValue: nextState.diceValue,
          consecutiveSixes: nextState.consecutiveSixes,
          turnSequence: game.turnSequence + 1,
          lastActionText: nextState.lastActionText.slice(0, 160),
          winnerColor: nextState.winnerColor,
          winnerUid: winnerPlayer?.uid ?? '',
          rankings: nextState.rankings,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(gameRef, {
          status: nextState.status,
          turnPhase: nextState.turnPhase,
          turnSequence: game.turnSequence + 1,
          lastActionText: nextState.lastActionText.slice(0, 160),
          winnerColor: nextState.winnerColor,
          winnerUid: winnerPlayer?.uid ?? '',
          rankings: nextState.rankings,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function updateOnlinePresence(
  gameId: string,
  uid: string,
  connected: boolean
): Promise<void> {
  const path = `gamePlayers/${gameId}_${uid}`;
  try {
    await updateDoc(doc(db, 'gamePlayers', `${gameId}_${uid}`), {
      connected,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient presence errors during unmount/network drop
    void path;
  }
}

export async function sendGameMessage(
  gameId: string,
  participantUids: string[],
  sender: { uid: string; username: string; color: PlayerColor },
  kind: 'chat' | 'quick' | 'emoji',
  rawText: string
): Promise<void> {
  const text = rawText.trim().slice(0, 140);
  if (!text) return;

  const colRef = collection(db, 'games', gameId, 'messages');
  try {
    await addDoc(colRef, {
      gameId,
      participantUids,
      senderUid: sender.uid,
      senderName: sender.username.slice(0, 24),
      senderColor: sender.color,
      kind,
      text,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `games/${gameId}/messages`);
  }
}

export async function recordMatchResultForUser(params: {
  uid: string;
  gameId: string;
  mode: 'online' | 'computer' | 'local';
  playerCount: number;
  winnerUid: string;
  winnerName: string;
  winnerColor: PlayerColor;
  didWin: boolean;
  playerRank: number;
  playersSummary: string[];
}): Promise<void> {
  const matchId = `${params.gameId}_${params.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const matchRef = doc(db, 'matchHistory', matchId);
  const userRef = doc(db, 'users', params.uid);

  try {
    await runTransaction(db, async (tx) => {
      const existingMatch = await tx.get(matchRef);
      if (existingMatch.exists()) return; // Idempotent guard against refresh

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return;
      const userData = userSnap.data() as {
        gamesPlayed: number;
        gamesWon: number;
        gamesLost: number;
      };

      tx.set(matchRef, {
        matchId,
        ownerUid: params.uid,
        gameId: params.gameId,
        mode: params.mode,
        playerCount: params.playerCount,
        winnerUid: params.winnerUid,
        winnerName: params.winnerName.slice(0, 24),
        winnerColor: params.winnerColor,
        didWin: params.didWin,
        playerRank: params.playerRank,
        playersSummary: params.playersSummary.slice(0, 4).map((s) => s.slice(0, 64)),
        createdAt: serverTimestamp(),
      });

      tx.update(userRef, {
        gamesPlayed: (userData.gamesPlayed || 0) + 1,
        gamesWon: (userData.gamesWon || 0) + (params.didWin ? 1 : 0),
        gamesLost: (userData.gamesLost || 0) + (params.didWin ? 0 : 1),
        lastMatchId: matchId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `matchHistory/${matchId}`);
  }
}

export function subscribeGame(
  gameId: string,
  onGame: (game: GameDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'games', gameId),
    (snap) => {
      onGame(snap.exists() ? (snap.data() as GameDoc) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `games/${gameId}`);
    }
  );
}

export function subscribeGamePlayers(
  gameId: string,
  playerUids: string[],
  onPlayers: (players: GamePlayerDoc[]) => void
): Unsubscribe {
  const map = new Map<string, GamePlayerDoc>();
  const unsubs: Unsubscribe[] = [];

  for (const uid of playerUids) {
    const id = `${gameId}_${uid}`;
    const unsub = onSnapshot(
      doc(db, 'gamePlayers', id),
      (snap) => {
        if (snap.exists()) {
          map.set(uid, snap.data() as GamePlayerDoc);
        }
        onPlayers(Array.from(map.values()));
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `gamePlayers/${id}`);
      }
    );
    unsubs.push(unsub);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeGameMessages(
  gameId: string,
  uid: string,
  onMessages: (msgs: GameMessageDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'games', gameId, 'messages'),
    where('participantUids', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GameMessageDoc, 'id'>),
        }))
        .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
      onMessages(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `games/${gameId}/messages`);
    }
  );
}

export async function findActiveGameForUser(uid: string): Promise<GameDoc | null> {
  return new Promise((resolve) => {
    const q = query(
      collection(db, 'games'),
      where('playerUids', 'array-contains', uid),
      limit(10)
    );
    let unsub: Unsubscribe | null = null;
    unsub = onSnapshot(
      q,
      (snap) => {
        if (unsub) unsub();
        const found = snap.docs
          .map((d) => d.data() as GameDoc)
          .find((g) => g.status === 'playing');
        resolve(found ?? null);
      },
      () => {
        if (unsub) unsub();
        resolve(null);
      }
    );
  });
}
