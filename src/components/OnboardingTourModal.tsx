import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Gamepad2,
  Keyboard,
  Share2,
  Sparkles,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import { BlueberryAvatar } from './PixelAssets';

interface OnboardingTourModalProps {
  onClose: () => void;
  onComplete: () => void;
  onOpenAiSettings?: () => void;
  onOpenAiGenerate?: () => void;
}

interface TourStep {
  code: string;
  title: string;
  subtitle: string;
  points: string[];
  avatar: 'scholar' | 'star' | 'chef' | 'leaf' | 'crown' | 'cap';
  accent: string;
  ctaLabel?: string;
  ctaAction?: 'ai_settings' | 'ai_generate';
  icon: React.ReactNode;
}

const TOUR_STEPS: TourStep[] = [
  {
    code: 'A',
    title: 'Chào mừng đến với Blueberry Exam Arena!',
    subtitle: 'Tạo tài khoản & đồng bộ đề thi trên đám mây Google',
    avatar: 'scholar',
    accent: '#4A6FA5',
    icon: <UserCheck className="w-5 h-5" />,
    points: [
      'Bạn có thể nhập nhanh biệt danh để vào chơi khách ngay lập tức.',
      'Đăng nhập bằng Google để lưu kho đề và lịch sử vĩnh viễn trên Firebase, không sợ mất dữ liệu khi đổi thiết bị.',
      'Nếu đã tạo tài khoản riêng (@username), bạn vẫn có thể bấm “Liên kết Google” bất cứ lúc nào để đồng bộ toàn bộ đề đã tạo.',
    ],
  },
  {
    code: 'B',
    title: 'Gắn API Key AI riêng (BYOK) miễn phí',
    subtitle: 'Dùng AI tạo đề siêu tốc, đọc PDF/DOCX & chấm tự luận chi tiết',
    avatar: 'star',
    accent: '#D99B00',
    icon: <Sparkles className="w-5 h-5" />,
    ctaLabel: 'Mở Cài đặt AI ngay',
    ctaAction: 'ai_settings',
    points: [
      'Bấm “Cài đặt AI” trên thanh đầu trang → chọn Google Gemini và model gemini-4-helium (có gói miễn phí trên Google AI Studio).',
      'Vào aistudio.google.com/apikey → đăng nhập Google → bấm Create API Key → chép mã AIza... dán vào app.',
      'API Key chỉ lưu trên trình duyệt của bạn (localStorage). Bấm “Kiểm tra kết nối” rồi “Lưu cài đặt” là dùng được ngay!',
    ],
  },
  {
    code: 'C',
    title: 'Tạo, tải file & quản lý kho đề thi',
    subtitle: '4 cách để có bộ đề tương tác chỉ trong vài giây',
    avatar: 'chef',
    accent: '#3E8255',
    icon: <Wand2 className="w-5 h-5" />,
    ctaLabel: 'Thử AI tạo đề ngay',
    ctaAction: 'ai_generate',
    points: [
      'AI tạo đề: Nhập chủ đề (ví dụ: Toán lớp 10 Hàm số bậc hai) để AI tự sinh đề chuẩn KaTeX.',
      'Tải file đề có sẵn: Hỗ trợ .PDF, .DOCX, .TXT, .MD, .CSV, ảnh chụp đề hoặc file .JSON.',
      'Dán đề AI hoặc tự soạn thủ công đầy đủ 5 dạng: 1 đáp án, nhiều đáp án, Đúng/Sai 4 mệnh đề, Trả lời ngắn và Tự luận.',
    ],
  },
  {
    code: 'D',
    title: 'Chia sẻ & lưu bộ đề cho bạn bè qua Link',
    subtitle: 'Gửi 1 đường link hoặc mã QR — người nhận lưu ngay về kho đề',
    avatar: 'leaf',
    accent: '#2D7A47',
    icon: <Share2 className="w-5 h-5" />,
    points: [
      'Trên mỗi thẻ đề thi ở Trang chủ, bấm biểu tượng Chia sẻ để tạo đường link ngắn và mã QR.',
      'Khi bạn bè mở link đó, họ sẽ xem trước nội dung đề và bấm “Lưu vào kho đề” hoặc “Chơi ngay”.',
      'Khi đăng nhập Google, link chia sẻ được lưu vĩnh viễn trên đám mây (Firebase) không bị hết hạn.',
    ],
  },
  {
    code: 'E',
    title: 'Mở phòng 6 số & 4 chế độ chơi cực cuốn',
    subtitle: 'Chơi cùng lớp thời gian thực, hỗ trợ mọi thiết bị',
    avatar: 'crown',
    accent: '#5B3B9E',
    icon: <Gamepad2 className="w-5 h-5" />,
    points: [
      'Thi Thử Thật: Đồng hồ chuẩn, báo chuyển tab, đánh dấu câu nghi ngờ và AI chấm tự luận theo thang điểm.',
      'Leo Núi Việt Quất: X câu hỏi = X bậc núi! Trả lời đúng có 10% (20% khi chuỗi ≥ 3) rơi đạo cụ phá đám. Trận đấu CHỈ kết thúc khi tất cả về đích hoặc chủ phòng bấm Kết thúc!',
      'Đua Tốc Độ Nitro (chuỗi ≥ 3 nhân đôi điểm) & Sinh Tồn 3 Tim (hết tim thành khán giả thả cảm xúc).',
    ],
  },
  {
    code: 'F',
    title: 'Chat bàn phím, Phím tắt & Tính năng phụ cực hay',
    subtitle: 'Làm chủ mọi thao tác nhanh như pro',
    avatar: 'cap',
    accent: '#C95761',
    icon: <Keyboard className="w-5 h-5" />,
    points: [
      'Chat trực tiếp bằng bàn phím trong phòng chờ & mọi minigame (gõ tin nhắn rồi nhấn Enter).',
      'Phím tắt siêu tốc: Nhấn A/B/C/D (hoặc 1–4) để chọn đáp án trắc nghiệm ngay lập tức; Space để lật thẻ Flashcard.',
      'Ôn bài bằng thẻ lật Flashcard trên từng đề, lọc tìm kiếm kho đề, mở khóa 8 Huy hiệu Việt Quất và sao chép bảng điểm dán vào Zalo/Messenger!',
    ],
  },
];

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  onClose,
  onComplete,
  onOpenAiSettings,
  onOpenAiGenerate,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFinish = () => {
    onComplete();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#DCE6F3] dark:border-[#26344E] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Banner */}
        <div
          className="px-6 py-5 text-white flex items-center justify-between gap-4 transition-colors"
          style={{ backgroundColor: step.accent }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
              <BlueberryAvatar avatarId={step.avatar} size={44} bob />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-white/85 flex items-center gap-1.5">
                {step.icon}
                <span>
                  Bước {step.code} · {stepIdx + 1}/{TOUR_STEPS.length}
                </span>
              </p>
              <h2 className="text-lg sm:text-xl font-display font-bold leading-snug">
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            title="Bỏ qua hướng dẫn"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="px-6 pt-4 flex items-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.code}
              type="button"
              onClick={() => setStepIdx(idx)}
              title={`Bước ${s.code}: ${s.title}`}
              className={`h-2 flex-1 rounded-full transition-all cursor-pointer ${
                idx <= stepIdx ? 'bg-[#4A6FA5]' : 'bg-[#DCE6F3] dark:bg-[#26344E]'
              }`}
            />
          ))}
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          <p className="text-sm font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">{step.subtitle}</p>

          <div className="space-y-3">
            {step.points.map((pt, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A]"
              >
                <CheckCircle2
                  className="w-5 h-5 shrink-0 mt-0.5"
                  style={{ color: step.accent }}
                />
                <p className="text-sm font-semibold text-[#22324A] dark:text-[#E8EFFA] leading-relaxed">
                  {pt}
                </p>
              </div>
            ))}
          </div>

          {step.ctaLabel && step.ctaAction && (
            <button
              type="button"
              onClick={() => {
                onComplete();
                onClose();
                if (step.ctaAction === 'ai_settings') onOpenAiSettings?.();
                if (step.ctaAction === 'ai_generate') onOpenAiGenerate?.();
              }}
              className="btn-tactile h-10 px-4 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] border-[#C99800] text-[#22324A] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{step.ctaLabel}</span>
            </button>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-4 bg-[#FAFBFD] dark:bg-[#101726] border-t border-[#DCE6F3] dark:border-[#24324A] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleFinish}
            className="text-xs font-bold text-[#6B7E99] hover:text-[#22324A] dark:hover:text-white cursor-pointer"
          >
            Bỏ qua hướng dẫn
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="btn-tactile h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#DCE6F3] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Trước</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="btn-tactile h-10 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Bắt đầu khám phá!</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="btn-tactile h-10 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Tiếp theo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
