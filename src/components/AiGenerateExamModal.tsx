import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, Wand2, X } from 'lucide-react';
import type { Exam } from '../types';
import { generateExamWithAi, hasAiKey } from '../services/aiService';

interface AiGenerateExamModalProps {
  onClose: () => void;
  onGenerated: (exam: Exam) => void;
  onRequireKey?: (featureName: string) => void;
}

export const AiGenerateExamModal: React.FC<AiGenerateExamModalProps> = ({
  onClose,
  onGenerated,
  onRequireKey,
}) => {
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('Toán học');
  const [level, setLevel] = useState('THPT');
  const [difficulty, setDifficulty] = useState('Trung bình');
  const [mcqSingleCount, setMcqSingleCount] = useState(5);
  const [mcqMultiCount, setMcqMultiCount] = useState(1);
  const [trueFalseCount, setTrueFalseCount] = useState(1);
  const [shortAnswerCount, setShortAnswerCount] = useState(2);
  const [essayCount, setEssayCount] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [extraNotes, setExtraNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  const totalCount =
    mcqSingleCount + mcqMultiCount + trueFalseCount + shortAnswerCount + essayCount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Vui lòng nhập chủ đề hoặc tên bài học.');
      return;
    }
    if (totalCount === 0) {
      setError('Hãy chọn ít nhất 1 câu hỏi.');
      return;
    }

    if (!hasAiKey()) {
      onRequireKey?.('AI tự tạo đề thi theo chủ đề');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const exam = await generateExamWithAi({
        topic: topic.trim(),
        subject,
        level,
        difficulty,
        mcqSingleCount,
        mcqMultiCount,
        trueFalseCount,
        shortAnswerCount,
        essayCount,
        durationMinutes: Math.max(1, durationMinutes),
        extraNotes: extraNotes.trim(),
      });
      onGenerated(exam);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tạo đề thi bằng AI.';
      if (msg === 'MISSING_AI_KEY') {
        onRequireKey?.('AI tự tạo đề thi theo chủ đề');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
          <div>
            <h2 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D9A300]" />
              <span>AI tự tạo đề thi theo chủ đề</span>
            </h2>
            <p className="text-xs text-[#526580] dark:text-[#A9BAD3] mt-1">
              Nhập chủ đề &amp; số câu — AI bạn chọn (Gemini / OpenAI / Groq / DeepSeek / OpenRouter) sẽ biên soạn câu hỏi chuẩn KaTeX.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
              Chủ đề / Bài học cần ra đề *
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="VD: Nguyên hàm & Tích phân, Câu bị động Tiếng Anh, Định luật Ôm..."
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Môn học</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Trình độ</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold cursor-pointer"
              >
                <option value="Tiểu học">Tiểu học</option>
                <option value="THCS">THCS (Lớp 6–9)</option>
                <option value="THPT">THPT (Lớp 10–12)</option>
                <option value="Đại học">Đại học / Ôn thi</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Độ khó</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold cursor-pointer"
              >
                <option value="Dễ">Dễ (Nhận biết)</option>
                <option value="Trung bình">Trung bình (Thông hiểu)</option>
                <option value="Khó">Khó (Vận dụng cao)</option>
                <option value="Hỗn hợp">Hỗn hợp phân hóa</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#365480] dark:text-[#C5D6EE]">
                Cơ cấu câu hỏi
              </p>
              <span className="font-mono text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
                Tổng: {totalCount} câu
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                { label: 'Chọn 1 đáp án', val: mcqSingleCount, set: setMcqSingleCount, max: 25 },
                { label: 'Chọn nhiều đáp án', val: mcqMultiCount, set: setMcqMultiCount, max: 10 },
                { label: 'Đúng/Sai (4 ý)', val: trueFalseCount, set: setTrueFalseCount, max: 10 },
                { label: 'Trả lời ngắn', val: shortAnswerCount, set: setShortAnswerCount, max: 15 },
                { label: 'Tự luận (+Rubric)', val: essayCount, set: setEssayCount, max: 5 },
                { label: 'Thời gian (phút)', val: durationMinutes, set: setDurationMinutes, max: 180 },
              ].map((item) => (
                <label key={item.label} className="space-y-1 font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  <span className="block truncate">{item.label}</span>
                  <input
                    type="number"
                    min={0}
                    max={item.max}
                    value={item.val}
                    onChange={(e) => item.set(Math.max(0, Math.min(item.max, Number(e.target.value) || 0)))}
                    className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] font-mono font-bold text-[#22324A] dark:text-[#F1F5FB] tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
              Yêu cầu thêm (tùy chọn)
            </label>
            <input
              type="text"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="VD: Bám sát chương trình GDPT 2018, có bài toán thực tế..."
              className="w-full h-10 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-3.5 py-2.5 text-xs font-bold text-[#9E2A35] dark:text-[#FFB3BA]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || totalCount === 0}
            className="w-full h-12 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>
              {busy ? `AI đang biên soạn đề (${elapsedSec}s)...` : `Tạo ngay đề ${totalCount} câu bằng AI`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
