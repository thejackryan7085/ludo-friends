import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Save,
  ShieldCheck,
  LogOut,
  Check,
  Trophy,
  AlertCircle,
} from 'lucide-react';
import type { AvatarId } from '../engine/ludoEngine';
import { COLOR_LABELS, COLOR_PALETTE } from '../engine/ludoEngine';
import {
  linkGuestToGoogle,
  logoutUser,
  subscribeMatchHistory,
  updatePlayerProfile,
  type MatchHistoryRecord,
  type UserProfile,
} from '../services/authService';
import { AVATAR_OPTIONS } from '../utils/avatars';
import { PlayerAvatar } from './PlayerAvatar';

interface ProfileViewProps {
  profile: UserProfile;
  onBack: () => void;
  onLoggedOut: () => void;
}

export function ProfileView({ profile, onBack, onLoggedOut }: ProfileViewProps) {
  const [username, setUsername] = useState(profile.username);
  const [avatarId, setAvatarId] = useState<AvatarId>(profile.avatarId);
  const [history, setHistory] = useState<MatchHistoryRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUsername(profile.username);
    setAvatarId(profile.avatarId);
  }, [profile.username, profile.avatarId]);

  useEffect(() => {
    const unsub = subscribeMatchHistory(profile.uid, setHistory);
    return () => unsub();
  }, [profile.uid]);

  const winPct =
    profile.gamesPlayed > 0
      ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100)
      : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updatePlayerProfile(profile.uid, { username, avatarId });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkGoogle = async () => {
    setError(null);
    setLinking(true);
    try {
      await linkGuestToGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not link Google account. If that Google account already exists, sign into it directly.'
      );
    } finally {
      setLinking(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    onLoggedOut();
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-amber-300 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111830] hover:bg-rose-500/15 border border-slate-700 hover:border-rose-400/40 text-xs font-semibold text-slate-200 hover:text-rose-200 cursor-pointer min-h-[40px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>

      {/* Overview & Stats */}
      <section className="rounded-2xl bg-[#0F172E] border border-amber-400/25 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <PlayerAvatar avatarId={profile.avatarId} name={profile.username} size="xl" />
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono-tabular text-amber-300">{profile.playerCode}</span>
                <span aria-hidden="true">·</span>
                <span>{profile.isGuest ? 'Guest Session' : 'Google Account Linked'}</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-white mt-0.5">
                {profile.username}
              </h1>
            </div>
          </div>

          {profile.isGuest && (
            <button
              type="button"
              disabled={linking}
              onClick={() => void handleLinkGoogle()}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>{linking ? 'Linking Google...' : 'Link Google & Keep Stats'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-800">
          <div className="p-3.5 rounded-xl bg-[#0B1124] border border-slate-800">
            <p className="text-xs text-slate-400">Games Played</p>
            <p className="font-mono-tabular text-2xl font-bold text-white mt-1">
              {profile.gamesPlayed}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1124] border border-slate-800">
            <p className="text-xs text-slate-400">Games Won</p>
            <p className="font-mono-tabular text-2xl font-bold text-emerald-400 mt-1">
              {profile.gamesWon}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1124] border border-slate-800">
            <p className="text-xs text-slate-400">Games Lost</p>
            <p className="font-mono-tabular text-2xl font-bold text-rose-400 mt-1">
              {profile.gamesLost}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1124] border border-slate-800">
            <p className="text-xs text-slate-400">Win Percentage</p>
            <p className="font-mono-tabular text-2xl font-bold text-amber-300 mt-1">{winPct}%</p>
          </div>
        </div>
      </section>

      {/* Edit Username & Avatar */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 sm:p-8 space-y-6"
      >
        <h2 className="text-lg font-semibold text-white">Customize Player Identity</h2>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-sm text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="profile-username" className="text-xs font-semibold text-slate-400 block">
            Display Username (2–24 characters)
          </label>
          <input
            id="profile-username"
            type="text"
            minLength={2}
            maxLength={24}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full max-w-sm px-4 py-2.5 rounded-xl bg-[#0B1124] border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white"
          />
        </div>

        <div className="space-y-3">
          <span className="text-xs font-semibold text-slate-400 block">Choose Avatar Crest</span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {AVATAR_OPTIONS.map((opt) => {
              const selected = avatarId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarId(opt.id)}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                      : 'bg-[#0B1124] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <PlayerAvatar avatarId={opt.id} name={opt.label} size="md" />
                  <span className="text-xs font-medium truncate w-full text-center">
                    {opt.label.split(' ')[1] || opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 min-h-[44px]"
        >
          {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Saving...' : savedNotice ? 'Profile Saved' : 'Save Changes'}</span>
        </button>
      </form>

      {/* Match History */}
      <section className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Recent Match History</h2>
          <span className="font-mono-tabular text-xs text-slate-400">
            {history.length} Matches
          </span>
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
            No completed matches yet. Play a match to record your history!
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((m) => {
              const pal = COLOR_PALETTE[m.winnerColor] ?? COLOR_PALETTE.red;
              const dateStr = m.createdAt?.toDate
                ? m.createdAt.toDate().toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Just now';

              return (
                <div
                  key={m.matchId}
                  className="p-4 rounded-xl bg-[#0B1124] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          m.didWin ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.didWin ? 'Victory' : `Rank #${m.playerRank}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize text-slate-300">{m.mode} Match</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-slate-400">
                        {m.playerCount} Players
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-400">{dateStr}</span>
                    </div>
                    <p className="text-xs text-slate-400">{m.playersSummary.join('  ·  ')}</p>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
                    <Trophy className="w-4 h-4 text-amber-300" />
                    <span className="text-slate-200">{m.winnerName}</span>
                    <span style={{ color: pal.light }}>({COLOR_LABELS[m.winnerColor]})</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
