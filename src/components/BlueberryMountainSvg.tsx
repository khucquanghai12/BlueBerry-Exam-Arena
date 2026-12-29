import React, { useMemo } from 'react';
import type { RoomPlayer } from '../types';
import { BlueberryAvatar } from './PixelAssets';

const PEAK_BG_IMG = '/src/assets/images/peak_vertical_bg_1798456732483.jpg';

interface BlueberryMountainSvgProps {
  players: RoomPlayer[];
  totalSteps: number;
  currentPlayerId: string;
  nowMs: number;
}

interface Coord {
  x: number;
  y: number;
}

// Waypoints traced directly along the bridges & cliff path of peak_vertical_bg
const TRAIL_WAYPOINTS: Coord[] = [
  { x: 40, y: 84 }, // Base meadow
  { x: 45, y: 76 }, // Wooden bridge 1
  { x: 66, y: 71 }, // Lower right mossy ledge
  { x: 60, y: 65 }, // Wooden bridge 2
  { x: 49, y: 60 }, // Cliff steps
  { x: 36, y: 56 }, // Mid-left turn
  { x: 41, y: 51 }, // Wooden bridge 3
  { x: 56, y: 45 }, // Upper stone ridge
  { x: 66, y: 39 }, // Snow entry slope
  { x: 54, y: 33 }, // Snow switchback
  { x: 45, y: 26 }, // Final ridge
  { x: 50, y: 12 }, // Snowy summit flag
];

