import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home } from 'lucide-react';
import {
  COLOR_LABELS,
  COLOR_PALETTE,
  type LudoGameState,
  type PlayerColor,
} from '../engine/ludoEngine';
import { PlayerAvatar } from './PlayerAvatar';
import { soundFX } from '../utils/sound';

interface WinnerModalProps {
  gameState: LudoGameState;
  onPlayAgain: () => void;
  onReturnHome: () => void;
  playAgainLabel?: string;
}

const RANK_LABELS = ['1st Place', '2nd Place', '3rd Place', '4th Place'];

export function WinnerModal({
  gameState,
  onPlayAgain,
  onReturnHome,
  playAgainLabel = 'Play Again',
}: WinnerModalProps) {
  const winnerColor = (gameState.winnerColor || gameState.rankings[0]) as PlayerColor | undefined;
  const winner = winnerColor ? gameState.players[winnerColor] : undefined;

  useEffect(() => {
    if (gameState.status !== 'finished') return;
    soundFX.playVictory();
    try {
      void confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.55 },
        colors: ['#F59E0B', '#E11D48', '#10B981', '#3B82F6', '#FDE047'],
      });
    } catch {
      // Ignore confetti errors in headless browsers
    }
  }, [gameState.status]);

  if (gameState.status !== 'finished' || !winner || !winnerColor) {
    return null;
  }

  const rankings =
    gameState.rankings.length > 0 ? gameState.rankings : gameState.playerOrder;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-heading"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0F172E] border border-amber-400/40 shadow-2xl overflow-hidden">
        <div className="px-6 pt-7 pb-5 text-center bg-gradient-to-b from-amber-500/15 to-transparent border-b border-slate-800/80">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-amber-500/20">
            <Trophy className="w-7 h-7 text-amber-300" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-amber-300 mb-1">
            Match Victory
          </p>
          <h2 id="winner-heading" className="font-display text-2xl font-bold text-white mb-4">
            {winner.username} Wins
          </h2>

          <div className="inline-flex flex-col items-center gap-2">
            <PlayerAvatar
              avatarId={winner.avatarId}
              name={winner.username}
              size="xl"
              ringColor={COLOR_PALETTE[winnerColor].main}
            />
            <span
              className="text-xs font-semibold"
              style={{ color: COLOR_PALETTE[winnerColor].light }}
            >
              {COLOR_LABELS[winnerColor]} Team
            </span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-3">Final Standings</h3>
            <div className="space-y-2">
              {rankings.map((color, idx) => {
                const p = gameState.players[color];
                if (!p) return null;
                const finished = p.tokens.filter((t) => t === 56).length;
                return (
                  <div
                    key={color}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      idx === 0
                        ? 'bg-amber-500/10 border-amber-400/35'
                        : 'bg-[#131C38] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold text-amber-300 w-16 shrink-0">
                        {RANK_LABELS[idx] ?? `${idx + 1}th`}
                      </span>
                      <PlayerAvatar avatarId={p.avatarId} name={p.username} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{p.username}</p>
                        <p
                          className="text-xs"
                          style={{ color: COLOR_PALETTE[color].light }}
                        >
                          {COLOR_LABELS[color]}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-300 shrink-0">
                      {finished}/4 Home
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onPlayAgain}
              className="py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{playAgainLabel}</span>
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="py-3 px-4 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-slate-100 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Home className="w-4 h-4" />
              <span>Return Home</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
