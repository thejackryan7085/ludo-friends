import { useState } from 'react';
import { X, ShieldCheck, UserCheck, AlertCircle } from 'lucide-react';
import { signInAsGuest, signInWithGoogle, type UserProfile } from '../services/authService';
import { BRAND_CREST_SRC } from '../utils/avatars';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (profile: UserProfile) => void;
  reasonMessage?: string;
}

export function AuthModal({ open, onClose, onSuccess, reasonMessage }: AuthModalProps) {
  const [loadingMode, setLoadingMode] = useState<'guest' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [anonSetupHint, setAnonSetupHint] = useState(false);

  if (!open) return null;

  const handleGuest = async () => {
    setError(null);
    setAnonSetupHint(false);
    setLoadingMode('guest');
    try {
      const profile = await signInAsGuest();
      onSuccess(profile);
      onClose();
    } catch (err) {
      const custom = err as Error & { code?: string };
      if (custom.code === 'ANON_DISABLED') {
        setAnonSetupHint(true);
      }
      setError(custom.message || 'Could not start guest session.');
    } finally {
      setLoadingMode(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setAnonSetupHint(false);
    setLoadingMode('google');
    try {
      const profile = await signInWithGoogle();
      onSuccess(profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoadingMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0F172E] border border-amber-400/30 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src={BRAND_CREST_SRC}
              alt="LUDO FRIENDS"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover border border-amber-400/40"
            />
            <h2 id="auth-modal-title" className="font-display text-lg font-bold text-amber-200">
              Player Sign In
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed">
            {reasonMessage ||
              'Play instantly as a Guest or sign in with Google to save your match history, stats, and join online private rooms.'}
          </p>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-sm text-rose-200 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {anonSetupHint && (
                <p className="text-xs text-slate-300 leading-relaxed pl-6">
                  In Firebase Console → Authentication → Sign-in method, enable the{' '}
                  <strong className="text-amber-200">Anonymous</strong> provider, or use{' '}
                  <strong className="text-white">Continue with Google</strong> below right now.
                </p>
              )}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={loadingMode !== null}
              onClick={handleGoogle}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 min-h-[46px]"
            >
              <ShieldCheck className="w-5 h-5 text-indigo-600" />
              <span>
                {loadingMode === 'google' ? 'Connecting Google...' : 'Continue with Google'}
              </span>
            </button>

            <button
              type="button"
              disabled={loadingMode !== null}
              onClick={handleGuest}
              className="w-full py-3 px-4 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-amber-400/35 text-amber-100 font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 min-h-[46px]"
            >
              <UserCheck className="w-5 h-5 text-amber-400" />
              <span>{loadingMode === 'guest' ? 'Creating Guest ID...' : 'Play as Guest'}</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 text-center">
            Guest accounts can be linked to Google anytime from your Profile without losing stats.
          </p>
        </div>
      </div>
    </div>
  );
}
