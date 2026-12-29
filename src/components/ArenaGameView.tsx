import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Clock,
  Flame,
  Heart,
  Laugh,
  Shield,
  Snowflake,
  Sparkles,
  Square,
  ThumbsUp,
  Zap,
} from 'lucide-react';
import type { AnswerValue, ChatMessage, PowerUpId, ReactionBurst, RoomSnapshot, SabotageEvent } from '../types';
import { MathText } from './MathText';
import { BlueberryAvatar, PixelCrown } from './PixelAssets';
import { GAME_MODE_MAP, SABOTAGE_ITEMS, SABOTAGE_MAP } from './GameModesCatalog';
import { BlueberryMountainSvg } from './BlueberryMountainSvg';
import { QuickRaceTrack } from './QuickRaceTrack';
import { SurvivalArenaStage } from './SurvivalArenaStage';
import { RoomChatPanel } from './RoomChatPanel';
import { audioEngine } from '../services/audio';

export interface ArenaAnswerFeedback {
  questionId: string;
  isCorrect: boolean;
  stepDelta: number;
  pointsAwarded: number;
  shieldSaved: boolean;
  lifeLost?: boolean;
  timedOut?: boolean;
  grantedItem?: PowerUpId;
  raceJump?: number;
  nitroActive?: boolean;
  explanation?: string;
}

export interface InkBlob {
  id: string;
  topPct: number;
  leftPct: number;
  size: number;
  clicksLeft: number;
}

interface ArenaGameViewProps {
  snapshot: RoomSnapshot;
  currentPlayerId: string;
  lastFeedback: ArenaAnswerFeedback | null;
  reactions: ReactionBurst[];
  chatMessages: ChatMessage[];
  inkBlobs: InkBlob[];
  onWipeInkBlob: (blobId: string) => void;
  sabotageBanner: SabotageEvent | null;
  frozenNotice: string | null;
  powerUpNotice: string | null;
  onSubmitAnswer: (questionId: string, answer: AnswerValue, elapsedMs: number, timedOut?: boolean) => void;
  onUsePowerUp: (powerUpId: PowerUpId, questionId: string, targetId?: string) => void;
  onSendReaction: (kind: ReactionBurst['kind']) => void;
  onSendChat: (text: string) => void;
  onHostEndGame: () => void;
  onClearFeedback: () => void;
}

const SPECTATOR_REACTIONS: Array<{ kind: ReactionBurst['kind']; icon: React.ReactNode; label: string }> = [
  { kind: 'heart', icon: <Heart className="w-4 h-4 fill-current text-[#E55B6A]" />, label: 'Thả tim' },
  { kind: 'fire', icon: <Flame className="w-4 h-4 fill-current text-[#E06D3B]" />, label: 'Cháy!' },
  { kind: 'clap', icon: <ThumbsUp className="w-4 h-4 text-[#4A6FA5]" />, label: 'Đỉnh' },
  { kind: 'laugh', icon: <Laugh className="w-4 h-4 text-[#D99B00]" />, label: 'Haha' },
  { kind: 'berry', icon: <Sparkles className="w-4 h-4 text-[#6B8EBF]" />, label: 'Việt quất' },
  { kind: 'wow', icon: <PixelCrown size={16} />, label: 'Vô địch' },
];

