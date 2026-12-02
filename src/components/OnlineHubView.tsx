import { useState } from 'react';
import { ArrowLeft, PlusCircle, DoorOpen } from 'lucide-react';

interface OnlineHubViewProps {
  onCreateRoom: (maxPlayers: 2 | 3 | 4) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onBack: () => void;
}

export function OnlineHubView({ onCreateRoom, onJoinRoom, onBack }: OnlineHubViewProps) {
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(4);
  const [roomCode, setRoomCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setError(null);
    setBusy('create');
    try {
      await onCreateRoom(maxPlayers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('join');
    try {
      await onJoinRoom(roomCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-amber-300 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-amber-200">
          Online Private Rooms
        </h1>
        <p className="text-sm text-slate-300 mt-1">
          Create a private match code for friends or enter a 6-character invitation code.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#0F172E] border border-amber-400/25 p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Create Private Room</h2>
            <p className="text-sm text-slate-300">
              Generate a unique 6-character code and share the link via WhatsApp or clipboard.
            </p>
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-400 block">Room Size</span>
              <div className="grid grid-cols-3 gap-2">
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setMaxPlayers(cnt)}
                    className={`py-2.5 rounded-xl border text-xs font-semibold cursor-pointer min-h-[42px] ${
                      maxPlayers === cnt
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-[#0B1124] border-slate-800 text-slate-300'
                    }`}
                  >
                    {cnt} Players
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleCreate}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[46px]"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{busy === 'create' ? 'Creating Room...' : 'Create Room'}</span>
          </button>
        </div>

        <form
          onSubmit={handleJoin}
          className="rounded-2xl bg-[#0F172E] border border-slate-800 p-6 space-y-5 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Join With Room Code</h2>
            <p className="text-sm text-slate-300">
              Enter the 6-character room code shared by your friend.
            </p>
            <div className="space-y-2">
              <label htmlFor="join-room-input" className="text-xs font-semibold text-slate-400 block">
                6-Character Room Code
              </label>
              <input
                id="join-room-input"
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="e.g. K7M9P2"
                maxLength={6}
                className="w-full px-4 py-3 rounded-xl bg-[#0B1124] border border-slate-700 focus:border-amber-400 focus:outline-none font-mono-tabular text-lg tracking-widest uppercase text-white placeholder:text-slate-600 placeholder:normal-case placeholder:tracking-normal placeholder:text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy !== null || roomCode.trim().length !== 6}
            className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 min-h-[46px]"
          >
            <DoorOpen className="w-4 h-4" />
            <span>{busy === 'join' ? 'Joining Room...' : 'Join Room'}</span>
          </button>
        </form>
      </div>
    </main>
  );
}
