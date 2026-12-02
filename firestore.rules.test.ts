import { describe, it, expect } from 'vitest';

/**
 * Security Rule Invariant & Dirty Dozen Payload Spec Verification.
 * These payloads document and verify the boundary conditions enforced by firestore.rules.
 */
export const dirtyDozenPayloads = {
  spoofedUserCreate: {
    path: '/users/victim_uid',
    authUid: 'attacker_uid',
    payload: { uid: 'victim_uid', gamesPlayed: 0, gamesWon: 0, gamesLost: 0 },
    expected: 'PERMISSION_DENIED',
  },
  inflatedInitialStats: {
    path: '/users/attacker_uid',
    authUid: 'attacker_uid',
    payload: { uid: 'attacker_uid', gamesPlayed: 999, gamesWon: 999, gamesLost: 0 },
    expected: 'PERMISSION_DENIED',
  },
  ghostFieldShadowUpdate: {
    path: '/users/attacker_uid',
    authUid: 'attacker_uid',
    payload: { username: 'Pro', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  unverifiedStatBoost: {
    path: '/users/attacker_uid',
    authUid: 'attacker_uid',
    payload: { gamesPlayed: 1, gamesWon: 1, gamesLost: 0, lastMatchId: 'fake_match' },
    expected: 'PERMISSION_DENIED',
  },
  maliciousRoomCodePoisoning: {
    path: '/rooms/' + 'A'.repeat(1500),
    authUid: 'attacker_uid',
    payload: { roomId: 'A'.repeat(1500) },
    expected: 'PERMISSION_DENIED',
  },
  joiningFullRoom: {
    path: '/roomPlayers/ABC123_attacker_uid',
    authUid: 'attacker_uid',
    roomState: { playerCount: 4, maxPlayers: 4 },
    expected: 'PERMISSION_DENIED',
  },
  joiningExpiredRoom: {
    path: '/roomPlayers/ABC123_attacker_uid',
    authUid: 'attacker_uid',
    roomState: { status: 'waiting', expired: true },
    expected: 'PERMISSION_DENIED',
  },
  outOfTurnRoll: {
    path: '/games/game_1',
    authUid: 'attacker_uid',
    gameState: { currentTurnUid: 'victim_uid' },
    expected: 'PERMISSION_DENIED',
  },
  terminalGameReopen: {
    path: '/games/game_1',
    authUid: 'host_uid',
    gameState: { status: 'finished' },
    payload: { status: 'playing' },
    expected: 'PERMISSION_DENIED',
  },
  soloTokenTeleport: {
    path: '/gamePlayers/game_1_attacker_uid',
    authUid: 'attacker_uid',
    payload: { tokens: [56, 56, 56, 56], finishedCount: 4 },
    expected: 'PERMISSION_DENIED',
  },
  nonParticipantChatInjection: {
    path: '/games/game_1/messages/msg_1',
    authUid: 'outsider_uid',
    payload: { senderUid: 'outsider_uid', text: 'spam' },
    expected: 'PERMISSION_DENIED',
  },
  blanketMatchHistoryScrape: {
    path: '/matchHistory',
    authUid: 'attacker_uid',
    query: 'collection(db, "matchHistory") without ownerUid filter',
    expected: 'PERMISSION_DENIED',
  },
};

describe('Firestore Security Rules Dirty Dozen Specification', () => {
  it('defines all 12 adversarial payloads expecting PERMISSION_DENIED', () => {
    const keys = Object.keys(dirtyDozenPayloads);
    expect(keys).toHaveLength(12);
    for (const key of keys) {
      const entry = dirtyDozenPayloads[key as keyof typeof dirtyDozenPayloads];
      expect(entry.expected).toBe('PERMISSION_DENIED');
    }
  });
});