export const ArenaGameView: React.FC<ArenaGameViewProps> = ({
  snapshot,
  currentPlayerId,
  lastFeedback,
  reactions,
  chatMessages,
  inkBlobs,
  onWipeInkBlob,
  sabotageBanner,
  frozenNotice,
  powerUpNotice,
  onSubmitAnswer,
  onUsePowerUp,
  onSendReaction,
  onSendChat,
  onHostEndGame,
  onClearFeedback,
}) => {
  const mode = snapshot.settings.mode;
  const modeMeta = GAME_MODE_MAP[mode];
  const isHost = snapshot.hostId === currentPlayerId;
  const me = snapshot.players.find((p) => p.id === currentPlayerId);
  const opponents = useMemo(
    () => snapshot.players.filter((p) => p.id !== currentPlayerId && !p.eliminated),
    [snapshot.players, currentPlayerId]
  );

  const [qCursor, setQCursor] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [shortInput, setShortInput] = useState('');
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const [tfMap, setTfMap] = useState<Record<string, boolean>>({});
  const [awaitingNext, setAwaitingNext] = useState(false);
  const [targetId, setTargetId] = useState<string>('');
  const [floatingScore, setFloatingScore] = useState<{ id: number; text: string; ok: boolean } | null>(null);
  const [shuffleOrder, setShuffleOrder] = useState<number[]>([0, 1, 2, 3]);

  const qShownAtRef = useRef<number>(Date.now());
  const playQuestions = snapshot.questions;
  const currentQuestion = playQuestions[qCursor % Math.max(1, playQuestions.length)];
  const totalSteps = snapshot.settings.mountainSteps;

  const isFrozen = Boolean(me && me.frozenUntil > nowMs);
  const freezeSecLeft = isFrozen && me ? Math.ceil((me.frozenUntil - nowMs) / 1000) : 0;
  const isEarthquake = Boolean(me && me.earthquakeUntil > nowMs);
  const isShuffleTrapped = Boolean(me && me.shuffleTrapUntil > nowMs);

  // Continuously scramble A/B/C/D options while Shuffle Trap is active!
  useEffect(() => {
    if (!isShuffleTrapped || !currentQuestion?.options) {
      setShuffleOrder((currentQuestion?.options ?? []).map((_, i) => i));
      return;
    }
    const len = currentQuestion.options.length;
    const scramble = () => {
      const idxs = Array.from({ length: len }, (_, i) => i);
      for (let i = idxs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
      }
      setShuffleOrder(idxs);
    };
    scramble();
    const id = window.setInterval(scramble, 1350);
    return () => window.clearInterval(id);
  }, [isShuffleTrapped, currentQuestion?.id, currentQuestion?.options?.length]);

  useEffect(() => {
    qShownAtRef.current = Date.now();
  }, [currentQuestion?.id, qCursor]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const n = Date.now();
      setNowMs(n);
      if (snapshot.endsAt) {
        setRemainingSec(Math.max(0, Math.floor((snapshot.endsAt - n) / 1000)));
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [snapshot.endsAt]);

  // Game feel on answer feedback: confetti + floating score + auto-advance
  useEffect(() => {
    if (!lastFeedback) return;
    setAwaitingNext(true);
    if (lastFeedback.isCorrect) {
      setFloatingScore({
        id: Date.now(),
        text:
          mode === 'race' && lastFeedback.raceJump
            ? `+${lastFeedback.raceJump}m! (+${lastFeedback.pointsAwarded})`
            : `+${lastFeedback.pointsAwarded}!`,
        ok: true,
      });
      confetti({
        particleCount: lastFeedback.nitroActive ? 55 : 28,
        spread: 60,
        origin: { y: 0.65 },
        colors: ['#4A6FA5', '#6B8EBF', '#FFE066', '#98D8AA'],
      });
    } else {
      setFloatingScore({
        id: Date.now(),
        text: lastFeedback.shieldSaved ? 'Khiên đỡ!' : lastFeedback.lifeLost ? '-1 ♥' : 'Trượt!',
        ok: false,
      });
    }

    const t = window.setTimeout(() => {
      setAwaitingNext(false);
      setFloatingScore(null);
      setShortInput('');
      setMultiSelected([]);
      setTfMap({});
      setQCursor((c) => c + 1);
      onClearFeedback();
    }, 1250);
    return () => window.clearTimeout(t);
  }, [lastFeedback, mode, onClearFeedback]);

  const totalPowerUpCount = useMemo(() => {
    if (!me) return 0;
    return SABOTAGE_ITEMS.reduce((sum, item) => sum + (me.powerUps[item.id] ?? 0), 0);
  }, [me]);
  const dropChancePct = (me?.streak ?? 0) >= 3 ? 20 : 10;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const sendAns = (answer: AnswerValue) => {
    if (!currentQuestion || awaitingNext || isFrozen || me?.eliminated || (mode === 'peak' && me?.submitted)) return;
    onSubmitAnswer(currentQuestion.id, answer, Date.now() - qShownAtRef.current, false);
  };

  const displayOptions = useMemo(() => {
    const raw = currentQuestion?.options ?? [];
    if (!isShuffleTrapped || shuffleOrder.length !== raw.length) return raw;
    return shuffleOrder.map((idx) => raw[idx]).filter(Boolean);
  }, [currentQuestion?.options, isShuffleTrapped, shuffleOrder]);

  const peakFinishedCount = useMemo(
    () => snapshot.players.filter((p) => p.submitted).length,
    [snapshot.players]
  );
  const myPeakRank = useMemo(() => {
    const sorted = [...snapshot.players].sort((a, b) => {
      if (b.step !== a.step) return b.step - a.step;
      if (a.submitted !== b.submitted) return a.submitted ? -1 : 1;
      return (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity);
    });
    return Math.max(1, sorted.findIndex((p) => p.id === currentPlayerId) + 1);
  }, [snapshot.players, currentPlayerId]);

  const isPeakWaiting = mode === 'peak' && Boolean(me?.submitted);
  const isSpectating = Boolean(me?.eliminated) || isPeakWaiting;

  // Fast keyboard shortcuts: A/B/C/D for MCQ answers, 1-6 for quick reactions (ignored when typing!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (['a', 'b', 'c', 'd'].includes(lower) && !isSpectating && !awaitingNext && !isFrozen) {
        if (currentQuestion?.type === 'mcq_single') {
          const idx = 'abcd'.indexOf(lower);
          const opt = displayOptions[idx];
          if (opt) {
            e.preventDefault();
            onSubmitAnswer(currentQuestion.id, { selectedOptionIds: [opt.id] }, Date.now() - qShownAtRef.current, false);
          }
        }
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const r = SPECTATOR_REACTIONS[idx];
        if (r) {
          audioEngine.playPop();
          onSendReaction(r.kind);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentQuestion, displayOptions, isSpectating, awaitingNext, isFrozen, onSubmitAnswer, onSendReaction]);

  const wrongFlash = lastFeedback && !lastFeedback.isCorrect && !lastFeedback.shieldSaved;

  return (
    <div className={`relative space-y-5 pb-24 ${isEarthquake ? 'animate-earthquake' : ''}`}>
      {/* Live Floating Spectator / Lobby Reactions Overlay */}
      <div className="fixed inset-x-0 bottom-24 pointer-events-none flex justify-center z-40">
        <div className="relative w-full max-w-2xl h-36">
          {reactions.map((r, i) => {
            const meta = SPECTATOR_REACTIONS.find((x) => x.kind === r.kind) ?? SPECTATOR_REACTIONS[0];
            const leftPct = 10 + ((r.id.charCodeAt(r.id.length - 1) + i * 19) % 78);
            return (
              <div
                key={r.id}
                style={{ left: `${leftPct}%` }}
                className="absolute bottom-0 animate-reaction-float flex items-center gap-1.5 bg-white/95 dark:bg-[#182235]/95 shadow-lg rounded-2xl px-3 py-1.5 border-2 border-[#DCE6F3] dark:border-[#2C4266]"
              >
                {meta.icon}
                <span className="text-xs font-bold whitespace-nowrap">{r.nickname}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fun Sabotage Announcement Banner */}
      {sabotageBanner && (
        <div className="rounded-2xl bg-[#FFE066] border-2 border-[#D4A900] px-4 py-2.5 text-sm font-bold text-[#22324A] flex items-center justify-center gap-2 shadow-md animate-blueberry-jump">
          <span>{sabotageBanner.message}</span>
        </div>
      )}

      {/* 2-Column Split Gameplay Layout: Left Live Pixel-Art Stage | Right HUD & Question Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN: Tall Vertical Pixel-Art Map / Track / Colosseum */}
        <div className="lg:col-span-5 flex flex-col">
          {mode === 'peak' && (
            <BlueberryMountainSvg
              players={snapshot.players}
              totalSteps={totalSteps}
              currentPlayerId={currentPlayerId}
              nowMs={nowMs}
            />
          )}

          {mode === 'race' && (
            <QuickRaceTrack
              players={snapshot.players}
              targetDistance={1000}
              currentPlayerId={currentPlayerId}
              nowMs={nowMs}
            />
          )}

          {mode === 'survival' && (
            <SurvivalArenaStage
              players={snapshot.players}
              currentPlayerId={currentPlayerId}
              nowMs={nowMs}
            />
          )}
        </div>

        {/* RIGHT COLUMN: Compact HUD, Sabotage Bar & Tactile Question Card */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Compact Top Game HUD */}
          <div className="bg-white dark:bg-[#182235] rounded-2xl border-2 border-[#DCE6F3] dark:border-[#26344E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="font-display font-bold text-sm" style={{ color: modeMeta.accent }}>
                {modeMeta.name}
              </span>
              <div className="flex items-center gap-1.5 font-mono font-bold text-sm tabular-nums bg-[#F4F7FC] dark:bg-[#101726] px-2.5 py-1 rounded-xl border border-[#DCE6F3] dark:border-[#24324A]">
                <Clock className="w-4 h-4 text-[#4A6FA5]" />
                <span>{formatTimer(remainingSec)}</span>
              </div>
              {me && (
                <div className="flex items-center gap-3 text-sm font-bold tabular-nums">
                  <span className="text-[#4A6FA5] dark:text-[#8FB2E5]">{me.score}đ</span>
                  {mode === 'peak' && (
                    <span className="text-[#3E8255] dark:text-[#98D8AA]">
                      Bậc {me.step}/{totalSteps}
                    </span>
                  )}
                  {mode === 'race' && (
                    <span className="text-[#C48B00] dark:text-[#FFE066]">{me.raceDistance}m</span>
                  )}
                  {mode === 'survival' && (
                    <span className="flex items-center gap-1 text-[#D95362]">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-4 h-4 ${i < me.lives ? 'fill-current' : 'opacity-20'}`}
                        />
                      ))}
                    </span>
                  )}
                  {me.streak >= 2 && (
                    <span className="flex items-center gap-1 text-[#E06D3B]">
                      <Flame className="w-4 h-4 fill-current" />x{me.streak}
                    </span>
                  )}
                </div>
              )}
            </div>

            {isHost && (
              <button
                type="button"
                onClick={onHostEndGame}
                className="btn-tactile h-9 px-3.5 rounded-xl bg-[#FF8B94] hover:bg-[#F2747E] border-[#C95761] text-[#401217] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>
                  {mode === 'peak'
                    ? `Kết thúc (${peakFinishedCount}/${snapshot.players.length} xong)`
                    : 'Kết thúc sớm'}
                </span>
              </button>
            )}
          </div>

          {/* Alerts / Notices */}
          {(frozenNotice || powerUpNotice || isEarthquake || isShuffleTrapped) && (
            <div className="flex flex-wrap gap-2">
              {isEarthquake && (
                <div className="flex-1 min-w-[200px] rounded-xl bg-amber-400/25 border-2 border-amber-500 px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  🫨 Động đất! Màn hình đang rung lắc dữ dội!
                </div>
              )}
              {isShuffleTrapped && (
                <div className="flex-1 min-w-[200px] rounded-xl bg-pink-400/25 border-2 border-pink-500 px-3.5 py-2 text-xs font-bold text-pink-900 dark:text-pink-200">
                  🔀 Cảnh báo! Các nút A/B/C/D đang bị đảo lộn liên tục!
                </div>
              )}
              {frozenNotice && (
                <div className="flex-1 min-w-[200px] rounded-xl bg-cyan-400/20 border-2 border-cyan-500 px-3.5 py-2 text-xs font-bold text-cyan-900 dark:text-cyan-200 flex items-center gap-1.5">
                  <Snowflake className="w-4 h-4 shrink-0" />
                  <span>{frozenNotice}</span>
                </div>
              )}
              {powerUpNotice && (
                <div className="flex-1 min-w-[200px] rounded-xl bg-[#98D8AA]/30 border-2 border-[#6BB884] px-3.5 py-2 text-xs font-bold text-[#1E4D2D] dark:text-[#C5F2D2]">
                  {powerUpNotice}
                </div>
              )}
            </div>
          )}

          {/* Survival Spectator Mode */}
          {me?.eliminated && (
            <div className="flex-1 flex flex-col justify-center bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#FF8B94]/60 p-8 text-center space-y-4 shadow-md">
              <BlueberryAvatar avatarId={me.avatarId} size={72} dazed className="mx-auto" />
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-[#B53440] dark:text-[#FF9AA2]">
                  Bạn đã hết 3 tim — chuyển sang chế độ Khán giả!
                </h3>
                <p className="text-sm text-[#526580] dark:text-[#A9BAD3]">
                  Thả cảm xúc cổ vũ (hoặc trêu!) trực tiếp lên màn hình của các bạn đang thi đấu nhé!
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                {SPECTATOR_REACTIONS.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      audioEngine.playPop();
                      onSendReaction(item.kind);
                    }}
                    className="btn-tactile h-11 px-4 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border-[#C9D7EA] dark:border-[#2C4266] font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Peak Summit Waiting Mode (First finishers wait until all finish or Host ends) */}
          {isPeakWaiting && me && (
            <div className="flex-1 flex flex-col justify-center bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#6BB884] p-8 text-center space-y-4 shadow-md">
              <BlueberryAvatar avatarId={me.avatarId} size={76} crownTop={myPeakRank === 1} bob className="mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold text-[#3E8255] dark:text-[#98D8AA]">
                  HOÀN THÀNH · HẠNG #{myPeakRank} · {peakFinishedCount}/{snapshot.players.length} ĐÃ VỀ ĐÍCH
                </p>
                <h3 className="text-2xl font-display font-bold text-[#22324A] dark:text-[#F1F5FB]">
                  Bạn đã chạm đỉnh Núi Việt Quất!
                </h3>
                <p className="text-sm text-[#526580] dark:text-[#A9BAD3] max-w-md mx-auto">
                  Trận đấu chỉ kết thúc khi tất cả mọi người hoàn thành hoặc chủ phòng bấm Kết thúc. Hãy thả cảm xúc và chat cổ vũ bạn bè nhé!
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                {SPECTATOR_REACTIONS.map((item, idx) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      audioEngine.playPop();
                      onSendReaction(item.kind);
                    }}
                    className="btn-tactile h-11 px-4 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border-[#C9D7EA] dark:border-[#2C4266] font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    <span className="font-mono text-[10px] opacity-55">[{idx + 1}]</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Blueberry Peak Sabotage Item Bar */}
          {!isSpectating && mode === 'peak' && snapshot.settings.enablePowerUps && me && (
            <div className="bg-white dark:bg-[#182235] rounded-2xl border-2 border-[#DCE6F3] dark:border-[#26344E] p-3.5 space-y-2.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                    Đạo cụ phá đám
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums ${
                      dropChancePct >= 20
                        ? 'bg-[#FFE066] text-[#4A3600]'
                        : 'bg-[#E8F7EC] text-[#2D7A47] dark:bg-[#1E3B28] dark:text-[#98D8AA]'
                    }`}
                  >
                    Rơi đồ: {dropChancePct}%{dropChancePct >= 20 ? ' 🔥' : ''}
                  </span>
                </div>

                {opponents.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-bold text-[#526580] dark:text-[#A9BAD3]">Mục tiêu:</span>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="h-8 px-2 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2A3A57] text-xs font-bold"
                    >
                      <option value="">Người dẫn đầu</option>
                      {opponents.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.nickname} (bậc {o.step})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {SABOTAGE_ITEMS.map((item) => {
                  const count = me.powerUps[item.id] ?? 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={count <= 0 || awaitingNext}
                      title={item.shortDesc}
                      onClick={() =>
                        onUsePowerUp(
                          item.id,
                          currentQuestion?.id ?? '',
                          item.id === 'shield' ? undefined : targetId || undefined
                        )
                      }
                      style={{
                        backgroundColor: count > 0 ? item.color : undefined,
                        borderBottomColor: count > 0 ? item.borderColor : undefined,
                      }}
                      className={`btn-tactile h-9 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        count > 0
                          ? 'text-white shadow-sm'
                          : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#DCE6F3] dark:border-[#24324A] text-[#8A9CB8] opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <span>{item.emoji}</span>
                      <span className="hidden sm:inline">{item.name}</span>
                      <span className="font-mono bg-black/15 px-1.5 rounded-md">{count}</span>
                    </button>
                  );
                })}
              </div>

              {totalPowerUpCount === 0 && (
                <p className="text-[11px] font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  Trả lời đúng có 10% (tăng lên 20% khi chuỗi ≥ 3) cơ hội rơi đạo cụ ngẫu nhiên!
                </p>
              )}
            </div>
          )}

          {/* Active Question Card */}
          {!isSpectating && currentQuestion && (
            <div
              className={`relative flex-1 bg-white dark:bg-[#182235] rounded-3xl border-2 p-6 sm:p-7 space-y-5 shadow-md overflow-hidden transition-colors flex flex-col ${
            wrongFlash
              ? 'border-[#FF8B94] animate-blueberry-shake'
              : lastFeedback?.isCorrect
                ? 'border-[#6BB884]'
                : 'border-[#DCE6F3] dark:border-[#26344E]'
          }`}
        >
          {/* Floating Score Pop */}
          {floatingScore && (
            <div
              key={floatingScore.id}
              className={`pointer-events-none absolute top-1/3 left-1/2 z-40 font-display font-bold text-3xl sm:text-4xl animate-floating-score drop-shadow-md ${
                floatingScore.ok ? 'text-[#2D864B]' : 'text-[#D95362]'
              }`}
            >
              {floatingScore.text}
            </div>
          )}

          {/* Wipeable Blueberry Ink Splat Blobs */}
          {inkBlobs.length > 0 && (
            <div className="absolute inset-0 z-30 pointer-events-none">
              {inkBlobs.map((blob) => (
                <button
                  key={blob.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playWipe();
                    onWipeInkBlob(blob.id);
                  }}
                  style={{
                    top: `${blob.topPct}%`,
                    left: `${blob.leftPct}%`,
                    width: blob.size,
                    height: blob.size,
                  }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-[#5B3B9E] to-[#3B2073] shadow-xl flex flex-col items-center justify-center text-white border-2 border-[#8B6CE8] hover:scale-95 active:scale-90 transition-transform cursor-pointer select-none"
                  title="Bấm liên tục để lau vết mực việt quất!"
                >
                  <span className="text-lg">🫐</span>
                  <span className="font-mono text-[10px] font-bold">Lau ({blob.clicksLeft})</span>
                </button>
              ))}
            </div>
          )}

          {/* Frozen Lock Overlay */}
          {isFrozen && (
            <div className="absolute inset-0 z-30 bg-cyan-200/80 dark:bg-cyan-950/85 backdrop-blur-[2px] flex flex-col items-center justify-center text-cyan-950 dark:text-cyan-100">
              <Snowflake className="w-14 h-14 animate-spin-slow mb-2" />
              <p className="text-2xl font-bold">Bị đóng băng!</p>
              <p className="font-mono text-3xl font-bold tabular-nums mt-1">{freezeSecLeft}s</p>
            </div>
          )}

          {/* Feedback Strip */}
          {lastFeedback && lastFeedback.questionId === currentQuestion.id && (
            <div
              className={`rounded-2xl px-4 py-3 text-sm font-bold flex flex-wrap items-center justify-between gap-2 ${
                lastFeedback.isCorrect
                  ? 'bg-[#98D8AA]/30 text-[#1E4D2D] dark:text-[#C8F2D4]'
                  : lastFeedback.shieldSaved
                    ? 'bg-[#FFE066]/35 text-[#5A4200] dark:text-[#FFE066]'
                    : 'bg-[#FF8B94]/25 text-[#9E2A35] dark:text-[#FFB3BA]'
              }`}
            >
              <span>
                {lastFeedback.isCorrect
                  ? `Chính xác! +${lastFeedback.pointsAwarded}đ${
                      lastFeedback.stepDelta ? ` · +${lastFeedback.stepDelta} bậc núi` : ''
                    }${lastFeedback.raceJump ? ` · +${lastFeedback.raceJump}m` : ''}${
                      lastFeedback.nitroActive ? ' · NITRO x2!' : ''
                    }`
                  : lastFeedback.shieldSaved
                    ? 'Khiên Lá đã đỡ đòn giúp bạn không bị tụt bậc/mất tim!'
                    : lastFeedback.lifeLost
                      ? 'Sai rồi! Bạn bị mất 1 trái tim!'
                      : 'Chưa chính xác! Mất chuỗi combo.'}
              </span>
              {lastFeedback.grantedItem && (
                <span className="bg-white/80 text-[#22324A] px-2.5 py-1 rounded-xl text-xs">
                  Nhận đạo cụ: {SABOTAGE_MAP[lastFeedback.grantedItem].emoji}{' '}
                  {SABOTAGE_MAP[lastFeedback.grantedItem].name}!
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
              Câu {(qCursor % playQuestions.length) + 1}/{playQuestions.length} ·{' '}
              {currentQuestion.type === 'short_answer'
                ? 'Trả lời ngắn'
                : currentQuestion.type === 'true_false'
                  ? 'Đúng / Sai (4 mệnh đề)'
                  : currentQuestion.type === 'mcq_multi'
                    ? 'Chọn nhiều đáp án'
                    : 'Trắc nghiệm 1 đáp án'}
            </p>
            {me?.shieldActive && (
              <span className="text-xs font-bold text-[#2D7A47] flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" /> Đang bật Khiên Lá
              </span>
            )}
            {mode === 'race' && (me?.streak ?? 0) >= 3 && (
              <span className="text-xs font-bold text-[#D97706] flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 fill-current" /> Đang bật NITRO x2
              </span>
            )}
          </div>

          <div className="text-lg sm:text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] leading-relaxed">
            <MathText text={currentQuestion.prompt} />
          </div>

          {currentQuestion.type === 'mcq_single' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {displayOptions.map((opt, idx) => {
                const letter = ['A', 'B', 'C', 'D', 'E', 'F'][idx] ?? opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={awaitingNext || isFrozen}
                    onClick={() => sendAns({ selectedOptionIds: [opt.id] })}
                    className="btn-tactile min-h-[70px] p-4 rounded-2xl border-2 border-[#C9DCF2] border-b-[#9FB8DB] dark:border-[#2E4263] dark:border-b-[#1C2A42] bg-[#FAFBFD] dark:bg-[#101726] hover:border-[#4A6FA5] hover:bg-[#EAF1FB] dark:hover:bg-[#1A2740] text-left flex items-start gap-3 cursor-pointer disabled:opacity-50"
                  >
                    <span className="w-8 h-8 rounded-xl bg-[#4A6FA5] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
                      {letter}
                    </span>
                    <span className="text-sm sm:text-base font-semibold">
                      <MathText text={opt.text} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'mcq_multi' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {displayOptions.map((opt, idx) => {
                  const picked = multiSelected.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={awaitingNext || isFrozen}
                      onClick={() =>
                        setMultiSelected((prev) =>
                          prev.includes(opt.id) ? prev.filter((id) => id !== opt.id) : [...prev, opt.id]
                        )
                      }
                      className={`btn-tactile min-h-[64px] p-4 rounded-2xl border-2 text-left flex items-start gap-3 cursor-pointer ${
                        picked
                          ? 'border-[#4A6FA5] border-b-[#2E4970] bg-[#4A6FA5]/12'
                          : 'border-[#C9DCF2] border-b-[#9FB8DB] dark:border-[#2E4263]'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-lg font-mono font-bold text-xs flex items-center justify-center bg-[#4A6FA5] text-white shrink-0">
                        {['A', 'B', 'C', 'D'][idx] ?? opt.id}
                      </span>
                      <MathText text={opt.text} />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={multiSelected.length === 0 || awaitingNext || isFrozen}
                onClick={() => sendAns({ selectedOptionIds: multiSelected })}
                className="btn-tactile h-11 px-6 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white font-bold text-sm disabled:opacity-45 cursor-pointer"
              >
                Chốt đáp án
              </button>
            </div>
          )}

          {currentQuestion.type === 'true_false' && (
            <div className="space-y-3">
              {(currentQuestion.subStatements ?? []).map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-2xl bg-[#FAFBFD] dark:bg-[#101726] border-2 border-[#DCE6F3] dark:border-[#26344E] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="text-sm font-semibold">
                    <span className="font-mono text-[#4A6FA5] mr-1.5">{sub.id})</span>
                    <MathText text={sub.text} />
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setTfMap((p) => ({ ...p, [sub.id]: true }))}
                      className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                        tfMap[sub.id] === true
                          ? 'bg-[#6BB884] border-[#3E8255] text-white'
                          : 'bg-white dark:bg-[#182235] border-[#DCE6F3] dark:border-[#2A3A57]'
                      }`}
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() => setTfMap((p) => ({ ...p, [sub.id]: false }))}
                      className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                        tfMap[sub.id] === false
                          ? 'bg-[#FF8B94] border-[#C95761] text-white'
                          : 'bg-white dark:bg-[#182235] border-[#DCE6F3] dark:border-[#2A3A57]'
                      }`}
                    >
                      Sai
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                disabled={awaitingNext || isFrozen}
                onClick={() => sendAns({ trueFalseMap: tfMap })}
                className="btn-tactile h-11 px-6 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white font-bold text-sm cursor-pointer"
              >
                Gửi trả lời
              </button>
            </div>
          )}

          {currentQuestion.type === 'short_answer' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (shortInput.trim()) sendAns({ shortText: shortInput.trim() });
              }}
              className="flex gap-3"
            >
              <input
                type="text"
                value={shortInput}
                onChange={(e) => setShortInput(e.target.value)}
                placeholder="Nhập đáp án ngắn (số hoặc từ khóa)..."
                disabled={awaitingNext || isFrozen}
                className="flex-1 h-12 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#C9D7EA] dark:border-[#2A3A57] font-mono font-bold text-base focus:outline-none focus:border-[#4A6FA5]"
              />
              <button
                type="submit"
                disabled={!shortInput.trim() || awaitingNext || isFrozen}
                className="btn-tactile h-12 px-6 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white font-bold text-sm disabled:opacity-45 cursor-pointer"
              >
                Chốt
              </button>
            </form>
          )}
            </div>
          )}

          {/* Compact Quick Reactions + Keyboard Shortcut Hint */}
          {!isSpectating && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {SPECTATOR_REACTIONS.map((item, idx) => (
                  <button
                    key={item.kind}
                    type="button"
                    title={`${item.label} (phím ${idx + 1})`}
                    onClick={() => {
                      audioEngine.playPop();
                      onSendReaction(item.kind);
                    }}
                    className="h-8 px-2 rounded-lg bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] hover:border-[#4A6FA5] flex items-center gap-1 cursor-pointer active:scale-90 transition-transform"
                  >
                    {item.icon}
                    <span className="font-mono text-[10px] font-bold text-[#6B7E99] hidden sm:inline">
                      {idx + 1}
                    </span>
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-[#6B7E99] dark:text-[#96A9C6] hidden md:inline">
                Phím tắt: A/B/C/D chọn đáp án · 1–6 cảm xúc
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Floating Keyboard Live Chat Drawer */}
      <RoomChatPanel
        messages={chatMessages}
        currentPlayerId={currentPlayerId}
        onSendMessage={onSendChat}
        variant="floating"
        placeholder="Chat nhanh với phòng (Enter gửi, Esc đóng)..."
      />
    </div>
  );
};
