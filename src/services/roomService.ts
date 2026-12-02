import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/firebase';
import {
  getColorsForPlayerCount,
  type AvatarId,
  type PlayerColor,
} from '../engine/ludoEngine';
import type { UserProfile } from './authService';

export interface RoomDoc {
  roomId: string;
  hostUid: string;
  maxPlayers: 2 | 3 | 4;
  status: 'waiting' | 'playing' | 'closed' | 'expired';
  gameId: string;
  playerCount: number;
  playerUids: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
  expiresAt: Timestamp;
}

export interface RoomPlayerDoc {
  roomId: string;
  uid: string;
  username: string;
  avatarId: AvatarId;
  color: PlayerColor;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  connected: boolean;
  joinedAt: Timestamp;
  lastSeenAt: Timestamp;
}

const ROOM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export async function createPrivateRoom(
  profile: UserProfile,
  maxPlayers: 2 | 3 | 4
): Promise<string> {
  const roomId = generateRoomCode();
  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'roomPlayers', `${roomId}_${profile.uid}`);
  const expiresAt = Timestamp.fromMillis(Date.now() + 2 * 60 * 60 * 1000);
  const colors = getColorsForPlayerCount(maxPlayers);

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(roomRef);
      if (existing.exists()) {
        throw new Error('Room code collision — please try again.');
      }

      tx.set(roomRef, {
        roomId,
        hostUid: profile.uid,
        maxPlayers,
        status: 'waiting',
        gameId: '',
        playerCount: 1,
        playerUids: [profile.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAt,
      });

      tx.set(playerRef, {
        roomId,
        uid: profile.uid,
        username: profile.username,
        avatarId: profile.avatarId,
        color: colors[0],
        seatIndex: 0,
        isHost: true,
        isReady: true,
        connected: true,
        joinedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    });
    return roomId;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinPrivateRoom(
  profile: UserProfile,
  rawRoomCode: string
): Promise<{ roomId: string; gameId?: string; reconnected?: boolean }> {
  const roomId = rawRoomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomId)) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'roomPlayers', `${roomId}_${profile.uid}`);

  try {
    const result = await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error(`Room ${roomId} does not exist.`);
      }

      const room = roomSnap.data() as RoomDoc;

      // Reconnect if user is already in this room (even if game already started)
      if (room.playerUids.includes(profile.uid)) {
        if (room.status === 'closed' || room.status === 'expired') {
          throw new Error('This room has been closed.');
        }
        return {
          roomId,
          gameId: room.gameId || undefined,
          reconnected: true,
        };
      }

      if (room.status !== 'waiting') {
        throw new Error(
          room.status === 'playing'
            ? 'This match has already started.'
            : 'This room is no longer accepting players.'
        );
      }

      if (room.expiresAt && room.expiresAt.toMillis() <= Date.now()) {
        throw new Error('This room has expired.');
      }

      if (room.playerCount >= room.maxPlayers) {
        throw new Error('This room is already full.');
      }

      const paletteColors = getColorsForPlayerCount(room.maxPlayers);
      const takenSeats = new Set<number>();
      for (const existingUid of room.playerUids) {
        const pSnap = await tx.get(doc(db, 'roomPlayers', `${roomId}_${existingUid}`));
        if (pSnap.exists()) {
          takenSeats.add((pSnap.data() as RoomPlayerDoc).seatIndex);
        }
      }

      let seatIndex = 0;
      while (takenSeats.has(seatIndex) && seatIndex < room.maxPlayers) {
        seatIndex++;
      }

      const assignedColor = paletteColors[seatIndex] ?? paletteColors[0];
      const nextPlayerUids = [...room.playerUids, profile.uid];

      tx.update(roomRef, {
        playerCount: nextPlayerUids.length,
        playerUids: nextPlayerUids,
        updatedAt: serverTimestamp(),
      });

      tx.set(playerRef, {
        roomId,
        uid: profile.uid,
        username: profile.username,
        avatarId: profile.avatarId,
        color: assignedColor,
        seatIndex,
        isHost: false,
        isReady: true,
        connected: true,
        joinedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });

      return { roomId, reconnected: false };
    });

    return result;
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.toLowerCase().includes('missing or insufficient permissions')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function leavePrivateRoom(roomId: string, uid: string): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'roomPlayers', `${roomId}_${uid}`);

  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const room = roomSnap.data() as RoomDoc;
      if (room.status !== 'waiting') return;

      if (room.hostUid === uid) {
        tx.update(roomRef, {
          status: 'closed',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      if (!room.playerUids.includes(uid)) return;
      const nextUids = room.playerUids.filter((id) => id !== uid);
      tx.delete(playerRef);
      tx.update(roomRef, {
        playerCount: nextUids.length,
        playerUids: nextUids,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function closePrivateRoom(roomId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function toggleRoomPlayerReady(
  roomId: string,
  uid: string,
  isReady: boolean
): Promise<void> {
  const path = `roomPlayers/${roomId}_${uid}`;
  try {
    await updateDoc(doc(db, 'roomPlayers', `${roomId}_${uid}`), {
      isReady,
      connected: true,
      lastSeenAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function startPrivateMatch(roomId: string, hostUid: string): Promise<string> {
  const roomRef = doc(db, 'rooms', roomId);
  const gameId = `g_${roomId}_${Date.now()}`;
  const gameRef = doc(db, 'games', gameId);

  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) throw new Error('Room not found.');
      const room = roomSnap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Only the room host can start the match.');
      if (room.status !== 'waiting') throw new Error('Room is not in waiting state.');
      if (room.playerCount < 2) throw new Error('At least 2 players are required to start.');

      const roomPlayers: RoomPlayerDoc[] = [];
      for (const pUid of room.playerUids) {
        const rpSnap = await tx.get(doc(db, 'roomPlayers', `${roomId}_${pUid}`));
        if (rpSnap.exists()) {
          roomPlayers.push(rpSnap.data() as RoomPlayerDoc);
        }
      }

      roomPlayers.sort((a, b) => a.seatIndex - b.seatIndex);
      const playerOrder = roomPlayers.map((p) => p.color);
      const playerUids = roomPlayers.map((p) => p.uid);
      const firstPlayer = roomPlayers[0];

      tx.update(roomRef, {
        status: 'playing',
        gameId,
        updatedAt: serverTimestamp(),
      });

      tx.set(gameRef, {
        gameId,
        roomId,
        hostUid,
        status: 'playing',
        playerOrder,
        playerUids,
        currentTurnColor: firstPlayer.color,
        currentTurnUid: firstPlayer.uid,
        turnPhase: 'ROLL',
        diceValue: 0,
        consecutiveSixes: 0,
        turnSequence: 0,
        lastActionText: `${firstPlayer.username} rolls first.`,
        lastRollNonce: '',
        winnerColor: '',
        winnerUid: '',
        rankings: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const rp of roomPlayers) {
        tx.set(doc(db, 'gamePlayers', `${gameId}_${rp.uid}`), {
          gameId,
          uid: rp.uid,
          username: rp.username,
          avatarId: rp.avatarId,
          color: rp.color,
          tokens: [-1, -1, -1, -1],
          finishedCount: 0,
          connected: true,
          forfeited: false,
          lastSeenAt: serverTimestamp(),
        });
      }
    });

    return gameId;
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.toLowerCase().includes('missing or insufficient permissions')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `games/${gameId}`);
  }
}

export function subscribeRoom(
  roomId: string,
  onRoom: (room: RoomDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      onRoom(snap.exists() ? (snap.data() as RoomDoc) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `rooms/${roomId}`);
    }
  );
}

export function subscribeRoomPlayers(
  roomId: string,
  playerUids: string[],
  onPlayers: (players: RoomPlayerDoc[]) => void
): Unsubscribe {
  const playerMap = new Map<string, RoomPlayerDoc>();
  const unsubs: Unsubscribe[] = [];

  for (const uid of playerUids) {
    const docId = `${roomId}_${uid}`;
    const unsub = onSnapshot(
      doc(db, 'roomPlayers', docId),
      (snap) => {
        if (snap.exists()) {
          playerMap.set(uid, snap.data() as RoomPlayerDoc);
        } else {
          playerMap.delete(uid);
        }
        const sorted = Array.from(playerMap.values()).sort((a, b) => a.seatIndex - b.seatIndex);
        onPlayers(sorted);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `roomPlayers/${docId}`);
      }
    );
    unsubs.push(unsub);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function findActiveRoomForUser(uid: string): Promise<RoomDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
  } catch {
    return null;
  }

  return new Promise((resolve) => {
    const q = query(
      collection(db, 'rooms'),
      where('playerUids', 'array-contains', uid)
    );
    let unsub: Unsubscribe | null = null;
    unsub = onSnapshot(
      q,
      (snap) => {
        if (unsub) unsub();
        const now = Date.now();
        const valid = snap.docs
          .map((d) => d.data() as RoomDoc)
          .find(
            (r) => r.status === 'waiting' && (!r.expiresAt || r.expiresAt.toMillis() > now)
          );
        resolve(valid ?? null);
      },
      () => {
        if (unsub) unsub();
        resolve(null);
      }
    );
  });
}
