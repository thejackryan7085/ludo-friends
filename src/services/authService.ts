import {
  GoogleAuthProvider,
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  limit,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/firebase';
import type { AvatarId, PlayerColor } from '../engine/ludoEngine';

export interface UserProfile {
  uid: string;
  playerCode: string;
  username: string;
  avatarId: AvatarId;
  isGuest: boolean;
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  lastMatchId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchHistoryRecord {
  matchId: string;
  ownerUid: string;
  gameId: string;
  mode: 'online' | 'computer' | 'local';
  playerCount: number;
  winnerUid: string;
  winnerName: string;
  winnerColor: PlayerColor;
  didWin: boolean;
  playerRank: number;
  playersSummary: string[];
  createdAt: Timestamp;
}

function generatePlayerCode(uid: string): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[(hash + i * 7) % alphabet.length];
    hash = (hash * 17 + 13) >>> 0;
  }
  return `LF-${code}`;
}

export function sanitizeUsername(raw: string, fallback = 'Player'): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 24);
  if (cleaned.length < 2) return fallback;
  return cleaned;
}

export async function ensureUserProfile(user: User, preferredName?: string): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Sync isGuest flag if user upgraded via Google link
      if (existing.isGuest && !user.isAnonymous) {
        await updateDoc(userRef, {
          isGuest: false,
          updatedAt: serverTimestamp(),
        });
      }
      return existing;
    }

    const defaultName = user.isAnonymous
      ? `Guest_${user.uid.slice(0, 5).toUpperCase()}`
      : sanitizeUsername(preferredName || user.displayName || 'Commander');

    const payload = {
      uid: user.uid,
      playerCode: generatePlayerCode(user.uid),
      username: defaultName,
      avatarId: (['lion', 'phoenix', 'falcon', 'wolf'][user.uid.charCodeAt(0) % 4] as AvatarId),
      isGuest: user.isAnonymous,
      gamesPlayed: 0,
      gamesWon: 0,
      gamesLost: 0,
      lastMatchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function signInAsGuest(): Promise<UserProfile> {
  try {
    const cred = await signInAnonymously(auth);
    return await ensureUserProfile(cred.user);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      const custom = new Error(
        'Anonymous Guest sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Anonymous).'
      ) as Error & { code?: string };
      custom.code = 'ANON_DISABLED';
      throw custom;
    }
    throw err;
  }
}

export async function signInWithGoogle(): Promise<UserProfile> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return await ensureUserProfile(cred.user, cred.user.displayName ?? undefined);
}

export async function linkGuestToGoogle(): Promise<UserProfile> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active session to link.');
  }
  if (!current.isAnonymous) {
    return await ensureUserProfile(current);
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await linkWithPopup(current, provider);
  const nextName = result.user.displayName
    ? sanitizeUsername(result.user.displayName)
    : undefined;

  const userRef = doc(db, 'users', result.user.uid);
  try {
    const snap = await getDoc(userRef);
    const existing = snap.data() as UserProfile | undefined;
    await updateDoc(userRef, {
      isGuest: false,
      username:
        existing && !existing.username.startsWith('Guest_')
          ? existing.username
          : nextName ?? existing?.username ?? 'Player',
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(userRef);
    return updatedSnap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${result.user.uid}`);
  }
}

export async function updatePlayerProfile(
  uid: string,
  updates: { username: string; avatarId: AvatarId }
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      username: sanitizeUsername(updates.username),
      avatarId: updates.avatarId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeMatchHistory(
  uid: string,
  onData: (records: MatchHistoryRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'matchHistory'),
    where('ownerUid', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as MatchHistoryRecord)
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        .slice(0, 20);
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'matchHistory');
    }
  );
}
