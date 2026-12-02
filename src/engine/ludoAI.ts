import {
  LudoGameState,
  PlayerColor,
  SAFE_TRACK_INDICES,
  getGlobalTrackIndex,
  getLegalTokenIndices,
  isSafeProgress,
} from './ludoEngine';

/**
 * Evaluates all legal token moves for a computer player and chooses the strongest tactical move.
 */
export function chooseBestBotMove(state: LudoGameState, botColor: PlayerColor): number {
  const player = state.players[botColor];
  if (!player) {
    throw new Error(`Bot player ${botColor} does not exist.`);
  }

  const legal = getLegalTokenIndices(player.tokens, state.diceValue);
  if (legal.length === 0) {
    throw new Error('No legal moves available for bot.');
  }
  if (legal.length === 1) {
    return legal[0];
  }

  let bestToken = legal[0];
  let bestScore = -Infinity;

  for (const tokenIndex of legal) {
    const fromPos = player.tokens[tokenIndex];
    const toPos = fromPos === -1 ? 0 : fromPos + state.diceValue;
    let score = 0;

    // 1. Finishing a token is top priority (also grants bonus roll)
    if (toPos === 56) {
      score += 120;
    }

    // 2. Capturing an opponent on a non-safe outer square
    if (toPos >= 0 && toPos <= 50) {
      const destTrack = getGlobalTrackIndex(botColor, toPos);
      if (destTrack !== null && !SAFE_TRACK_INDICES.has(destTrack)) {
        for (const otherColor of state.playerOrder) {
          if (otherColor === botColor) continue;
          const opp = state.players[otherColor];
          if (!opp || opp.forfeited) continue;
          const hits = opp.tokens.filter(
            (t) => t >= 0 && t <= 50 && getGlobalTrackIndex(otherColor, t) === destTrack
          ).length;
          if (hits > 0) {
            score += 105 * hits;
          }
        }
      }
    }

    // 3. Releasing a token from yard on a 6
    if (fromPos === -1 && toPos === 0) {
      score += 65;
    }

    // 4. Entering own home lane safely
    if (fromPos <= 50 && toPos >= 51) {
      score += 58;
    }

    // 5. Landing on a safe square
    if (toPos >= 0 && toPos <= 50 && isSafeProgress(botColor, toPos)) {
      score += 36;
    }

    // 6. Leaving a safe square when an opponent is nearby ahead/behind
    if (fromPos >= 0 && fromPos <= 50 && isSafeProgress(botColor, fromPos)) {
      score -= 12;
    }

    // 7. Threat avoidance: check if current position is threatened by an opponent 1..6 steps behind
    if (fromPos >= 0 && fromPos <= 50 && !isSafeProgress(botColor, fromPos)) {
      const fromTrack = getGlobalTrackIndex(botColor, fromPos);
      if (fromTrack !== null && isThreatenedAtTrack(state, botColor, fromTrack)) {
        score += 40;
      }
    }

    // 8. Penalize landing in front of an opponent (1..6 steps behind) on an unsafe square
    if (toPos >= 0 && toPos <= 50 && !isSafeProgress(botColor, toPos)) {
      const destTrack = getGlobalTrackIndex(botColor, toPos);
      if (destTrack !== null && isThreatenedAtTrack(state, botColor, destTrack)) {
        score -= 28;
      }
    }

    // 9. Slight preference for advancing furthest token
    score += toPos * 0.45;

    if (score > bestScore) {
      bestScore = score;
      bestToken = tokenIndex;
    }
  }

  return bestToken;
}

function isThreatenedAtTrack(
  state: LudoGameState,
  selfColor: PlayerColor,
  targetTrack: number
): boolean {
  for (const otherColor of state.playerOrder) {
    if (otherColor === selfColor) continue;
    const opp = state.players[otherColor];
    if (!opp || opp.forfeited) continue;
    for (const oppPos of opp.tokens) {
      if (oppPos < 0 || oppPos > 50) continue;
      const oppTrack = getGlobalTrackIndex(otherColor, oppPos);
      if (oppTrack === null) continue;
      const distance = (targetTrack - oppTrack + 52) % 52;
      if (distance >= 1 && distance <= 6) {
        return true;
      }
    }
  }
  return false;
}
