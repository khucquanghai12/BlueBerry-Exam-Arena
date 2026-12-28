import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import type { Question } from '../types';
import { MathText } from './MathText';
import { audioEngine } from '../services/audio';

interface PracticeWrongViewProps {
  questions: Question[];
  onDone: () => void;
}

export const PracticeWrongView: React.FC<PracticeWrongViewProps> = ({ questions, onDone }) => {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [shortVal, setShortVal] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);
  const [fixedCount, setFixedCount] = useState(0);

  const q = questions[idx];
  if (!q) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-8 space-y-4">
          <h2 className="text-2xl font-bold">Hoàn thành ôn tập!</h2>
          <p className="text-sm text-[#526580] dark:text-[#A9BAD3] tabular-nums">
            Bạn đã làm đúng lại {fixedCount}/{questions.length} câu hỏi.
          </p>
          <button
            type="button"
            onClick={onDone}
            className="h-11 px-6 rounded-xl bg-[#4A6FA5] text-white font-bold text-sm cursor-pointer"
          >
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  const handleCheckMcq = (optId: string) => {
    if (checked !== null) return;
    setPicked(optId);
    const ok = (q.correctOptionIds ?? []).includes(optId);
    setChecked(ok);
    if (ok) {
      setFixedCount((c) => c + 1);
      audioEngine.playCorrect();
    } else {
      audioEngine.playWrong();
    }
  };

  const handleCheckShort = () => {
    if (checked !== null) return;
    const norm = shortVal.trim().toLowerCase();
    const ok = (q.shortAnswers ?? []).some((a) => a.trim().toLowerCase() === norm);
    setChecked(ok);
    if (ok) {
      setFixedCount((c) => c + 1);
      audioEngine.playCorrect();
    } else {
      audioEngine.playWrong();
    }
  };

  const handleNext = () => {
    setPicked(null);
    setShortVal('');
    setChecked(null);
    setIdx((i) => i + 1);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20">
      <div className="flex items-center justify-between border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
        <button
          type="button"
          onClick={onDone}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Thoát ôn tập</span>
        </button>
        <span className="font-mono text-sm font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
          Câu {idx + 1}/{questions.length}
        </span>
      </div>

      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 sm:p-8 space-y-5">
        <p className="text-xs font-bold text-[#D99B00]">Chế độ Làm lại câu sai</p>
        <div className="text-lg font-bold">
          <MathText text={q.prompt} />
        </div>

        {(q.type === 'mcq_single' || q.type === 'mcq_multi') && (
          <div className="space-y-2.5">
            {(q.options ?? []).map((opt) => {
              const isCorrectOpt = (q.correctOptionIds ?? []).includes(opt.id);
              const isPicked = picked === opt.id;
              let cls = 'border-[#DCE6F3] dark:border-[#26344E]';
              if (checked !== null && isCorrectOpt) cls = 'border-[#6BB884] bg-[#98D8AA]/20';
              else if (checked !== null && isPicked && !isCorrectOpt)
                cls = 'border-[#FF8B94] bg-[#FF8B94]/20';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleCheckMcq(opt.id)}
                  className={`w-full p-4 rounded-xl border-2 text-left flex items-center gap-3 cursor-pointer ${cls}`}
                >
                  <span className="font-mono font-bold text-sm text-[#4A6FA5]">{opt.id}</span>
                  <MathText text={opt.text} />
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'short_answer' && (
          <div className="flex gap-2">
            <input
              type="text"
              value={shortVal}
              onChange={(e) => setShortVal(e.target.value)}
              placeholder="Nhập đáp án..."
              className="flex-1 h-11 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] font-mono"
            />
            <button
              type="button"
              onClick={handleCheckShort}
              className="h-11 px-5 rounded-xl bg-[#4A6FA5] text-white font-bold text-sm cursor-pointer"
            >
              Kiểm tra
            </button>
          </div>
        )}

        {checked !== null && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              {checked ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#4C9A65]" />
                  <span className="text-[#1E4D2D] dark:text-[#B9EBC7]">Tuyệt vời! Bạn đã sửa đúng!</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-[#D95362]" />
                  <span className="text-[#9E2A35] dark:text-[#FF9AA2]">Chưa đúng, xem lại đáp án nhé!</span>
                </>
              )}
            </div>
            {q.explanation && (
              <div className="p-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] text-sm">
                <MathText text={q.explanation} />
              </div>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="h-11 px-6 rounded-xl bg-[#4A6FA5] text-white font-bold text-sm cursor-pointer"
            >
              {idx + 1 < questions.length ? 'Câu tiếp theo' : 'Hoàn tất'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
