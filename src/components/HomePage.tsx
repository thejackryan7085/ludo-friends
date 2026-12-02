import { useState } from 'react';
import {
  Users,
  Cpu,
  PlusCircle,
  DoorOpen,
  BookOpen,
  Trophy,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { HERO_SHOWCASE_SRC } from '../utils/avatars';
import type { UserProfile } from '../services/authService';
import { PlayerAvatar } from './PlayerAvatar';

interface HomePageProps {
  profile: UserProfile | null;
  activeResumeGameId: string | null;
  activeResumeRoomId: string | null;
  onResumeGame: (gameId: string) => void;
  onResumeRoom: (roomId: string) => void;
  onCreateRoom: (maxPlayers: 2 | 3 | 4) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onStartLocalMode: (mode: 'local' | 'computer') => void;
  onOpenRules: () => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
}

export function HomePage({
  profile,
  activeResumeGameId,
  activeResumeRoomId,
  onResumeGame,
  onResumeRoom,
  onCreateRoom,
  onJoinRoom,
  onStartLocalMode,
  onOpenRules,
  onOpenProfile,
  onOpenAuth,
}: HomePageProps) {
  const [joinCode, setJoinCode] = useState('');
  const [roomCapacity, setRoomCapacity] = useState<2 | 3 | 4>(4);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const winRate =
    profile && profile.gamesPlayed > 0
      ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100)
      : 0;

  const handleCreate = async () => {
    setActionError(null);
    setBusyAction('create');
    try {
      await onCreateRoom(roomCapacity);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setActionError(null);
    setBusyAction('join');
    try {
      await onJoinRoom(joinCode);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
      {/* Reconnect Banner if user refreshed mid-game or mid-lobby */}
      {(activeResumeGameId || activeResumeRoomId) && (
        <div className="rounded-2xl bg-indigo-950/70 border border-amber-400/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-amber-200">
              {activeResumeGameId
                ? 'Active Online Match Found'
                : `Active Lobby Found (${activeResumeRoomId})`}
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              Reconnect instantly where you left off.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              activeResumeGameId
                ? onResumeGame(activeResumeGameId)
                : activeResumeRoomId && onResumeRoom(activeResumeRoomId)
            }
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{activeResumeGameId ? 'Reconnect to Match' : 'Rejoin Lobby'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-amber-300/90 font-medium">
              <span>Classic 2D Strategy</span>
              <span aria-hidden="true">·</span>
              <span>Real-Time Multiplayer</span>
              <span aria-hidden="true">·</span>
              <span>Private Rooms</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-tight text-balance">
              Roll the Golden Dice with Friends Anywhere
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Challenge friends in private real-time rooms, test your tactics against smart
              computer opponents, or pass-and-play together on one screen.
            </p>
          </div>

          {/* Primary Play Launchpad */}
          <div className="rounded-2xl bg-[#0F172E] border border-amber-400/25 p-5 space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Online Private Room</h2>
                <p className="text-xs text-slate-400">
                  Invite 2 to 4 players via 6-character code or WhatsApp
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#090F22] border border-slate-800 shrink-0">
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setRoomCapacity(cnt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      roomCapacity === cnt
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cnt}P
                  </button>
                ))}
              </div>
            </div>

            {actionError && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl px-3 py-2">
                {actionError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCreate}
                className="py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[46px]"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{busyAction === 'create' ? 'Creating Room...' : 'Create Private Room'}</span>
              </button>

              <form onSubmit={handleJoin} className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                  placeholder="Room Code"
                  maxLength={6}
                  aria-label="Enter 6-character room code"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-[#090F22] border border-slate-700 focus:border-amber-400 focus:outline-none text-sm font-mono-tabular uppercase tracking-widest text-white placeholder:text-slate-500 placeholder:normal-case placeholder:tracking-normal"
                />
                <button
                  type="submit"
                  disabled={busyAction !== null || joinCode.trim().length < 6}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[46px]"
                >
                  <DoorOpen className="w-4 h-4" />
                  <span>{busyAction === 'join' ? 'Joining' : 'Join'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Hero Visual Showcase */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-amber-400/25 bg-[#0F172E] min-h-[240px]">
          <img
            src={HERO_SHOWCASE_SRC}
            alt="Luxury midnight navy and gold LUDO FRIENDS board"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B18]/90 via-[#070B18]/25 to-transparent flex items-end p-6">
            <div className="flex items-center justify-between w-full gap-4">
              <div>
                <p className="text-xs font-medium text-amber-300">Zero-Trust Fair Play</p>
                <p className="text-sm sm:text-base font-semibold text-white">
                  Server-verified dice &amp; real-time Firestore sync
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenRules}
                className="px-4 py-2 rounded-xl bg-[#111830]/90 hover:bg-[#1A2547] border border-amber-400/35 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>How to Play</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Player Stats Strip (when logged in) OR Guest/Sign-In Prompt */}
      <section className="rounded-2xl bg-[#0F172E] border border-slate-800 p-5 sm:p-6">
        {profile ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <PlayerAvatar avatarId={profile.avatarId} name={profile.username} size="lg" />
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono-tabular text-amber-300">{profile.playerCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{profile.isGuest ? 'Guest Account' : 'Google Verified'}</span>
                </div>
                <h2 className="text-lg font-bold text-white">{profile.username}</h2>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8">
              <div>
                <p className="text-xs text-slate-400">Games Played</p>
                <p className="font-mono-tabular text-xl font-bold text-white">
                  {profile.gamesPlayed}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Games Won</p>
                <p className="font-mono-tabular text-xl font-bold text-emerald-400">
                  {profile.gamesWon}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Games Lost</p>
                <p className="font-mono-tabular text-xl font-bold text-rose-400">
                  {profile.gamesLost}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Win Rate</p>
                <p className="font-mono-tabular text-xl font-bold text-amber-300">{winRate}%</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenProfile}
              className="px-4 py-2.5 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-amber-400/30 text-amber-200 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Trophy className="w-4 h-4" />
              <span>View Profile</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-white">
                Save Your Wins &amp; Unlock Private Rooms
              </h2>
              <p className="text-sm text-slate-300">
                Sign in as a Guest in one click or connect Google to keep your permanent match
                history.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <UserCheck className="w-4 h-4" />
              <span>Login / Guest Play</span>
            </button>
          </div>
        )}
      </section>

      {/* Secondary Game Modes Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
              <Cpu className="w-5 h-5 text-emerald-300" />
            </div>
            <h3 className="text-lg font-semibold text-white">Play With Computer</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Practice against 1, 2, or 3 tactical AI opponents that prioritize captures, safe
              stars, and home finishes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartLocalMode('computer')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
          >
            <span>Vs Computer</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
              <Users className="w-5 h-5 text-amber-300" />
            </div>
            <h3 className="text-lg font-semibold text-white">Play With Friends (Local)</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Classic 2, 3, or 4-player Pass &amp; Play on the same phone or laptop with custom
              player names.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartLocalMode('local')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
          >
            <span>Pass &amp; Play</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-indigo-300" />
            </div>
            <h3 className="text-lg font-semibold text-white">Classic Ludo Rules</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Review safe zones, bonus rolls on sixes and captures, three-sixes forfeit, and exact
              home entry rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRules}
            className="w-full py-2.5 px-4 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
          >
            <span>Read Rules</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </main>
  );
}
