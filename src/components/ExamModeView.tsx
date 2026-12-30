import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Flag,
  ImagePlus,
  Loader2,
  LogOut,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AnswerValue, Question, RoomSnapshot } from '../types';
import { MathText } from './MathText';
import { BlueberryAvatar } from './PixelAssets';
import { clearDraftAnswers, loadDraftAnswers, saveDraftAnswers } from '../services/storage';
import { audioEngine } from '../services/audio';
import { hasAiKey, splitAndGradePaperEssaysWithAi } from '../services/aiService';
import { compressImageFile, cropNormalizedRegion } from '../services/omrEngine';

interface ExamModeViewProps {
  snapshot: RoomSnapshot;
  currentPlayerId: string;
  onProgress: (index: number, answeredCount: number) => void;
  onViolation: (reason: 'tab_switch' | 'fullscreen_exit' | 'window_blur') => void;
  onSubmit: (answers: Record<string, AnswerValue>) => void;
  onHostEndExam: () => void;
  onLeaveRoom?: () => void;
  onRequireKey?: (featureName: string) => void;
}

function isQuestionAnswered(q: Question, ans: AnswerValue | undefined): boolean {
  if (!ans) return false;
  if (q.type === 'mcq_single' || q.type === 'mcq_multi') {
    return (ans.selectedOptionIds?.length ?? 0) > 0;
  }
  if (q.type === 'true_false') {
    const subs = q.subStatements ?? [];
    const map = ans.trueFalseMap ?? {};
    return subs.some((s) => typeof map[s.id] === 'boolean');
  }
  if (q.type === 'short_answer') {
    return Boolean(ans.shortText?.trim());
  }
  return Boolean(ans.essayText?.trim() || ans.essayImageBase64);
}

