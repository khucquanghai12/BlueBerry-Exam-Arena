import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  FileJson,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { Exam, Question, QuestionType } from '../types';
import { MathText } from './MathText';
import { AiGenerateExamModal } from './AiGenerateExamModal';
import {
  formatLatexWithAi,
  hasAiKey,
  parseExamFileWithUserAi,
  parseExamTextWithAi,
} from '../services/aiService';

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq_single: 'Chọn 1 đáp án (A/B/C/D)',
  mcq_multi: 'Chọn nhiều đáp án đúng',
  true_false: 'Đúng / Sai (4 mệnh đề)',
  short_answer: 'Trả lời ngắn (Số / Từ khóa)',
  essay: 'Tự luận (Chỉ dùng Thi thật)',
};

function makeEmptyQuestion(type: QuestionType): Question {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'mcq_single' || type === 'mcq_multi') {
    return {
      id,
      type,
      prompt: '',
      points: 1,
      options: [
        { id: 'A', text: '' },
        { id: 'B', text: '' },
        { id: 'C', text: '' },
        { id: 'D', text: '' },
      ],
      correctOptionIds: ['A'],
    };
  }
  if (type === 'true_false') {
    return {
      id,
      type,
      prompt: '',
      points: 1,
      subStatements: [
        { id: 'a', text: '', isTrue: true },
        { id: 'b', text: '', isTrue: false },
        { id: 'c', text: '', isTrue: true },
        { id: 'd', text: '', isTrue: false },
      ],
    };
  }
  if (type === 'short_answer') {
    return {
      id,
      type,
      prompt: '',
      points: 1,
      shortAnswers: [''],
      numericTolerance: 0.01,
    };
  }
  return {
    id,
    type: 'essay',
    prompt: '',
    points: 2,
    rubric: '',
    sampleSolution: '',
  };
}

interface CreatorStudioProps {
  initialExam?: Exam;
  openAiInitially?: boolean;
  onSave: (exam: Exam) => void;
  onBack: () => void;
  onExportExam: (exam: Exam) => void;
  onRequireKey?: (featureName: string) => void;
}

