import React from 'react';
import { BookOpen, CheckCircle2, Compass, Lightbulb, Target, AlertTriangle } from 'lucide-react';
import type { FeedbackAtoZReport } from '../services/aiService';
import { MathText } from './MathText';

interface FeedbackAtoZCardProps {
  report: FeedbackAtoZReport;
  title?: string;
}

export const FeedbackAtoZCard: React.FC<FeedbackAtoZCardProps> = ({ report, title }) => {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#F4F8FF] to-[#EEF9F1] dark:from-[#121E33] dark:to-[#13251D] border-2 border-[#4A6FA5]/40 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C6DAF2] dark:border-[#284066] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#4A6FA5] text-white flex items-center justify-center shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
              {title || 'AI Nhận xét & Rút kinh nghiệm từ A–Z'}
            </h4>
            <p className="text-[11px] font-semibold text-[#526580] dark:text-[#A9BAD3]">
              Phân tích lỗi sai, bài học trọng tâm và kế hoạch cải thiện điểm số
            </p>
          </div>
        </div>
        {report.overallRating && (
          <span className="px-3 py-1 rounded-xl bg-[#FFE066] text-[#22324A] text-xs font-extrabold shrink-0">
            {report.overallRating}
          </span>
        )}
      </div>

      {report.summary && (
        <div className="text-sm text-[#22324A] dark:text-[#E8EFFA] leading-relaxed bg-white/80 dark:bg-[#101726]/70 rounded-xl p-3.5 border border-[#DCE6F3] dark:border-[#26344E]">
          <MathText text={report.summary} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {report.strengths.length > 0 && (
          <div className="rounded-xl bg-white/85 dark:bg-[#101726]/75 border border-[#6BB884]/40 p-3.5 space-y-2">
            <p className="text-xs font-extrabold text-[#1E4D2D] dark:text-[#98D8AA] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Điểm mạnh đã làm tốt</span>
            </p>
            <ul className="space-y-1.5 text-xs text-[#22324A] dark:text-[#E8EFFA]">
              {report.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#4C9A65] font-bold">•</span>
                  <span>
                    <MathText text={s} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {report.mistakesAndCauses.length > 0 && (
          <div className="rounded-xl bg-white/85 dark:bg-[#101726]/75 border border-[#FF8B94]/50 p-3.5 space-y-2">
            <p className="text-xs font-extrabold text-[#9E2A35] dark:text-[#FFB3BA] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Lỗi sai &amp; nguyên nhân</span>
            </p>
            <ul className="space-y-1.5 text-xs text-[#22324A] dark:text-[#E8EFFA]">
              {report.mistakesAndCauses.map((m, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#DC2626] font-bold">•</span>
                  <span>
                    <MathText text={m} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {report.lessonsAtoZ.length > 0 && (
        <div className="rounded-xl bg-white/90 dark:bg-[#101726]/80 border border-[#C6DAF2] dark:border-[#284066] p-4 space-y-2.5">
          <p className="text-xs font-extrabold text-[#4A6FA5] dark:text-[#8FB2E5] flex items-center gap-1.5">
            <Compass className="w-4 h-4" />
            <span>Bài học rút kinh nghiệm từ A–Z</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {report.lessonsAtoZ.map((item, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#F4F7FC] dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-3 space-y-1"
              >
                <p className="text-xs font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
                  {item.step}
                </p>
                <div className="text-xs text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                  <MathText text={item.lesson} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {report.reviewTopics.length > 0 && (
          <div className="rounded-xl bg-white/85 dark:bg-[#101726]/75 border border-[#E0A100]/40 p-3.5 space-y-2">
            <p className="text-xs font-extrabold text-[#8A6500] dark:text-[#FFE066] flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" />
              <span>Kiến thức cần ôn ngay</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {report.reviewTopics.map((topic, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-[#FFF7D6] dark:bg-[#2B2410] text-[#5A4200] dark:text-[#FFE066] text-[11px] font-bold"
                >
                  <MathText text={topic} />
                </span>
              ))}
            </div>
          </div>
        )}

        {report.nextExamPlan.length > 0 && (
          <div className="rounded-xl bg-white/85 dark:bg-[#101726]/75 border border-[#4A6FA5]/35 p-3.5 space-y-2">
            <p className="text-xs font-extrabold text-[#365480] dark:text-[#8FB2E5] flex items-center gap-1.5">
              <Target className="w-4 h-4" />
              <span>Mục tiêu cho lần thi tiếp theo</span>
            </p>
            <ol className="list-decimal list-inside space-y-1 text-xs text-[#22324A] dark:text-[#E8EFFA]">
              {report.nextExamPlan.map((step, idx) => (
                <li key={idx}>
                  <MathText text={step} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
};
