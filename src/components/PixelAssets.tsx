import React from 'react';
import type { AvatarId } from '../types';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  bodyColor: string;
  shadeColor: string;
  highlightColor: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'scholar', label: 'Học giả', bodyColor: '#4A6FA5', shadeColor: '#34507B', highlightColor: '#8FB2E5' },
  { id: 'crown', label: 'Hoàng gia', bodyColor: '#5B7DB8', shadeColor: '#3F5D91', highlightColor: '#A1C0EE' },
  { id: 'glasses', label: 'Ngầu lòi', bodyColor: '#4D74A8', shadeColor: '#33527A', highlightColor: '#8FB9EE' },
  { id: 'cap', label: 'Hiệp sĩ', bodyColor: '#446A99', shadeColor: '#2E4B70', highlightColor: '#86ADD9' },
  { id: 'leaf', label: 'Khăn len', bodyColor: '#4D7EA8', shadeColor: '#355B7D', highlightColor: '#91C2EA' },
  { id: 'star', label: 'Tỏa sáng', bodyColor: '#6B8EBF', shadeColor: '#4A6FA5', highlightColor: '#B5CCF0' },
  { id: 'sleepy', label: 'Chill', bodyColor: '#5C7FA3', shadeColor: '#405D7C', highlightColor: '#A1BEDC' },
  { id: 'chef', label: 'Đầu bếp', bodyColor: '#4B749F', shadeColor: '#345373', highlightColor: '#8FB7DF' },
];

export const STICKER_OPTIONS = [
  { id: 'cheer', label: 'Cố lên!', text: 'Cố lên nào mọi người!' },
  { id: 'ready', label: 'Sẵn sàng', text: 'Tớ sẵn sàng leo núi rồi!' },
  { id: 'wow', label: 'Đỉnh quá', text: 'Đỉnh quá bạn ơi!' },
  { id: 'help', label: 'Đừng ném!', text: 'Đừng ném mực tím vào tớ nha!' },
  { id: 'gg', label: 'GGWP', text: 'Trận này vui cực kỳ!' },
  { id: 'crown', label: 'Giật cúp', text: 'Hôm nay cúp là của tớ!' },
];

interface BlueberryAvatarProps {
  avatarId: AvatarId;
  size?: number;
  className?: string;
  frozen?: boolean;
  shield?: boolean;
  streakFire?: boolean;
  dazed?: boolean;
  bob?: boolean;
  crownTop?: boolean;
}