export const ExamModeView: React.FC<ExamModeViewProps> = ({
  snapshot,
  currentPlayerId,
  onProgress,
  onViolation,
  onSubmit,
  onHostEndExam,
  onLeaveRoom,
  onRequireKey,
}) => {
  const isHost = snapshot.hostId === currentPlayerId;
  const me = snapshot.players.find((p) => p.id === currentPlayerId);
  const questions = snapshot.questions;

  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(() =>
    loadDraftAnswers(snapshot.code)
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [focusMode, setFocusMode] = useState(false);
  const [showHostMonitor, setShowHostMonitor] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [antiCheatToast, setAntiCheatToast] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  // Hybrid plain-paper essay photo auto-crop state
  const [paperPages, setPaperPages] = useState<Array<{ id: string; name: string; src: string }>>([]);
  const [splittingPaper, setSplittingPaper] = useState(false);
  const [paperNotice, setPaperNotice] = useState<string | null>(null);
  const [paperError, setPaperError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const paperInputRef = useRef<HTMLInputElement>(null);
  const autoSubmittedRef = useRef(false);

  const currentQuestion = questions[currentIndex];
  const essayQuestions = useMemo(
    () => questions.filter((q) => q.type === 'essay'),
    [questions]
  );

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q, answers[q.id])).length,
    [questions, answers]
  );

  // Persist draft answers automatically
  useEffect(() => {
    saveDraftAnswers(snapshot.code, answers);
  }, [snapshot.code, answers]);

  // Report progress to Host
  useEffect(() => {
    if (!me?.submitted) {
      onProgress(currentIndex, answeredCount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, answeredCount]);

  // Synchronized countdown timer
  useEffect(() => {
    const tick = () => {
      if (!snapshot.endsAt) return;
      const rem = Math.max(0, Math.floor((snapshot.endsAt - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem === 0 && !me?.submitted && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        clearDraftAnswers(snapshot.code);
        onSubmit(answers);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [snapshot.endsAt, me?.submitted, answers, onSubmit, snapshot.code]);

  // Anti-cheat detection (tab switch / fullscreen exit)
  useEffect(() => {
    if (!snapshot.settings.antiCheatEnabled || isHost || me?.submitted) return;

    const handleVisibility = () => {
      if (document.hidden) {
        onViolation('tab_switch');
        setAntiCheatToast('Cảnh báo: Bạn vừa rời khỏi tab thi! Hệ thống đã ghi nhận cho chủ phòng.');
        audioEngine.playWrong();
      }
    };

    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        onViolation('fullscreen_exit');
        setAntiCheatToast('Lưu ý: Bạn vừa thoát chế độ toàn màn hình.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, [snapshot.settings.antiCheatEnabled, isHost, me?.submitted, onViolation]);

  // Keyboard shortcuts: A/B/C/D or 1/2/3/4, F to flag, arrows to navigate
  useEffect(() => {
    if (me?.submitted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!currentQuestion) return;

      const key = e.key.toLowerCase();
      if (key === 'arrowright') {
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (key === 'arrowleft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (key === 'f') {
        setFlaggedIds((prev) => ({ ...prev, [currentQuestion.id]: !prev[currentQuestion.id] }));
      } else if (currentQuestion.type === 'mcq_single' || currentQuestion.type === 'mcq_multi') {
        const idxMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
        const optIdx = idxMap[key];
        const opt = optIdx !== undefined ? currentQuestion.options?.[optIdx] : undefined;
        if (opt) {
          audioEngine.playPop();
          toggleOption(currentQuestion, opt.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleOption = (q: Question, optionId: string) => {
    setAnswers((prev) => {
      const existing = prev[q.id]?.selectedOptionIds ?? [];
      if (q.type === 'mcq_single') {
        return { ...prev, [q.id]: { ...prev[q.id], selectedOptionIds: [optionId] } };
      }
      const next = existing.includes(optionId)
        ? existing.filter((id) => id !== optionId)
        : [...existing, optionId];
      return { ...prev, [q.id]: { ...prev[q.id], selectedOptionIds: next } };
    });
  };

  const setTrueFalse = (qId: string, subId: string, val: boolean) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        trueFalseMap: { ...(prev[qId]?.trueFalseMap ?? {}), [subId]: val },
      },
    }));
  };

  const handleImageUpload = (qId: string, file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      setAnswers((prev) => ({
        ...prev,
        [qId]: {
          ...prev[qId],
          essayImageBase64: result,
          essayImageMime: file.type,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddPaperPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPaperError(null);
    setPaperNotice(null);
    const next: Array<{ id: string; name: string; src: string }> = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/')) continue;
      try {
        const compressed = await compressImageFile(f, 1500, 0.88);
        next.push({
          id: `paper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: f.name,
          src: compressed,
        });
      } catch {
        // ignore unreadable image
      }
    }
    setPaperPages((prev) => [...prev, ...next]);
  };

  const handleAutoCropPaperEssays = async () => {
    if (paperPages.length === 0 || essayQuestions.length === 0) return;
    if (!hasAiKey()) {
      if (onRequireKey) {
        onRequireKey('AI tự cắt tờ giấy tự luận trong bài thi');
      } else {
        setPaperError('Chưa gắn API Key AI. Hãy vào Cài đặt AI trên thanh đầu trang để dán Key.');
      }
      return;
    }

    setPaperError(null);
    setPaperNotice(null);
    setSplittingPaper(true);
    try {
      const items = await splitAndGradePaperEssaysWithAi({
        essayQuestions,
        pages: paperPages.map((p, idx) => ({
          base64: p.src,
          mimeType: 'image/jpeg',
          label: `Trang ${idx + 1}`,
        })),
        mode: 'split_only',
      });

      const updates: Record<string, AnswerValue> = {};
      let matchedCount = 0;

      for (const item of items) {
        if (!item.found) continue;
        const page = paperPages[item.pageIndex];
        if (!page) continue;
        const cropped = item.box2d
          ? await cropNormalizedRegion(page.src, item.box2d, 18)
          : page.src;
        updates[item.questionId] = {
          ...(answers[item.questionId] ?? {}),
          essayImageBase64: cropped,
          essayImageMime: 'image/jpeg',
          essayText: item.transcription?.trim() || answers[item.questionId]?.essayText || '',
        };
        matchedCount++;
      }

      if (matchedCount === 0) {
        setPaperError(
          'AI chưa tách được câu tự luận nào trong ảnh. Hãy chụp rõ hơn và ghi rõ “Câu 1: ...”, “Câu 2: ...” trên giấy nhé!'
        );
      } else {
        setAnswers((prev) => ({ ...prev, ...updates }));
        setPaperNotice(
          `Đã tự cắt & ghép xong ${matchedCount}/${essayQuestions.length} câu tự luận từ giấy vào bài làm! Bạn có thể kiểm tra từng câu bên dưới trước khi nộp.`
        );
        audioEngine.playCorrect();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi AI cắt ảnh giấy tự luận.';
      if (msg === 'MISSING_AI_KEY' && onRequireKey) {
        onRequireKey('AI tự cắt tờ giấy tự luận trong bài thi');
      } else {
        setPaperError(msg);
      }
    } finally {
      setSplittingPaper(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleFinalSubmit = () => {
    clearDraftAnswers(snapshot.code);
    setConfirmSubmit(false);
    onSubmit(answers);
  };

  const timerUrgent = remainingSec > 0 && remainingSec <= 120;
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  if (me?.submitted && !isHost) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-5">
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-8 space-y-4 shadow-sm">
          <BlueberryAvatar avatarId={me.avatarId} size={76} className="mx-auto animate-blueberry-bob" />
          <h2 className="text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
            Đã nộp bài thành công!
          </h2>
          <p className="text-sm text-[#526580] dark:text-[#A9BAD3]">
            Hệ thống đã ghi nhận bài làm của bạn. Đang chờ chủ phòng kết thúc để công bố bảng điểm, biểu đồ phân tích và chấm tự luận AI.
          </p>
          <p className="font-mono text-sm font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
            Đã trả lời {answeredCount}/{questions.length} câu
          </p>
          {onLeaveRoom && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="btn-tactile h-11 px-5 rounded-xl bg-white dark:bg-[#101726] border-2 border-[#FF8B94] border-b-[#D96570] text-[#B53440] dark:text-[#FF9AA2] text-sm font-bold inline-flex items-center gap-2 hover:bg-[#FF8B94]/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Thoát phòng về Trang chủ</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-20">
      {/* Top Exam Bar */}
      <div className="sticky top-2 z-30 bg-white/95 dark:bg-[#182235]/95 backdrop-blur rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="min-w-0">
          <h1 className="font-bold text-sm sm:text-base text-[#22324A] dark:text-[#F1F5FB] truncate max-w-[260px] sm:max-w-sm">
            {snapshot.examTitle}
          </h1>
          <p className="text-xs text-[#526580] dark:text-[#A9BAD3] tabular-nums">
            Đã làm {answeredCount}/{questions.length} ({progressPct}%) · Tự động lưu nháp
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl font-mono text-base font-bold tabular-nums flex items-center gap-1.5 ${
              timerUrgent
                ? 'bg-[#FF8B94]/20 text-[#B53440] dark:text-[#FF9AA2]'
                : 'bg-[#F4F7FC] dark:bg-[#101726] text-[#22324A] dark:text-[#F1F5FB]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimer(remainingSec)}</span>
          </div>

          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            title="Chế độ Tập trung (ẩn bảng câu hỏi)"
            className="h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {focusMode ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{focusMode ? 'Hiện bảng' : 'Focus'}</span>
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => setShowHostMonitor((v) => !v)}
              className="h-10 px-3 rounded-xl bg-[#FFE066] text-[#22324A] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">Giám sát</span>
              {snapshot.violations.length > 0 && (
                <span className="font-mono">({snapshot.violations.length})</span>
              )}
            </button>
          )}

          {!me?.submitted && (
            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Nộp bài</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-[#DCE6F3] dark:bg-[#24324A] overflow-hidden">
        <div
          className="h-full bg-[#4A6FA5] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {antiCheatToast && (
        <div className="rounded-xl bg-[#FF8B94]/20 border border-[#FF8B94]/50 px-4 py-3 text-sm font-bold text-[#9E2A35] dark:text-[#FFB3BA] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{antiCheatToast}</span>
          </span>
          <button type="button" onClick={() => setAntiCheatToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Host Live Monitoring Drawer */}
      {isHost && showHostMonitor && (
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#FFE066] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#D99B00]" />
              <span>Bảng giám sát phòng thi trực tiếp</span>
            </h2>
            <button
              type="button"
              onClick={onHostEndExam}
              className="h-9 px-4 rounded-xl bg-[#FF8B94] hover:bg-[#F2747E] text-[#401217] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Kết thúc &amp; thu bài tất cả</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#526580] dark:text-[#A9BAD3] border-b border-[#DCE6F3] dark:border-[#24324A]">
                <tr>
                  <th className="py-2 pr-4">Thí sinh</th>
                  <th className="py-2 px-3">Tiến độ</th>
                  <th className="py-2 px-3">Trạng thái</th>
                  <th className="py-2 pl-3 text-right">Cảnh báo chuyển tab</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F9] dark:divide-[#24324A] tabular-nums">
                {snapshot.players.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-bold flex items-center gap-2">
                      <BlueberryAvatar avatarId={p.avatarId} size={26} />
                      <span>{p.nickname}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {p.answeredCount}/{questions.length}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-semibold">
                      {p.submitted ? 'Đã nộp bài' : `Đang làm câu ${p.currentQuestionIndex + 1}`}
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right font-mono font-bold ${
                        p.violationsCount > 0 ? 'text-[#B53440] dark:text-[#FF8B94]' : 'text-[#6B7E99]'
                      }`}
                    >
                      {p.violationsCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {snapshot.violations.length > 0 && (
            <div className="pt-3 border-t border-[#EDF2F9] dark:border-[#24324A] space-y-1 max-h-32 overflow-y-auto text-xs">
              {snapshot.violations.slice(-8).reverse().map((v) => (
                <p key={v.id} className="text-[#9E2A35] dark:text-[#FFB3BA]">
                  <span className="font-mono">
                    {new Date(v.timestamp).toLocaleTimeString('vi-VN')}
                  </span>{' '}
                  · <strong>{v.nickname}</strong>:{' '}
                  {v.reason === 'tab_switch' ? 'Chuyển tab trình duyệt' : 'Thoát toàn màn hình'}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Question Stage + Navigator */}
      <div className={`grid grid-cols-1 gap-6 ${focusMode ? '' : 'lg:grid-cols-12'}`}>
        <div className={`${focusMode ? 'max-w-4xl mx-auto w-full' : 'lg:col-span-8'} space-y-5`}>
          {currentQuestion && (
            <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-4">
                <div>
                  <p className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
                    Câu {currentIndex + 1} / {questions.length} · {currentQuestion.points} điểm ·{' '}
                    {currentQuestion.type === 'mcq_single'
                      ? 'Chọn 1 đáp án'
                      : currentQuestion.type === 'mcq_multi'
                        ? 'Chọn nhiều đáp án'
                        : currentQuestion.type === 'true_false'
                          ? 'Đúng / Sai từng mệnh đề'
                          : currentQuestion.type === 'short_answer'
                            ? 'Trả lời ngắn'
                            : 'Tự luận'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFlaggedIds((prev) => ({
                      ...prev,
                      [currentQuestion.id]: !prev[currentQuestion.id],
                    }))
                  }
                  className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    flaggedIds[currentQuestion.id]
                      ? 'bg-[#FFE066] text-[#22324A]'
                      : 'bg-[#F4F7FC] dark:bg-[#101726] text-[#526580] dark:text-[#A9BAD3]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{flaggedIds[currentQuestion.id] ? 'Đã đánh dấu' : 'Đánh dấu'}</span>
                </button>
              </div>

              <div className="text-base sm:text-lg font-semibold text-[#22324A] dark:text-[#F1F5FB] leading-relaxed">
                <MathText text={currentQuestion.prompt} />
              </div>

              {/* Answer Input */}
              {(currentQuestion.type === 'mcq_single' || currentQuestion.type === 'mcq_multi') && (
                <div className="grid grid-cols-1 gap-3">
                  {(currentQuestion.options ?? []).map((opt, idx) => {
                    const selected = (answers[currentQuestion.id]?.selectedOptionIds ?? []).includes(opt.id);
                    const letter = ['A', 'B', 'C', 'D', 'E', 'F'][idx] ?? opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          audioEngine.playPop();
                          toggleOption(currentQuestion, opt.id);
                        }}
                        className={`w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition-all cursor-pointer ${
                          selected
                            ? 'border-[#4A6FA5] bg-[#4A6FA5]/10 dark:bg-[#4A6FA5]/20'
                            : 'border-[#E2EAF5] dark:border-[#26344E] bg-[#FAFBFD] dark:bg-[#101726] hover:border-[#6B8EBF]'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg font-mono font-bold text-sm flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#4A6FA5] text-white'
                              : 'bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-[#4A6FA5]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="pt-0.5 text-sm sm:text-base text-[#22324A] dark:text-[#E8EFFA]">
                          <MathText text={opt.text} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'true_false' && (
                <div className="space-y-2.5">
                  {(currentQuestion.subStatements ?? []).map((sub) => {
                    const val = answers[currentQuestion.id]?.trueFalseMap?.[sub.id];
                    return (
                      <div
                        key={sub.id}
                        className="p-4 rounded-xl border border-[#DCE6F3] dark:border-[#26344E] bg-[#FAFBFD] dark:bg-[#101726] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="text-sm sm:text-base flex items-start gap-2">
                          <span className="font-mono font-bold text-[#4A6FA5] shrink-0">
                            {sub.id})
                          </span>
                          <MathText text={sub.text} />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setTrueFalse(currentQuestion.id, sub.id, true)}
                            className={`h-9 px-4 rounded-lg text-xs font-bold cursor-pointer ${
                              val === true
                                ? 'bg-[#6BB884] text-white'
                                : 'bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-[#526580]'
                            }`}
                          >
                            Đúng
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrueFalse(currentQuestion.id, sub.id, false)}
                            className={`h-9 px-4 rounded-lg text-xs font-bold cursor-pointer ${
                              val === false
                                ? 'bg-[#FF8B94] text-white'
                                : 'bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-[#526580]'
                            }`}
                          >
                            Sai
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'short_answer' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                    Nhập đáp án (số hoặc từ khóa ngắn):
                  </label>
                  <input
                    type="text"
                    value={answers[currentQuestion.id]?.shortText ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQuestion.id]: {
                          ...prev[currentQuestion.id],
                          shortText: e.target.value,
                        },
                      }))
                    }
                    placeholder="Ví dụ: 12.5 hoặc Hà Nội"
                    className="w-full h-12 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2F4162] font-mono text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
                  />
                </div>
              )}

              {currentQuestion.type === 'essay' && (
                <div className="space-y-4">
                  {/* Hybrid mode recommendation box: do TN on screen, write all TL on 1 plain sheet */}
                  <div className="rounded-2xl bg-[#EEF4FC] dark:bg-[#101B2E] border-2 border-[#C6DAF2] dark:border-[#284066] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs sm:text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-[#4A6FA5]" />
                          <span>Mẹo thi nhanh: Làm hết tự luận ra 1 tờ giấy thường</span>
                        </p>
                        <p className="text-[11px] font-semibold text-[#526580] dark:text-[#A9BAD3]">
                          Không cần in mẫu! Viết rõ “Câu 1: …”, “Câu 2: …” trên giấy rồi chụp ảnh (1 hoặc nhiều mặt) — AI sẽ tự cắt từng câu &amp; ghép vào đúng bài làm để chấm.
                        </p>
                      </div>
                      <input
                        ref={paperInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          handleAddPaperPhotos(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => paperInputRef.current?.click()}
                        className="btn-tactile h-9 px-3.5 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#C9D7EA] border-b-[#9FB5D1] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#4A6FA5]" />
                        <span>Chụp / Thêm ảnh tờ giấy ({paperPages.length})</span>
                      </button>
                      {paperPages.length > 0 && (
                        <button
                          type="button"
                          disabled={splittingPaper}
                          onClick={handleAutoCropPaperEssays}
                          className="btn-tactile h-9 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {splittingPaper ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {splittingPaper
                              ? 'AI đang cắt từng câu...'
                              : `AI tự cắt & ghép (${essayQuestions.length} câu TL)`}
                          </span>
                        </button>
                      )}
                    </div>

                    {paperPages.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {paperPages.map((p, idx) => (
                          <div
                            key={p.id}
                            className="relative w-16 h-20 rounded-lg overflow-hidden border border-[#C9D7EA] bg-white shrink-0"
                          >
                            <img src={p.src} alt={`Trang giấy ${idx + 1}`} className="w-full h-full object-cover" />
                            <span className="absolute bottom-0 inset-x-0 bg-[#1E293B]/75 text-white text-[9px] font-bold text-center py-0.5">
                              Trang {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPaperPages((prev) => prev.filter((item) => item.id !== p.id))}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#DC2626] text-white flex items-center justify-center cursor-pointer"
                              title="Xóa ảnh"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {paperNotice && (
                      <p className="text-xs font-bold text-[#1E4D2D] dark:text-[#98D8AA] bg-[#E8F7EC] dark:bg-[#152B1E] rounded-lg px-3 py-2">
                        {paperNotice}
                      </p>
                    )}
                    {paperError && (
                      <p className="text-xs font-bold text-[#9E2A35] dark:text-[#FFB3BA] bg-[#FF8B94]/15 rounded-lg px-3 py-2">
                        {paperError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                      Hoặc gõ trực tiếp / chỉnh lại nội dung AI đọc được cho câu này:
                    </label>
                    <textarea
                      rows={6}
                      value={answers[currentQuestion.id]?.essayText ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: {
                            ...prev[currentQuestion.id],
                            essayText: e.target.value,
                          },
                        }))
                      }
                      placeholder="Nhập lập luận và kết quả của bạn..."
                      className="w-full p-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2F4162] text-sm focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(currentQuestion.id, f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2F4162] text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Tải ảnh bài làm viết tay</span>
                    </button>
                    {answers[currentQuestion.id]?.essayImageBase64 && (
                      <button
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: {
                              ...prev[currentQuestion.id],
                              essayImageBase64: undefined,
                              essayImageMime: undefined,
                            },
                          }))
                        }
                        className="text-xs font-bold text-[#B53440] underline cursor-pointer"
                      >
                        Gỡ ảnh
                      </button>
                    )}
                  </div>

                  {answers[currentQuestion.id]?.essayImageBase64 && (
                    <div className="rounded-xl overflow-hidden border border-[#DCE6F3] max-w-md">
                      <img
                        src={answers[currentQuestion.id]?.essayImageBase64}
                        alt="Ảnh bài làm tự luận viết tay"
                        className="w-full h-auto object-contain bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Navigation Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-[#EDF2F9] dark:border-[#24324A]">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="h-11 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Câu trước</span>
                </button>
                <span className="hidden sm:inline text-xs text-[#6B7E99]">
                  Phím tắt: A/B/C/D · F đánh dấu · ← → chuyển câu
                </span>
                <button
                  type="button"
                  disabled={currentIndex === questions.length - 1}
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="h-11 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <span>Câu sau</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Question Palette Sidebar */}
        {!focusMode && (
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                Bảng câu hỏi
              </h2>
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const answered = isQuestionAnswered(q, answers[q.id]);
                  const flagged = Boolean(flaggedIds[q.id]);
                  const active = idx === currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`relative h-10 rounded-lg font-mono text-sm font-bold tabular-nums cursor-pointer transition-all ${
                        active
                          ? 'ring-2 ring-[#4A6FA5] bg-[#4A6FA5] text-white'
                          : flagged
                            ? 'bg-[#FFE066] text-[#22324A]'
                            : answered
                              ? 'bg-[#98D8AA]/40 text-[#1E4D2D] dark:text-[#C8F2D4]'
                              : 'bg-[#F4F7FC] dark:bg-[#101726] text-[#526580] dark:text-[#A9BAD3]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#526580] dark:text-[#A9BAD3] pt-2 border-t border-[#EDF2F9] dark:border-[#24324A]">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#6BB884]" /> Đã làm
                </span>
                <span className="flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 text-[#D99B00]" /> Đánh dấu
                </span>
              </div>

              {essayQuestions.length > 0 && (
                <div className="pt-3 border-t border-[#EDF2F9] dark:border-[#24324A] space-y-2">
                  <p className="text-[11px] font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">
                    Phần tự luận ({essayQuestions.length} câu) — Làm giấy chụp 1 lần
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const firstEssayIdx = questions.findIndex((q) => q.type === 'essay');
                      if (firstEssayIdx >= 0) setCurrentIndex(firstEssayIdx);
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-[#EEF4FC] dark:bg-[#101B2E] border border-[#C6DAF2] dark:border-[#284066] text-xs font-bold text-[#22324A] dark:text-[#E8EFFA] flex items-center justify-center gap-1.5 hover:border-[#4A6FA5] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#4A6FA5]" />
                    <span>Chụp tờ giấy tự luận &amp; AI cắt</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Confirm Submit Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 bg-[#1B2B44]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Xác nhận nộp bài?
            </h3>
            <p className="text-sm text-[#526580] dark:text-[#A9BAD3] tabular-nums">
              Bạn đã trả lời <strong>{answeredCount}/{questions.length}</strong> câu hỏi. Sau khi nộp sẽ không thể chỉnh sửa.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="h-10 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] text-sm font-bold cursor-pointer"
              >
                Tiếp tục làm
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="h-10 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-sm font-bold cursor-pointer"
              >
                Nộp ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
