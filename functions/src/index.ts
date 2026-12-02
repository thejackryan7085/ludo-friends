import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import crypto from 'node:crypto';

initializeApp();
const db = getFirestore();

type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';
const START_INDICES: Record<PlayerColor, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function getLegalTokens(tokens: number[], dice: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    const pos = tokens[i];
    if (pos === -1 && dice === 6) out.push(i);
    else if (pos >= 0 && pos < 56 && pos + dice <= 56) out.push(i);
  }
  return out;
}

function getNextTurn(
  playerOrder: PlayerColor[],
  playersByColor: Map<PlayerColor, { uid: string; forfeited: boolean; tokens: number[] }>,
  current: PlayerColor
): { color: PlayerColor; uid: string } {
  const idx = playerOrder.indexOf(current);
  for (let offset = 1; offset <= playerOrder.length; offset++) {
    const cand = playerOrder[(idx + offset) % playerOrder.length];
    const p = playersByColor.get(cand);
    if (p && !p.forfeited && p.tokens.some((t) => t < 56)) {
      return { color: cand, uid: p.uid };
    }
  }
  const fallback = playersByColor.get(current)!;
  return { color: current, uid: fallback.uid };
}

/**
 * Authoritative Cloud Function for rolling dice on Blaze-tier deployments.
 */