export const CreatorStudio: React.FC<CreatorStudioProps> = ({
  initialExam,
  openAiInitially = false,
  onSave,
  onBack,
  onExportExam,
  onRequireKey,
}) => {
  const [title, setTitle] = useState(initialExam?.title ?? '');
  const [subject, setSubject] = useState(initialExam?.subject ?? '');
  const [description, setDescription] = useState(initialExam?.description ?? '');
  const [durationMinutes, setDurationMinutes] = useState(initialExam?.durationMinutes ?? 15);
  const [questions, setQuestions] = useState<Question[]>(initialExam?.questions ?? []);

  const [showAiPanel, setShowAiPanel] = useState(openAiInitially);
  const [aiRawText, setAiRawText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [latexBusyId, setLatexBusyId] = useState<string | null>(null);

  const [showJsonPaste, setShowJsonPaste] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileElapsedSec, setFileElapsedSec] = useState(0);
  const [showAiGenerateModal, setShowAiGenerateModal] = useState(false);
  const studioFileRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!fileBusy) {
      setFileElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setFileElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [fileBusy]);

  const handleFileSelect = async (file: File) => {
    const isJson = /\.json$/i.test(file.name);
    if (!isJson && !hasAiKey()) {
      onRequireKey?.('Đọc file đề thi (PDF / DOCX / Ảnh / TXT)');
      return;
    }

    setFileBusy(true);
    setNotice(null);
    try {
      if (isJson) {
        const parsed = JSON.parse(await file.text()) as Partial<Exam>;
        if (!Array.isArray(parsed.questions)) throw new Error('File JSON không hợp lệ.');
        if (parsed.title) setTitle(parsed.title);
        if (parsed.subject) setSubject(parsed.subject);
        if (parsed.durationMinutes) setDurationMinutes(parsed.durationMinutes);
        setQuestions(parsed.questions);
        setNotice(`Đã nhập ${parsed.questions.length} câu hỏi từ file JSON.`);
      } else {
        const result = await parseExamFileWithUserAi(file);
        if (!title.trim()) setTitle(result.title);
        if (!subject.trim()) setSubject(result.subject);
        setQuestions((prev) => [...prev, ...result.questions]);
        setNotice(`Đã chuyển đổi file "${file.name}" thành ${result.questions.length} câu hỏi!`);
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'MISSING_AI_KEY') {
        onRequireKey?.('Đọc file đề thi (PDF / DOCX / Ảnh / TXT)');
      } else {
        setNotice(err instanceof Error ? err.message : 'Không thể chuyển đổi file đề.');
      }
    } finally {
      setFileBusy(false);
    }
  };

  const addQuestion = (type: QuestionType) => {
    setQuestions((prev) => [...prev, makeEmptyQuestion(type)]);
  };

  const updateQuestion = (id: string, patch: Partial<Question>) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const removeQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleAiParse = async () => {
    if (!aiRawText.trim()) return;
    if (!hasAiKey()) {
      onRequireKey?.('AI tạo đề từ văn bản');
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await parseExamTextWithAi(aiRawText);
      if (!title.trim()) setTitle(result.title);
      if (!subject.trim()) setSubject(result.subject);
      setQuestions((prev) => [...prev, ...result.questions]);
      setAiRawText('');
      setShowAiPanel(false);
      setNotice(`Đã bóc tách thành công ${result.questions.length} câu hỏi chuẩn KaTeX!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi gọi AI.';
      if (msg === 'MISSING_AI_KEY') onRequireKey?.('AI tạo đề từ văn bản');
      else setAiError(msg);
    } finally {
      setAiBusy(false);
    }
  };

  const handleFormatLatex = async (q: Question) => {
    if (!q.prompt.trim()) return;
    if (!hasAiKey()) {
      onRequireKey?.('AI chuẩn hóa công thức LaTeX');
      return;
    }
    setLatexBusyId(q.id);
    setNotice(null);
    try {
      const formatted = await formatLatexWithAi(q.prompt);
      updateQuestion(q.id, { prompt: formatted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể chuẩn hóa LaTeX.';
      if (msg === 'MISSING_AI_KEY') onRequireKey?.('AI chuẩn hóa công thức LaTeX');
      else setNotice(msg);
    } finally {
      setLatexBusyId(null);
    }
  };

  const handleImportJsonPaste = () => {
    try {
      const parsed = JSON.parse(jsonInput) as Partial<Exam>;
      if (!Array.isArray(parsed.questions)) {
        throw new Error('JSON không hợp lệ (thiếu mảng questions).');
      }
      if (parsed.title) setTitle(parsed.title);
      if (parsed.subject) setSubject(parsed.subject);
      if (parsed.durationMinutes) setDurationMinutes(parsed.durationMinutes);
      setQuestions(parsed.questions);
      setShowJsonPaste(false);
      setJsonInput('');
      setNotice(`Đã nhập ${parsed.questions.length} câu hỏi từ mã JSON.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Mã JSON không đúng định dạng.');
    }
  };

  const buildCurrentExam = (): Exam => ({
    id: initialExam?.id ?? `exam_${Date.now().toString(36)}`,
    title: title.trim() || 'Đề thi mới',
    subject: subject.trim() || 'Tổng hợp',
    description: description.trim(),
    durationMinutes: Math.max(1, Math.min(180, Number(durationMinutes) || 15)),
    questions,
    createdAt: initialExam?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  });

  const handleSave = () => {
    if (questions.length === 0) {
      setNotice('Vui lòng thêm ít nhất 1 câu hỏi trước khi lưu đề.');
      return;
    }
    onSave(buildCurrentExam());
  };

  const essayCount = questions.filter((q) => q.type === 'essay').length;
  const objCount = questions.length - essayCount;

  return (
    <div className="space-y-6 pb-20">
      {/* Studio Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-10 w-10 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] flex items-center justify-center hover:border-[#4A6FA5] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Trình tạo đề thi
            </h1>
            <p className="text-xs text-[#526580] dark:text-[#A9BAD3] tabular-nums">
              {questions.length} câu hỏi · {objCount} hợp lệ cho Leo Núi · {essayCount} tự luận
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={studioFileRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,.json,image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelect(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={fileBusy}
            onClick={() => studioFileRef.current?.click()}
            className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border border-[#4A6FA5] text-[#4A6FA5] dark:text-[#8FB2E5] text-xs font-bold flex items-center gap-1.5 hover:bg-[#4A6FA5]/8 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {fileBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{fileBusy ? `Đang đọc (${fileElapsedSec}s)...` : 'Tải file (PDF/DOCX)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAiGenerateModal(true)}
            className="h-10 px-3.5 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] text-[#1E3B28] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4" />
            <span>AI tạo đề</span>
          </button>
          <button
            type="button"
            onClick={() => setShowJsonPaste((v) => !v)}
            className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 hover:border-[#4A6FA5] cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-4 h-4" />
            <span>Dán JSON</span>
          </button>
          <button
            type="button"
            onClick={() => onExportExam(buildCurrentExam())}
            disabled={questions.length === 0}
            className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 hover:border-[#4A6FA5] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Xuất JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAiPanel((v) => !v)}
            className="h-10 px-3.5 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] text-[#22324A] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Tách đề bằng AI</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-10 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>Lưu đề</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#98D8AA]/20 border border-[#98D8AA]/50 px-4 py-3 text-sm font-semibold text-[#1E4D2D] dark:text-[#B9EBC7] flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* AI Exam Extractor Panel */}
      {showAiPanel && (
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#FFE066] p-6 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#D9A300]" />
                <span>Dán văn bản đề thi để AI bóc tách tự động</span>
              </h2>
              <p className="text-sm text-[#526580] dark:text-[#A9BAD3] mt-1">
                AI tự động nhận diện cả 5 dạng câu hỏi, đáp án đúng, thang điểm tự luận và chuyển công thức toán sang chuẩn LaTeX ($...$) bằng chính API Key riêng của bạn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAiPanel(false)}
              className="text-xs font-semibold text-[#526580] hover:text-[#22324A] dark:hover:text-white cursor-pointer"
            >
              Ẩn
            </button>
          </div>
          <textarea
            value={aiRawText}
            onChange={(e) => setAiRawText(e.target.value)}
            rows={7}
            placeholder="Dán nguyên văn đề thi của bạn vào đây (hỗ trợ cả câu trắc nghiệm A/B/C/D, Đúng/Sai a/b/c/d, trả lời ngắn, tự luận và công thức toán)..."
            className="w-full p-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm text-[#22324A] dark:text-[#F1F5FB] focus:outline-none focus:ring-2 focus:ring-[#FFE066]"
          />
          {aiError && (
            <p className="text-sm font-semibold text-[#B53440] dark:text-[#FF8B94]">{aiError}</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleAiParse}
              disabled={aiBusy || !aiRawText.trim()}
              className="h-11 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
            >
              {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              <span>{aiBusy ? 'Đang bóc tách...' : 'Bóc tách thành câu hỏi'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Paste JSON Panel */}
      {showJsonPaste && (
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#D4DFEE] dark:border-[#2A3A57] p-6 space-y-3">
          <h3 className="font-bold text-base">Dán mã JSON đề thi để nhập ngoại tuyến</h3>
          <textarea
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            rows={5}
            placeholder='{"title": "...", "subject": "...", "questions": [...]}'
            className="w-full p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowJsonPaste(false)}
              className="h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleImportJsonPaste}
              className="h-9 px-4 rounded-lg bg-[#4A6FA5] text-white text-xs font-bold cursor-pointer"
            >
              Nhập dữ liệu
            </button>
          </div>
        </div>
      )}

      {/* Exam Meta Card */}
      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-6 space-y-1.5">
          <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Tên đề thi</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Ôn tập Tích phân & Số phức"
            className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
          />
        </div>
        <div className="md:col-span-4 space-y-1.5">
          <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Môn học</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Toán học, Vật lý, Tiếng Anh..."
            className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
          />
        </div>
        <div className="md:col-span-2 space-y-1.5">
          <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Thời gian (phút)</label>
          <input
            type="number"
            min={1}
            max={180}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
          />
        </div>
        <div className="md:col-span-12 space-y-1.5">
          <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">Mô tả ngắn (không bắt buộc)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ghi chú phạm vi kiến thức hoặc lưu ý cho học sinh"
            className="w-full h-10 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm"
          />
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {questions.map((q, index) => (
          <div
            key={q.id}
            className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-bold text-sm text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
                  Câu {index + 1}
                </span>
                <select
                  value={q.type}
                  onChange={(e) => {
                    const nextType = e.target.value as QuestionType;
                    const base = makeEmptyQuestion(nextType);
                    updateQuestion(q.id, { ...base, id: q.id, prompt: q.prompt, points: q.points });
                  }}
                  className="h-9 px-3 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold cursor-pointer"
                >
                  {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  <span>Điểm:</span>
                  <input
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={q.points}
                    onChange={(e) => updateQuestion(q.id, { points: Number(e.target.value) || 1 })}
                    className="w-16 h-8 px-2 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] font-mono tabular-nums text-center"
                  />
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleFormatLatex(q)}
                  disabled={latexBusyId === q.id || !q.prompt.trim()}
                  className="h-8 px-3 rounded-lg bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#E7EEF9] text-[#4A6FA5] dark:text-[#8FB2E5] text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  {latexBusyId === q.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>Chuẩn hóa LaTeX</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeQuestion(q.id)}
                  className="p-2 rounded-lg text-[#526580] hover:bg-[#FF8B94]/15 hover:text-[#B53440] cursor-pointer"
                  title="Xóa câu hỏi"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Prompt + live KaTeX preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  Nội dung câu hỏi (dùng $...$ cho công thức Toán)
                </label>
                <textarea
                  rows={3}
                  value={q.prompt}
                  onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                  placeholder="VD: Tính giá trị của $\int_{0}^{1} x^2 \, dx$"
                  className="w-full p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  Xem trước công thức (KaTeX)
                </p>
                <div className="min-h-[84px] p-3 rounded-xl bg-[#FAFBFD] dark:bg-[#131C2E] border border-[#E2EAF5] dark:border-[#26344E] text-sm">
                  {q.prompt.trim() ? (
                    <MathText text={q.prompt} />
                  ) : (
                    <span className="text-[#91A3BE]">Nội dung xem trước sẽ hiển thị tại đây...</span>
                  )}
                </div>
              </div>
            </div>

            {/* Answer Editor per Question Type */}
            {(q.type === 'mcq_single' || q.type === 'mcq_multi') && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  {q.type === 'mcq_single'
                    ? 'Đánh dấu 1 đáp án đúng:'
                    : 'Đánh dấu tất cả đáp án đúng:'}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(q.options ?? []).map((opt) => {
                    const isCorrect = (q.correctOptionIds ?? []).includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border ${
                          isCorrect
                            ? 'bg-[#98D8AA]/15 border-[#6BB884]'
                            : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#D4DFEE] dark:border-[#2A3A57]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (q.type === 'mcq_single') {
                              updateQuestion(q.id, { correctOptionIds: [opt.id] });
                            } else {
                              const prev = q.correctOptionIds ?? [];
                              const next = prev.includes(opt.id)
                                ? prev.filter((id) => id !== opt.id)
                                : [...prev, opt.id];
                              updateQuestion(q.id, { correctOptionIds: next });
                            }
                          }}
                          className={`w-8 h-8 rounded-lg font-mono font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            isCorrect
                              ? 'bg-[#6BB884] text-white'
                              : 'bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-[#4A6FA5]'
                          }`}
                        >
                          {isCorrect ? <Check className="w-4 h-4" /> : opt.id}
                        </button>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => {
                            const nextOpts = (q.options ?? []).map((o) =>
                              o.id === opt.id ? { ...o, text: e.target.value } : o
                            );
                            updateQuestion(q.id, { options: nextOpts });
                          }}
                          placeholder={`Đáp án ${opt.id} (hỗ trợ $LaTeX$)`}
                          className="flex-1 bg-transparent text-sm focus:outline-none min-w-0"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {q.type === 'true_false' && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  Các mệnh đề (chọn Đúng hoặc Sai cho từng ý):
                </p>
                <div className="space-y-2">
                  {(q.subStatements ?? []).map((sub) => (
                    <div
                      key={sub.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57]"
                    >
                      <span className="font-mono font-bold text-xs text-[#4A6FA5] w-6 shrink-0">
                        {sub.id})
                      </span>
                      <input
                        type="text"
                        value={sub.text}
                        onChange={(e) => {
                          const nextSubs = (q.subStatements ?? []).map((s) =>
                            s.id === sub.id ? { ...s, text: e.target.value } : s
                          );
                          updateQuestion(q.id, { subStatements: nextSubs });
                        }}
                        placeholder={`Nội dung mệnh đề ${sub.id}`}
                        className="flex-1 bg-transparent text-sm focus:outline-none"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const nextSubs = (q.subStatements ?? []).map((s) =>
                              s.id === sub.id ? { ...s, isTrue: true } : s
                            );
                            updateQuestion(q.id, { subStatements: nextSubs });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            sub.isTrue
                              ? 'bg-[#6BB884] text-white'
                              : 'bg-white dark:bg-[#182235] text-[#526580]'
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextSubs = (q.subStatements ?? []).map((s) =>
                              s.id === sub.id ? { ...s, isTrue: false } : s
                            );
                            updateQuestion(q.id, { subStatements: nextSubs });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            !sub.isTrue
                              ? 'bg-[#FF8B94] text-white'
                              : 'bg-white dark:bg-[#182235] text-[#526580]'
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {q.type === 'short_answer' && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-9 space-y-1">
                  <label className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                    Đáp án đúng chấp nhận (cách nhau bằng dấu |)
                  </label>
                  <input
                    type="text"
                    value={(q.shortAnswers ?? []).join(' | ')}
                    onChange={(e) =>
                      updateQuestion(q.id, {
                        shortAnswers: e.target.value.split('|').map((s) => s.trim()),
                      })
                    }
                    placeholder="VD: 1/3 | 0.33 | 0,33"
                    className="w-full h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                    Sai số số học
                  </label>
                  <input
                    type="number"
                    step={0.01}
                    min={0}
                    value={q.numericTolerance ?? 0.01}
                    onChange={(e) => updateQuestion(q.id, { numericTolerance: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            )}

            {q.type === 'essay' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                    Thang điểm / Rubric chấm AI
                  </label>
                  <textarea
                    rows={3}
                    value={q.rubric ?? ''}
                    onChange={(e) => updateQuestion(q.id, { rubric: e.target.value })}
                    placeholder="VD: Nêu đúng công thức (+0.5đ), biến đổi chính xác (+1đ), kết luận đúng đơn vị (+0.5đ)"
                    className="w-full p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                    Lời giải mẫu (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={q.sampleSolution ?? ''}
                    onChange={(e) => updateQuestion(q.id, { sampleSolution: e.target.value })}
                    placeholder="Nhập lời giải tham khảo..."
                    className="w-full p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add Question Toolbar */}
      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-dashed border-[#B7C9E2] dark:border-[#334667] p-5 space-y-3">
        <p className="text-sm font-bold text-[#365480] dark:text-[#C5D6EE]">
          Thêm câu hỏi mới
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => addQuestion(t)}
              className="h-10 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#4A6FA5] hover:text-white text-[#22324A] dark:text-[#E2ECFB] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{QUESTION_TYPE_LABELS[t]}</span>
            </button>
          ))}
        </div>
      </div>

      {showAiGenerateModal && (
        <AiGenerateExamModal
          onClose={() => setShowAiGenerateModal(false)}
          onRequireKey={onRequireKey}
          onGenerated={(generated) => {
            setShowAiGenerateModal(false);
            if (!title.trim()) setTitle(generated.title);
            if (!subject.trim()) setSubject(generated.subject);
            if (generated.durationMinutes) setDurationMinutes(generated.durationMinutes);
            setQuestions((prev) => [...prev, ...generated.questions]);
            setNotice(`AI đã tạo thành công ${generated.questions.length} câu hỏi chuẩn KaTeX!`);
          }}
        />
      )}
    </div>
  );
};
