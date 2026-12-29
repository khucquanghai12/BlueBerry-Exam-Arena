import React from 'react';
import { BookmarkPlus, Gamepad2, Loader2, User, X } from 'lucide-react';
import type { Exam, SharedExam } from '../types';
import { MathText } from './MathText';

interface ImportSharedExamModalProps {
  loading: boolean;
  error: string | null;
  sharedExam: SharedExam | null;
  saving: boolean;
  onSaveToLibrary: (exam: Exam) => void;
  onSaveAndPlay: (exam: Exam) => void;
  onClose: () => void;
}

export const ImportSharedExamModal: React.FC<ImportSharedExamModalProps> = ({
  loading,
  error,
  sharedExam,
  saving,
  onSaveToLibrary,
  onSaveAndPlay,
  onClose,
}) => {
  const buildExamCopy = (s: SharedExam): Exam => {
    const now = Date.now();
    return {
      id: `exam_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: s.title,
      subject: s.subject,
      description: s.description
        ? `${s.description} (Chia sẻ bởi ${s.authorName})`
        : `Chia sẻ bởi ${s.authorName}`,
      durationMinutes: s.durationMinutes,
      questions: s.questions,
      createdAt: now,
      updatedAt: now,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#DCE6F3] dark:border-[#26344E] p-6 space-y-5 shadow-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
          <div>
            <p className="text-xs font-bold text-[#3E8255] dark:text-[#98D8AA]">
              Bộ đề được chia sẻ qua Link
            </p>
            <h3 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] mt-0.5">
              {sharedExam ? sharedExam.title : 'Đang mở bộ đề...'}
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

        {loading && (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm font-semibold text-[#526580]">
            <Loader2 className="w-7 h-7 animate-spin text-[#4A6FA5]" />
            <span>Đang tải nội dung bộ đề chia sẻ...</span>
          </div>
        )}

        {!loading && error && (
          <div className="space-y-4 py-4">
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-4 py-3 text-sm font-semibold text-[#9E2A35] dark:text-[#FFB3BA]">
              {error}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile w-full h-11 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white text-xs font-bold cursor-pointer"
            >
              Về trang chủ
            </button>
          </div>
        )}

        {!loading && sharedExam && (
          <>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
              <span className="flex items-center gap-1 bg-[#F4F7FC] dark:bg-[#101726] px-2.5 py-1 rounded-lg">
                <User className="w-3.5 h-3.5 text-[#4A6FA5]" />
                {sharedExam.authorName}
              </span>
              <span className="bg-[#F4F7FC] dark:bg-[#101726] px-2.5 py-1 rounded-lg">
                {sharedExam.subject || 'Tổng hợp'}
              </span>
              <span className="bg-[#E8F7EC] dark:bg-[#172820] text-[#1E4D2D] dark:text-[#98D8AA] px-2.5 py-1 rounded-lg">
                {sharedExam.questions.length} câu hỏi
              </span>
              <span className="bg-[#F4F7FC] dark:bg-[#101726] px-2.5 py-1 rounded-lg">
                {sharedExam.durationMinutes} phút
              </span>
            </div>

            <div className="overflow-y-auto space-y-2.5 flex-1 pr-1">
              <p className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                Xem trước câu hỏi ({Math.min(3, sharedExam.questions.length)}/{sharedExam.questions.length}):
              </p>
              {sharedExam.questions.slice(0, 3).map((q, idx) => (
                <div
                  key={q.id || idx}
                  className="p-3.5 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A] text-sm"
                >
                  <p className="text-xs font-bold text-[#4A6FA5] mb-1">Câu {idx + 1}</p>
                  <div className="line-clamp-3">
                    <MathText text={q.prompt} />
                  </div>
                </div>
              ))}
              {sharedExam.questions.length > 3 && (
                <p className="text-xs font-semibold text-center text-[#6B7E99] py-1">
                  ...và {sharedExam.questions.length - 3} câu hỏi khác khi bạn lưu về kho đề.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[#EDF2F9] dark:border-[#24324A]">
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveToLibrary(buildExamCopy(sharedExam))}
                className="btn-tactile h-11 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>{saving ? 'Đang lưu...' : 'Lưu vào kho đề'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveAndPlay(buildExamCopy(sharedExam))}
                className="btn-tactile h-11 px-4 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] border-[#4D9465] text-[#1E3B28] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>Lưu &amp; Mở phòng Leo Núi</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
