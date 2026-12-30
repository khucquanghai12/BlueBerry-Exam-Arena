import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  Printer,
  ScanLine,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { EssayGradeResult, Exam, Question } from '../types';
import {
  buildOmrLayout,
  buildPrintableSheetsHtml,
  compressImageFile,
  cropNormalizedRegion,
  detectSheetCorners,
  extractEssayCropFromWarped,
  MCQ_LETTERS,
  readOmrSheetBubbles,
  warpSheetToCanonical,
  type OmrScanResult,
  type Point2D,
} from '../services/omrEngine';
import {
  generateFeedbackAtoZWithAi,
  hasAiKey,
  splitAndGradePaperEssaysWithAi,
  type FeedbackAtoZReport,
} from '../services/aiService';
import { exportScoreboardCsv } from '../services/storage';
import { CornerAdjuster } from './CornerAdjuster';
import { FeedbackAtoZCard } from './FeedbackAtoZCard';
import { MathText } from './MathText';

interface OmrSheetScannerModalProps {
  exam: Exam;
  onClose: () => void;
  onRequireKey: (featureName: string) => void;
}

interface EssayPageUpload {
  id: string;
  fileName: string;
  rawSrc: string;
  corners: [Point2D, Point2D, Point2D, Point2D];
  foundCount: number;
  croppedSrc?: string;
  detectedSheetNo?: number | null;
}

interface CroppedEssayResult {
  question: Question;
  found: boolean;
  pageIndex: number;
  croppedImageUrl?: string;
  transcription: string;
  grade?: EssayGradeResult;
}

function getCorrectLetterForQuestion(q: Question): string | undefined {
  if (q.type !== 'mcq_single' || !q.options || !q.correctOptionIds?.[0]) return undefined;
  const idx = q.options.findIndex((o) => o.id === q.correctOptionIds![0]);
  return idx >= 0 && idx < 4 ? MCQ_LETTERS[idx] : undefined;
}

