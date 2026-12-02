import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase/firebase';
import {
  ensureUserProfile,
  subscribeUserProfile,
  type UserProfile,
} from './services/authService';
import {
  createPrivateRoom,
  findActiveRoomForUser,
  joinPrivateRoom,
} from './services/roomService';
import { findActiveGameForUser } from './services/multiplayerGameService';
import { TopNav, type NavSection } from './components/TopNav';
import { HomePage } from './components/HomePage';
import { LocalSetupView, type LocalPlayerSetup } from './components/LocalSetupView';
import { OnlineHubView } from './components/OnlineHubView';
import { PrivateLobbyView } from './components/PrivateLobbyView';
import { ProfileView } from './components/ProfileView';
import { GameArena } from './components/GameArena';
import { RulesModal } from './components/RulesModal';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';

type AppView =
  | { kind: 'home' }
  | { kind: 'local-setup'; mode: 'local' | 'computer' }
  | { kind: 'online-hub' }
  | { kind: 'lobby'; roomId: string }
  | { kind: 'game'; mode: 'online'; gameId: string }
  | { kind: 'game'; mode: 'local' | 'computer'; players: LocalPlayerSetup[] }
  | { kind: 'profile' };

function readInitialQueryParams(): { room?: string; game?: string } {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room')?.trim().toUpperCase();
  const game = params.get('game')?.trim();
  return {
    room: room && /^[A-Z0-9]{6}$/.test(room) ? room : undefined,
    game: game && /^[a-zA-Z0-9_-]+$/.test(game) ? game : undefined,
  };
}