function sampleTrail(t: number): Coord {
  const clamped = Math.max(0, Math.min(1, t));
  const segCount = TRAIL_WAYPOINTS.length - 1;
  const scaled = clamped * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const a = TRAIL_WAYPOINTS[idx];
  const b = TRAIL_WAYPOINTS[idx + 1];
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

export const BlueberryMountainSvg: React.FC<BlueberryMountainSvgProps> = ({
  players,
  totalSteps,
  currentPlayerId,
  nowMs,
}) => {
  const safeTotal = Math.max(1, totalSteps);
  const me = players.find((p) => p.id === currentPlayerId);

  const ranked = useMemo(
    () => [...players].sort((a, b) => b.step - a.step || b.score - a.score),
    [players]
  );
  const leaderId = ranked[0]?.id;

  const groupedByStep = useMemo(() => {
    const map = new Map<number, RoomPlayer[]>();
    ranked.forEach((p) => {
      const s = Math.max(0, Math.min(safeTotal, p.step));
      const list = map.get(s) ?? [];
      list.push(p);
      map.set(s, list);
    });
    return map;
  }, [ranked, safeTotal]);

  // Show clean milestone markers even when there are 50+ questions so the mountain stays crisp!
  const milestoneSteps = useMemo(() => {
    const stepInterval = safeTotal <= 12 ? 1 : safeTotal <= 25 ? 5 : 10;
    const items: number[] = [];
    for (let s = stepInterval; s < safeTotal; s += stepInterval) items.push(s);
    items.push(safeTotal);
    return items;
  }, [safeTotal]);

  const myPct = me ? Math.round((me.step / safeTotal) * 100) : 0;

  return (
    <div className="relative w-full h-full min-h-[460px] lg:min-h-[600px] rounded-3xl overflow-hidden border-2 border-[#A7C4E8] dark:border-[#2E466E] shadow-xl bg-[#9EC5F2] flex flex-col">
      {/* Crisp Generated Pixel Art Mountain Backdrop */}
      <img
        src={PEAK_BG_IMG}
        alt="Đỉnh Núi Việt Quất pixel art"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center pixel-art select-none pointer-events-none"
      />

      {/* Subtle atmospheric vignette for crisp avatar readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#16253E]/55 via-transparent to-[#16253E]/25 pointer-events-none" />

      {/* Dashed glowing path SVG + milestone markers */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <path
          d={TRAIL_WAYPOINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeDasharray="1.8 1.8"
          strokeLinecap="round"
        />
        {me && me.step > 0 && (
          <path
            d={Array.from({ length: Math.min(24, me.step + 1) })
              .map((_, i, arr) => {
                const pt = sampleTrail((i / Math.max(1, arr.length - 1)) * (me.step / safeTotal));
                return `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`;
              })
              .join(' ')}
            fill="none"
            stroke="#FFE066"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Milestone Badges */}
      <div className="absolute inset-0 pointer-events-none">
        {milestoneSteps.map((ms) => {
          const coord = sampleTrail(ms / safeTotal);
          const isTop = ms === safeTotal;
          return (
            <div
              key={ms}
              style={{ left: `${coord.x}%`, top: `${coord.y}%`, transform: 'translate(-50%, -50%)' }}
              className={`absolute px-1.5 py-0.5 rounded-md font-mono text-[9px] font-bold shadow border ${
                isTop
                  ? 'bg-[#FFE066] text-[#4D3800] border-[#B88B00]'
                  : 'bg-white/85 text-[#2C4364] border-[#8FB2E5]'
              }`}
            >
              {isTop ? `ĐỈNH (${safeTotal})` : ms}
            </div>
          );
        })}
      </div>

      {/* Live Pixel Avatars standing directly on the winding mountain trail */}
      <div className="absolute inset-0 pointer-events-none">
        {Array.from(groupedByStep.entries()).map(([stepNum, stepPlayers]) => {
          const coord = sampleTrail(stepNum / safeTotal);
          return stepPlayers.map((p, groupIdx) => {
            const offsetX = (groupIdx - (stepPlayers.length - 1) / 2) * 22;
            const isMe = p.id === currentPlayerId;
            const isLeader = p.id === leaderId && p.step > 0;
            return (
              <div
                key={p.id}
                className="absolute transition-all duration-700 ease-out flex flex-col items-center"
                style={{
                  left: `calc(${coord.x}% + ${offsetX}px)`,
                  top: `${coord.y}%`,
                  transform: 'translate(-50%, -88%)',
                  zIndex: isMe ? 30 : isLeader ? 25 : 15 + groupIdx,
                }}
              >
                <span
                  className={`mb-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow border ${
                    isMe
                      ? 'bg-[#4A6FA5] text-white border-[#22395C]'
                      : isLeader
                        ? 'bg-[#FFE066] text-[#22324A] border-[#C99800]'
                        : 'bg-white/95 text-[#22324A] border-[#A7C4E8]'
                  }`}
                >
                  {p.nickname}
                </span>
                <BlueberryAvatar
                  avatarId={p.avatarId}
                  size={isMe ? 40 : 32}
                  frozen={p.frozenUntil > nowMs}
                  shield={p.shieldActive}
                  streakFire={p.streak >= 3}
                  dazed={p.dazedUntil > nowMs}
                  crownTop={isLeader}
                  bob={isMe}
                />
                <span
                  key={`${p.id}-${p.step}`}
                  className="absolute bottom-0 w-7 h-3 rounded-full bg-white/85 animate-dust-puff pointer-events-none"
                />
              </div>
            );
          });
        })}
      </div>

      {/* Top Glass Header Badge */}
      <div className="relative z-20 p-3 flex items-center justify-between gap-2">
        <div className="bg-white/90 dark:bg-[#101726]/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/70 dark:border-[#3A527A] shadow-sm">
          <p className="text-[11px] font-bold text-[#4A6FA5] dark:text-[#8FB2E5] leading-tight">
            Leo Núi Việt Quất
          </p>
          <p className="font-mono text-xs font-bold text-[#22324A] dark:text-[#F1F5FB] tabular-nums">
            {me ? `${me.step}/${safeTotal} bậc (${myPct}%)` : `${safeTotal} bậc`}
          </p>
        </div>

        <div className="bg-[#FFE066]/95 px-2.5 py-1.5 rounded-xl border border-[#C99800] text-[10px] font-bold text-[#4D3800] shadow-sm">
          Rơi đồ: {(me?.streak ?? 0) >= 3 ? '20% 🔥' : '10%'}
        </div>
      </div>

      {/* Bottom Live Standings Overlay */}
      <div className="relative z-20 mt-auto p-3">
        <div className="bg-[#101B2E]/78 backdrop-blur-md rounded-2xl border border-white/20 p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
          {ranked.slice(0, 6).map((p, i) => (
            <div
              key={p.id}
              className={`flex items-center gap-2 px-2 py-1 rounded-xl text-xs font-bold ${
                p.id === currentPlayerId ? 'bg-[#4A6FA5]/75 text-white' : 'text-white/90'
              }`}
            >
              <span className="font-mono w-5 text-[#FFE066]">#{i + 1}</span>
              <span className="truncate flex-1">
                {p.nickname}
                {p.submitted && (
                  <span className="ml-1 text-[10px] text-[#FFE066]">✓ Đỉnh</span>
                )}
              </span>
              {p.streak >= 3 && <span className="text-[10px] text-[#FFE066]">🔥{p.streak}</span>}
              <span className="font-mono tabular-nums text-[#98D8AA]">
                {p.step}/{safeTotal}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
