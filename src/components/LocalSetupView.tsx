import { useState } from 'react';
import { ArrowLeft, Play, Cpu, Users } from 'lucide-react';
import {
  COLOR_LABELS,
  COLOR_PALETTE,
  getColorsForPlayerCount,
  type AvatarId,
  type PlayerColor,
} from '../engine/ludoEngine';
import type { UserProfile } from '../services/authService';

export interface LocalPlayerSetup {
  uid: string;
  username: string;
  avatarId: AvatarId;
  color: PlayerColor;
  isBot: boolean;
}

interface LocalSetupViewProps {
  initialMode: 'local' | 'computer';
  profile: UserProfile | null;
  onStartMatch: (mode: 'local' | 'computer', players: LocalPlayerSetup[]) => void;
  onBack: () => void;
}

const DEFAULT_BOT_NAMES = ['Atlas Bot', 'Nova Bot', 'Orion Bot'];
const DEFAULT_AVATARS: AvatarId[] = ['lion', 'phoenix', 'falcon', 'wolf'];

export function LocalSetupView({
  initialMode,
  profile,
  onStartMatch,
  onBack,
}: LocalSetupViewProps) {
  const [mode, setMode] = useState<'local' | 'computer'>(initialMode);
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(initialMode === 'computer' ? 2 : 4);
  const [names, setNames] = useState<string[]>([
    profile?.username || 'Player 1',
    initialMode === 'computer' ? 'Atlas Bot' : 'Player 2',
    initialMode === 'computer' ? 'Nova Bot' : 'Player 3',
    initialMode === 'computer' ? 'Orion Bot' : 'Player 4',
  ]);

  const colors = getColorsForPlayerCount(playerCount);

  const handleModeSwitch = (nextMode: 'local' | 'computer') => {
    setMode(nextMode);
    setNames((prev) => [
      prev[0] || profile?.username || 'Player 1',
      nextMode === 'computer' ? DEFAULT_BOT_NAMES[0] : 'Player 2',
      nextMode === 'computer' ? DEFAULT_BOT_NAMES[1] : 'Player 3',
      nextMode === 'computer' ? DEFAULT_BOT_NAMES[2] : 'Player 4',
    ]);
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const players: LocalPlayerSetup[] = colors.map((color, idx) => {
      const isBot = mode === 'computer' && idx > 0;
      const fallback = isBot ? DEFAULT_BOT_NAMES[idx - 1] : `Player ${idx + 1}`;
      const cleanName = (names[idx] || fallback).trim().slice(0, 24) || fallback;
      return {
        uid: idx === 0 && profile ? profile.uid : `local_${idx + 1}`,
        username: cleanName,
        avatarId: idx === 0 && profile ? profile.avatarId : DEFAULT_AVATARS[idx],
        color,
        isBot,
      };
    });
    onStartMatch(mode, players);
  };

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-amber-300 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <form
        onSubmit={handleStart}
        className="rounded-2xl bg-[#0F172E] border border-amber-400/25 p-6 sm:p-8 space-y-6 shadow-2xl"
      >
        <div>
          <h1 className="font-display text-2xl font-bold text-amber-200">Match Setup</h1>
          <p className="text-sm text-slate-300 mt-1">
            Choose player count and customize your table before starting.
          </p>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleModeSwitch('computer')}
            className={`py-3 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors min-h-[46px] ${
              mode === 'computer'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#162040] text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>Vs Computer</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('local')}
            className={`py-3 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors min-h-[46px] ${
              mode === 'local'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#162040] text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Pass &amp; Play</span>
          </button>
        </div>

        {/* Player Count */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-400 block">Number of Players</label>
          <div className="grid grid-cols-3 gap-3">
            {([2, 3, 4] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setPlayerCount(cnt)}
                className={`py-2.5 rounded-xl border text-sm font-semibold cursor-pointer transition-colors min-h-[44px] ${
                  playerCount === cnt
                    ? 'bg-indigo-600 border-indigo-400 text-white'
                    : 'bg-[#0B1124] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {cnt} Players
              </button>
            ))}
          </div>
        </div>

        {/* Seat Inputs */}
        <div className="space-y-3">
          <label className="text-xs font-semibold text-slate-400 block">Players</label>
          {colors.map((color, idx) => {
            const isBot = mode === 'computer' && idx > 0;
            const pal = COLOR_PALETTE[color];
            return (
              <div
                key={color}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0B1124] border border-slate-800"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: pal.main }}
                />
                <span
                  className="text-xs font-semibold w-14 shrink-0"
                  style={{ color: pal.light }}
                >
                  {COLOR_LABELS[color]}
                </span>
                <input
                  type="text"
                  value={names[idx]}
                  maxLength={24}
                  onChange={(e) => {
                    const copy = [...names];
                    copy[idx] = e.target.value;
                    setNames(copy);
                  }}
                  className="flex-1 min-w-0 bg-transparent text-sm text-white focus:outline-none border-b border-transparent focus:border-amber-400 py-1"
                />
                <span className="text-xs text-slate-400 shrink-0">
                  {isBot ? 'Computer' : 'Human'}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          className="w-full py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[48px]"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Start Match</span>
        </button>
      </form>
    </main>
  );
}
