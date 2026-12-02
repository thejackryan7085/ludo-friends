export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';
export type TurnPhase = 'ROLL' | 'MOVE' | 'FINISHED';
export type GameStatus = 'playing' | 'finished' | 'abandoned';
export type AvatarId = 'lion' | 'phoenix' | 'falcon' | 'wolf' | 'crown' | 'gem';

export const PLAYER_COLORS: readonly PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

export const COLOR_LABELS: Record<PlayerColor, string> = {
  red: 'Red',
  green: 'Green',
  yellow: 'Yellow',
  blue: 'Blue',
};

export const COLOR_PALETTE: Record<
  PlayerColor,
  { main: string; dark: string; light: string; glow: string; ring: string }
> = {
  red: {
    main: '#E11D48',
    dark: '#9F1239',
    light: '#FDA4AF',
    glow: 'rgba(225, 29, 72, 0.45)',
    ring: '#FB7185',
  },
  green: {
    main: '#10B981',
    dark: '#047857',
    light: '#6EE7B7',
    glow: 'rgba(16, 185, 129, 0.45)',
    ring: '#34D399',
  },
  yellow: {
    main: '#F59E0B',
    dark: '#B45309',
    light: '#FDE68A',
    glow: 'rgba(245, 158, 11, 0.45)',
    ring: '#FBBF24',
  },
  blue: {
    main: '#3B82F6',
    dark: '#1D4ED8',
    light: '#93C5FD',
    glow: 'rgba(59, 130, 246, 0.45)',
    ring: '#60A5FA',
  },
};

export const START_INDICES: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/**
 * 8 Classic Safe Squares on the 52-cell outer track:
 * 4 colored start cells (0, 13, 26, 39) + 4 star safe cells (8, 21, 34, 47).
 */
export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

/**
 * 52-cell clockwise outer track mapped to [row, col] on a 15x15 grid (0..14).
 */
export const OUTER_TRACK_COORDS: readonly [number, number][] = [
  // Red arm moving right (0..4)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm moving up (5..10)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top bridge (11..12)
  [0, 7], [0, 8],
  // Green arm moving down (13..17)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm moving right (18..23)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right bridge (24..25)
  [7, 14], [8, 14],
  // Yellow arm moving left (26..30)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm moving down (31..36)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom bridge (37..38)
  [14, 7], [14, 6],
  // Blue arm moving up (39..43)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm moving left (44..49)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left bridge (50..51)
  [7, 0], [6, 0],
];

/**
 * 5-cell colored home lanes (progress 51..55) leading to the central triangle.
 */