export const OmrSheetScannerModal: React.FC<OmrSheetScannerModalProps> = ({
  exam,
  onClose,
  onRequireKey,
}) => {
  const mcqQuestions = useMemo(
    () => exam.questions.filter((q) => q.type === 'mcq_single'),
    [exam.questions]
  );
  const tfQuestions = useMemo(
    () => exam.questions.filter((q) => q.type === 'true_false'),
    [exam.questions]
  );
  const shortQuestions = useMemo(
    () => exam.questions.filter((q) => q.type === 'short_answer'),
    [exam.questions]
  );
  const essayQuestions = useMemo(
    () => exam.questions.filter((q) => q.type === 'essay'),
    [exam.questions]
  );

  const [activeTab, setActiveTab] = useState<'print' | 'scan' | 'key'>('print');
  const [printExamCode, setPrintExamCode] = useState('101');
  const [printMcqCount, setPrintMcqCount] = useState(() =>
    mcqQuestions.length > 0 ? Math.min(40, mcqQuestions.length) : tfQuestions.length === 0 && shortQuestions.length === 0 ? 12 : 0
  );
  const [printTfCount, setPrintTfCount] = useState(() => Math.min(8, tfQuestions.length));
  const [printShortCount, setPrintShortCount] = useState(() => Math.min(6, shortQuestions.length));
  const [printEssaySheets, setPrintEssaySheets] = useState(() =>
    essayQuestions.length > 0 ? Math.min(4, Math.max(1, Math.ceil(essayQuestions.length / 2))) : 1
  );

  const printIframeRef = useRef<HTMLIFrameElement>(null);
  const omrInputRef = useRef<HTMLInputElement>(null);
  const essayInputRef = useRef<HTMLInputElement>(null);

  // Page 1 OMR scan state
  const [omrImageSrc, setOmrImageSrc] = useState<string | null>(null);
  const [omrCorners, setOmrCorners] = useState<[Point2D, Point2D, Point2D, Point2D] | null>(null);
  const [omrFoundCount, setOmrFoundCount] = useState<number>(0);
  const [omrScanning, setOmrScanning] = useState(false);
  const [omrResult, setOmrResult] = useState<OmrScanResult | null>(null);

  // Page 2+ Essay scan state
  const [essayPages, setEssayPages] = useState<EssayPageUpload[]>([]);
  const [croppingEssays, setCroppingEssays] = useState(false);
  const [gradingEssays, setGradingEssays] = useState(false);
  const [essayResults, setEssayResults] = useState<CroppedEssayResult[]>([]);
  const [feedbackReport, setFeedbackReport] = useState<FeedbackAtoZReport | null>(null);
  const [generatingFeedback, setGeneratingFeedback] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const layout = useMemo(
    () =>
      buildOmrLayout({
        mcqCount: printMcqCount,
        tfCount: printTfCount,
        shortCount: printShortCount,
      }),
    [printMcqCount, printTfCount, printShortCount]
  );

  const printableHtml = useMemo(
    () =>
      buildPrintableSheetsHtml({
        examTitle: exam.title,
        examCode: printExamCode,
        mcqCount: printMcqCount,
        tfCount: printTfCount,
        shortCount: printShortCount,
        essaySheetCount: printEssaySheets,
      }),
    [exam.title, printExamCode, printMcqCount, printTfCount, printShortCount, printEssaySheets]
  );

  const handlePrintSheets = () => {
    const iframe = printIframeRef.current;
    if (!iframe) return;
    iframe.onload = () => {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) return;
      const readyPromise = (doc as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
      Promise.resolve(readyPromise)
        .catch(() => {})
        .finally(() => {
          window.setTimeout(() => {
            try {
              win.focus();
              win.print();
            } catch {
              handleDownloadHtml();
            }
          }, 220);
        });
    };
    iframe.srcdoc = printableHtml;
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phieu-to-blueberry-${printExamCode || '101'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOmrFileSelect = async (file: File) => {
    setScanError(null);
    setOmrResult(null);
    try {
      const compressed = await compressImageFile(file, 1600, 0.9);
      const det = await detectSheetCorners(compressed);
      setOmrImageSrc(compressed);
      setOmrCorners(det.corners);
      setOmrFoundCount(det.foundCount);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Không thể đọc ảnh phiếu tô.');
    }
  };

  const handleRedetectOmrCorners = async () => {
    if (!omrImageSrc) return;
    const det = await detectSheetCorners(omrImageSrc);
    setOmrCorners(det.corners);
    setOmrFoundCount(det.foundCount);
  };

  const handleScanOmr = async () => {
    if (!omrImageSrc || !omrCorners) return;
    setScanError(null);
    setOmrScanning(true);
    try {
      const warped = await warpSheetToCanonical(omrImageSrc, omrCorners);
      const correctLetters = Array.from({ length: printMcqCount }, (_, idx) => {
        const q = mcqQuestions[idx];
        return q ? getCorrectLetterForQuestion(q) : undefined;
      });
      const correctTfKeys = Array.from({ length: printTfCount }, (_, idx) => {
        const q = tfQuestions[idx];
        if (!q?.subStatements) return undefined;
        const map: Record<string, boolean> = {};
        q.subStatements.forEach((s) => {
          map[s.id] = s.isTrue;
        });
        return map;
      });
      const correctShortKeys = Array.from({ length: printShortCount }, (_, idx) => {
        const q = shortQuestions[idx];
        return q?.shortAnswers;
      });
      const result = readOmrSheetBubbles(
        warped,
        layout,
        correctLetters,
        correctTfKeys,
        correctShortKeys
      );
      setOmrResult(result);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Quét phiếu tô thất bại.');
    } finally {
      setOmrScanning(false);
    }
  };

  const handleAddEssayFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setScanError(null);
    const added: EssayPageUpload[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const compressed = await compressImageFile(file, 1500, 0.88);
        const det = await detectSheetCorners(compressed);
        added.push({
          id: `essay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          rawSrc: compressed,
          corners: det.corners,
          foundCount: det.foundCount,
        });
      } catch {
        // skip unreadable image
      }
    }
    setEssayPages((prev) => [...prev, ...added]);
  };

  const handleCropAllEssayPages = async (): Promise<EssayPageUpload[]> => {
    setCroppingEssays(true);
    try {
      const updated: EssayPageUpload[] = [];
      for (const page of essayPages) {
        const warped = await warpSheetToCanonical(page.rawSrc, page.corners);
        const { croppedDataUrl, sheetNumber } = extractEssayCropFromWarped(warped, layout);
        updated.push({
          ...page,
          croppedSrc: croppedDataUrl,
          detectedSheetNo: sheetNumber,
        });
      }
      setEssayPages(updated);
      return updated;
    } finally {
      setCroppingEssays(false);
    }
  };

  const handleAiCropAndGradeEssays = async () => {
    if (essayPages.length === 0) {
      setScanError('Hãy tải ít nhất 1 ảnh tờ tự luận trước khi bấm AI cắt & chấm.');
      return;
    }
    if (essayQuestions.length === 0) {
      setScanError('Đề này chưa có câu tự luận nào để chấm điểm.');
      return;
    }
    if (!hasAiKey()) {
      onRequireKey('AI tự cắt & chấm tờ tự luận');
      return;
    }

    setScanError(null);
    setGradingEssays(true);
    try {
      // Step 1: 4-corner perspective warp & crop writing area from every essay sheet
      const warpedPages = await handleCropAllEssayPages();

      // Step 2: Send all cropped sheets to user's BYOK AI API to split by question & grade
      const aiItems = await splitAndGradePaperEssaysWithAi({
        essayQuestions,
        pages: warpedPages.map((p, idx) => ({
          base64: p.croppedSrc || p.rawSrc,
          mimeType: 'image/jpeg',
          label: `Tờ ${p.detectedSheetNo ?? idx + 1}`,
        })),
        mode: 'split_and_grade',
      });

      // Step 3: Crop exact question regions out of the perspective-corrected sheet images
      const built: CroppedEssayResult[] = [];
      for (const item of aiItems) {
        const q = essayQuestions.find((eq) => eq.id === item.questionId);
        if (!q) continue;
        let croppedImageUrl: string | undefined;
        const sourcePage = warpedPages[item.pageIndex];
        const sourceImg = sourcePage?.croppedSrc || sourcePage?.rawSrc;
        if (item.found && sourceImg && item.box2d) {
          croppedImageUrl = await cropNormalizedRegion(sourceImg, item.box2d, 16);
        } else if (item.found && sourceImg) {
          croppedImageUrl = sourceImg;
        }
        built.push({
          question: q,
          found: item.found,
          pageIndex: item.pageIndex,
          croppedImageUrl,
          transcription: item.transcription,
          grade: item.grade,
        });
      }
      setEssayResults(built);

      // Step 4: Automatically generate A–Z feedback & lessons learned right after AI grades!
      setGeneratingFeedback(true);
      try {
        const essaySum = built
          .map(
            (r, i) =>
              `Câu TL ${i + 1}: ${r.grade ? `${r.grade.score}/${r.grade.maxPoints}đ` : 'Chưa chấm'}` +
              (r.grade?.mistakes?.length ? ` | Lỗi: ${r.grade.mistakes.join('; ')}` : '') +
              (r.grade?.missingKeywords?.length ? ` | Thiếu ý: ${r.grade.missingKeywords.join(', ')}` : '')
          )
          .join('\n');
        const mcqSum = omrResult
          ? `Đúng ${omrResult.correctCount}/${printMcqCount}, sai ${omrResult.wrongCount}, bỏ trống ${omrResult.blankCount}. ` +
            omrResult.rows
              .filter((row) => row.isCorrect === false)
              .slice(0, 12)
              .map((row) => `Câu ${row.number} (chọn ${row.pickedLetter ?? 'trống'}, đúng ${row.correctLetter ?? '?'})`)
              .join('; ')
          : '';
        const newEssayScore = built.reduce((s, r) => s + (r.grade?.score ?? 0), 0);
        const totalScoreText = `${Number((mcqEarned + newEssayScore).toFixed(2))}/${Number(
          ((omrResult ? mcqMax : 0) + essayMax).toFixed(2)
        )}đ`;
        const report = await generateFeedbackAtoZWithAi({
          examTitle: exam.title,
          mcqSummary: mcqSum || undefined,
          essaySummary: essaySum || undefined,
          scoreText: totalScoreText,
        });
        setFeedbackReport(report);
      } catch {
        // Keep grading results even if feedback summary fails transiently
      } finally {
        setGeneratingFeedback(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi AI cắt & chấm bài tự luận.';
      if (msg === 'MISSING_AI_KEY') {
        onRequireKey('AI tự cắt & chấm tờ tự luận');
      } else {
        setScanError(msg);
      }
    } finally {
      setGradingEssays(false);
    }
  };

  // Scoring Summary (All 4 Parts!)
  const mcqEarned = useMemo(() => {
    if (!omrResult) return 0;
    let sum = 0;
    omrResult.rows.forEach((row) => {
      if (row.isCorrect) sum += mcqQuestions[row.questionIndex]?.points ?? 1;
    });
    return Number(sum.toFixed(2));
  }, [omrResult, mcqQuestions]);

  const mcqMax = useMemo(
    () =>
      Number(
        mcqQuestions
          .slice(0, printMcqCount)
          .reduce((acc, q) => acc + (q.points ?? 1), 0)
          .toFixed(2)
      ),
    [mcqQuestions, printMcqCount]
  );

  const tfEarned = useMemo(() => {
    if (!omrResult) return 0;
    let sum = 0;
    omrResult.tfReadings.forEach((card) => {
      const q = tfQuestions[card.questionIndex];
      const maxPts = q?.points ?? 1;
      // Vietnam THPT 2025 stepped weighting: 1/4=10%, 2/4=25%, 3/4=50%, 4/4=100%
      const c = card.correctSubCount;
      const ratio = c === 4 ? 1 : c === 3 ? 0.5 : c === 2 ? 0.25 : c === 1 ? 0.1 : 0;
      sum += maxPts * ratio;
    });
    return Number(sum.toFixed(2));
  }, [omrResult, tfQuestions]);

  const tfMax = useMemo(
    () =>
      Number(
        tfQuestions
          .slice(0, printTfCount)
          .reduce((acc, q) => acc + (q.points ?? 1), 0)
          .toFixed(2)
      ),
    [tfQuestions, printTfCount]
  );

  const shortEarned = useMemo(() => {
    if (!omrResult) return 0;
    let sum = 0;
    omrResult.shortReadings.forEach((card) => {
      if (card.isCorrect) sum += shortQuestions[card.questionIndex]?.points ?? 1;
    });
    return Number(sum.toFixed(2));
  }, [omrResult, shortQuestions]);

  const shortMax = useMemo(
    () =>
      Number(
        shortQuestions
          .slice(0, printShortCount)
          .reduce((acc, q) => acc + (q.points ?? 1), 0)
          .toFixed(2)
      ),
    [shortQuestions, printShortCount]
  );

  const objectiveEarned = Number((mcqEarned + tfEarned + shortEarned).toFixed(2));
  const objectiveMax = Number((mcqMax + tfMax + shortMax).toFixed(2));

  const essayEarned = useMemo(
    () => Number(essayResults.reduce((acc, r) => acc + (r.grade?.score ?? 0), 0).toFixed(2)),
    [essayResults]
  );

  const essayMax = useMemo(
    () => Number(essayQuestions.reduce((acc, q) => acc + (q.points ?? 1), 0).toFixed(2)),
    [essayQuestions]
  );

  const missingEssayPagesWarning =
    omrResult?.essayPagesShaded !== null &&
    omrResult?.essayPagesShaded !== undefined &&
    omrResult.essayPagesShaded > essayPages.length;

  const handleExportScanCsv = () => {
    exportScoreboardCsv(
      `ket-qua-quet-${omrResult?.examCode || 'omr'}-${omrResult?.studentId || 'hs'}.csv`,
      [
        {
          MaDe: omrResult?.examCode ?? '',
          SBD: omrResult?.studentId ?? '',
          SoToTuLuanTo: omrResult?.essayPagesShaded ?? '',
          SoToDaQuet: essayPages.length,
          P1_TNDung: omrResult?.correctCount ?? 0,
          P1_Diem: mcqEarned,
          P2_DS_YDung: omrResult?.tfCorrectSubCount ?? 0,
          P2_Diem: tfEarned,
          P3_TLN_Dung: omrResult?.shortCorrectCount ?? 0,
          P3_Diem: shortEarned,
          P4_DiemTuLuan: essayEarned,
          TongDiem: Number((objectiveEarned + essayEarned).toFixed(2)),
        },
      ]
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#142238]/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[92vh] bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#EDF2F9] dark:border-[#24324A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#4A6FA5]/12 text-[#4A6FA5] flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#22324A] dark:text-[#F1F5FB] truncate">
                Phiếu tô 4 góc &amp; Quét bài tự luận AI
              </h2>
              <p className="text-xs text-[#526580] dark:text-[#A9BAD3] truncate">
                {exam.title} · {mcqQuestions.length} câu TN · {essayQuestions.length} câu Tự luận
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] flex items-center justify-center text-[#526580] hover:text-[#22324A] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#EDF2F9] dark:border-[#24324A] shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('print')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'print'
                ? 'border-[#4A6FA5] text-[#4A6FA5] dark:text-[#8FB2E5]'
                : 'border-transparent text-[#6B7E99] hover:text-[#22324A]'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>1. In phiếu tô (4 góc)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'scan'
                ? 'border-[#4A6FA5] text-[#4A6FA5] dark:text-[#8FB2E5]'
                : 'border-transparent text-[#6B7E99] hover:text-[#22324A]'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>2. Quét &amp; Chấm đa mặt</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('key')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'key'
                ? 'border-[#4A6FA5] text-[#4A6FA5] dark:text-[#8FB2E5]'
                : 'border-transparent text-[#6B7E99] hover:text-[#22324A]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Đáp án chuẩn</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: PRINTABLE SHEET */}
          {activeTab === 'print' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] p-4 space-y-3.5">
                  <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                    Cấu hình phiếu in A4
                  </h3>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                      Mã đề mặc định (3 chữ số)
                    </span>
                    <input
                      type="text"
                      maxLength={3}
                      value={printExamCode}
                      onChange={(e) => setPrintExamCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      placeholder="101"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] font-mono text-sm font-bold"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                      Phần I — Trắc nghiệm A/B/C/D (0–40)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={printMcqCount}
                      onChange={(e) =>
                        setPrintMcqCount(Math.max(0, Math.min(40, Number(e.target.value) || 0)))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] font-mono text-sm font-bold"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                        Phần II — Đúng/Sai (0–8)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={8}
                        value={printTfCount}
                        onChange={(e) =>
                          setPrintTfCount(Math.max(0, Math.min(8, Number(e.target.value) || 0)))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] font-mono text-sm font-bold"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                        Phần III — TL ngắn (0–6)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        value={printShortCount}
                        onChange={(e) =>
                          setPrintShortCount(Math.max(0, Math.min(6, Number(e.target.value) || 0)))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] font-mono text-sm font-bold"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                      Phần IV — Số tờ tự luận (dòng chấm ~0,8 cm)
                    </span>
                    <select
                      value={printEssaySheets}
                      onChange={(e) => setPrintEssaySheets(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-sm font-bold cursor-pointer"
                    >
                      <option value={0}>0 tờ (Không tự luận)</option>
                      <option value={1}>1 tờ tự luận (1 mặt)</option>
                      <option value={2}>2 tờ tự luận (2 mặt)</option>
                      <option value={3}>3 tờ tự luận</option>
                      <option value={4}>4 tờ tự luận</option>
                    </select>
                  </label>

                  <div className="rounded-xl bg-[#EEF4FC] dark:bg-[#162338] border border-[#C6DAF2] dark:border-[#284066] p-3 text-[11px] font-semibold text-[#3A4D68] dark:text-[#C5D6EE] leading-relaxed">
                    <strong>Mẹo quét siêu chuẩn:</strong> Phiếu có sẵn <strong>4 ô vuông đen</strong> ở 4 góc (giống Azota) và khung <strong>Số tờ tự luận (0/1/2/3/4+)</strong>. Học sinh làm tự luận 2 tờ trở lên nhớ tô đậm ô <strong>“2 tờ”</strong> (hoặc số tờ tương ứng) và đánh số “Tờ số” ở góc trên.
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handlePrintSheets}
                      className="btn-tactile h-11 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>In phiếu A4 / Lưu PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadHtml}
                      className="h-10 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tải file phiếu (.html in offline)</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="rounded-2xl border-2 border-[#DCE6F3] dark:border-[#2A3A57] bg-[#E8EEF7] dark:bg-[#101726] p-3 overflow-hidden">
                  <p className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3] mb-2">
                    Xem trước mẫu in A4 ({1 + printEssaySheets} trang · cuộn để xem các tờ tự luận)
                  </p>
                  <iframe
                    title="Xem trước phiếu tô Blueberry"
                    srcDoc={printableHtml}
                    className="w-full h-[540px] rounded-xl bg-white border border-[#C9D7EA]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SCAN & GRADE */}
          {activeTab === 'scan' && (
            <div className="space-y-6">
              {scanError && (
                <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-4 py-3 text-sm font-semibold text-[#9E2A35] dark:text-[#FFB3BA] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* STEP 1: OMR PAGE 1 */}
              <section className="rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#22324A] dark:text-[#F1F5FB]">
                      Mặt 1 — Quét Phiếu tô trắc nghiệm (chỉ quét ô tô)
                    </h3>
                    <p className="text-xs text-[#526580] dark:text-[#A9BAD3]">
                      Tự đọc Mã đề, SBD, Số tờ tự luận &amp; {printMcqCount} câu A/B/C/D bằng 4 ô vuông góc
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={omrInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleOmrFileSelect(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => omrInputRef.current?.click()}
                      className="btn-tactile h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>{omrImageSrc ? 'Đổi ảnh phiếu tô' : 'Chụp / Tải ảnh phiếu tô'}</span>
                    </button>
                  </div>
                </div>

                {omrImageSrc && omrCorners && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    <div className="space-y-3">
                      <CornerAdjuster
                        imageSrc={omrImageSrc}
                        corners={omrCorners}
                        foundCount={omrFoundCount}
                        onChange={setOmrCorners}
                        onAutoRedetect={handleRedetectOmrCorners}
                      />
                      <button
                        type="button"
                        disabled={omrScanning}
                        onClick={handleScanOmr}
                        className="btn-tactile w-full h-11 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] border-[#4D9465] text-[#1E3B28] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {omrScanning ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ScanLine className="w-4 h-4" />
                        )}
                        <span>{omrScanning ? 'Đang phẳng hóa & chấm...' : 'Phẳng hóa & Chấm ô tô'}</span>
                      </button>
                    </div>

                    {omrResult ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-2.5">
                            <p className="text-[10px] font-bold text-[#6B7E99]">Mã đề</p>
                            <p className="font-mono text-base font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
                              {omrResult.examCode}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-2.5">
                            <p className="text-[10px] font-bold text-[#6B7E99]">SBD</p>
                            <p className="font-mono text-base font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
                              {omrResult.studentId}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-2.5">
                            <p className="text-[10px] font-bold text-[#6B7E99]">Số tờ TL tô</p>
                            <p className="font-mono text-base font-extrabold text-[#6D28D9] dark:text-[#C4B5FD]">
                              {omrResult.essayPagesShaded === null
                                ? 'Chưa tô'
                                : omrResult.essayPagesShaded === 4
                                  ? '4+ tờ'
                                  : `${omrResult.essayPagesShaded} tờ`}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#E8F7EC] dark:bg-[#152B1E] border border-[#6BB884]/50 p-2.5">
                            <p className="text-[10px] font-bold text-[#2D7A47]">TN đúng</p>
                            <p className="font-mono text-base font-extrabold text-[#1E4D2D] dark:text-[#98D8AA]">
                              {omrResult.correctCount}/{printMcqCount}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl overflow-hidden border border-[#C9D7EA] bg-white max-h-72">
                          <img
                            src={omrResult.annotatedImageUrl}
                            alt="Kết quả nhận diện ô tô"
                            className="w-full h-full object-contain max-h-72"
                          />
                        </div>

                        {omrResult.rows.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold text-[#526580]">Phần I — A/B/C/D ({omrResult.correctCount}/{omrResult.rows.length} đúng)</p>
                            <div className="max-h-36 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {omrResult.rows.map((r) => (
                                <div
                                  key={r.number}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold flex items-center justify-between ${
                                    r.isCorrect
                                      ? 'bg-[#E8F7EC] border-[#6BB884]/50 text-[#1E4D2D]'
                                      : r.status !== 'ok'
                                        ? 'bg-[#FFF7D6] border-[#E0A100]/50 text-[#6B4E00]'
                                        : 'bg-[#FF8B94]/15 border-[#FF8B94]/50 text-[#9E2A35]'
                                  }`}
                                >
                                  <span>{r.number}.</span>
                                  <span>
                                    {r.status === 'blank' ? 'Trống' : r.status === 'multi' ? 'Tô ≥2' : r.pickedLetter}
                                    {r.correctLetter && !r.isCorrect ? ` (${r.correctLetter})` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {omrResult.tfReadings.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold text-[#526580]">
                              Phần II — Đúng/Sai ({omrResult.tfCorrectSubCount}/{omrResult.tfTotalSubCount} ý đúng · {tfEarned}/{tfMax}đ)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {omrResult.tfReadings.map((c) => (
                                <div
                                  key={c.number}
                                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] text-[11px] font-mono flex items-center justify-between gap-2"
                                >
                                  <span className="font-bold">Câu {c.number}:</span>
                                  <span className="flex gap-1.5">
                                    {c.items.map((sub) => (
                                      <span
                                        key={sub.subId}
                                        className={`px-1 rounded font-bold ${
                                          sub.isCorrect
                                            ? 'bg-[#E8F7EC] text-[#1E4D2D]'
                                            : 'bg-[#FF8B94]/20 text-[#9E2A35]'
                                        }`}
                                      >
                                        {sub.subId}:{sub.picked === null ? '?' : sub.picked ? 'Đ' : 'S'}
                                      </span>
                                    ))}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {omrResult.shortReadings.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold text-[#526580]">
                              Phần III — Trả lời ngắn ({omrResult.shortCorrectCount}/{omrResult.shortReadings.length} đúng · {shortEarned}/{shortMax}đ)
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {omrResult.shortReadings.map((s) => (
                                <div
                                  key={s.number}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold flex items-center justify-between ${
                                    s.isCorrect
                                      ? 'bg-[#E8F7EC] border-[#6BB884]/50 text-[#1E4D2D]'
                                      : 'bg-[#FF8B94]/15 border-[#FF8B94]/50 text-[#9E2A35]'
                                  }`}
                                >
                                  <span>Câu {s.number}:</span>
                                  <span>{s.value || 'Trống'}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#C9D7EA] dark:border-[#2F4162] p-8 text-center text-xs font-semibold text-[#6B7E99]">
                        Căn 4 góc tròn khớp 4 ô vuông đen rồi bấm <strong>“Phẳng hóa &amp; Chấm ô tô”</strong> để xem kết quả khoanh xanh/đỏ trực tiếp trên ảnh!
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Missing essay sheets warning */}
              {missingEssayPagesWarning && (
                <div className="rounded-xl bg-[#FFF7D6] border border-[#E0A100] px-4 py-3 text-xs sm:text-sm font-bold text-[#6B4E00] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Học sinh đã tô <strong>{omrResult?.essayPagesShaded === 4 ? '≥4' : omrResult?.essayPagesShaded} tờ tự luận</strong> trên phiếu nhưng bạn mới tải lên{' '}
                    <strong>{essayPages.length} ảnh</strong>! Nhớ quét đủ các mặt/tờ nhé.
                  </span>
                </div>
              )}

              {/* STEP 2: ESSAY SHEETS (MULTI-PAGE!) */}
              <section className="rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#22324A] dark:text-[#F1F5FB]">
                      Mặt 2+ — Quét các tờ tự luận (hỗ trợ 2, 3, 4+ tờ)
                    </h3>
                    <p className="text-xs text-[#526580] dark:text-[#A9BAD3]">
                      Cắt khung bên trong 4 góc vuông đen → AI tự cắt từng câu &amp; chấm điểm theo thang điểm đề
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={essayInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleAddEssayFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => essayInputRef.current?.click()}
                      className="btn-tactile h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#C9D7EA] border-b-[#9FB5D1] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-[#4A6FA5]" />
                      <span>Thêm ảnh tờ tự luận ({essayPages.length})</span>
                    </button>
                    {essayPages.length > 0 && (
                      <button
                        type="button"
                        disabled={gradingEssays || croppingEssays}
                        onClick={handleAiCropAndGradeEssays}
                        className="btn-tactile h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {gradingEssays || croppingEssays ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                        <span>
                          {gradingEssays ? 'AI đang cắt & chấm...' : 'AI tự cắt từng câu & chấm'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {essayQuestions.length === 0 && (
                  <p className="text-xs font-semibold text-[#6B7E99]">
                    Đề thi này chưa có câu tự luận nào. Bạn vẫn có thể thêm câu tự luận trong mục <strong>Tạo đề</strong> để AI chấm.
                  </p>
                )}

                {essayPages.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {essayPages.map((p, idx) => (
                      <div
                        key={p.id}
                        className="rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#22324A] dark:text-[#F1F5FB] truncate">
                            Ảnh {idx + 1}: {p.fileName}
                            {p.detectedSheetNo ? ` (Tờ #${p.detectedSheetNo})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEssayPages((prev) => prev.filter((item) => item.id !== p.id))}
                            className="p-1 text-[#B53440] hover:bg-[#FF8B94]/15 rounded-lg cursor-pointer"
                            title="Xóa ảnh"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <CornerAdjuster
                          imageSrc={p.rawSrc}
                          corners={p.corners}
                          foundCount={p.foundCount}
                          label="Căn 4 góc tờ tự luận"
                          onChange={(next) =>
                            setEssayPages((prev) =>
                              prev.map((item) => (item.id === p.id ? { ...item, corners: next } : item))
                            )
                          }
                          onAutoRedetect={async () => {
                            const det = await detectSheetCorners(p.rawSrc);
                            setEssayPages((prev) =>
                              prev.map((item) =>
                                item.id === p.id
                                  ? { ...item, corners: det.corners, foundCount: det.foundCount }
                                  : item
                              )
                            );
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Cropped & Graded Essay Results */}
                {essayResults.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h4 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                      Kết quả AI tự cắt &amp; chấm từng câu tự luận
                    </h4>
                    {essayResults.map((res, idx) => (
                      <div
                        key={res.question.id}
                        className="rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#4A6FA5]">
                              Câu tự luận {idx + 1} · {res.found ? `Đã cắt từ Ảnh ${res.pageIndex + 1}` : 'Chưa thấy trên ảnh'}
                            </p>
                            <div className="text-sm font-semibold text-[#22324A] dark:text-[#F1F5FB]">
                              <MathText text={res.question.prompt} />
                            </div>
                          </div>
                          {res.grade && (
                            <span className="font-mono text-base font-extrabold px-3 py-1 rounded-xl bg-[#E8F7EC] text-[#1E4D2D] shrink-0">
                              {res.grade.score}/{res.grade.maxPoints}đ
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {res.croppedImageUrl && (
                            <div className="rounded-xl overflow-hidden border border-[#DCE6F3] bg-[#F8FAFC]">
                              <img
                                src={res.croppedImageUrl}
                                alt={`Ảnh cắt câu tự luận ${idx + 1}`}
                                className="w-full h-auto object-contain max-h-60"
                              />
                            </div>
                          )}
                          <div className="space-y-2 text-xs">
                            {res.transcription && (
                              <div className="rounded-lg bg-[#F4F7FC] dark:bg-[#101726] p-2.5">
                                <p className="font-bold text-[#526580] mb-1">AI đọc chữ viết tay:</p>
                                <div className="text-[#22324A] dark:text-[#E8EFFA]">
                                  <MathText text={res.transcription} />
                                </div>
                              </div>
                            )}
                            {res.grade?.breakdown && res.grade.breakdown.length > 0 && (
                              <div className="space-y-1">
                                {res.grade.breakdown.map((b, bi) => (
                                  <div
                                    key={bi}
                                    className="flex items-start justify-between gap-2 text-[11px] bg-[#FAFBFD] dark:bg-[#101726] rounded-lg px-2.5 py-1.5"
                                  >
                                    <span className="text-[#3A4D68] dark:text-[#C5D6EE]">
                                      <strong>{b.criterion}:</strong> {b.comment}
                                    </span>
                                    <span className="font-mono font-bold text-[#1E4D2D] shrink-0">
                                      {b.earned}/{b.max}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {res.grade?.mistakes && res.grade.mistakes.length > 0 && (
                              <p className="text-[11px] text-[#9E2A35] dark:text-[#FFB3BA] font-semibold">
                                Lưu ý lỗi: {res.grade.mistakes.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Combined Total Score Card */}
              {(omrResult || essayResults.length > 0) && (
                <div className="rounded-2xl bg-[#EEF4FC] dark:bg-[#101B2E] border-2 border-[#4A6FA5] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-5">
                    <div>
                      <p className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                        Điểm Trắc nghiệm (P.I–III)
                      </p>
                      <p className="font-mono text-xl font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
                        {objectiveEarned}/{objectiveMax}đ
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                        Điểm Tự luận AI
                      </p>
                      <p className="font-mono text-xl font-extrabold text-[#22324A] dark:text-[#F1F5FB]">
                        {essayEarned}/{essayMax}đ
                      </p>
                    </div>
                    <div className="pl-4 border-l border-[#C6DAF2] dark:border-[#284066]">
                      <p className="text-[11px] font-bold text-[#4A6FA5]">TỔNG ĐIỂM (P.I–IV)</p>
                      <p className="font-mono text-2xl font-extrabold text-[#4A6FA5] dark:text-[#8FB2E5]">
                        {Number((objectiveEarned + essayEarned).toFixed(2))}/{Number((objectiveMax + essayMax).toFixed(2))}đ
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={generatingFeedback}
                      onClick={async () => {
                        setGeneratingFeedback(true);
                        setScanError(null);
                        try {
                          const essaySum = essayResults
                            .map(
                              (r, i) =>
                                `Câu TL ${i + 1}: ${r.grade ? `${r.grade.score}/${r.grade.maxPoints}đ` : 'Chưa chấm'}` +
                                (r.grade?.mistakes?.length ? ` | Lỗi: ${r.grade.mistakes.join('; ')}` : '')
                            )
                            .join('\n');
                          const mcqParts: string[] = [];
                          if (omrResult?.rows.length) {
                            mcqParts.push(
                              `P.I đúng ${omrResult.correctCount}/${omrResult.rows.length}. ` +
                                omrResult.rows
                                  .filter((row) => row.isCorrect === false)
                                  .slice(0, 10)
                                  .map((row) => `Câu ${row.number} (chọn ${row.pickedLetter ?? 'trống'}, đúng ${row.correctLetter ?? '?'})`)
                                  .join('; ')
                            );
                          }
                          if (omrResult?.tfReadings.length) {
                            mcqParts.push(
                              `P.II Đúng/Sai đúng ${omrResult.tfCorrectSubCount}/${omrResult.tfTotalSubCount} ý (${tfEarned}/${tfMax}đ).`
                            );
                          }
                          if (omrResult?.shortReadings.length) {
                            mcqParts.push(
                              `P.III Trả lời ngắn đúng ${omrResult.shortCorrectCount}/${omrResult.shortReadings.length} câu (${shortEarned}/${shortMax}đ): ` +
                                omrResult.shortReadings
                                  .filter((s) => s.isCorrect === false)
                                  .map((s) => `Câu ${s.number} (ghi "${s.value || 'trống'}", đúng "${s.expectedList?.[0] ?? '?'}")`)
                                  .join('; ')
                            );
                          }
                          const report = await generateFeedbackAtoZWithAi({
                            examTitle: exam.title,
                            mcqSummary: mcqParts.join('\n') || undefined,
                            essaySummary: essaySum || undefined,
                            scoreText: `${Number((objectiveEarned + essayEarned).toFixed(2))}/${Number((objectiveMax + essayMax).toFixed(2))}đ`,
                          });
                          setFeedbackReport(report);
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : 'Không thể tạo nhận xét A–Z.';
                          if (msg === 'MISSING_AI_KEY') onRequireKey('AI nhận xét & rút kinh nghiệm A–Z');
                          else setScanError(msg);
                        } finally {
                          setGeneratingFeedback(false);
                        }
                      }}
                      className="btn-tactile h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {generatingFeedback ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{generatingFeedback ? 'AI đang phân tích...' : 'AI nhận xét & rút kinh nghiệm A–Z'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportScanCsv}
                      className="btn-tactile h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#C9D7EA] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Xuất kết quả CSV</span>
                    </button>
                  </div>
                </div>
              )}

              {feedbackReport && (
                <FeedbackAtoZCard report={feedbackReport} />
              )}
            </div>
          )}

          {/* TAB 3: ANSWER KEY */}
          {activeTab === 'key' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] mb-2">
                  Đáp án Trắc nghiệm ({mcqQuestions.length} câu)
                </h3>
                {mcqQuestions.length === 0 ? (
                  <p className="text-xs text-[#6B7E99]">Đề chưa có câu trắc nghiệm 1 đáp án.</p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-2">
                    {mcqQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] px-2.5 py-2 flex items-center justify-between font-mono text-xs font-bold"
                      >
                        <span className="text-[#6B7E99]">{idx + 1}.</span>
                        <span className="text-[#1E4D2D] dark:text-[#98D8AA]">
                          {getCorrectLetterForQuestion(q) ?? '?'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {tfQuestions.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] mb-2">
                    Phần II — Đúng / Sai ({tfQuestions.length} câu)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {tfQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] px-3 py-2 text-xs font-mono flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-[#4A6FA5]">Câu {idx + 1}:</span>
                        <span className="flex gap-2">
                          {(q.subStatements ?? []).map((s) => (
                            <span key={s.id} className={s.isTrue ? 'text-[#1E4D2D] font-bold' : 'text-[#9E2A35] font-bold'}>
                              {s.id}){s.isTrue ? 'Đ' : 'S'}
                            </span>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {shortQuestions.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] mb-2">
                    Phần III — Trả lời ngắn ({shortQuestions.length} câu)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {shortQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] px-3 py-2 font-mono text-xs font-bold flex items-center justify-between"
                      >
                        <span className="text-[#6B7E99]">Câu {idx + 1}:</span>
                        <span className="text-[#1E4D2D] dark:text-[#98D8AA]">
                          {q.shortAnswers?.[0] ?? '?'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {essayQuestions.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                    Phần IV — Tự luận &amp; Thang điểm ({essayQuestions.length} câu)
                  </h3>
                  {essayQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#26344E] p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#4A6FA5]">Tự luận {idx + 1}</span>
                        <span className="font-mono font-bold">{q.points}đ</span>
                      </div>
                      <div className="text-[#22324A] dark:text-[#E8EFFA] font-semibold">
                        <MathText text={q.prompt} />
                      </div>
                      {q.rubric && (
                        <p className="text-[#526580] dark:text-[#A9BAD3]">
                          <strong>Rubric:</strong> {q.rubric}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-3 text-xs text-[#526580] dark:text-[#A9BAD3] pt-2">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /> Đúng
                </span>
                <span className="inline-flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5 text-[#DC2626]" /> Sai
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Hidden iframe solely for clean A4 printing inside sandboxed/normal browsers */}
        <iframe ref={printIframeRef} title="print-helper" className="hidden" />
      </div>
    </div>
  );
};
