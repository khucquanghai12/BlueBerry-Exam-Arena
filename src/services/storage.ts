import type { AnswerValue, AvatarId, Exam, HistoryEntry, PlayerProfile } from '../types';

const KEYS = {
  PROFILE: 'blueberry_arena_profile_v1',
  EXAMS: 'blueberry_arena_exams_v1',
  HISTORY: 'blueberry_arena_history_v1',
  DRAFT_PREFIX: 'blueberry_arena_draft_',
  THEME: 'blueberry_arena_theme_v1',
  AUDIO: 'blueberry_arena_audio_v1',
  ONBOARDING: 'blueberry_onboarding_done_v1',
};

function randomId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadPlayerProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(KEYS.PROFILE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed.id && parsed.nickname) {
        return {
          id: parsed.id,
          nickname: parsed.nickname,
          avatarId: (parsed.avatarId as AvatarId) || 'scholar',
          color: parsed.color || '#4A6FA5',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh: PlayerProfile = {
    id: randomId('bb'),
    nickname: '',
    avatarId: 'scholar',
    color: '#4A6FA5',
  };
  savePlayerProfile(fresh);
  return fresh;
}

export function savePlayerProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

/** Strictly ZERO pre-filled sample data! Returns empty array by default. */
export function loadExams(): Exam[] {
  try {
    const raw = localStorage.getItem(KEYS.EXAMS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExams(exams: Exam[]) {
  try {
    localStorage.setItem(KEYS.EXAMS, JSON.stringify(exams));
  } catch {
    // ignore
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]) {
  try {
    localStorage.setItem(KEYS.HISTORY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function saveDraftAnswers(roomCode: string, answers: Record<string, AnswerValue>) {
  try {
    localStorage.setItem(KEYS.DRAFT_PREFIX + roomCode, JSON.stringify(answers));
  } catch {
    // ignore
  }
}

export function loadDraftAnswers(roomCode: string): Record<string, AnswerValue> {
  try {
    const raw = localStorage.getItem(KEYS.DRAFT_PREFIX + roomCode);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, AnswerValue>;
  } catch {
    return {};
  }
}

export function clearDraftAnswers(roomCode: string) {
  try {
    localStorage.removeItem(KEYS.DRAFT_PREFIX + roomCode);
  } catch {
    // ignore
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(KEYS.THEME);
    if (val === 'dark' || val === 'light') return val;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark') {
  try {
    localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // ignore
  }
}

export interface AudioPrefs {
  lofiEnabled: boolean;
  lofiVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
}

export function loadAudioPrefs(): AudioPrefs {
  try {
    const raw = localStorage.getItem(KEYS.AUDIO);
    if (raw) {
      return {
        lofiEnabled: false,
        lofiVolume: 0.25,
        sfxEnabled: true,
        sfxVolume: 0.4,
        ...JSON.parse(raw),
      };
    }
  } catch {
    // ignore
  }
  return { lofiEnabled: false, lofiVolume: 0.25, sfxEnabled: true, sfxVolume: 0.4 };
}

export function saveAudioPrefs(prefs: AudioPrefs) {
  try {
    localStorage.setItem(KEYS.AUDIO, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function exportExamAsJson(exam: Exam) {
  const blob = new Blob([JSON.stringify(exam, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (exam.title || 'de-thi-blueberry').toLowerCase().replace(/[^a-z0-9\u00C0-\u024F]+/gi, '-');
  a.href = url;
  a.download = `${safeName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportScoreboardCsv(filename: string, rows: Array<Record<string, string | number>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ].join('\n');

  // Prepend UTF-8 BOM so Vietnamese characters display cleanly in Excel
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function loadOnboardingDone(): boolean {
  try {
    return localStorage.getItem(KEYS.ONBOARDING) === '1';
  } catch {
    return false;
  }
}

export function saveOnboardingDone(done = true) {
  try {
    if (done) localStorage.setItem(KEYS.ONBOARDING, '1');
    else localStorage.removeItem(KEYS.ONBOARDING);
  } catch {
    // ignore
  }
}

