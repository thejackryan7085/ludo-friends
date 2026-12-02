import { describe, it, expect } from 'vitest';
import {
  OUTER_TRACK_COORDS,
  SAFE_TRACK_INDICES,
  applyDiceRoll,
  applyPlayerForfeit,
  applyTokenMove,
  createInitialGameState,
  getColorsForPlayerCount,
  getGlobalTrackIndex,
  getLegalTokenIndices,
} from './ludoEngine';
import { chooseBestBotMove } from './ludoAI';

function make2PlayerState() {
  return createInitialGameState([
    { uid: 'u1', username: 'Alice', avatarId: 'lion', color: 'red', isBot: false },
    { uid: 'u2', username: 'Bob', avatarId: 'wolf', color: 'yellow', isBot: false },
  ]);
}

describe('LUDO FRIENDS Core Game Engine', () => {
  it('defines a contiguous 52-cell outer track with no duplicate coordinates', () => {
    expect(OUTER_TRACK_COORDS).toHaveLength(52);
    const seen = new Set(OUTER_TRACK_COORDS.map(([r, c]) => `${r},${c}`));
    expect(seen.size).toBe(52);
    let diagonalCorners = 0;
    for (let i = 0; i < 52; i++) {
      const [r1, c1] = OUTER_TRACK_COORDS[i];
      const [r2, c2] = OUTER_TRACK_COORDS[(i + 1) % 52];
      const dr = Math.abs(r1 - r2);
      const dc = Math.abs(c1 - c2);
      expect(Math.max(dr, dc)).toBe(1);
      if (dr === 1 && dc === 1) diagonalCorners += 1;
    }
    expect(diagonalCorners).toBe(4);
  });

  it('requires a 6 to release a token from home yard', () => {
    expect(getLegalTokenIndices([-1, -1, -1, -1], 5)).toEqual([]);
    expect(getLegalTokenIndices([-1, -1, -1, -1], 6)).toEqual([0, 1, 2, 3]);
  });

  it('auto-passes turn when no legal move exists after rolling', () => {
    const state = make2PlayerState();
    const rolled = applyDiceRoll(state, 4);
    expect(rolled.autoPassed).toBe(true);
    expect(rolled.legalTokenIndices).toEqual([]);
    expect(rolled.nextState.currentTurnColor).toBe('yellow');
    expect(rolled.nextState.turnPhase).toBe('ROLL');
  });

  it('grants an extra turn on rolling 6 and forfeits on three consecutive 6s', () => {
    let state = make2PlayerState();
    // 1st 6
    const roll1 = applyDiceRoll(state, 6);
    expect(roll1.autoPassed).toBe(false);
    expect(roll1.nextState.consecutiveSixes).toBe(1);
    const move1 = applyTokenMove(roll1.nextState, 0);
    expect(move1.bonusTurn).toBe(true);
    expect(move1.nextState.currentTurnColor).toBe('red');
    state = move1.nextState;

    // 2nd 6
    const roll2 = applyDiceRoll(state, 6);
    expect(roll2.nextState.consecutiveSixes).toBe(2);
    const move2 = applyTokenMove(roll2.nextState, 0);
    expect(move2.bonusTurn).toBe(true);
    expect(move2.nextState.currentTurnColor).toBe('red');
    state = move2.nextState;

    // 3rd consecutive 6 -> immediate turn forfeit
    const roll3 = applyDiceRoll(state, 6);
    expect(roll3.forfeitedThreeSixes).toBe(true);
    expect(roll3.autoPassed).toBe(true);
    expect(roll3.nextState.currentTurnColor).toBe('yellow');
    expect(roll3.nextState.consecutiveSixes).toBe(0);
  });

  it('captures opponent token on non-safe squares and awards bonus roll', () => {
    const state = make2PlayerState();
    // Put Red at progress 4 (track 4) and Yellow at progress 30 (global track (26+30)%52 = 4? Wait: (26+30)%52 = 4!)
    // Actually let's set Red at progress 2, Yellow at progress 30 (global track 4) and Red rolls 2!
    state.players.red!.tokens = [2, -1, -1, -1];
    state.players.yellow!.tokens = [30, -1, -1, -1];
    expect(getGlobalTrackIndex('yellow', 30)).toBe(4);
    expect(SAFE_TRACK_INDICES.has(4)).toBe(false);

    const rolled = applyDiceRoll(state, 2);
    const moved = applyTokenMove(rolled.nextState, 0);

    expect(moved.capturedTokens).toHaveLength(1);
    expect(moved.capturedTokens[0].color).toBe('yellow');
    expect(moved.nextState.players.yellow!.tokens[0]).toBe(-1);
    expect(moved.bonusTurn).toBe(true);
    expect(moved.nextState.currentTurnColor).toBe('red');
  });

  it('protects opponent tokens on safe squares from capture', () => {
    const state = make2PlayerState();
    // Star safe square index 8: Red progress 8, Yellow progress 34 ((26+34)%52 = 8)
    state.players.red!.tokens = [5, -1, -1, -1];
    state.players.yellow!.tokens = [34, -1, -1, -1];
    expect(getGlobalTrackIndex('yellow', 34)).toBe(8);
    expect(SAFE_TRACK_INDICES.has(8)).toBe(true);

    const rolled = applyDiceRoll(state, 3);
    const moved = applyTokenMove(rolled.nextState, 0);

    expect(moved.capturedTokens).toHaveLength(0);
    expect(moved.nextState.players.yellow!.tokens[0]).toBe(34);
    expect(moved.bonusTurn).toBe(false);
    expect(moved.nextState.currentTurnColor).toBe('yellow');
  });

  it('requires exact dice roll to enter home goal (progress 56) and detects winner', () => {
    const state = make2PlayerState();
    state.players.red!.tokens = [56, 56, 56, 53];

    // Rolling 5 cannot move token 3 (53 + 5 = 58 > 56)
    expect(getLegalTokenIndices(state.players.red!.tokens, 5)).toEqual([]);

    // Rolling 3 finishes token 3 -> Red wins!
    const rolled = applyDiceRoll(state, 3);
    expect(rolled.legalTokenIndices).toEqual([3]);
    const moved = applyTokenMove(rolled.nextState, 3);
    expect(moved.reachedHome).toBe(true);
    expect(moved.gameFinished).toBe(true);
    expect(moved.nextState.status).toBe('finished');
    expect(moved.nextState.winnerColor).toBe('red');
    expect(moved.nextState.rankings).toEqual(['red', 'yellow']);
  });

  it('supports 2, 3, and 4 player color assignments and forfeit win detection', () => {
    expect(getColorsForPlayerCount(2)).toEqual(['red', 'yellow']);
    expect(getColorsForPlayerCount(3)).toEqual(['red', 'green', 'yellow']);
    expect(getColorsForPlayerCount(4)).toEqual(['red', 'green', 'yellow', 'blue']);

    const state = make2PlayerState();
    const afterForfeit = applyPlayerForfeit(state, 'red');
    expect(afterForfeit.status).toBe('finished');
    expect(afterForfeit.winnerColor).toBe('yellow');
  });

  it('bot AI prioritizes capturing opponents and finishing tokens', () => {
    const state = make2PlayerState();
    state.players.red!.tokens = [30, -1, -1, -1]; // global track 30
    state.players.yellow!.tokens = [2, 10, -1, -1]; // yellow 2 -> track 28, needs +2 to reach 30!
    state.currentTurnColor = 'yellow';
    state.turnPhase = 'MOVE';
    state.diceValue = 2;

    const chosen = chooseBestBotMove(state, 'yellow');
    expect(chosen).toBe(0);
  });
});
