import React, { useMemo } from 'react';
import { Heart } from 'lucide-react';
import type { RoomPlayer } from '../types';
import { BlueberryAvatar } from './PixelAssets';

const SURVIVAL_BG_IMG = '/src/assets/images/survival_arena_bg_1798456733329.jpg';

interface SurvivalArenaStageProps {
  players: RoomPlayer[];
  currentPlayerId: string;
  nowMs: number;
}

export const SurvivalArenaStage: React.FC<SurvivalArenaStageProps> = ({
  players,
  currentPlayerId,
  nowMs,
}) => {
  const alive = useMemo(
    () => [...players].filter((p) => !p.eliminated).sort((a, b) => b.lives - a.lives || b.score - a.score),
    [players]
  );
  const spectators = useMemo(() => players.filter((p) => p.eliminated), [players]);
  const leaderId = alive[0]?.id;

  return (
    <div className="relative w-full h-full min-h-[460px] lg:min-h-[600px] rounded-3xl overflow-hidden border-2 border-[#E89AA2] dark:border-[#6A3542] shadow-xl bg-[#4A6FA5] flex flex-col">
      {/* Generated Floating Sky Colosseum Pixel Art */}
      <img
        src={SURVIVAL_BG_IMG}
        alt="Đấu trường sinh tồn trên mây pixel art"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center pixel-art select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#16253E]/65 via-transparent to-[#16253E]/20 pointer-events-none" />

      {/* Alive Fighters standing on the circular stone platform */}
      <div className="absolute inset-0 pointer-events-none">
        {alive.map((p, idx) => {
          const angle =
            alive.length === 1 ? Math.PI / 2 : (idx / alive.length) * Math.PI * 2 - Math.PI / 2;
          const rx = alive.length === 1 ? 0 : 21;
          const ry = alive.length === 1 ? 0 : 8.5;
          const xPct = 50 + Math.cos(angle) * rx;
          const yPct = 49 + Math.sin(angle) * ry;
          const isMe = p.id === currentPlayerId;
          const isLeader = p.id === leaderId && alive.length > 1;

          return (
            <div
              key={p.id}
              className="absolute transition-all duration-500 flex flex-col items-center"
              style={{
                left: `${xPct}%`,
                top: `${yPct}%`,
                transform: 'translate(-50%, -82%)',
                zIndex: isMe ? 30 : Math.round(yPct),
              }}
            >
              <span
                className={`mb-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow border ${
                  isMe
                    ? 'bg-[#FF8B94] text-[#401217] border-[#B3414C]'
                    : 'bg-white/95 text-[#22324A] border-[#C9DCF2]'
                }`}
              >
                {p.nickname}
              </span>
              <BlueberryAvatar
                avatarId={p.avatarId}
                size={isMe ? 42 : 34}
                streakFire={p.streak >= 3}
                crownTop={isLeader}
                dazed={p.dazedUntil > nowMs}
                bob={isMe}
              />
              {/* Crisp 3-Heart Bar */}
              <div className="mt-0.5 flex items-center gap-0.5 bg-[#101B2E]/80 px-1.5 py-0.5 rounded-full">
                {Array.from({ length: 3 }).map((_, hi) => (
                  <Heart
                    key={hi}
                    className={`w-3 h-3 ${
                      hi < p.lives ? 'text-[#FF8B94] fill-current' : 'text-white/25'
                    }`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Top HUD */}
      <div className="relative z-20 p-3 flex items-center justify-between gap-2">
        <div className="bg-white/90 dark:bg-[#101726]/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/70 shadow-sm">
          <p className="text-[11px] font-bold text-[#C94854] dark:text-[#FF9AA2] leading-tight">
            Đấu Trường Sinh Tồn
          </p>
          <p className="font-mono text-xs font-bold text-[#22324A] dark:text-[#F1F5FB] tabular-nums">
            Còn sống: {alive.length}/{players.length}
          </p>
        </div>

        {spectators.length > 0 && (
          <div className="bg-[#101B2E]/80 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-white shadow-sm">
            Khán giả: {spectators.length}
          </div>
        )}
      </div>

      {/* Bottom Live Standings & Spectator Rail */}
      <div className="relative z-20 mt-auto p-3">
        <div className="bg-[#101B2E]/78 backdrop-blur-md rounded-2xl border border-white/20 p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
          {alive.slice(0, 5).map((p, i) => (
            <div
              key={p.id}
              className={`flex items-center gap-2 px-2 py-1 rounded-xl text-xs font-bold ${
                p.id === currentPlayerId ? 'bg-[#FF8B94]/30 text-white' : 'text-white/90'
              }`}
            >
              <span className="font-mono w-5 text-[#FFE066]">#{i + 1}</span>
              <span className="truncate flex-1">{p.nickname}</span>
              <span className="font-mono text-[#FF8B94]">{'♥'.repeat(p.lives)}</span>
              <span className="font-mono tabular-nums text-[#98D8AA]">{p.score}đ</span>
            </div>
          ))}
          {spectators.length > 0 && (
            <div className="pt-1 border-t border-white/15 flex flex-wrap gap-1.5 text-[10px] text-white/75">
              <span>Khán giả:</span>
              {spectators.map((s) => (
                <span key={s.id} className="bg-white/10 px-1.5 py-0.5 rounded">
                  {s.nickname}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
