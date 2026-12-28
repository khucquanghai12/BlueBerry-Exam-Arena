import React from 'react';
import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import type { HistoryEntry, Question } from '../types';
import { BlueberryAvatar } from './PixelAssets';

interface HistoryViewProps {
  entries: HistoryEntry[];
  onRetryWrong: (questions: Question[]) => void;
  onClearHistory: () => void;
  onBack: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onRetryWrong,
  onClearHistory,
  onBack,
}) => {
  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-10 w-10 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Lịch sử làm bài cá nhân
            </h1>
            <p className="text-xs text-[#526580] dark:text-[#A9BAD3]">
              Lưu tạm trên thiết bị này ({entries.length} lượt)
            </p>
          </div>
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#182235] border border-[#FF8B94]/50 text-[#B53440] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa lịch sử</span>
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-12 text-center space-y-3">
          <BlueberryAvatar avatarId="sleepy" size={64} className="mx-auto" />
          <p className="font-bold text-lg text-[#22324A] dark:text-[#F1F5FB]">
            Chưa có lịch sử trận đấu nào
          </p>
          <p className="text-sm text-[#526580] dark:text-[#A9BAD3]">
            Hãy tham gia một phòng thi hoặc Leo Núi Việt Quất để kết quả tự động lưu tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs text-[#526580] dark:text-[#A9BAD3] tabular-nums">
                  {new Date(entry.playedAt).toLocaleString('vi-VN')} · #{entry.roomCode} ·{' '}
                  {entry.mode === 'peak' ? 'Leo Núi Việt Quất' : 'Thi thử thật'}
                </p>
                <h3 className="text-base font-bold text-[#22324A] dark:text-[#F1F5FB]">
                  {entry.examTitle}
                </h3>
                <p className="text-xs font-mono text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
                  Hạng #{entry.rank}/{entry.totalPlayers} · {entry.correctCount}/{entry.totalQuestions} câu đúng · {entry.score} điểm
                </p>
              </div>
              {entry.wrongQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onRetryWrong(entry.wrongQuestions)}
                  className="h-10 px-4 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] text-[#22324A] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Làm lại {entry.wrongQuestions.length} câu sai</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
