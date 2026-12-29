import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, Shuffle } from 'lucide-react';
import type { Exam, Question } from '../types';
import { MathText } from './MathText';
import { audioEngine } from '../services/audio';

interface FlashcardViewProps {
  exam: Exam;
  onCardReviewed: () => void;
  onBack: () => void;
}

function formatAnswerText(q: Question): string {
  if (q.type === 'mcq_single' || q.type === 'mcq_multi') {
    const correctIds = q.correctOptionIds ?? [];
    const matched = (q.options ?? []).filter((o) => correctIds.includes(o.id));
    if (matched.length > 0) {
      return matched.map((o) => `${o.id}. ${o.text}`).join(' | ');
    }
    return correctIds.join(', ') || 'Chưa cập nhật đáp án';
  }
  if (q.type === 'true_false') {
    return (q.subStatements ?? [])
      .map((s) => `${s.id}) ${s.isTrue ? 'Đúng' : 'Sai'} — ${s.text}`)
      .join('\n');
  }
  if (q.type === 'short_answer') {
    return (q.shortAnswers ?? []).join(' / ') || 'Chưa cập nhật đáp án';
  }
  return q.sampleSolution || q.rubric || 'Câu tự luận — tự đối chiếu theo ý chính.';
}

export const FlashcardView: React.FC<FlashcardViewProps> = ({ exam, onCardReviewed, onBack }) => {
  const [order, setOrder] = useState<number[]>(() => exam.questions.map((_, i) => i));
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knownIds, setKnownIds] = useState<Set<string>>(() => new Set());
  const [reviewIds, setReviewIds] = useState<Set<string>>(() => new Set());

  const cards = useMemo(
    () => order.map((idx) => exam.questions[idx]).filter(Boolean),
    [order, exam.questions]
  );
  const card = cards[cursor];

  const handleFlip = () => {
    audioEngine.playPop();
    setFlipped((f) => {
      if (!f) onCardReviewed();
      return !f;
    });
  };

  const goPrev = () => {
    setFlipped(false);
    setCursor((c) => Math.max(0, c - 1));
  };

  const goNext = () => {
    setFlipped(false);
    setCursor((c) => Math.min(cards.length - 1, c + 1));
  };

  const markStatus = (known: boolean) => {
    if (!card) return;
    if (known) {
      setKnownIds((prev) => new Set(prev).add(card.id));
      setReviewIds((prev) => {
        const n = new Set(prev);
        n.delete(card.id);
        return n;
      });
    } else {
      setReviewIds((prev) => new Set(prev).add(card.id));
      setKnownIds((prev) => {
        const n = new Set(prev);
        n.delete(card.id);
        return n;
      });
    }
    if (!flipped) onCardReviewed();
    if (cursor < cards.length - 1) goNext();
  };

  const handleShuffle = () => {
    const arr = exam.questions.map((_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setOrder(arr);
    setCursor(0);
    setFlipped(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!card) {
    return (
      <div className="max-w-xl mx-auto text-center py-12 space-y-4">
        <p className="font-bold text-lg">Bộ đề này chưa có câu hỏi nào để ôn tập.</p>
        <button
          type="button"
          onClick={onBack}
          className="btn-tactile h-11 px-5 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white text-sm font-bold cursor-pointer"
        >
          Quay lại
        </button>
      </div>
    );
  }

  const pct = Math.round(((cursor + 1) / cards.length) * 100);

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
        <div>
          <p className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">
            Ôn tập Flashcard · {exam.subject || 'Tổng hợp'}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
            {exam.title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="btn-tactile h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#DCE6F3] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            <span>Trộn thẻ</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="btn-tactile h-10 px-4 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Trang chủ</span>
          </button>
        </div>
      </div>

      {/* Progress & Counters */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between text-xs font-bold tabular-nums">
          <span className="text-[#526580] dark:text-[#A9BAD3]">
            Thẻ {cursor + 1} / {cards.length} ({pct}%)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-[#2D7A47] dark:text-[#98D8AA]">Đã thuộc: {knownIds.size}</span>
            <span className="text-[#C95761] dark:text-[#FF9AA2]">Cần ôn: {reviewIds.size}</span>
          </div>
        </div>
        <div className="h-2.5 rounded-full bg-[#DCE6F3] dark:bg-[#24324A] overflow-hidden">
          <div
            className="h-full bg-[#4A6FA5] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Flip Card */}
      <button
        type="button"
        onClick={handleFlip}
        className={`w-full min-h-[290px] sm:min-h-[340px] rounded-3xl border-2 border-b-[6px] p-7 sm:p-10 text-left flex flex-col justify-between transition-all cursor-pointer shadow-lg ${
          flipped
            ? 'bg-[#E8F7EC] dark:bg-[#14261C] border-[#6BB884] border-b-[#3E8255]'
            : 'bg-white dark:bg-[#182235] border-[#C9DCF2] border-b-[#8FB2E5] dark:border-[#2E4263]'
        }`}
      >
        <div className="flex items-center justify-between text-xs font-bold">
          <span
            className={`px-2.5 py-1 rounded-lg ${
              flipped
                ? 'bg-[#6BB884] text-white'
                : 'bg-[#4A6FA5]/12 text-[#4A6FA5] dark:text-[#8FB2E5]'
            }`}
          >
            {flipped ? 'Đáp án & lời giải' : 'Mặt trước — Câu hỏi'}
          </span>
          <span className="text-[#6B7E99] dark:text-[#96A9C6]">Bấm thẻ hoặc nhấn Space để lật</span>
        </div>

        <div className="my-6 text-lg sm:text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] leading-relaxed whitespace-pre-line">
          {flipped ? (
            <div className="space-y-4">
              <MathText text={formatAnswerText(card)} />
              {card.explanation && (
                <div className="pt-3 border-t border-[#6BB884]/35 text-sm font-semibold text-[#1E4D2D] dark:text-[#C5F2D2]">
                  <span className="block text-xs font-bold opacity-80 mb-1">Giải thích:</span>
                  <MathText text={card.explanation} />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <MathText text={card.prompt} />
              {(card.type === 'mcq_single' || card.type === 'mcq_multi') && card.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-sm font-semibold text-[#526580] dark:text-[#C5D6EE]">
                  {card.options.map((o) => (
                    <div
                      key={o.id}
                      className="px-3 py-2 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A]"
                    >
                      <span className="font-mono font-bold text-[#4A6FA5] mr-1.5">{o.id}.</span>
                      <MathText text={o.text} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="text-[11px] font-semibold text-[#6B7E99] text-center">
          Dùng phím mũi tên ← / → để chuyển nhanh
        </div>
      </button>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={cursor === 0}
          onClick={goPrev}
          className="btn-tactile h-11 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#DCE6F3] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Trước</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => markStatus(false)}
            className="btn-tactile h-11 px-4 rounded-xl bg-[#FF8B94] hover:bg-[#F2747E] border-[#C95761] text-[#401217] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Cần ôn lại</span>
          </button>
          <button
            type="button"
            onClick={() => markStatus(true)}
            className="btn-tactile h-11 px-4 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] border-[#4D9465] text-[#1E3B28] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Đã thuộc</span>
          </button>
        </div>

        <button
          type="button"
          disabled={cursor >= cards.length - 1}
          onClick={goNext}
          className="btn-tactile h-11 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#DCE6F3] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <span>Sau</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
