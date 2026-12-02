import { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Share2,
  Play,
  DoorClosed,
  LogOut,
  Users,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { COLOR_LABELS, COLOR_PALETTE, getColorsForPlayerCount } from '../engine/ludoEngine';
import {
  closePrivateRoom,
  leavePrivateRoom,
  startPrivateMatch,
  subscribeRoom,
  subscribeRoomPlayers,
  toggleRoomPlayerReady,
  type RoomDoc,
  type RoomPlayerDoc,
} from '../services/roomService';
import type { UserProfile } from '../services/authService';
import { PlayerAvatar } from './PlayerAvatar';

interface PrivateLobbyViewProps {
  roomId: string;
  profile: UserProfile;
  onMatchStarted: (gameId: string) => void;
  onExitLobby: () => void;
}

export function PrivateLobbyView({
  roomId,
  profile,
  onMatchStarted,
  onExitLobby,
}: PrivateLobbyViewProps) {
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [players, setPlayers] = useState<RoomPlayerDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubRoom = subscribeRoom(roomId, (nextRoom) => {
      setRoom(nextRoom);
      setLoading(false);
      if (nextRoom?.status === 'playing' && nextRoom.gameId) {
        onMatchStarted(nextRoom.gameId);
      }
    });
    return () => unsubRoom();
  }, [roomId, onMatchStarted]);

  const playerUidsKey = room?.playerUids.join(',') || '';
  useEffect(() => {
    if (!room || room.playerUids.length === 0) return;
    const unsubPlayers = subscribeRoomPlayers(roomId, room.playerUids, setPlayers);
    return () => unsubPlayers();
  }, [roomId, playerUidsKey, room]);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${roomId}`
      : `/?room=${roomId}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Join my LUDO FRIENDS match! Room Code: ${roomId}\nTap to join: ${inviteUrl}`
  )}`;

  const handleCopy = async (kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(kind === 'code' ? roomId : inviteUrl);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setError('Clipboard permission unavailable. Share the code manually.');
    }
  };

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-10 space-y-3">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Connecting to private room {roomId}...</p>
        </div>
      </main>
    );
  }

  if (!room || room.status === 'closed' || room.status === 'expired') {
    return (
      <main className="max-w-lg mx-auto px-4 py-12">
        <div className="rounded-2xl bg-[#0F172E] border border-rose-400/30 p-8 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-white">Room Closed</h1>
          <p className="text-sm text-slate-300">
            This private room ({roomId}) is no longer active.
          </p>
          <button
            type="button"
            onClick={onExitLobby}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Return Home
          </button>
        </div>
      </main>
    );
  }

  const isHost = room.hostUid === profile.uid;
  const selfPlayer = players.find((p) => p.uid === profile.uid);
  const expectedColors = getColorsForPlayerCount(room.maxPlayers);
  const canStart = isHost && players.length >= 2;

  const handleStartMatch = async () => {
    setError(null);
    setStarting(true);
    try {
      const gameId = await startPrivateMatch(roomId, profile.uid);
      onMatchStarted(gameId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start match.');
      setStarting(false);
    }
  };

  const handleLeaveConfirmed = async () => {
    setConfirmExit(false);
    try {
      if (isHost) {
        await closePrivateRoom(roomId);
      } else {
        await leavePrivateRoom(roomId, profile.uid);
      }
    } finally {
      onExitLobby();
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-2xl bg-[#0F172E] border border-amber-400/30 p-6 sm:p-8 space-y-6 shadow-2xl">
        {/* Header & Room Code */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <span>Private Waiting Lobby</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-amber-300">
                {players.length}/{room.maxPlayers} Players
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Room{' '}
              <span className="font-mono-tabular text-amber-300 tracking-widest">{roomId}</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('code')}
              className="px-3.5 py-2.5 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
            >
              {copiedType === 'code' ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4 text-amber-300" />
              )}
              <span>{copiedType === 'code' ? 'Code Copied' : 'Copy Code'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy('link')}
              className="px-3.5 py-2.5 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer min-h-[42px]"
            >
              {copiedType === 'link' ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4 text-indigo-300" />
              )}
              <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Link'}</span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 min-h-[42px]"
            >
              <Users className="w-4 h-4" />
              <span>WhatsApp Invite</span>
            </a>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Seats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {expectedColors.map((color, seatIdx) => {
            const occupant = players.find((p) => p.seatIndex === seatIdx || p.color === color);
            const pal = COLOR_PALETTE[color];

            if (!occupant) {
              return (
                <div
                  key={color}
                  className="rounded-xl bg-[#0B1124] border border-dashed border-slate-700/80 p-4 flex items-center gap-3.5 min-h-[78px]"
                >
                  <div
                    className="w-11 h-11 rounded-full border-2 border-dashed flex items-center justify-center shrink-0"
                    style={{ borderColor: `${pal.main}60` }}
                  >
                    <Clock className="w-4 h-4 text-slate-500" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold" style={{ color: pal.light }}>
                      {COLOR_LABELS[color]} Seat
                    </p>
                    <p className="text-sm text-slate-500">Available — waiting for friend</p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={color}
                className="rounded-xl bg-[#131D3B] border p-4 flex items-center justify-between gap-3 min-h-[78px]"
                style={{ borderColor: `${pal.main}65` }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    avatarId={occupant.avatarId}
                    name={occupant.username}
                    size="md"
                    ringColor={pal.main}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-semibold" style={{ color: pal.light }}>
                        {COLOR_LABELS[color]}
                      </span>
                      {occupant.isHost && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 font-semibold">Host</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-white truncate">
                      {occupant.username}
                      {occupant.uid === profile.uid ? ' (You)' : ''}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                    occupant.isReady ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{occupant.isReady ? 'Ready' : 'Waiting'}</span>
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer Controls */}
        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="px-4 py-3 rounded-xl bg-[#162040] hover:bg-rose-500/20 border border-slate-700 hover:border-rose-400/40 text-slate-200 hover:text-rose-200 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
          >
            {isHost ? <DoorClosed className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
            <span>{isHost ? 'Close Room' : 'Leave Room'}</span>
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart || starting}
              onClick={handleStartMatch}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[46px]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {starting
                  ? 'Starting Match...'
                  : players.length < 2
                  ? 'Need 2+ Players to Start'
                  : 'Start Match'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                selfPlayer &&
                void toggleRoomPlayerReady(roomId, profile.uid, !selfPlayer.isReady)
              }
              className={`px-6 py-3 rounded-xl font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer min-h-[46px] ${
                selfPlayer?.isReady
                  ? 'bg-emerald-600/25 border border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{selfPlayer?.isReady ? 'Ready (Tap to Unready)' : 'Mark Ready'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmExit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0F172E] border border-amber-400/30 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">
              {isHost ? 'Close Private Room?' : 'Leave Room?'}
            </h2>
            <p className="text-sm text-slate-300">
              {isHost
                ? 'Closing the room will end the lobby for all joined friends.'
                : 'You will free up your seat in this waiting room.'}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveConfirmed()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                {isHost ? 'Close Room' : 'Leave'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