export const BlueberryAvatar: React.FC<BlueberryAvatarProps> = ({
  avatarId,
  size = 48,
  className = '',
  frozen = false,
  shield = false,
  streakFire = false,
  dazed = false,
  bob = false,
  crownTop = false,
}) => {
  const cfg = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        bob ? 'animate-blueberry-bob' : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Golden Streak Fire Aura */}
      {streakFire && (
        <span
          className="absolute -inset-2 rounded-full bg-gradient-to-t from-[#FF9F43]/70 via-[#FFE066]/60 to-transparent blur-[2px] animate-flame-flicker pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Optional Top 1 Floating Crown */}
      {crownTop && (
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-10">
          <PixelCrown size={Math.max(16, Math.round(size * 0.42))} />
        </span>
      )}

      <svg
        viewBox="0 0 28 26"
        width={size}
        height={size}
        className="pixel-art relative z-[1]"
        aria-label={`Avatar Việt quất ${cfg.label}`}
      >
        {/* Knight Sword behind avatar ('cap') */}
        {avatarId === 'cap' && (
          <g>
            <rect x="22" y="3" width="2" height="12" fill="#DCE6F5" />
            <rect x="23" y="3" width="1" height="12" fill="#FFFFFF" />
            <rect x="22" y="2" width="2" height="1" fill="#A1B4CC" />
            <rect x="20" y="14" width="6" height="2" fill="#FFE066" />
            <rect x="22" y="16" width="2" height="4" fill="#8D5524" />
          </g>
        )}

        {/* Body */}
        <rect x="7" y="8" width="12" height="12" fill={cfg.bodyColor} />
        <rect x="6" y="10" width="14" height="8" fill={cfg.bodyColor} />
        <rect x="8" y="7" width="10" height="14" fill={cfg.bodyColor} />
        {/* Crisp pixel outline */}
        <rect x="8" y="6" width="10" height="1" fill="#1F2E45" />
        <rect x="6" y="8" width="2" height="1" fill="#1F2E45" />
        <rect x="18" y="8" width="2" height="1" fill="#1F2E45" />
        <rect x="5" y="10" width="1" height="8" fill="#1F2E45" />
        <rect x="20" y="10" width="1" height="8" fill="#1F2E45" />
        <rect x="6" y="18" width="2" height="2" fill="#1F2E45" />
        <rect x="18" y="18" width="2" height="2" fill="#1F2E45" />
        <rect x="8" y="20" width="10" height="1" fill="#1F2E45" />
        {/* Bottom shading */}
        <rect x="7" y="17" width="12" height="3" fill={cfg.shadeColor} />
        {/* Cute feet */}
        <rect x="9" y="21" width="2" height="2" fill="#1F2E45" />
        <rect x="15" y="21" width="2" height="2" fill="#1F2E45" />
        {/* Glossy blueberry shine */}
        <rect x="8" y="9" width="2" height="2" fill={cfg.highlightColor} />
        <rect x="10" y="9" width="1" height="1" fill="#FFFFFF" />

        {/* Cute green blueberry leaf crown */}
        <rect x="9" y="5" width="3" height="2" fill="#98D8AA" />
        <rect x="14" y="5" width="3" height="2" fill="#98D8AA" />
        <rect x="12" y="4" width="2" height="3" fill="#6BB884" />

        {/* Eyes (Dazed X_X / Blinking normal / Sunglasses) */}
        {dazed ? (
          <g>
            {/* Left spiral/X eye */}
            <rect x="8" y="12" width="1" height="1" fill="#1F2E45" />
            <rect x="10" y="12" width="1" height="1" fill="#1F2E45" />
            <rect x="9" y="13" width="1" height="1" fill="#1F2E45" />
            <rect x="8" y="14" width="1" height="1" fill="#1F2E45" />
            <rect x="10" y="14" width="1" height="1" fill="#1F2E45" />
            {/* Right X eye */}
            <rect x="15" y="12" width="1" height="1" fill="#1F2E45" />
            <rect x="17" y="12" width="1" height="1" fill="#1F2E45" />
            <rect x="16" y="13" width="1" height="1" fill="#1F2E45" />
            <rect x="15" y="14" width="1" height="1" fill="#1F2E45" />
            <rect x="17" y="14" width="1" height="1" fill="#1F2E45" />
            {/* Spinning stars overhead */}
            <rect x="6" y="2" width="2" height="2" fill="#FFE066" />
            <rect x="18" y="1" width="2" height="2" fill="#FFE066" />
          </g>
        ) : avatarId === 'glasses' ? (
          <g>
            {/* Cool pixel sunglasses */}
            <rect x="7" y="11" width="5" height="4" fill="#1A2233" />
            <rect x="14" y="11" width="5" height="4" fill="#1A2233" />
            <rect x="12" y="12" width="2" height="1" fill="#1A2233" />
            <rect x="8" y="12" width="2" height="1" fill="#6EC1FF" />
            <rect x="15" y="12" width="2" height="1" fill="#6EC1FF" />
          </g>
        ) : avatarId === 'sleepy' ? (
          <g>
            <rect x="9" y="13" width="3" height="1" fill="#1F2E45" />
            <rect x="14" y="13" width="3" height="1" fill="#1F2E45" />
          </g>
        ) : (
          <g className="animate-avatar-blink">
            <rect x="9" y="12" width="2" height="2" fill="#1F2E45" />
            <rect x="15" y="12" width="2" height="2" fill="#1F2E45" />
            <rect x="9" y="12" width="1" height="1" fill="#FFFFFF" />
            <rect x="15" y="12" width="1" height="1" fill="#FFFFFF" />
          </g>
        )}

        {/* Rosy cheeks */}
        <rect x="7" y="14" width="2" height="1" fill="#FF8B94" />
        <rect x="17" y="14" width="2" height="1" fill="#FF8B94" />

        {/* Mouth */}
        {dazed ? (
          <rect x="11" y="16" width="4" height="1" fill="#1F2E45" />
        ) : (
          <>
            <rect x="11" y="15" width="1" height="1" fill="#1F2E45" />
            <rect x="12" y="16" width="2" height="1" fill="#1F2E45" />
            <rect x="14" y="15" width="1" height="1" fill="#1F2E45" />
          </>
        )}

        {/* Unique Cozy Accessories */}
        {avatarId === 'scholar' && (
          <>
            <rect x="7" y="3" width="12" height="2" fill="#1F2E45" />
            <rect x="9" y="2" width="8" height="2" fill="#2B3F5E" />
            <rect x="17" y="4" width="1" height="3" fill="#FFE066" />
            <rect x="16" y="7" width="2" height="1" fill="#FFE066" />
          </>
        )}
        {avatarId === 'crown' && (
          <>
            <rect x="9" y="2" width="2" height="3" fill="#FFE066" />
            <rect x="12" y="1" width="2" height="4" fill="#FFE066" />
            <rect x="15" y="2" width="2" height="3" fill="#FFE066" />
            <rect x="9" y="4" width="8" height="1" fill="#D9A300" />
            <rect x="12" y="2" width="2" height="2" fill="#FF8B94" />
          </>
        )}
        {avatarId === 'leaf' && (
          <>
            {/* Cute cozy coral scarf */}
            <rect x="7" y="17" width="12" height="2" fill="#FF8B94" />
            <rect x="9" y="17" width="2" height="2" fill="#FFE066" />
            <rect x="15" y="17" width="2" height="2" fill="#FFE066" />
            <rect x="14" y="19" width="3" height="4" fill="#FF8B94" />
            <rect x="14" y="21" width="3" height="1" fill="#FFE066" />
            {/* Little sprout */}
            <rect x="12" y="1" width="2" height="3" fill="#6BB884" />
            <rect x="14" y="1" width="3" height="2" fill="#98D8AA" />
          </>
        )}
        {avatarId === 'cap' && (
          <>
            {/* Hero headband */}
            <rect x="7" y="8" width="12" height="2" fill="#FF8B94" />
            <rect x="12" y="8" width="2" height="2" fill="#FFE066" />
          </>
        )}
        {avatarId === 'star' && (
          <>
            <rect x="19" y="4" width="1" height="3" fill="#FFE066" />
            <rect x="18" y="5" width="3" height="1" fill="#FFE066" />
            <rect x="5" y="5" width="1" height="2" fill="#FFE066" />
            <rect x="4" y="6" width="3" height="1" fill="#FFE066" />
          </>
        )}
        {avatarId === 'chef' && (
          <>
            <rect x="8" y="2" width="10" height="3" fill="#FFFFFF" />
            <rect x="9" y="1" width="8" height="2" fill="#FFFFFF" />
            <rect x="8" y="5" width="10" height="1" fill="#DCE6F5" />
          </>
        )}

        {/* Frost ice overlay */}
        {frozen && (
          <rect
            x="5"
            y="5"
            width="16"
            height="17"
            fill="#A5F3FC"
            fillOpacity="0.48"
            stroke="#06B6D4"
            strokeWidth="1.2"
          />
        )}
      </svg>

      {/* Leaf Shield Bubble */}
      {shield && (
        <span
          className="absolute -inset-1.5 rounded-full border-2 border-[#6BB884] bg-[#98D8AA]/25 pointer-events-none z-10"
          aria-hidden="true"
        />
      )}
    </div>
  );
};

export const PixelCrown: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <svg viewBox="0 0 16 14" width={size} height={size} className={`pixel-art ${className}`}>
    <rect x="1" y="3" width="2" height="9" fill="#FFE066" />
    <rect x="7" y="1" width="2" height="11" fill="#FFE066" />
    <rect x="13" y="3" width="2" height="9" fill="#FFE066" />
    <rect x="3" y="6" width="10" height="6" fill="#FFD133" />
    <rect x="1" y="11" width="14" height="2" fill="#D9A300" />
    <rect x="7" y="7" width="2" height="2" fill="#4A6FA5" />
  </svg>
);

export const PixelMountainIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <svg viewBox="0 0 16 16" width={size} height={size} className={`pixel-art ${className}`}>
    <rect x="7" y="2" width="2" height="2" fill="#FFE066" />
    <rect x="6" y="4" width="4" height="2" fill="#E8EFFA" />
    <rect x="4" y="6" width="8" height="3" fill="#6B8EBF" />
    <rect x="2" y="9" width="12" height="4" fill="#4A6FA5" />
    <rect x="1" y="13" width="14" height="2" fill="#98D8AA" />
  </svg>
);
