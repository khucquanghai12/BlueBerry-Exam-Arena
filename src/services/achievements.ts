import type { Exam, HistoryEntry } from '../types';

export interface AchievementStats {
  onboardingDone: boolean;
  chatsSent: number;
  examsShared: number;
  examsImported: number;
  flashcardsReviewed: number;
  peakWins: number;
  peakFinishes: number;
  maxStreak: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  emoji: string;
  color: string;
  progress: (stats: AchievementStats, exams: Exam[], history: HistoryEntry[]) => {
    current: number;
    target: number;
    unlocked: boolean;
  };
}

const STATS_KEY = 'blueberry_achievements_stats_v1';

const DEFAULT_STATS: AchievementStats = {
  onboardingDone: false,
  chatsSent: 0,
  examsShared: 0,
  examsImported: 0,
  flashcardsReviewed: 0,
  peakWins: 0,
  peakFinishes: 0,
  maxStreak: 0,
};

export function loadAchievementStats(): AchievementStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    return { ...DEFAULT_STATS, ...(JSON.parse(raw) as Partial<AchievementStats>) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function bumpAchievementStat(
  key: Exclude<keyof AchievementStats, 'onboardingDone'>,
  delta = 1
): AchievementStats {
  const cur = loadAchievementStats();
  const next: AchievementStats = { ...cur, [key]: (cur[key] ?? 0) + delta };
  saveAchievementStats(next);
  return next;
}

export function updateAchievementMax(
  key: 'maxStreak',
  value: number
): AchievementStats {
  const cur = loadAchievementStats();
  if (value <= (cur[key] ?? 0)) return cur;
  const next: AchievementStats = { ...cur, [key]: value };
  saveAchievementStats(next);
  return next;
}

export function markAchievementFlag(
  key: 'onboardingDone',
  value = true
): AchievementStats {
  const cur = loadAchievementStats();
  const next: AchievementStats = { ...cur, [key]: value };
  saveAchievementStats(next);
  return next;
}

function saveAchievementStats(stats: AchievementStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'explorer',
    title: 'Tân Binh A–Z',
    description: 'Hoàn thành hướng dẫn dành cho người mới.',
    emoji: '🧭',
    color: '#4A6FA5',
    progress: (s) => ({
      current: s.onboardingDone ? 1 : 0,
      target: 1,
      unlocked: s.onboardingDone,
    }),
  },
  {
    id: 'creator',
    title: 'Nhà Soạn Đề',
    description: 'Có ít nhất 1 bộ đề trong kho đề cá nhân.',
    emoji: '📝',
    color: '#6B8EBF',
    progress: (_s, exams) => ({
      current: Math.min(exams.length, 1),
      target: 1,
      unlocked: exams.length >= 1,
    }),
  },
  {
    id: 'curator',
    title: 'Thư Viện Việt Quất',
    description: 'Sở hữu từ 3 bộ đề trở lên.',
    emoji: '📚',
    color: '#5B7DB1',
    progress: (_s, exams) => ({
      current: Math.min(exams.length, 3),
      target: 3,
      unlocked: exams.length >= 3,
    }),
  },
  {
    id: 'sharer',
    title: 'Sứ Giả Chia Sẻ',
    description: 'Tạo link chia sẻ bộ đề cho bạn bè ít nhất 1 lần.',
    emoji: '🔗',
    color: '#3E8255',
    progress: (s) => ({
      current: Math.min(s.examsShared, 1),
      target: 1,
      unlocked: s.examsShared >= 1,
    }),
  },
  {
    id: 'chatter',
    title: 'Chiến Thần Chat',
    description: 'Gửi 5 tin nhắn chat trong phòng chờ hoặc minigame.',
    emoji: '💬',
    color: '#7C5CC4',
    progress: (s) => ({
      current: Math.min(s.chatsSent, 5),
      target: 5,
      unlocked: s.chatsSent >= 5,
    }),
  },
  {
    id: 'flashcard',
    title: 'Chăm Chỉ Ôn Tập',
    description: 'Ôn qua 10 thẻ Flashcard ghi nhớ.',
    emoji: '🃏',
    color: '#D99B00',
    progress: (s) => ({
      current: Math.min(s.flashcardsReviewed, 10),
      target: 10,
      unlocked: s.flashcardsReviewed >= 10,
    }),
  },
  {
    id: 'summit',
    title: 'Chinh Phục Đỉnh Núi',
    description: 'Hoàn thành 1 trận Leo Núi Việt Quất.',
    emoji: '🏔️',
    color: '#2D7A47',
    progress: (s, _e, history) => {
      const count = Math.max(s.peakFinishes, history.filter((h) => h.mode === 'peak').length);
      return {
        current: Math.min(count, 1),
        target: 1,
        unlocked: count >= 1,
      };
    },
  },
  {
    id: 'streak',
    title: 'Chuỗi Bất Bại',
    description: 'Đạt chuỗi trả lời đúng liên tiếp 5 câu.',
    emoji: '🔥',
    color: '#E06D3B',
    progress: (s) => ({
      current: Math.min(s.maxStreak, 5),
      target: 5,
      unlocked: s.maxStreak >= 5,
    }),
  },
];
