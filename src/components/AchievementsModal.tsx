import React from 'react';
import { Award, CheckCircle2, X } from 'lucide-react';
import type { Exam, HistoryEntry } from '../types';
import { ACHIEVEMENTS, type AchievementStats } from '../services/achievements';

interface AchievementsModalProps {
  stats: AchievementStats;
  exams: Exam[];
  history: HistoryEntry[];
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  stats,
  exams,
  history,
  onClose,
}) => {
  const evaluated = ACHIEVEMENTS.map((a) => ({
    ...a,
    state: a.progress(stats, exams, history),
  }));
  const unlockedCount = evaluated.filter((a) => a.state.unlocked).length;

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[88vh] bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#DCE6F3] dark:border-[#26344E] p-6 space-y-5 shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
          <div>
            <p className="text-xs font-bold text-[#D99B00] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>Bộ sưu tập huy hiệu Việt Quất</span>
            </p>
            <h3 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] mt-0.5 tabular-nums">
              Đã mở khóa {unlockedCount} / {evaluated.length} huy hiệu
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 overflow-y-auto pr-1 flex-1">
          {evaluated.map((a) => {
            const pct = Math.min(100, Math.round((a.state.current / Math.max(1, a.state.target)) * 100));
            return (
              <div
                key={a.id}
                className={`p-4 rounded-2xl border-2 flex items-start gap-3 transition-colors ${
                  a.state.unlocked
                    ? 'bg-[#F4FBF6] dark:bg-[#14261C] border-[#6BB884]'
                    : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#DCE6F3] dark:border-[#24324A] opacity-80'
                }`}
              >
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0 shadow-sm"
                  style={{
                    backgroundColor: a.state.unlocked ? `${a.color}25` : '#E2EAF5',
                  }}
                >
                  {a.emoji}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-[#22324A] dark:text-[#F1F5FB] truncate">
                      {a.title}
                    </p>
                    {a.state.unlocked && <CheckCircle2 className="w-4 h-4 text-[#3E8255] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#526580] dark:text-[#A9BAD3] leading-snug">
                    {a.description}
                  </p>
                  <div className="space-y-1 pt-0.5">
                    <div className="h-1.5 rounded-full bg-[#DCE6F3] dark:bg-[#24324A] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: a.state.unlocked ? '#4C9A65' : a.color,
                        }}
                      />
                    </div>
                    <p className="font-mono text-[10px] font-bold text-[#6B7E99] tabular-nums">
                      {a.state.current} / {a.state.target}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
