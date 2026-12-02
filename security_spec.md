# LUDO FRIENDS — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **User Profile Ownership & Stat Integrity**: Only `request.auth.uid == userId` may create or update `/users/{userId}`. Initial profiles must start at `gamesPlayed == 0`, `gamesWon == 0`, `gamesLost == 0`. Stats may only increment by `+1` atomically alongside a newly created `/matchHistory/{lastMatchId}` document (`existsAfter`).
2. **Room Integrity**: Room IDs must match `^[A-Z0-9]{6}$`. Only the `hostUid` can create the room with `playerCount == 1`, `status == 'waiting'`, and `playerUids == [request.auth.uid]`. Closed or expired rooms cannot transition back to `waiting` or accept new players.
3. **Room Player Atomicity**: `/roomPlayers/{roomPlayerId}` must use deterministic ID `${roomId}_${uid}`. A user can only create their own `roomPlayer` doc if the parent room exists, is `'waiting'`, is not expired (`request.time < room.expiresAt`), has room capacity (`room.playerCount < room.maxPlayers`), and atomically updates the parent room (`getAfter`).
4. **Game Turn & Sequence Authority**: Only the active turn holder (`existing().currentTurnUid == request.auth.uid`) may perform a `roll`, `move`, or `pass` update on `/games/{gameId}`, strictly incrementing `turnSequence` by `+1`. Finished or abandoned games are terminally locked.
5. **Token Mutation Coupling**: A `/gamePlayers/{gamePlayerId}` `tokens` / `finishedCount` update is rejected unless `games/{gameId}` is in the same transaction (`getAfter` verifies `turnSequence == existing + 1`) and `currentTurnUid == request.auth.uid`.
6. **In-Game Chat Master Gate**: Only verified participants in `games/{gameId}.playerUids` may read or create messages under `/games/{gameId}/messages/{messageId}`.
7. **Match History Ownership**: `/matchHistory/{matchId}` records can only be created or listed by `ownerUid == request.auth.uid` and are immutable once written.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Spoofed User Creation**: Creating `/users/victim_uid` with `uid: "victim_uid"` while signed in as `attacker_uid` -> `PERMISSION_DENIED`.
2. **Inflated Initial Stats**: Creating `/users/attacker_uid` with `gamesWon: 999, gamesPlayed: 999` -> `PERMISSION_DENIED`.
3. **Ghost Field Shadow Update**: Updating `/users/attacker_uid` with `{ username: "Pro", isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Unverified Stat Boost**: Updating `/users/attacker_uid` `gamesWon: 1` without an atomic `/matchHistory/{lastMatchId}` write -> `PERMISSION_DENIED`.
5. **Malicious Room Code Poisoning**: Creating `/rooms/invalid_1500_char_id...` -> `PERMISSION_DENIED`.
6. **Joining Full Room**: Creating `/roomPlayers/ABC123_attacker` when `/rooms/ABC123` has `playerCount == maxPlayers` -> `PERMISSION_DENIED`.
7. **Joining Expired Room**: Creating `/roomPlayers/ABC123_attacker` when `request.time >= room.expiresAt` -> `PERMISSION_DENIED`.
8. **Out-of-Turn Game Roll/Move**: Updating `/games/g1` while `currentTurnUid != request.auth.uid` -> `PERMISSION_DENIED`.
9. **Terminal Game Re-open**: Updating `/games/g1` from `status: 'finished'` back to `'playing'` -> `PERMISSION_DENIED`.
10. **Solo Token Teleport (No Turn Advance)**: Updating `/gamePlayers/g1_attacker` `tokens: [56, 56, 56, 56]` without atomically advancing `/games/g1.turnSequence` -> `PERMISSION_DENIED`.
11. **Non-Participant Chat Injection**: Writing `/games/g1/messages/m1` when `attacker_uid` is not in `games/g1.playerUids` -> `PERMISSION_DENIED`.
12. **Blanket Match History Scraping**: Listing `/matchHistory` without filtering `ownerUid == request.auth.uid` -> `PERMISSION_DENIED`.
