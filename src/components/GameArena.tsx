import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  BookOpen,
  LogOut,
  RotateCcw,
  Send,
  Copy,
  Check,
  WifiOff,
  MessageSquare,
} from 'lucide-react';
import {
  COLOR_LABELS,
  COLOR_PALETTE,
  applyDiceRoll,
  applyTokenMove,
  createInitialGameState,
  getLegalTokenIndices,
  type LudoGameState,
  type PlayerColor,
} from '../engine/ludoEngine';
import { chooseBestBotMove } from '../engine/ludoAI';
import type { LocalPlayerSetup } from './LocalSetupView';
import type { UserProfile } from '../services/authService';
import {
  buildEngineStateFromDocs,
  commitOnlineDiceRoll,
  commitOnlineTokenMove,
  forfeitOnlineMatch,
  recordMatchResultForUser,
  sendGameMessage,
  subscribeGame,
  subscribeGameMessages,
  subscribeGamePlayers,
  updateOnlinePresence,
  type GameDoc,
  type GameMessageDoc,
  type GamePlayerDoc,
} from '../services/multiplayerGameService';
import { LudoBoardCanvas } from './LudoBoardCanvas';
import { DiceWidget } from './DiceWidget';
import { PlayerAvatar } from './PlayerAvatar';
import { WinnerModal } from './WinnerModal';
import { soundFX } from '../utils/sound';

interface GameArenaProps {
  mode: 'online' | 'computer' | 'local';
  onlineGameId?: string;
  localConfig?: LocalPlayerSetup[];
  profile: UserProfile | null;
  onExitHome: () => void;
  onOpenRules: () => void;
}

const QUICK_CHATS = ['Nice move!', 'Good luck!', 'Watch out!', 'Oh no!', 'GG!', 'Hurry up!'];
const EMOJI_REACTIONS = ['👏', '🔥', '😂', '😮', '👑', '🎯'];

interface FloatingReaction {
  id: string;
  senderName: string;
  text: string;
}