export const HOME_LANE_COORDS: Record<PlayerColor, readonly [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

/**
 * Center triangle finishing positions (progress === 56).
 */
export const HOME_GOAL_COORDS: Record<PlayerColor, [number, number]> = {
  red: [7, 6.22],
  green: [6.22, 7],
  yellow: [7, 7.78],
  blue: [7.78, 7],
};

/**
 * 4 Home Yard token slots inside each 6x6 corner base (progress === -1).
 */
export const YARD_TOKEN_COORDS: Record<PlayerColor, readonly [number, number][]> = {
  red: [
    [1.8, 1.8],
    [1.8, 3.2],
    [3.2, 1.8],
    [3.2, 3.2],
  ],
  green: [
    [1.8, 10.8],
    [1.8, 12.2],
    [3.2, 10.8],
    [3.2, 12.2],
  ],
  yellow: [
    [10.8, 10.8],
    [10.8, 12.2],
    [12.2, 10.8],
    [12.2, 12.2],
  ],
  blue: [
    [10.8, 1.8],
    [10.8, 3.2],
    [12.2, 1.8],
    [12.2, 3.2],
  ],
};

export interface LudoPlayerState {
  uid: string;
  username: string;
  avatarId: AvatarId;
  color: PlayerColor;
  isBot: boolean;
  tokens: [number, number, number, number];
  forfeited: boolean;
  connected: boolean;
}

export interface LudoGameState {
  status: GameStatus;
  playerOrder: PlayerColor[];
  players: Record<PlayerColor, LudoPlayerState | undefined>;
  currentTurnColor: PlayerColor;
  turnPhase: TurnPhase;
  diceValue: number;
  consecutiveSixes: number;
  turnSequence: number;
  lastActionText: string;
  winnerColor: PlayerColor | '';
  rankings: PlayerColor[];
}

export interface CapturedTokenInfo {
  color: PlayerColor;
  tokenIndex: number;
  trackIndex: number;
}

export interface RollOutcome {
  nextState: LudoGameState;
  legalTokenIndices: number[];
  autoPassed: boolean;
  forfeitedThreeSixes: boolean;
}

export interface MoveOutcome {
  nextState: LudoGameState;
  fromProgress: number;
  toProgress: number;
  capturedTokens: CapturedTokenInfo[];
  reachedHome: boolean;
  bonusTurn: boolean;
  gameFinished: boolean;
}

export function getColorsForPlayerCount(count: 2 | 3 | 4): PlayerColor[] {
  if (count === 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

export function getGlobalTrackIndex(color: PlayerColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_INDICES[color] + progress) % 52;
}

export function isSafeProgress(color: PlayerColor, progress: number): boolean {
  if (progress === -1 || progress >= 51) return true;
  const globalIndex = getGlobalTrackIndex(color, progress);
  return globalIndex !== null && SAFE_TRACK_INDICES.has(globalIndex);
}

export function getTokenBoardCoord(
  color: PlayerColor,
  tokenIndex: number,
  progress: number
): [number, number] {
  if (progress === -1) {
    return YARD_TOKEN_COORDS[color][tokenIndex] ?? YARD_TOKEN_COORDS[color][0];
  }
  if (progress >= 0 && progress <= 50) {
    const idx = (START_INDICES[color] + progress) % 52;
    return OUTER_TRACK_COORDS[idx];
  }
  if (progress >= 51 && progress <= 55) {
    return HOME_LANE_COORDS[color][progress - 51];
  }
  return HOME_GOAL_COORDS[color];
}

export function getLegalTokenIndices(tokens: readonly number[], diceValue: number): number[] {
  if (diceValue < 1 || diceValue > 6) return [];
  const legal: number[] = [];
  for (let i = 0; i < 4; i++) {
    const pos = tokens[i];
    if (pos === -1) {
      if (diceValue === 6) legal.push(i);
    } else if (pos >= 0 && pos < 56) {
      if (pos + diceValue <= 56) legal.push(i);
    }
  }
  return legal;
}

export function getNextActiveColor(state: LudoGameState, fromColor: PlayerColor): PlayerColor {
  const order = state.playerOrder;
  const startIdx = order.indexOf(fromColor);
  for (let offset = 1; offset <= order.length; offset++) {
    const candidate = order[(startIdx + offset) % order.length];
    const player = state.players[candidate];
    if (player && !player.forfeited && player.tokens.some((p) => p < 56)) {
      return candidate;
    }
  }
  return fromColor;
}

export function computeFinalRankings(
  players: Record<PlayerColor, LudoPlayerState | undefined>,
  playerOrder: PlayerColor[],
  winnerColor: PlayerColor
): PlayerColor[] {
  const remaining = playerOrder.filter((c) => c !== winnerColor);
  remaining.sort((a, b) => {
    const pa = players[a];
    const pb = players[b];
    if (!pa || !pb) return 0;
    if (pa.forfeited !== pb.forfeited) return pa.forfeited ? 1 : -1;
    const finA = pa.tokens.filter((t) => t === 56).length;
    const finB = pb.tokens.filter((t) => t === 56).length;
    if (finA !== finB) return finB - finA;
    const progA = pa.tokens.reduce((sum, t) => sum + (t === -1 ? 0 : t + 1), 0);
    const progB = pb.tokens.reduce((sum, t) => sum + (t === -1 ? 0 : t + 1), 0);
    return progB - progA;
  });
  return [winnerColor, ...remaining];
}

export function cloneGameState(state: LudoGameState): LudoGameState {
  const playersCopy: Record<PlayerColor, LudoPlayerState | undefined> = {
    red: undefined,
    green: undefined,
    yellow: undefined,
    blue: undefined,
  };
  for (const c of state.playerOrder) {
    const p = state.players[c];
    if (p) {
      playersCopy[c] = {
        ...p,
        tokens: [...p.tokens] as [number, number, number, number],
      };
    }
  }
  return {
    ...state,
    playerOrder: [...state.playerOrder],
    players: playersCopy,
    rankings: [...state.rankings],
  };
}

export function createInitialGameState(
  playerConfigs: Array<{
    uid: string;
    username: string;
    avatarId: AvatarId;
    color: PlayerColor;
    isBot: boolean;
  }>
): LudoGameState {
  const playerOrder = playerConfigs.map((p) => p.color);
  const players: Record<PlayerColor, LudoPlayerState | undefined> = {
    red: undefined,
    green: undefined,
    yellow: undefined,
    blue: undefined,
  };
  for (const cfg of playerConfigs) {
    players[cfg.color] = {
      uid: cfg.uid,
      username: cfg.username,
      avatarId: cfg.avatarId,
      color: cfg.color,
      isBot: cfg.isBot,
      tokens: [-1, -1, -1, -1],
      forfeited: false,
      connected: true,
    };
  }
  const firstColor = playerOrder[0];
  const firstPlayer = players[firstColor]!;
  return {
    status: 'playing',
    playerOrder,
    players,
    currentTurnColor: firstColor,
    turnPhase: 'ROLL',
    diceValue: 0,
    consecutiveSixes: 0,
    turnSequence: 0,
    lastActionText: `${firstPlayer.username} rolls first.`,
    winnerColor: '',
    rankings: [],
  };
}

export function applyDiceRoll(state: LudoGameState, diceValue: number): RollOutcome {
  if (state.status !== 'playing') {
    throw new Error('Cannot roll dice when game is not active.');
  }
  if (state.turnPhase !== 'ROLL') {
    throw new Error('Cannot roll dice during MOVE phase.');
  }
  if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    throw new Error('Dice value must be an integer between 1 and 6.');
  }

  const next = cloneGameState(state);
  const currentPlayer = next.players[next.currentTurnColor];
  if (!currentPlayer) {
    throw new Error('Active turn player not found.');
  }

  const nextSixes = diceValue === 6 ? next.consecutiveSixes + 1 : 0;

  // Classic rule: three consecutive 6s forfeit the turn immediately
  if (nextSixes >= 3) {
    const nextColor = getNextActiveColor(next, next.currentTurnColor);
    const nextPlayer = next.players[nextColor]!;
    next.diceValue = 6;
    next.consecutiveSixes = 0;
    next.turnPhase = 'ROLL';
    next.currentTurnColor = nextColor;
    next.turnSequence += 1;
    next.lastActionText = `${currentPlayer.username} rolled three 6s in a row — turn passed to ${nextPlayer.username}.`;
    return {
      nextState: next,
      legalTokenIndices: [],
      autoPassed: true,
      forfeitedThreeSixes: true,
    };
  }

  const legal = getLegalTokenIndices(currentPlayer.tokens, diceValue);
  if (legal.length === 0) {
    const nextColor = getNextActiveColor(next, next.currentTurnColor);
    const nextPlayer = next.players[nextColor]!;
    next.diceValue = diceValue;
    next.consecutiveSixes = 0;
    next.turnPhase = 'ROLL';
    next.currentTurnColor = nextColor;
    next.turnSequence += 1;
    next.lastActionText = `${currentPlayer.username} rolled ${diceValue} with no legal moves. ${nextPlayer.username}'s turn.`;
    return {
      nextState: next,
      legalTokenIndices: [],
      autoPassed: true,
      forfeitedThreeSixes: false,
    };
  }

  next.diceValue = diceValue;
  next.consecutiveSixes = nextSixes;
  next.turnPhase = 'MOVE';
  next.turnSequence += 1;
  next.lastActionText = `${currentPlayer.username} rolled ${diceValue}. Choose a token to move.`;
  return {
    nextState: next,
    legalTokenIndices: legal,
    autoPassed: false,
    forfeitedThreeSixes: false,
  };
}

export function applyTokenMove(state: LudoGameState, tokenIndex: number): MoveOutcome {
  if (state.status !== 'playing') {
    throw new Error('Cannot move token when game is not active.');
  }
  if (state.turnPhase !== 'MOVE') {
    throw new Error('Cannot move token before rolling dice.');
  }

  const next = cloneGameState(state);
  const currentColor = next.currentTurnColor;
  const currentPlayer = next.players[currentColor];
  if (!currentPlayer) {
    throw new Error('Active turn player not found.');
  }

  const legal = getLegalTokenIndices(currentPlayer.tokens, next.diceValue);
  if (!legal.includes(tokenIndex)) {
    throw new Error(`Token ${tokenIndex} cannot legally move ${next.diceValue} steps.`);
  }

  const fromProgress = currentPlayer.tokens[tokenIndex];
  const toProgress = fromProgress === -1 ? 0 : fromProgress + next.diceValue;
  currentPlayer.tokens[tokenIndex] = toProgress;

  // Check captures on outer track non-safe squares
  const capturedTokens: CapturedTokenInfo[] = [];
  if (toProgress >= 0 && toProgress <= 50) {
    const destTrack = getGlobalTrackIndex(currentColor, toProgress);
    if (destTrack !== null && !SAFE_TRACK_INDICES.has(destTrack)) {
      for (const otherColor of next.playerOrder) {
        if (otherColor === currentColor) continue;
        const opponent = next.players[otherColor];
        if (!opponent || opponent.forfeited) continue;
        for (let i = 0; i < 4; i++) {
          const oppPos = opponent.tokens[i];
          if (oppPos >= 0 && oppPos <= 50) {
            const oppTrack = getGlobalTrackIndex(otherColor, oppPos);
            if (oppTrack === destTrack) {
              opponent.tokens[i] = -1;
              capturedTokens.push({
                color: otherColor,
                tokenIndex: i,
                trackIndex: destTrack,
              });
            }
          }
        }
      }
    }
  }

  const reachedHome = toProgress === 56;
  const hasWon = currentPlayer.tokens.every((p) => p === 56);

  if (hasWon) {
    next.status = 'finished';
    next.turnPhase = 'FINISHED';
    next.winnerColor = currentColor;
    next.rankings = computeFinalRankings(next.players, next.playerOrder, currentColor);
    next.turnSequence += 1;
    next.lastActionText = `${currentPlayer.username} moved all 4 tokens home and won the match!`;
    return {
      nextState: next,
      fromProgress,
      toProgress,
      capturedTokens,
      reachedHome,
      bonusTurn: false,
      gameFinished: true,
    };
  }

  const bonusTurn = next.diceValue === 6 || capturedTokens.length > 0 || reachedHome;
  next.turnSequence += 1;

  if (bonusTurn) {
    next.turnPhase = 'ROLL';
    if (capturedTokens.length > 0) {
      next.lastActionText = `${currentPlayer.username} captured ${COLOR_LABELS[capturedTokens[0].color]} and earned a bonus roll!`;
    } else if (reachedHome) {
      next.lastActionText = `${currentPlayer.username}'s token reached Home! Bonus roll awarded.`;
    } else {
      next.lastActionText = `${currentPlayer.username} rolled a 6 and earned a bonus roll!`;
    }
  } else {
    const nextColor = getNextActiveColor(next, currentColor);
    const nextPlayer = next.players[nextColor]!;
    next.currentTurnColor = nextColor;
    next.turnPhase = 'ROLL';
    next.consecutiveSixes = 0;
    next.lastActionText =
      fromProgress === -1
        ? `${currentPlayer.username} deployed a token. ${nextPlayer.username}'s turn.`
        : `${currentPlayer.username} moved ${next.diceValue} steps. ${nextPlayer.username}'s turn.`;
  }

  return {
    nextState: next,
    fromProgress,
    toProgress,
    capturedTokens,
    reachedHome,
    bonusTurn,
    gameFinished: false,
  };
}

export function applyPlayerForfeit(state: LudoGameState, forfeitColor: PlayerColor): LudoGameState {
  if (state.status !== 'playing') return state;
  const next = cloneGameState(state);
  const player = next.players[forfeitColor];
  if (!player) return next;

  player.forfeited = true;
  player.connected = false;

  const activeRemaining = next.playerOrder.filter((c) => {
    const p = next.players[c];
    return p && !p.forfeited;
  });

  if (activeRemaining.length === 1) {
    const survivorColor = activeRemaining[0];
    const survivor = next.players[survivorColor]!;
    next.status = 'finished';
    next.turnPhase = 'FINISHED';
    next.winnerColor = survivorColor;
    next.rankings = computeFinalRankings(next.players, next.playerOrder, survivorColor);
    next.turnSequence += 1;
    next.lastActionText = `${player.username} left the match. ${survivor.username} wins!`;
    return next;
  }

  if (next.currentTurnColor === forfeitColor) {
    const nextColor = getNextActiveColor(next, forfeitColor);
    const nextPlayer = next.players[nextColor]!;
    next.currentTurnColor = nextColor;
    next.turnPhase = 'ROLL';
    next.consecutiveSixes = 0;
    next.diceValue = 0;
    next.lastActionText = `${player.username} forfeited. ${nextPlayer.username}'s turn.`;
  } else {
    next.lastActionText = `${player.username} left the match.`;
  }
  next.turnSequence += 1;
  return next;
}