export const rollDice = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.');
  }
  const uid = request.auth.uid;
  const gameId = String(request.data?.gameId || '');
  if (!gameId) {
    throw new HttpsError('invalid-argument', 'gameId is required.');
  }

  return db.runTransaction(async (tx) => {
    const gameRef = db.collection('games').doc(gameId);
    const gameSnap = await tx.get(gameRef);
    if (!gameSnap.exists) throw new HttpsError('not-found', 'Game not found.');

    const game = gameSnap.data()!;
    if (game.status !== 'playing') {
      throw new HttpsError('failed-precondition', 'Game is already finished.');
    }
    if (game.currentTurnUid !== uid) {
      throw new HttpsError('permission-denied', 'Not your turn.');
    }
    if (game.turnPhase !== 'ROLL') {
      throw new HttpsError('failed-precondition', 'Move a token before rolling again.');
    }

    const playerRef = db.collection('gamePlayers').doc(`${gameId}_${uid}`);
    const playerSnap = await tx.get(playerRef);
    if (!playerSnap.exists) throw new HttpsError('not-found', 'Player record missing.');

    const player = playerSnap.data()!;
    const dice = crypto.randomInt(1, 7);
    const nextSixes = dice === 6 ? (game.consecutiveSixes || 0) + 1 : 0;
    const rollNonce = `${uid.slice(0, 8)}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const playersByColor = new Map<PlayerColor, { uid: string; forfeited: boolean; tokens: number[] }>();
    for (const pUid of game.playerUids as string[]) {
      const pSnap = await tx.get(db.collection('gamePlayers').doc(`${gameId}_${pUid}`));
      if (pSnap.exists) {
        const pd = pSnap.data()!;
        playersByColor.set(pd.color, {
          uid: pd.uid,
          forfeited: Boolean(pd.forfeited),
          tokens: pd.tokens as number[],
        });
      }
    }

    if (nextSixes >= 3) {
      const nextTurn = getNextTurn(game.playerOrder, playersByColor, game.currentTurnColor);
      tx.update(gameRef, {
        diceValue: 6,
        consecutiveSixes: 0,
        turnPhase: 'ROLL',
        currentTurnColor: nextTurn.color,
        currentTurnUid: nextTurn.uid,
        turnSequence: FieldValue.increment(1),
        lastRollNonce: rollNonce,
        lastActionText: `${player.username} rolled three 6s — turn passed.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { dice: 6, autoPassed: true, forfeitedThreeSixes: true };
    }

    const legal = getLegalTokens(player.tokens as number[], dice);
    if (legal.length === 0) {
      const nextTurn = getNextTurn(game.playerOrder, playersByColor, game.currentTurnColor);
      tx.update(gameRef, {
        diceValue: dice,
        consecutiveSixes: 0,
        turnPhase: 'ROLL',
        currentTurnColor: nextTurn.color,
        currentTurnUid: nextTurn.uid,
        turnSequence: FieldValue.increment(1),
        lastRollNonce: rollNonce,
        lastActionText: `${player.username} rolled ${dice} with no legal moves.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { dice, autoPassed: true, forfeitedThreeSixes: false };
    }

    tx.update(gameRef, {
      diceValue: dice,
      consecutiveSixes: nextSixes,
      turnPhase: 'MOVE',
      turnSequence: FieldValue.increment(1),
      lastRollNonce: rollNonce,
      lastActionText: `${player.username} rolled ${dice}.`,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { dice, autoPassed: false, legal };
  });
});

/**
 * Authoritative Cloud Function for moving a token on Blaze-tier deployments.
 */
export const moveToken = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.');
  }
  const uid = request.auth.uid;
  const gameId = String(request.data?.gameId || '');
  const tokenIndex = Number(request.data?.tokenIndex);
  if (!gameId || !Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex > 3) {
    throw new HttpsError('invalid-argument', 'Invalid gameId or tokenIndex.');
  }

  return db.runTransaction(async (tx) => {
    const gameRef = db.collection('games').doc(gameId);
    const gameSnap = await tx.get(gameRef);
    if (!gameSnap.exists) throw new HttpsError('not-found', 'Game not found.');

    const game = gameSnap.data()!;
    if (game.status !== 'playing' || game.currentTurnUid !== uid || game.turnPhase !== 'MOVE') {
      throw new HttpsError('failed-precondition', 'Invalid turn state.');
    }

    const playersByColor = new Map<PlayerColor, { uid: string; username: string; forfeited: boolean; tokens: number[] }>();
    for (const pUid of game.playerUids as string[]) {
      const pSnap = await tx.get(db.collection('gamePlayers').doc(`${gameId}_${pUid}`));
      if (pSnap.exists) {
        const pd = pSnap.data()!;
        playersByColor.set(pd.color, {
          uid: pd.uid,
          username: pd.username,
          forfeited: Boolean(pd.forfeited),
          tokens: [...(pd.tokens as number[])],
        });
      }
    }

    const currentColor = game.currentTurnColor as PlayerColor;
    const current = playersByColor.get(currentColor)!;
    const legal = getLegalTokens(current.tokens, game.diceValue);
    if (!legal.includes(tokenIndex)) {
      throw new HttpsError('invalid-argument', 'Illegal token move.');
    }

    const fromPos = current.tokens[tokenIndex];
    const toPos = fromPos === -1 ? 0 : fromPos + game.diceValue;
    current.tokens[tokenIndex] = toPos;

    let capturedCount = 0;
    if (toPos >= 0 && toPos <= 50) {
      const trackIdx = (START_INDICES[currentColor] + toPos) % 52;
      if (!SAFE_TRACK.has(trackIdx)) {
        for (const [otherColor, opp] of playersByColor.entries()) {
          if (otherColor === currentColor || opp.forfeited) continue;
          let changed = false;
          for (let i = 0; i < 4; i++) {
            if (opp.tokens[i] >= 0 && opp.tokens[i] <= 50) {
              const oppTrack = (START_INDICES[otherColor] + opp.tokens[i]) % 52;
              if (oppTrack === trackIdx) {
                opp.tokens[i] = -1;
                capturedCount += 1;
                changed = true;
              }
            }
          }
          if (changed) {
            tx.update(db.collection('gamePlayers').doc(`${gameId}_${opp.uid}`), {
              tokens: opp.tokens,
              finishedCount: opp.tokens.filter((t) => t === 56).length,
            });
          }
        }
      }
    }

    tx.update(db.collection('gamePlayers').doc(`${gameId}_${current.uid}`), {
      tokens: current.tokens,
      finishedCount: current.tokens.filter((t) => t === 56).length,
    });

    const reachedHome = toPos === 56;
    const hasWon = current.tokens.every((t) => t === 56);

    if (hasWon) {
      tx.update(gameRef, {
        status: 'finished',
        turnPhase: 'FINISHED',
        winnerColor: currentColor,
        winnerUid: current.uid,
        rankings: [currentColor, ...(game.playerOrder as PlayerColor[]).filter((c) => c !== currentColor)],
        turnSequence: FieldValue.increment(1),
        lastActionText: `${current.username} won the match!`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { gameFinished: true, winnerColor: currentColor };
    }

    const bonusTurn = game.diceValue === 6 || capturedCount > 0 || reachedHome;
    if (bonusTurn) {
      tx.update(gameRef, {
        turnPhase: 'ROLL',
        turnSequence: FieldValue.increment(1),
        lastActionText: capturedCount > 0 ? `${current.username} captured an opponent!` : `${current.username} earned a bonus roll!`,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const nextTurn = getNextTurn(game.playerOrder, playersByColor, currentColor);
      tx.update(gameRef, {
        currentTurnColor: nextTurn.color,
        currentTurnUid: nextTurn.uid,
        turnPhase: 'ROLL',
        consecutiveSixes: 0,
        turnSequence: FieldValue.increment(1),
        lastActionText: `${current.username} moved ${game.diceValue} steps.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return { gameFinished: false, bonusTurn, capturedCount };
  });
});
