import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  ClipboardCheck,
  Copy,
  Flame,
  Heart,
  Laugh,
  Lock,
  LogOut,
  Mountain,
  Play,
  Sparkles,
  ThumbsUp,
  Unlock,
  UserX,
} from 'lucide-react';
import type { GameMode, ReactionBurst, RoomSettings, RoomSnapshot } from '../types';
import { BlueberryAvatar, PixelCrown, STICKER_OPTIONS } from './PixelAssets';
import { GAME_MODES, GAME_MODE_MAP } from './GameModesCatalog';

interface LobbyViewProps {
  snapshot: RoomSnapshot;
  currentPlayerId: string;
  reactions: ReactionBurst[];
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onToggleLock: () => void;
  onKick: (targetId: string) => void;
  onSwitchTeam: () => void;
  onSendReaction: (kind: ReactionBurst['kind']) => void;
  onSendSticker: (stickerId: string, text: string) => void;
  onStart: () => void;
  onLeave: () => void;
}

const REACTION_META: Record<ReactionBurst['kind'], { label: string; icon: React.ReactNode; color: string }> = {
  heart: { label: 'Thả tim', icon: <Heart className="w-4 h-4 fill-current" />, color: 'text-[#E55B6A]' },
  clap: { label: 'Vỗ tay', icon: <ThumbsUp className="w-4 h-4" />, color: 'text-[#4A6FA5]' },
  laugh: { label: 'Cười', icon: <Laugh className="w-4 h-4" />, color: 'text-[#D99B00]' },
  fire: { label: 'Cháy', icon: <Flame className="w-4 h-4" />, color: 'text-[#E06D3B]' },
  berry: { label: 'Việt quất', icon: <Sparkles className="w-4 h-4" />, color: 'text-[#6B8EBF]' },
  wow: { label: 'Đỉnh', icon: <PixelCrown size={16} />, color: 'text-[#D99B00]' },
};

