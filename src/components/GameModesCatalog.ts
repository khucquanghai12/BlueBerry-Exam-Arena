import type { GameMode, PowerUpId } from '../types';

export interface GameModeMeta {
  id: GameMode;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  accent: string;
  borderAccent: string;
  bgSoft: string;
  textColor: string;
  allowEssay: boolean;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'exam',
    name: 'Thi Thử Y Như Thật',
    shortName: 'Thi thật',
    tagline: 'Chấm AI & chống gian lận',
    description:
      'Đủ cả 5 dạng câu hỏi (MCQ, Nhiều đáp án, Đúng/Sai, Trả lời ngắn, Tự luận viết tay). Đồng bộ giờ, phát hiện chuyển tab, cắm cờ câu nghi ngờ & AI chấm chi tiết.',
    accent: '#4A6FA5',
    borderAccent: '#2E4970',
    bgSoft: '#EAF1FB',
    textColor: '#FFFFFF',
    allowEssay: true,
  },
  {
    id: 'peak',
    name: 'Leo Núi Việt Quất',
    shortName: 'Leo Núi',
    tagline: 'Bản đồ pixel art & Đạo cụ phá đám',
    description:
      'Có X câu = đúng X bậc núi! Trả lời đúng +1 bậc, cơ hội 10% (20% khi chuỗi ≥ 3) rơi đạo cụ Động đất, Mực tím, Đóng băng, Xáo trộn đáp án.',
    accent: '#6BB884',
    borderAccent: '#3E8255',
    bgSoft: '#E8F7EC',
    textColor: '#1E3B28',
    allowEssay: false,
  },
  {
    id: 'race',
    name: 'Đua Tốc Độ',
    shortName: 'Đua xe',
    tagline: 'Đường đua pixel art & Nitro x2',
    description:
      'Trả lời càng nhanh nhân vật Việt Quất phóng càng xa về đích. Giữ chuỗi đúng ≥ 3 để bật Nitro vàng rực x2 điểm!',
    accent: '#E0A100',
    borderAccent: '#B58100',
    bgSoft: '#FFF7D6',
    textColor: '#22324A',
    allowEssay: false,
  },
  {
    id: 'survival',
    name: 'Sinh Tồn Đấu Trường',
    shortName: 'Sinh Tồn',
    tagline: '3 Tim HP & Khán giả thả icon',
    description:
      'Mỗi người có 3 trái tim việt quất. Sai hoặc hết giờ mất 1 tim. Hết tim chuyển sang làm Khán giả thả cảm xúc trực tiếp lên màn hình người đang đấu!',
    accent: '#E06672',
    borderAccent: '#B3414C',
    bgSoft: '#FFE8EB',
    textColor: '#FFFFFF',
    allowEssay: false,
  },
];

export const GAME_MODE_MAP: Record<GameMode, GameModeMeta> = GAME_MODES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<GameMode, GameModeMeta>
);

export const MINIGAME_MODES = GAME_MODES.filter((m) => m.id !== 'exam');

export interface SabotageMeta {
  id: PowerUpId;
  name: string;
  shortDesc: string;
  color: string;
  borderColor: string;
  badgeText: string;
  emoji: string;
}

export const SABOTAGE_ITEMS: SabotageMeta[] = [
  {
    id: 'earthquake',
    name: 'Động đất',
    shortDesc: 'Rung lắc màn hình đối thủ 5s',
    color: '#F59E0B',
    borderColor: '#B45309',
    badgeText: 'Rung 5s',
    emoji: '🫨',
  },
  {
    id: 'ink_splat',
    name: 'Bắn nước việt quất',
    shortDesc: 'Dính mực tím che đề (phải bấm lau)',
    color: '#6D4AFF',
    borderColor: '#4828C7',
    badgeText: 'Mực tím',
    emoji: '🫐',
  },
  {
    id: 'freeze',
    name: 'Đóng băng',
    shortDesc: 'Khóa nút chọn đáp án 4s',
    color: '#06B6D4',
    borderColor: '#0E7490',
    badgeText: 'Khóa 4s',
    emoji: '🧊',
  },
  {
    id: 'shuffle_trap',
    name: 'Xáo trộn',
    shortDesc: 'Đảo lộn nút A/B/C/D liên tục',
    color: '#EC4899',
    borderColor: '#BE185D',
    badgeText: 'Đảo nút',
    emoji: '🔀',
  },
  {
    id: 'shield',
    name: 'Khiên Lá',
    shortDesc: 'Chặn đứng 1 lần bị phá đám',
    color: '#6BB884',
    borderColor: '#3E8255',
    badgeText: 'Bảo vệ',
    emoji: '🛡️',
  },
];

export const SABOTAGE_MAP: Record<PowerUpId, SabotageMeta> = SABOTAGE_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PowerUpId, SabotageMeta>
);