function AppContent() {
  const [view, setView] = useState<AppView>({ kind: 'home' });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<((p: UserProfile) => Promise<void>) | null>(
    null
  );
  const [activeResumeGameId, setActiveResumeGameId] = useState<string | null>(null);
  const [activeResumeRoomId, setActiveResumeRoomId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Sync ?game= / ?room= in URL cleanly
  const syncUrlParams = useCallback((next: { room?: string; game?: string }) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('game');
    if (next.room) url.searchParams.set('room', next.room);
    if (next.game) url.searchParams.set('game', next.game);
    window.history.replaceState({}, '', url.toString());
  }, []);

  // Firebase Auth listener + profile sync + deep link handling
  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    let handledDeepLink = false;

    const authUnsub = onAuthStateChanged(auth, async (user) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }

      if (!user) {
        setProfile(null);
        setActiveResumeGameId(null);
        setActiveResumeRoomId(null);
        setAuthLoading(false);
        return;
      }

      try {
        const ensured = await ensureUserProfile(user);
        setProfile(ensured);
        profileUnsub = subscribeUserProfile(user.uid, (next) => {
          if (next) setProfile(next);
        });

        const currentParams = readInitialQueryParams();
        if (!handledDeepLink && currentParams.game) {
          handledDeepLink = true;
          setView({ kind: 'game', mode: 'online', gameId: currentParams.game });
        } else if (!handledDeepLink && currentParams.room) {
          handledDeepLink = true;
          try {
            const joined = await joinPrivateRoom(ensured, currentParams.room);
            if (joined.gameId) {
              syncUrlParams({ game: joined.gameId });
              setView({ kind: 'game', mode: 'online', gameId: joined.gameId });
            } else {
              syncUrlParams({ room: joined.roomId });
              setView({ kind: 'lobby', roomId: joined.roomId });
            }
          } catch (err) {
            setBannerError(
              err instanceof Error ? err.message : 'Unable to join invited room.'
            );
          }
        } else {
          // Check for active ongoing match or lobby for seamless reconnection
          const [activeGame, activeRoom] = await Promise.all([
            findActiveGameForUser(user.uid),
            findActiveRoomForUser(user.uid),
          ]);
          setActiveResumeGameId(activeGame?.gameId ?? null);
          setActiveResumeRoomId(activeRoom?.roomId ?? null);
        }
      } finally {
        setAuthLoading(false);
      }
    });

    return () => {
      authUnsub();
      if (profileUnsub) profileUnsub();
    };
  }, [syncUrlParams]);

  // If user opens an invite URL ?room=XXXXXX while signed out, prompt auth
  useEffect(() => {
    if (authLoading || profile) return;
    const { room } = readInitialQueryParams();
    if (room) {
      setAuthReason(`Sign in as Guest or Google to join private room ${room}.`);
      setAuthOpen(true);
    }
  }, [authLoading, profile]);

  const requireSignedIn = (
    reason: string,
    action: (p: UserProfile) => Promise<void>
  ) => {
    if (profile) {
      void action(profile);
      return;
    }
    setAuthReason(reason);
    setPendingAction(() => action);
    setAuthOpen(true);
  };

  const handleCreateRoom = async (maxPlayers: 2 | 3 | 4) => {
    return new Promise<void>((resolve, reject) => {
      requireSignedIn('Sign in as Guest or Google to host a private room.', async (p) => {
        try {
          const roomId = await createPrivateRoom(p, maxPlayers);
          syncUrlParams({ room: roomId });
          setView({ kind: 'lobby', roomId });
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      if (!profile) resolve();
    });
  };

  const handleJoinRoom = async (rawCode: string) => {
    return new Promise<void>((resolve, reject) => {
      requireSignedIn(`Sign in as Guest or Google to join room ${rawCode}.`, async (p) => {
        try {
          const res = await joinPrivateRoom(p, rawCode);
          if (res.gameId) {
            syncUrlParams({ game: res.gameId });
            setView({ kind: 'game', mode: 'online', gameId: res.gameId });
          } else {
            syncUrlParams({ room: res.roomId });
            setView({ kind: 'lobby', roomId: res.roomId });
          }
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      if (!profile) resolve();
    });
  };

  const activeNavSection: NavSection =
    view.kind === 'profile'
      ? 'profile'
      : view.kind === 'local-setup' || (view.kind === 'game' && view.mode !== 'online')
      ? 'local'
      : view.kind === 'online-hub' ||
        view.kind === 'lobby' ||
        (view.kind === 'game' && view.mode === 'online')
      ? 'online'
      : 'home';

  const handleTopNav = (section: NavSection) => {
    setBannerError(null);
    if (section === 'home') {
      syncUrlParams({});
      setView({ kind: 'home' });
    } else if (section === 'local') {
      syncUrlParams({});
      setView({ kind: 'local-setup', mode: 'computer' });
    } else if (section === 'online') {
      syncUrlParams({});
      setView({ kind: 'online-hub' });
    } else if (section === 'profile') {
      if (profile) {
        syncUrlParams({});
        setView({ kind: 'profile' });
      } else {
        setAuthReason(undefined);
        setAuthOpen(true);
      }
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <TopNav
        activeSection={activeNavSection}
        onNavigate={handleTopNav}
        onOpenRules={() => setRulesOpen(true)}
        onOpenAuth={() => {
          setAuthReason(undefined);
          setAuthOpen(true);
        }}
        profile={profile}
        authLoading={authLoading}
      />

      {bannerError && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-4">
          <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-4">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-semibold text-rose-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {view.kind === 'home' && (
          <HomePage
            profile={profile}
            activeResumeGameId={activeResumeGameId}
            activeResumeRoomId={activeResumeRoomId}
            onResumeGame={(gameId) => {
              syncUrlParams({ game: gameId });
              setView({ kind: 'game', mode: 'online', gameId });
            }}
            onResumeRoom={(roomId) => {
              syncUrlParams({ room: roomId });
              setView({ kind: 'lobby', roomId });
            }}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onStartLocalMode={(mode) => setView({ kind: 'local-setup', mode })}
            onOpenRules={() => setRulesOpen(true)}
            onOpenProfile={() => setView({ kind: 'profile' })}
            onOpenAuth={() => {
              setAuthReason(undefined);
              setAuthOpen(true);
            }}
          />
        )}

        {view.kind === 'local-setup' && (
          <LocalSetupView
            initialMode={view.mode}
            profile={profile}
            onStartMatch={(mode, players) =>
              setView({ kind: 'game', mode, players })
            }
            onBack={() => setView({ kind: 'home' })}
          />
        )}

        {view.kind === 'online-hub' && (
          <OnlineHubView
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onBack={() => setView({ kind: 'home' })}
          />
        )}

        {view.kind === 'lobby' && profile && (
          <PrivateLobbyView
            roomId={view.roomId}
            profile={profile}
            onMatchStarted={(gameId) => {
              syncUrlParams({ game: gameId });
              setView({ kind: 'game', mode: 'online', gameId });
            }}
            onExitLobby={() => {
              syncUrlParams({});
              setView({ kind: 'home' });
            }}
          />
        )}

        {view.kind === 'game' && view.mode === 'online' && (
          <GameArena
            mode="online"
            onlineGameId={view.gameId}
            profile={profile}
            onExitHome={() => {
              syncUrlParams({});
              setActiveResumeGameId(null);
              setView({ kind: 'home' });
            }}
            onOpenRules={() => setRulesOpen(true)}
          />
        )}

        {view.kind === 'game' && view.mode !== 'online' && (
          <GameArena
            mode={view.mode}
            localConfig={view.players}
            profile={profile}
            onExitHome={() => setView({ kind: 'home' })}
            onOpenRules={() => setRulesOpen(true)}
          />
        )}

        {view.kind === 'profile' && profile && (
          <ProfileView
            profile={profile}
            onBack={() => setView({ kind: 'home' })}
            onLoggedOut={() => setView({ kind: 'home' })}
          />
        )}
      </div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setPendingAction(null);
        }}
        reasonMessage={authReason}
        onSuccess={(loggedProfile) => {
          setProfile(loggedProfile);
          if (pendingAction) {
            const fn = pendingAction;
            setPendingAction(null);
            void fn(loggedProfile).catch((err) => {
              setBannerError(
                err instanceof Error ? err.message : 'Unable to complete action.'
              );
            });
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
