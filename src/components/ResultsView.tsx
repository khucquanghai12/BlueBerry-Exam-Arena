import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { EssayGradeResult, Question, RoomSnapshot } from '../types';
import { MathText } from './MathText';
import { BlueberryAvatar, PixelCrown } from './PixelAssets';
import {
  explainQuestionWithAi,
  generateFeedbackAtoZWithAi,
  gradeEssayWithAi,
  hasAiKey,
  type FeedbackAtoZReport,
} from '../services/aiService';
import { exportScoreboardCsv } from '../services/storage';
import { audioEngine } from '../services/audio';
import { FeedbackAtoZCard } from './FeedbackAtoZCard';

interface ResultsViewProps {
  snapshot: RoomSnapshot;
  currentPlayerId: string;
  onRetryWrong: (wrongQuestions: Question[]) => void;
  onBackToLobby: () => void;
  onGoHome: () => void;
  onEssayGraded: (targetPlayerId: string, questionId: string, grade: EssayGradeResult) => void;
  onRequireKey?: (featureName: string) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  snapshot,
  currentPlayerId,
  onRetryWrong,
  onBackToLobby,
  onGoHome,
  onEssayGraded,
  onRequireKey,
}) => {
  const isHost = snapshot.hostId === currentPlayerId;
  const [selectedPlayerId, setSelectedPlayerId] = useState(currentPlayerId);
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [gradingKey, setGradingKey] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [feedbackReport, setFeedbackReport] = useState<FeedbackAtoZReport | null>(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);

  useEffect(() => {
    audioEngine.playVictory();
    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#4A6FA5', '#6B8EBF', '#FFE066', '#98D8AA', '#FF8B94'],
    });
  }, []);

  const ranked = useMemo(() => {
    return [...snapshot.players].sort((a, b) => {
      if (snapshot.settings.mode === 'peak' && b.step !== a.step) return b.step - a.step;
      if (snapshot.settings.mode === 'race' && b.raceDistance !== a.raceDistance) {
        return b.raceDistance - a.raceDistance;
      }
      if (b.score !== a.score) return b.score - a.score;
      return (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity);
    });
  }, [snapshot.players, snapshot.settings.mode]);

  const top3 = ranked.slice(0, 3);
  const hardestQuestion = useMemo(() => {
    const withAttempts = snapshot.questionStats.filter((s) => s.attempts > 0);
    if (withAttempts.length === 0) return null;
    return withAttempts.reduce((prev, cur) => (cur.accuracy < prev.accuracy ? cur : prev));
  }, [snapshot.questionStats]);

  const activeSub =
    snapshot.submissions[selectedPlayerId] ?? snapshot.submissions[currentPlayerId];

  const wrongQuestions = useMemo(() => {
    if (!activeSub) return [];
    return snapshot.questions.filter((q) => {
      if (q.type === 'essay') return false;
      const r = activeSub.results[q.id];
      return r && !r.isCorrect;
    });
  }, [activeSub, snapshot.questions]);

  const handleExportCsv = () => {
    const rows = ranked.map((p, idx) => ({
      Hang: idx + 1,
      BietDanh: p.nickname,
      DiemSo: p.score,
      BacNui: p.step,
      SoCauDung: p.correctCount,
      SoCauSai: p.wrongCount,
      ChuoiCaoNhat: p.maxStreak,
      CanhBaoChuyenTab: p.violationsCount,
    }));
    exportScoreboardCsv(`bang-diem-${snapshot.code}.csv`, rows);
  };

  const handleCopySummary = () => {
    const modeLabel =
      snapshot.settings.mode === 'peak'
        ? 'Leo Núi Việt Quất'
        : snapshot.settings.mode === 'race'
          ? 'Đua Tốc Độ'
          : snapshot.settings.mode === 'survival'
            ? 'Sinh Tồn Đấu Trường'
            : 'Thi Thử';
    const lines = [
      `🏆 KẾT QUẢ ${snapshot.examTitle.toUpperCase()} (${modeLabel} - Phòng #${snapshot.code})`,
      ...ranked.slice(0, 15).map((p, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
        const extra =
          snapshot.settings.mode === 'peak' ? ` · Bậc ${p.step}/${snapshot.settings.mountainSteps}` : '';
        return `${medal} ${p.nickname}: ${p.score}đ (${p.correctCount} đúng / ${p.wrongCount} sai${extra})`;
      }),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleAskExplain = async (q: Question) => {
    if (!hasAiKey()) {
      onRequireKey?.('AI giải thích đáp án');
      return;
    }
    setExplainingId(q.id);
    setAiError(null);
    try {
      const text = await explainQuestionWithAi(q, activeSub?.answers[q.id]);
      setAiExplanations((prev) => ({ ...prev, [q.id]: text }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lấy lời giải thích AI.';
      if (msg === 'MISSING_AI_KEY') onRequireKey?.('AI giải thích đáp án');
      else setAiError(msg);
    } finally {
      setExplainingId(null);
    }
  };

  const handleGradeEssay = async (q: Question, playerId: string) => {
    if (!hasAiKey()) {
      onRequireKey?.('AI chấm bài tự luận');
      return;
    }
    const sub = snapshot.submissions[playerId];
    const ans = sub?.answers[q.id];
    if (!ans?.essayText?.trim() && !ans?.essayImageBase64) {
      setAiError('Thí sinh chưa nhập bài tự luận hoặc tải ảnh.');
      return;
    }
    const key = `${playerId}_${q.id}`;
    setGradingKey(key);
    setAiError(null);
    try {
      const grade = await gradeEssayWithAi({
        prompt: q.prompt,
        rubric: q.rubric,
        maxPoints: q.points,
        studentText: ans.essayText,
        imageBase64: ans.essayImageBase64,
        imageMimeType: ans.essayImageMime,
      });
      onEssayGraded(playerId, q.id, grade);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể chấm bài tự luận bằng AI.';
      if (msg === 'MISSING_AI_KEY') onRequireKey?.('AI chấm bài tự luận');
      else setAiError(msg);
    } finally {
      setGradingKey(null);
    }
  };

  // Visual podium ordering: [2nd, 1st, 3rd]
  const podiumOrder = [top3[1], top3[0], top3[2]];

  return (
    <div className="space-y-8 pb-20">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
        <div>
          <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
            Kết quả phòng #{snapshot.code} · {snapshot.examSubject}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#22324A] dark:text-[#F1F5FB] mt-0.5">
            {snapshot.examTitle}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedSummary ? (
              <Check className="w-4 h-4 text-[#4C9A65]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copiedSummary ? 'Đã chép bảng điểm' : 'Chép bảng điểm'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
          <button
            type="button"
            disabled={loadingFeedback || !activeSub}
            onClick={async () => {
              if (!activeSub) return;
              setLoadingFeedback(true);
              setAiError(null);
              try {
                const wrongList = snapshot.questions
                  .filter((q) => q.type !== 'essay' && activeSub.results[q.id] && !activeSub.results[q.id].isCorrect)
                  .slice(0, 12)
                  .map((q, idx) => `Câu sai ${idx + 1}: ${q.prompt.slice(0, 80)}`)
                  .join('; ');
                const essayList = snapshot.questions
                  .filter((q) => q.type === 'essay')
                  .map((q, idx) => {
                    const g = activeSub.results[q.id]?.essayGrade;
                    return g
                      ? `Tự luận ${idx + 1}: ${g.score}/${g.maxPoints}đ | Lỗi: ${g.mistakes.join('; ')} | Thiếu: ${g.missingKeywords.join(', ')}`
                      : `Tự luận ${idx + 1}: chưa chấm`;
                  })
                  .join('\n');
                const report = await generateFeedbackAtoZWithAi({
                  examTitle: snapshot.examTitle,
                  mcqSummary: `Đúng ${activeSub.correctCount}, sai ${activeSub.wrongCount}. ${wrongList}`,
                  essaySummary: essayList || undefined,
                  scoreText: `${activeSub.score}/${activeSub.maxScore}đ`,
                });
                setFeedbackReport(report);
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Không thể tạo nhận xét A–Z.';
                if (msg === 'MISSING_AI_KEY') onRequireKey?.('AI nhận xét & rút kinh nghiệm A–Z');
                else setAiError(msg);
              } finally {
                setLoadingFeedback(false);
              }
            }}
            className="h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loadingFeedback ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loadingFeedback ? 'Đang phân tích...' : 'Nhận xét A–Z'}</span>
          </button>
          {wrongQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => onRetryWrong(wrongQuestions)}
              className="h-10 px-4 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] text-[#22324A] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Làm lại {wrongQuestions.length} câu sai</span>
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="h-10 px-4 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] text-[#1E3B28] text-xs font-bold cursor-pointer"
            >
              Chơi lại phòng này
            </button>
          )}
          <button
            type="button"
            onClick={onGoHome}
            className="h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Thoát phòng</span>
          </button>
        </div>
      </div>

      {/* Top 3 Podium */}
      <section className="bg-gradient-to-b from-[#E5EFFB] to-white dark:from-[#16233B] dark:to-[#182235] rounded-2xl border-2 border-[#DCE6F3] dark:border-[#26344E] p-6 sm:p-8">
        <h2 className="text-center font-display font-bold text-xl text-[#22324A] dark:text-[#F1F5FB] flex items-center justify-center gap-2 mb-8">
          <Trophy className="w-5 h-5 text-[#D9A300]" />
          <span>Bục vinh danh Top 3</span>
        </h2>

        <div className="flex items-end justify-center gap-3 sm:gap-6 max-w-2xl mx-auto">
          {podiumOrder.map((p, slotIdx) => {
            const rank = slotIdx === 0 ? 2 : slotIdx === 1 ? 1 : 3;
            if (!p) {
              return <div key={`empty-${rank}`} className="w-28 sm:w-36" />;
            }
            const heights = rank === 1 ? 'h-36 bg-[#FFE066]/45' : rank === 2 ? 'h-28 bg-[#DCE6F3]' : 'h-20 bg-[#98D8AA]/35';
            return (
              <div key={p.id} className="flex flex-col items-center w-28 sm:w-40 text-center">
                {rank === 1 && <PixelCrown size={28} className="mb-1 animate-blueberry-bob" />}
                <BlueberryAvatar avatarId={p.avatarId} size={rank === 1 ? 68 : 54} />
                <p className="font-bold text-sm text-[#22324A] dark:text-[#F1F5FB] truncate max-w-full mt-2">
                  {p.nickname}
                </p>
                <p className="font-mono text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums mb-2">
                  {snapshot.settings.mode === 'peak' ? `Bậc ${p.step} · ${p.score}đ` : `${p.score} điểm`}
                </p>
                <div
                  className={`w-full ${heights} rounded-t-xl border border-[#CBD8EC] dark:border-[#2F4162] flex items-start justify-center pt-3`}
                >
                  <span className="font-mono text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
                    #{rank}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Leaderboard + Question Difficulty Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-4">
          <h2 className="font-bold text-lg text-[#22324A] dark:text-[#F1F5FB]">
            Bảng xếp hạng toàn phòng
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#526580] dark:text-[#A9BAD3] border-b border-[#DCE6F3] dark:border-[#24324A]">
                <tr>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Người chơi</th>
                  <th className="py-2 px-2 text-right">Đúng/Sai</th>
                  <th className="py-2 pl-2 text-right">Điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F9] dark:divide-[#24324A] tabular-nums">
                {ranked.map((p, idx) => (
                  <tr
                    key={p.id}
                    onClick={() => (isHost || p.id === currentPlayerId) && setSelectedPlayerId(p.id)}
                    className={`${
                      p.id === selectedPlayerId ? 'bg-[#4A6FA5]/8' : ''
                    } ${isHost || p.id === currentPlayerId ? 'cursor-pointer hover:bg-[#F4F7FC] dark:hover:bg-[#1F2C44]' : ''}`}
                  >
                    <td className="py-2.5 pr-2 font-mono font-bold text-[#526580]">{idx + 1}</td>
                    <td className="py-2.5 px-2 font-bold flex items-center gap-2">
                      <BlueberryAvatar avatarId={p.avatarId} size={28} />
                      <span className="truncate max-w-[140px]">{p.nickname}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs">
                      <span className="text-[#3C8A56]">{p.correctCount}</span> /{' '}
                      <span className="text-[#B53440]">{p.wrongCount}</span>
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">
                      {p.score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-4">
          <div>
            <h2 className="font-bold text-lg text-[#22324A] dark:text-[#F1F5FB]">
              Tỷ lệ đúng theo từng câu
            </h2>
            {hardestQuestion && (
              <p className="text-xs font-semibold text-[#B53440] dark:text-[#FF9AA2] mt-1">
                Câu khó nhất phòng: chỉ {hardestQuestion.accuracy}% thí sinh trả lời đúng
              </p>
            )}
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {snapshot.questionStats.map((stat, idx) => (
              <div key={stat.questionId} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold tabular-nums">
                  <span className="truncate max-w-[75%]">
                    Câu {idx + 1}: {stat.prompt.replace(/\$[^$]*\$/g, '[Toán]')}
                  </span>
                  <span className="font-mono font-bold">{stat.accuracy}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#E6EEF8] dark:bg-[#24324A] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      stat.accuracy >= 70
                        ? 'bg-[#6BB884]'
                        : stat.accuracy >= 40
                          ? 'bg-[#FFE066]'
                          : 'bg-[#FF8B94]'
                    }`}
                    style={{ width: `${stat.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Review & AI Grading */}
      {activeSub && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Chi tiết bài làm của {activeSub.nickname}
            </h2>
            <p className="text-sm font-mono font-bold text-[#4A6FA5] dark:text-[#8FB2E5] tabular-nums">
              {activeSub.score} / {activeSub.maxScore} điểm
            </p>
          </div>

          {aiError && (
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-4 py-3 text-sm font-semibold text-[#9E2A35] dark:text-[#FFB3BA]">
              {aiError}
            </div>
          )}

          <div className="space-y-4">
            {snapshot.questions.map((q, idx) => {
              const res = activeSub.results[q.id];
              const ans = activeSub.answers[q.id];
              const essayGrade = res?.essayGrade;
              const isGrading = gradingKey === `${activeSub.playerId}_${q.id}`;
              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      {q.type !== 'essay' &&
                        (res?.isCorrect ? (
                          <CheckCircle2 className="w-5 h-5 text-[#4C9A65]" />
                        ) : (
                          <XCircle className="w-5 h-5 text-[#D95362]" />
                        ))}
                      <span>
                        Câu {idx + 1} · {res?.earnedPoints ?? 0}/{q.points} điểm
                      </span>
                    </div>

                    <div className="flex gap-2">
                      {q.type === 'essay' ? (
                        <button
                          type="button"
                          disabled={isGrading}
                          onClick={() => handleGradeEssay(q, activeSub.playerId)}
                          className="h-9 px-3.5 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] text-[#22324A] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isGrading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>{essayGrade ? 'Chấm lại AI' : 'Chấm tự luận AI'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={explainingId === q.id}
                          onClick={() => handleAskExplain(q)}
                          className="h-9 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] hover:bg-[#E7EEF9] text-[#4A6FA5] dark:text-[#8FB2E5] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {explainingId === q.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>AI giải thích</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-sm sm:text-base font-semibold">
                    <MathText text={q.prompt} />
                  </div>

                  {q.type === 'essay' && (
                    <div className="space-y-3 bg-[#F4F7FC] dark:bg-[#101726] p-4 rounded-xl">
                      <p className="text-xs font-bold text-[#526580]">Bài làm của học sinh:</p>
                      <p className="text-sm whitespace-pre-wrap">
                        {ans?.essayText || '(Không có văn bản)'}
                      </p>
                      {ans?.essayImageBase64 && (
                        <img
                          src={ans.essayImageBase64}
                          alt="Bài làm viết tay"
                          className="max-h-64 rounded-lg border border-[#DCE6F3]"
                        />
                      )}
                    </div>
                  )}

                  {essayGrade && (
                    <div className="rounded-xl bg-[#98D8AA]/15 border border-[#6BB884]/40 p-4 space-y-3 text-sm">
                      <p className="font-bold text-[#1E4D2D] dark:text-[#B9EBC7]">
                        Kết quả chấm AI: {essayGrade.score} / {essayGrade.maxPoints} điểm
                      </p>
                      <div className="space-y-1.5">
                        {essayGrade.breakdown.map((b, bi) => (
                          <div key={bi} className="text-xs flex justify-between gap-4 border-b border-[#6BB884]/20 pb-1">
                            <span>
                              <strong>{b.criterion}:</strong> <MathText text={b.comment} />
                            </span>
                            <span className="font-mono font-bold shrink-0">
                              {b.earned}/{b.max}
                            </span>
                          </div>
                        ))}
                      </div>
                      {essayGrade.mistakes.length > 0 && (
                        <p className="text-xs">
                          <strong>Lỗi sai cần lưu ý:</strong> {essayGrade.mistakes.join('; ')}
                        </p>
                      )}
                      {essayGrade.missingKeywords.length > 0 && (
                        <p className="text-xs">
                          <strong>Từ khóa còn thiếu:</strong> {essayGrade.missingKeywords.join(', ')}
                        </p>
                      )}
                      <div className="text-xs">
                        <strong>Lời giải chuẩn:</strong> <MathText text={essayGrade.modelAnswer} />
                      </div>
                      <p className="text-xs italic text-[#365480] dark:text-[#C5D6EE]">
                        “{essayGrade.encouragement}”
                      </p>
                    </div>
                  )}

                  {(aiExplanations[q.id] || q.explanation) && (
                    <div className="rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A] p-4 text-sm">
                      <p className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] mb-1">
                        Giải thích chi tiết
                      </p>
                      <MathText text={aiExplanations[q.id] || q.explanation || ''} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {feedbackReport && (
        <section>
          <FeedbackAtoZCard report={feedbackReport} />
        </section>
      )}
    </div>
  );
};