export const LobbyView: React.FC<LobbyViewProps> = ({
  snapshot,
  currentPlayerId,
  reactions,
  onUpdateSettings,
  onToggleLock,
  onKick,
  onSwitchTeam,
  onSendReaction,
  onSendSticker,
  onStart,
  onLeave,
}) => {
  const isHost = snapshot.hostId === currentPlayerId;
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);

  const formattedCode = `${snapshot.code.slice(0, 3)}-${snapshot.code.slice(3)}`;
  const joinUrl = `${window.location.origin}${window.location.pathname}?room=${snapshot.code}`;

  useEffect(() => {
    if (snapshot.status !== 'COUNTDOWN' || !snapshot.countdownEndsAt) {
      setCountdownNum(null);
      return;
    }
    const tick = () => {
      const rem = Math.ceil((snapshot.countdownEndsAt! - Date.now()) / 1000);
      setCountdownNum(Math.max(0, rem));
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [snapshot.status, snapshot.countdownEndsAt]);

  const copyCode = () => {
    navigator.clipboard?.writeText(snapshot.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const lastSticker = snapshot.stickers[snapshot.stickers.length - 1];

  return (
    <div className="relative space-y-6 pb-20">
      {/* Floating Reaction Overlay */}
      <div className="fixed inset-x-0 bottom-20 pointer-events-none flex justify-center z-40">
        <div className="relative w-full max-w-2xl h-32">
          {reactions.map((r, i) => {
            const meta = REACTION_META[r.kind];
            const leftPct = 12 + ((r.id.charCodeAt(r.id.length - 1) + i * 17) % 76);
            return (
              <div
                key={r.id}
                style={{ left: `${leftPct}%` }}
                className="absolute bottom-0 animate-reaction-float flex items-center gap-1.5 bg-white/95 dark:bg-[#182235]/95 shadow-md rounded-xl px-3 py-1.5 border border-[#E2EAF5] dark:border-[#26344E]"
              >
                <span className={meta.color}>{meta.icon}</span>
                <span className="text-xs font-bold text-[#22324A] dark:text-[#F1F5FB] whitespace-nowrap">
                  {r.nickname}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Synchronized Countdown Overlay */}
      {countdownNum !== null && (
        <div className="fixed inset-0 z-50 bg-[#1B2B44]/75 backdrop-blur-sm flex flex-col items-center justify-center text-white">
          <BlueberryAvatar avatarId="crown" size={96} className="animate-blueberry-jump mb-4" />
          <p className="text-lg font-bold tracking-wide text-[#FFE066]">
            {snapshot.settings.mode === 'peak' ? 'Sẵn sàng leo Núi Việt Quất!' : 'Sẵn sàng làm bài thi!'}
          </p>
          <div className="font-mono text-8xl font-bold tabular-nums mt-2">
            {countdownNum > 0 ? countdownNum : 'BẮT ĐẦU!'}
          </div>
        </div>
      )}

      {/* Room Header & Invite Card */}
      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-sm">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
            <span>{snapshot.examSubject}</span>
            <span aria-hidden="true">·</span>
            <span>{snapshot.totalQuestions} câu hỏi</span>
            {snapshot.filteredOutEssayCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#D97706]">
                  Đã lọc {snapshot.filteredOutEssayCount} câu tự luận cho Minigame
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{snapshot.locked ? 'Phòng đang khóa' : 'Phòng đang mở'}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
            {snapshot.examTitle}
          </h1>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57]">
              <span className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3] block">
                Mã phòng 6 số
              </span>
              <span className="font-mono text-3xl font-bold tracking-widest text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
                {formattedCode}
              </span>
            </div>

            <button
              type="button"
              onClick={copyCode}
              className="h-11 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#E7EEF9] text-[#22324A] dark:text-[#E2ECFB] text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4 text-[#4C9A65]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Đã chép mã' : 'Chép mã'}</span>
            </button>

            <button
              type="button"
              onClick={copyLink}
              className="h-11 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#E7EEF9] text-[#22324A] dark:text-[#E2ECFB] text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-[#4C9A65]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Đã chép link' : 'Chép link mời'}</span>
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="h-11 px-4 rounded-xl bg-white dark:bg-[#101726] border border-[#FF8B94]/50 text-[#B53440] dark:text-[#FF9AA2] text-sm font-bold flex items-center gap-2 hover:bg-[#FF8B94]/10 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Rời phòng</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col items-center lg:items-end justify-center">
          <div className="p-3 bg-white rounded-xl border border-[#DCE6F3] shadow-sm">
            <QRCodeSVG value={joinUrl} size={116} fgColor="#22324A" bgColor="#FFFFFF" />
          </div>
          <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3] mt-2">
            Quét QR để vào phòng ngay
          </p>
        </div>
      </div>

      {/* Main Split: Players + Host Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Players Area */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB] tabular-nums">
                Người chơi trong phòng ({snapshot.players.length})
              </h2>
              {isHost && (
                <button
                  type="button"
                  onClick={onToggleLock}
                  className="h-9 px-3.5 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {snapshot.locked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-[#D97706]" />
                      <span>Mở khóa phòng</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Khóa phòng</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {snapshot.players.map((p) => (
                <div
                  key={p.id}
                  className={`relative flex flex-col items-center p-4 rounded-xl border text-center transition-opacity ${
                    p.connected ? 'opacity-100' : 'opacity-50'
                  } ${
                    p.id === currentPlayerId
                      ? 'bg-[#4A6FA5]/8 border-[#4A6FA5]'
                      : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#DCE6F3] dark:border-[#24324A]'
                  }`}
                >
                  {p.isHost && (
                    <span className="absolute top-2 left-2" title="Chủ phòng">
                      <PixelCrown size={18} />
                    </span>
                  )}
                  {isHost && p.id !== currentPlayerId && (
                    <button
                      type="button"
                      onClick={() => onKick(p.id)}
                      title={`Mời ${p.nickname} ra khỏi phòng`}
                      className="absolute top-2 right-2 p-1 rounded-lg text-[#8A9CB8] hover:text-[#B53440] hover:bg-[#FF8B94]/15 cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <BlueberryAvatar
                    avatarId={p.avatarId}
                    size={54}
                    className={p.connected ? 'animate-blueberry-bob' : ''}
                  />
                  <p className="font-bold text-sm text-[#22324A] dark:text-[#F1F5FB] truncate max-w-full mt-2">
                    {p.nickname}
                  </p>
                  <p className="text-[11px] font-semibold text-[#6B7E99] dark:text-[#96A9C6]">
                    {p.isHost
                      ? 'Chủ phòng'
                      : p.connected
                        ? 'Đã sẵn sàng'
                        : 'Mất kết nối'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Reactions & Blueberry Stickers */}
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                Tương tác &amp; sticker phòng chờ
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(REACTION_META) as ReactionBurst['kind'][]).map((kind) => {
                  const meta = REACTION_META[kind];
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onSendReaction(kind)}
                      title={meta.label}
                      className={`h-9 px-3 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#E7EEF9] dark:hover:bg-[#1F2C44] flex items-center gap-1.5 text-xs font-bold ${meta.color} transition-transform active:scale-95 cursor-pointer`}
                    >
                      {meta.icon}
                      <span className="hidden sm:inline text-[#365480] dark:text-[#C5D6EE]">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {STICKER_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSendSticker(st.id, st.text)}
                  className="h-9 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] hover:border-[#4A6FA5] text-xs font-bold text-[#365480] dark:text-[#C5D6EE] cursor-pointer"
                >
                  {st.label}
                </button>
              ))}
            </div>

            {lastSticker && (
              <div className="pt-3 border-t border-[#EDF2F9] dark:border-[#24324A] space-y-2 max-h-36 overflow-y-auto">
                {snapshot.stickers.slice(-4).map((msg) => (
                  <div key={msg.id} className="flex items-center gap-2.5 text-sm">
                    <BlueberryAvatar avatarId={msg.avatarId} size={26} />
                    <span className="font-bold text-[#4A6FA5] dark:text-[#8FB2E5] shrink-0">
                      {msg.nickname}:
                    </span>
                    <span className="text-[#3A4D68] dark:text-[#DCE6F5]">{msg.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Settings Panel */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Cài đặt phòng chơi
            </h2>

            {/* 4-Mode Selector */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                Chế độ chơi ({GAME_MODES.length} chế độ chính)
              </p>
              <select
                disabled={!isHost}
                value={snapshot.settings.mode}
                onChange={(e) => onUpdateSettings({ mode: e.target.value as GameMode })}
                className="w-full h-11 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-bold cursor-pointer"
              >
                {GAME_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.tagline}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                {GAME_MODE_MAP[snapshot.settings.mode]?.description}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[#526580] dark:text-[#A9BAD3]">Thời gian làm bài</span>
                <span className="font-mono tabular-nums text-[#4A6FA5] dark:text-[#8FB2E5]">
                  {snapshot.settings.durationMinutes} phút
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={90}
                disabled={!isHost}
                value={snapshot.settings.durationMinutes}
                onChange={(e) => onUpdateSettings({ durationMinutes: Number(e.target.value) })}
                className="w-full accent-[#4A6FA5]"
              />
            </div>

            {snapshot.settings.mode === 'peak' && (
              <div className="p-3.5 rounded-xl bg-[#E8F7EC] dark:bg-[#172820] border border-[#98D8AA] dark:border-[#2E543B] space-y-1">
                <div className="flex justify-between items-center text-xs font-bold text-[#1E4D2D] dark:text-[#A9E0BA]">
                  <span>Độ cao núi tự động</span>
                  <span className="font-mono text-sm tabular-nums">
                    {snapshot.totalQuestions} bậc (= {snapshot.totalQuestions} câu)
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#3D6E4C] dark:text-[#86C99B]">
                  Mỗi câu đúng leo đúng +1 bậc · Tỷ lệ rơi đạo cụ <strong>10%</strong> (tăng lên <strong>20%</strong> khi chuỗi ≥ 3 câu đúng!)
                </p>
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-[#EDF2F9] dark:border-[#24324A] text-sm">
              {[
                { key: 'shuffleQuestions', label: 'Xáo trộn thứ tự câu hỏi' },
                { key: 'shuffleOptions', label: 'Xáo trộn thứ tự đáp án' },
                ...(snapshot.settings.mode === 'peak'
                  ? [
                      {
                        key: 'enablePowerUps',
                        label: 'Bật đạo cụ phá đám (Động đất, Mực tím, Đóng băng, Xáo trộn, Khiên)',
                      },
                      { key: 'slipOnWrong', label: 'Trả lời sai tụt 1 bậc núi' },
                    ]
                  : snapshot.settings.mode === 'exam'
                    ? [{ key: 'antiCheatEnabled', label: 'Chống gian lận (báo chuyển tab)' }]
                    : []),
              ].map((item) => {
                const k = item.key as keyof RoomSettings;
                return (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between gap-3 ${
                      isHost ? 'cursor-pointer' : 'opacity-80'
                    }`}
                  >
                    <span className="text-xs font-semibold text-[#3A4D68] dark:text-[#C5D6EE]">
                      {item.label}
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={Boolean(snapshot.settings[k])}
                      onChange={(e) => onUpdateSettings({ [k]: e.target.checked })}
                      className="w-4 h-4 accent-[#4A6FA5] rounded cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={onStart}
                className="btn-tactile w-full h-12 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {snapshot.settings.mode === 'peak'
                    ? 'Bắt đầu Leo Núi'
                    : snapshot.settings.mode === 'race'
                      ? 'Xuất phát Đua Tốc Độ'
                      : snapshot.settings.mode === 'survival'
                        ? 'Vào Đấu Trường Sinh Tồn'
                        : 'Bắt đầu làm bài'}
                </span>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] text-center text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                Đang chờ chủ phòng bắt đầu trận đấu...
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
