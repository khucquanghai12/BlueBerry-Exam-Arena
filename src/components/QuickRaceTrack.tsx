import React, { useMemo } from 'react';
import { Zap } from 'lucide-react';
import type { RoomPlayer } from '../types';
import { BlueberryAvatar } from './PixelAssets';

const RACE_BG_IMG = '/src/assets/images/race_vertical_bg_1798456733513.jpg';

interface QuickRaceTrackProps {
  players: RoomPlayer[];
  targetDistance?: number;
  currentPlayerId: string;
  nowMs: number;
}

export const QuickRaceTrack: React.FC<QuickRaceTrackProps> = ({
  players,
  targetDistance = 1000,
  currentPlayerId,
  nowMs,
}) => {
  const me = players.find((p) => p.id === currentPlayerId);
  const ranked = useMemo(
    () =>
      [...players].sort(
        (a, b) => (b.raceDistance ?? 0) - (a.raceDistance ?? 0) || b.score - a.score
      ),
    [players]
  );
  const leaderId = ranked[0]?.id;

  return (
    <div className="relative w-full h-full min-h-[460px] lg:min-h-[600px] rounded-3xl overflow-hidden border-2 border-[#E6C23A] dark:border-[#7A6418] shadow-xl bg-[#7BB3E8] flex flex-col">
      {/* Crisp Generated Pixel Art Vertical Speedway Backdrop */}
      <img
        src={RACE_BG_IMG}
        alt="Đường đua pixel art rực nắng"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center pixel-art select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#16253E]/60 via-transparent to-[#16253E]/20 pointer-events-none" />

      {/* Racers plotted with road perspective from bottom start (y=80%) up to finish banner (y=24%) */}
      <div className="absolute inset-0 pointer-events-none">
        {ranked.map((p, idx) => {
          const dist = Math.min(targetDistance, p.raceDistance ?? 0);
          const progress = dist / targetDistance; // 0..1
          const yPct = 78 - progress * 53; // 78% bottom -> 25% finish gate
          // Road narrows slightly near top due to perspective
          const roadHalfWidth = 26 - progress * 16;
          const laneSpread =
            ranked.length === 1
              ? 0
              : ((idx % 4) / Math.max(1, Math.min(3, ranked.length - 1))) * 2 - 1;
          const xPct = 50 + laneSpread * roadHalfWidth * 0.8;
          const scale = 1.05 - progress * 0.25;
          const isMe = p.id === currentPlayerId;
          const isLeader = p.id === leaderId && dist > 0;
          const hasNitro = p.nitroActive || p.streak >= 3;

          return (
            <div
              key={p.id}
              className="absolute transition-all duration-700 ease-out flex flex-col items-center"
              style={{
                left: `${xPct}%`,
                top: `${yPct}%`,
                transform: `translate(-50%, -85%) scale(${scale})`,
                zIndex: isMe ? 30 : Math.round(25 - progress * 10),
              }}
            >
              <span
                className={`mb-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow border ${
                  isMe
                    ? 'bg-[#FFE066] text-[#22324A] border-[#C99800]'
                    : 'bg-white/95 text-[#22324A] border-[#C9DCF2]'
                }`}
              >
                {p.nickname} · {dist}m
              </span>
              <BlueberryAvatar
                avatarId={p.avatarId}
                size={isMe ? 42 : 34}
                streakFire={hasNitro}
                crownTop={isLeader}
                dazed={p.dazedUntil > nowMs}
                bob={hasNitro}
              />
              {hasNitro && (
                <span className="mt-[-4px] px-1.5 py-0.2 rounded bg-[#FF9F43] text-white font-mono text-[9px] font-bold shadow">
                  NITRO
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Top HUD */}
      <div className="relative z-20 p-3 flex items-center justify-between gap-2">
        <div className="bg-white/90 dark:bg-[#101726]/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/70 shadow-sm">
          <p className="text-[11px] font-bold text-[#B88600] dark:text-[#FFE066] flex items-center gap-1 leading-tight">
            <Zap className="w-3.5 h-3.5 fill-current" /> Đua Tốc Độ
          </p>
          <p className="font-mono text-xs font-bold text-[#22324A] dark:text-[#F1F5FB] tabular-nums">
            {me ? `${me.raceDistance}m / ${targetDistance}m` : `Đích ${targetDistance}m`}
          </p>
        </div>

        {(me?.streak ?? 0) >= 3 && (
          <div className="bg-[#FFE066] px-2.5 py-1.5 rounded-xl border border-[#C99800] text-[10px] font-bold text-[#4D3800] shadow-sm animate-pulse">
            ⚡ NITRO x2!
          </div>
        )}
      </div>

      {/* Bottom Live Standings */}
      <div className="relative z-20 mt-auto p-3">
        <div className="bg-[#101B2E]/78 backdrop-blur-md rounded-2xl border border-white/20 p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
          {ranked.slice(0, 6).map((p, i) => (
            <div
              key={p.id}
              className={`flex items-center gap-2 px-2 py-1 rounded-xl text-xs font-bold ${
                p.id === currentPlayerId ? 'bg-[#FFE066]/25 text-[#FFE066]' : 'text-white/90'
              }`}
            >
              <span className="font-mono w-5 text-[#FFE066]">#{i + 1}</span>
              <span className="truncate flex-1">{p.nickname}</span>
              {p.nitroActive && <span className="text-[10px] text-[#FFBF5E]">⚡x2</span>}
              <span className="font-mono tabular-nums text-[#FFE066]">{p.raceDistance}m</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