export function GameArena({
  mode,
  onlineGameId,
  localConfig,
  profile,
  onExitHome,
  onOpenRules,
}: GameArenaProps) {
  // Local / Computer state
  const [localState, setLocalState] = useState<LudoGameState | null>(() =>
    mode !== 'online' && localConfig ? createInitialGameState(localConfig) : null
  );
  const [localMatchId, setLocalMatchId] = useState(() => `loc_${Date.now()}`);

  // Online Firestore state
  const [onlineGame, setOnlineGame] = useState<GameDoc | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<GamePlayerDoc[]>([]);
  const [messages, setMessages] = useState<GameMessageDoc[]>([]);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const [rolling, setRolling] = useState(false);
  const [soundOn, setSoundOn] = useState(soundFX.isEnabled());
  const [chatInput, setChatInput] = useState('');
  const [chatOpenMobile, setChatOpenMobile] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'leave' | 'restart' | null>(null);
  const [networkOffline, setNetworkOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const recordedMatchRef = useRef<string | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  // Subscribe online game doc
  useEffect(() => {
    if (mode !== 'online' || !onlineGameId) return;
    const unsub = subscribeGame(onlineGameId, setOnlineGame);
    return () => unsub();
  }, [mode, onlineGameId]);

  // Subscribe online players
  const onlineUidsKey = onlineGame?.playerUids.join(',') || '';
  useEffect(() => {
    if (mode !== 'online' || !onlineGameId || !onlineGame || onlineGame.playerUids.length === 0) {
      return;
    }
    const unsub = subscribeGamePlayers(onlineGameId, onlineGame.playerUids, setOnlinePlayers);
    return () => unsub();
  }, [mode, onlineGameId, onlineUidsKey, onlineGame]);

  // Subscribe online chat & floating emoji reactions
  useEffect(() => {
    if (mode !== 'online' || !onlineGameId || !profile) return;
    const unsub = subscribeGameMessages(onlineGameId, profile.uid, (msgs) => {
      setMessages(msgs);
      for (const m of msgs) {
        if (m.id && !seenMessageIdsRef.current.has(m.id)) {
          seenMessageIdsRef.current.add(m.id);
          if (m.kind === 'emoji') {
            const rid = m.id;
            setFloatingReactions((prev) => [
              ...prev.slice(-4),
              { id: rid, senderName: m.senderName, text: m.text },
            ]);
            setTimeout(() => {
              setFloatingReactions((prev) => prev.filter((r) => r.id !== rid));
            }, 2600);
          }
        }
      }
    });
    return () => unsub();
  }, [mode, onlineGameId, profile]);

  // Online presence heartbeat & offline detection
  useEffect(() => {
    const onOnline = () => {
      setNetworkOffline(false);
      if (mode === 'online' && onlineGameId && profile) {
        void updateOnlinePresence(onlineGameId, profile.uid, true);
      }
    };
    const onOffline = () => {
      setNetworkOffline(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let interval: ReturnType<typeof setInterval> | null = null;
    if (mode === 'online' && onlineGameId && profile) {
      void updateOnlinePresence(onlineGameId, profile.uid, true);
      interval = setInterval(() => {
        if (navigator.onLine) {
          void updateOnlinePresence(onlineGameId, profile.uid, true);
        }
      }, 20000);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (interval) clearInterval(interval);
    };
  }, [mode, onlineGameId, profile]);

  // Derive unified game state
  const gameState: LudoGameState | null = useMemo(() => {
    if (mode === 'online') {
      if (!onlineGame || onlinePlayers.length === 0) return null;
      return buildEngineStateFromDocs(onlineGame, onlinePlayers);
    }
    return localState;
  }, [mode, onlineGame, onlinePlayers, localState]);

  const currentPlayer = gameState ? gameState.players[gameState.currentTurnColor] : undefined;
  const selfOnlinePlayer =
    mode === 'online' && profile && gameState
      ? Object.values(gameState.players).find((p) => p?.uid === profile.uid)
      : undefined;

  const isLocalHumanTurn =
    gameState?.status === 'playing' &&
    Boolean(currentPlayer) &&
    (mode === 'online'
      ? currentPlayer?.uid === profile?.uid
      : !currentPlayer?.isBot);

  const legalTokenIndices = useMemo(() => {
    if (!gameState || !currentPlayer || gameState.turnPhase !== 'MOVE' || !isLocalHumanTurn) {
      return [];
    }
    return getLegalTokenIndices(currentPlayer.tokens, gameState.diceValue);
  }, [gameState, currentPlayer, isLocalHumanTurn]);

  // Record finished match to Firestore when user is signed in
  useEffect(() => {
    if (!gameState || gameState.status !== 'finished' || !profile) return;
    const matchId = mode === 'online' && onlineGameId ? onlineGameId : localMatchId;
    if (recordedMatchRef.current === matchId) return;
    recordedMatchRef.current = matchId;

    const winnerColor = (gameState.winnerColor || gameState.rankings[0]) as PlayerColor;
    const winnerPlayer = gameState.players[winnerColor];
    if (!winnerPlayer) return;

    const rankings =
      gameState.rankings.length > 0 ? gameState.rankings : gameState.playerOrder;
    const selfColor =
      mode === 'online'
        ? selfOnlinePlayer?.color
        : gameState.playerOrder[0];
    const playerRank = selfColor ? Math.max(1, rankings.indexOf(selfColor) + 1) : 1;

    const summary = rankings.map((c, idx) => {
      const p = gameState.players[c];
      return `${idx + 1}. ${p?.username ?? c} (${COLOR_LABELS[c]})`;
    });

    void recordMatchResultForUser({
      uid: profile.uid,
      gameId: matchId,
      mode,
      playerCount: gameState.playerOrder.length,
      winnerUid: winnerPlayer.uid,
      winnerName: winnerPlayer.username,
      winnerColor,
      didWin: playerRank === 1,
      playerRank,
      playersSummary: summary,
    }).catch(() => {
      // Do not interrupt Victory Modal if offline
    });
  }, [gameState, mode, onlineGameId, localMatchId, profile, selfOnlinePlayer]);

  // Computer AI automatic turn loop
  useEffect(() => {
    if (mode === 'online' || !localState || localState.status !== 'playing') return;
    const active = localState.players[localState.currentTurnColor];
    if (!active || !active.isBot) return;

    if (localState.turnPhase === 'ROLL') {
      const timer = setTimeout(() => {
        setRolling(true);
        soundFX.playDiceRoll();
        setTimeout(() => {
          const roll = Math.floor(Math.random() * 6) + 1;
          if (roll === 6) soundFX.playSixRolled();
          setRolling(false);
          setLocalState((prev) => (prev ? applyDiceRoll(prev, roll).nextState : prev));
        }, 420);
      }, 650);
      return () => clearTimeout(timer);
    }

    if (localState.turnPhase === 'MOVE') {
      const timer = setTimeout(() => {
        setLocalState((prev) => {
          if (!prev || prev.status !== 'playing' || prev.turnPhase !== 'MOVE') return prev;
          const botColor = prev.currentTurnColor;
          const bot = prev.players[botColor];
          if (!bot || !bot.isBot) return prev;
          const chosenToken = chooseBestBotMove(prev, botColor);
          const outcome = applyTokenMove(prev, chosenToken);
          if (outcome.capturedTokens.length > 0) soundFX.playCapture();
          else if (outcome.reachedHome) soundFX.playHomeFinish();
          return outcome.nextState;
        });
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [mode, localState]);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundFX.setEnabled(next);
  };

  const handleRollDice = async () => {
    if (!gameState || !isLocalHumanTurn || gameState.turnPhase !== 'ROLL' || rolling) return;
    setActionError(null);
    setRolling(true);
    soundFX.playDiceRoll();

    if (mode === 'online' && onlineGameId && profile) {
      try {
        const res = await commitOnlineDiceRoll(onlineGameId, profile.uid);
        if (res.roll === 6 && !res.forfeitedThreeSixes) {
          soundFX.playSixRolled();
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Dice roll failed.');
      } finally {
        setRolling(false);
      }
      return;
    }

    setTimeout(() => {
      const roll = Math.floor(Math.random() * 6) + 1;
      if (roll === 6) soundFX.playSixRolled();
      setRolling(false);
      setLocalState((prev) => (prev ? applyDiceRoll(prev, roll).nextState : prev));
    }, 420);
  };

  const handleSelectToken = async (tokenIndex: number) => {
    if (
      !gameState ||
      !isLocalHumanTurn ||
      gameState.turnPhase !== 'MOVE' ||
      !legalTokenIndices.includes(tokenIndex)
    ) {
      return;
    }

    setActionError(null);

    if (mode === 'online' && onlineGameId && profile) {
      try {
        const res = await commitOnlineTokenMove(onlineGameId, profile.uid, tokenIndex);
        if (res.captured) soundFX.playCapture();
        else if (res.reachedHome) soundFX.playHomeFinish();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Move failed.');
      }
      return;
    }

    setLocalState((prev) => {
      if (!prev) return prev;
      const outcome = applyTokenMove(prev, tokenIndex);
      if (outcome.capturedTokens.length > 0) soundFX.playCapture();
      else if (outcome.reachedHome) soundFX.playHomeFinish();
      return outcome.nextState;
    });
  };

  const handleSendChat = async (
    kind: 'chat' | 'quick' | 'emoji',
    text: string
  ) => {
    if (mode !== 'online' || !onlineGameId || !onlineGame || !selfOnlinePlayer || !profile) {
      return;
    }
    try {
      await sendGameMessage(
        onlineGameId,
        onlineGame.playerUids,
        {
          uid: profile.uid,
          username: selfOnlinePlayer.username,
          color: selfOnlinePlayer.color,
        },
        kind,
        text
      );
      if (kind === 'chat') setChatInput('');
    } catch {
      // Non-blocking chat error
    }
  };

  const handleCopyInvite = async () => {
    if (!onlineGame?.roomId) return;
    const url = `${window.location.origin}/?room=${onlineGame.roomId}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleRestartLocal = () => {
    if (!localConfig) return;
    setConfirmAction(null);
    setLocalMatchId(`loc_${Date.now()}`);
    setLocalState(createInitialGameState(localConfig));
  };

  const handleLeaveConfirmed = async () => {
    setConfirmAction(null);
    if (mode === 'online' && onlineGameId && profile && gameState?.status === 'playing') {
      await forfeitOnlineMatch(onlineGameId, profile.uid).catch(() => {});
    }
    onExitHome();
  };

  if (!gameState) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-10 space-y-3">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Loading match arena...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Compact Game HUD Bar */}
      <div className="rounded-2xl bg-[#0F172E] border border-amber-400/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs sm:text-sm">
          <span className="font-display font-bold text-amber-200">
            {mode === 'online'
              ? `Room ${onlineGame?.roomId || ''}`
              : mode === 'computer'
              ? 'Vs Computer'
              : 'Pass & Play'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-300 truncate max-w-[240px] sm:max-w-md">
            {gameState.lastActionText}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'online' && onlineGame?.roomId && (
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="px-3 py-1.5 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]"
            >
              {copiedInvite ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{copiedInvite ? 'Copied' : 'Invite'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
            className="p-2 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-slate-200 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            aria-label="Open game rules"
            className="p-2 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-slate-200 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          {mode !== 'online' && (
            <button
              type="button"
              onClick={() => setConfirmAction('restart')}
              aria-label="Restart match"
              className="p-2 rounded-xl bg-[#162040] hover:bg-[#1E2B54] border border-slate-700 text-slate-200 cursor-pointer min-w-[38px] min-h-[38px] flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmAction('leave')}
            className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      {networkOffline && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Internet connection lost. Waiting to reconnect automatically...</span>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-2.5 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* Main Arena Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Players Roster + Dice Controls */}
        <div className="lg:col-span-4 space-y-4 order-2 lg:order-1">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
            {gameState.playerOrder.map((color) => {
              const p = gameState.players[color];
              if (!p) return null;
              const pal = COLOR_PALETTE[color];
              const isTurn =
                gameState.status === 'playing' && gameState.currentTurnColor === color;
              const finishedCount = p.tokens.filter((t) => t === 56).length;
              const remainingCount = 4 - finishedCount;

              return (
                <div
                  key={color}
                  className={`rounded-2xl p-3 sm:p-3.5 border transition-all ${
                    isTurn
                      ? 'bg-[#162144] shadow-lg'
                      : 'bg-[#0F172E] border-slate-800 opacity-85'
                  }`}
                  style={
                    isTurn
                      ? {
                          borderColor: '#FBBF24',
                          boxShadow: `0 0 20px ${pal.glow}`,
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        avatarId={p.avatarId}
                        name={p.username}
                        size="md"
                        ringColor={pal.main}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="font-semibold" style={{ color: pal.light }}>
                            {COLOR_LABELS[color]}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-400">
                            {p.forfeited
                              ? 'Left'
                              : p.isBot
                              ? 'Computer'
                              : mode === 'online'
                              ? p.connected
                                ? 'Online'
                                : 'Offline'
                              : 'Human'}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          {p.username}
                          {mode === 'online' && profile?.uid === p.uid ? ' (You)' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-xs font-bold text-slate-200">
                        {remainingCount} left
                      </p>
                      <div className="flex items-center gap-1 justify-end mt-1">
                        {p.tokens.map((pos, idx) => (
                          <span
                            key={idx}
                            className="w-2 h-2 rounded-full"
                            style={{
                              backgroundColor:
                                pos === 56 ? '#FBBF24' : pos >= 0 ? pal.main : '#334155',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <DiceWidget
            value={gameState.diceValue}
            rolling={rolling}
            canRoll={isLocalHumanTurn && gameState.turnPhase === 'ROLL'}
            currentTurnColor={gameState.currentTurnColor}
            currentPlayerName={currentPlayer?.username || ''}
            consecutiveSixes={gameState.consecutiveSixes}
            turnPhase={gameState.turnPhase}
            onRoll={() => void handleRollDice()}
          />

          {/* Online In-Game Social Panel */}
          {mode === 'online' && (
            <div className="rounded-2xl bg-[#0F172E] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
                  <span>Table Chat &amp; Reactions</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setChatOpenMobile((v) => !v)}
                  className="lg:hidden text-xs text-amber-300 font-semibold cursor-pointer"
                >
                  {chatOpenMobile ? 'Hide' : 'Expand'}
                </button>
              </div>

              {/* Emoji Bar */}
              <div className="grid grid-cols-6 gap-1.5">
                {EMOJI_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void handleSendChat('emoji', emoji)}
                    className="py-1.5 rounded-lg bg-[#162040] hover:bg-[#1E2B54] text-base cursor-pointer transition-transform active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className={`${chatOpenMobile ? 'block' : 'hidden lg:block'} space-y-3`}>
                {/* Quick Chat Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CHATS.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => void handleSendChat('quick', phrase)}
                      className="px-2.5 py-1 rounded-lg bg-[#0B1124] hover:bg-[#162040] border border-slate-800 text-xs text-slate-200 cursor-pointer"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>

                {/* Message Feed */}
                <div className="h-32 overflow-y-auto space-y-1.5 pr-1 text-xs">
                  {messages.length === 0 ? (
                    <p className="text-slate-500 py-4 text-center">
                      Send a quick message or emoji reaction!
                    </p>
                  ) : (
                    messages.map((m, idx) => (
                      <div key={m.id || idx} className="leading-relaxed">
                        <span
                          className="font-semibold mr-1.5"
                          style={{ color: COLOR_PALETTE[m.senderColor]?.light ?? '#FBBF24' }}
                        >
                          {m.senderName}:
                        </span>
                        <span className="text-slate-200">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (chatInput.trim()) void handleSendChat('chat', chatInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    maxLength={140}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Type message..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0B1124] border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    aria-label="Send chat message"
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Center/Right Column: 2D Ludo Canvas Board */}
        <div className="lg:col-span-8 relative order-1 lg:order-2 flex items-center justify-center">
          <LudoBoardCanvas
            gameState={gameState}
            legalTokenIndices={legalTokenIndices}
            interactiveColor={isLocalHumanTurn ? gameState.currentTurnColor : null}
            onSelectToken={(idx) => void handleSelectToken(idx)}
          />

          {/* Floating Emoji Reactions */}
          <div className="pointer-events-none absolute top-4 right-4 flex flex-col gap-2 items-end">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                className="animate-float-up px-3 py-1.5 rounded-xl bg-[#0F172E]/95 border border-amber-400/40 shadow-xl flex items-center gap-2"
              >
                <span className="text-lg">{r.text}</span>
                <span className="text-xs font-semibold text-amber-200">{r.senderName}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0F172E] border border-amber-400/30 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">
              {confirmAction === 'restart' ? 'Restart Match?' : 'Leave Match?'}
            </h2>
            <p className="text-sm text-slate-300">
              {confirmAction === 'restart'
                ? 'All tokens will return to their starting yards.'
                : mode === 'online'
                ? 'Leaving an active online match counts as forfeiting your seat.'
                : 'Current match progress will be discarded.'}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmAction === 'restart'
                    ? handleRestartLocal()
                    : void handleLeaveConfirmed()
                }
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                {confirmAction === 'restart' ? 'Restart' : 'Leave Match'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      <WinnerModal
        gameState={gameState}
        playAgainLabel={mode === 'online' ? 'Back to Hub' : 'Play Again'}
        onPlayAgain={() => {
          if (mode === 'online') {
            onExitHome();
          } else {
            handleRestartLocal();
          }
        }}
        onReturnHome={onExitHome}
      />
    </main>
  );
}
