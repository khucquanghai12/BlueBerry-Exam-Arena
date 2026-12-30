import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  Gamepad2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import type { AuthUser, AvatarId, Exam, GameMode, PlayerProfile } from '../types';
import { AVATAR_OPTIONS, BlueberryAvatar, PixelCrown } from './PixelAssets';
import { GAME_MODES } from './GameModesCatalog';
import { GoogleGIcon } from './AuthModal';
import type { GoogleAccountInfo } from '../services/firebaseStore';

const HERO_MOUNTAIN_IMG = '/src/assets/images/blueberry_hero_mountain_1798452530710.jpg';
const EMPTY_STUDIO_IMG = '/src/assets/images/blueberry_empty_studio_1798452528891.jpg';

const MODE_THUMBNAILS: Record<GameMode, string> = {
  exam: '/src/assets/images/blueberry_empty_studio_1798452528891.jpg',
  peak: '/src/assets/images/peak_vertical_bg_1798456732483.jpg',
  race: '/src/assets/images/race_vertical_bg_1798456733513.jpg',
  survival: '/src/assets/images/survival_arena_bg_1798456733329.jpg',
};

interface HomeViewProps {
  authUser: AuthUser | null;
  googleUser: GoogleAccountInfo | null;
  cloudSyncing: boolean;
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onOpenAuth: (tab?: 'login' | 'register') => void;
  onGoogleSignIn: () => void;
  onLinkGoogle: () => void;
  onLogout: () => void;
  exams: Exam[];
  initialJoinCode: string;
  onJoinRoom: (code: string) => void;
  onCreateRoom: (exam: Exam, mode: GameMode) => void;
  onOpenStudio: (exam?: Exam, openAiImport?: boolean) => void;
  onDeleteExam: (examId: string) => void;
  onExportExam: (exam: Exam) => void;
  onShareExam: (exam: Exam) => void;
  onOpenOmr: (exam: Exam) => void;
  onOpenFlashcards: (exam: Exam) => void;
  onUploadExamFileClick: () => void;
  onOpenAiGenerate: () => void;
  onOpenAiSettings: () => void;
  hasCustomAiKey: boolean;
  uploadingFile: boolean;
  uploadElapsedSec?: number;
  errorMessage?: string | null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  authUser,
  googleUser,
  cloudSyncing,
  profile,
  onUpdateProfile,
  onOpenAuth,
  onGoogleSignIn,
  onLinkGoogle,
  onLogout,
  exams,
  initialJoinCode,
  onJoinRoom,
  onCreateRoom,
  onOpenStudio,
  onDeleteExam,
  onExportExam,
  onShareExam,
  onOpenOmr,
  onOpenFlashcards,
  onUploadExamFileClick,
  onOpenAiGenerate,
  onOpenAiSettings,
  hasCustomAiKey,
  uploadingFile,
  uploadElapsedSec = 0,
  errorMessage,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emptyImgFailed, setEmptyImgFailed] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [localWarning, setLocalWarning] = useState<string | null>(null);
  const [modePickerExam, setModePickerExam] = useState<Exam | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'questions' | 'title'>('recent');

  const subjects = Array.from(
    new Set(exams.map((e) => (e.subject || 'Tổng hợp').trim()).filter(Boolean))
  );
  const filteredExams = exams
    .filter((e) => {
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.subject || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q);
      const matchSubject =
        subjectFilter === 'ALL' || (e.subject || 'Tổng hợp').trim() === subjectFilter;
      return matchQuery && matchSubject;
    })
    .sort((a, b) => {
      if (sortBy === 'questions') return b.questions.length - a.questions.length;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'vi');
      return b.updatedAt - a.updatedAt;
    });

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '');
    if (!profile.nickname.trim()) {
      setLocalWarning('Hãy đăng nhập tài khoản hoặc nhập biệt danh trước khi vào phòng nhé!');
      return;
    }
    if (cleaned.length !== 6) {
      setLocalWarning('Mã phòng phải gồm đúng 6 chữ số (VD: 839201).');
      return;
    }
    setLocalWarning(null);
    onJoinRoom(cleaned);
  };

  const handleLaunchMode = (exam: Exam, mode: GameMode) => {
    if (!profile.nickname.trim()) {
      setLocalWarning('Hãy đăng nhập tài khoản hoặc nhập biệt danh trước khi mở phòng!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const objCount = exam.questions.filter((q) => q.type !== 'essay').length;
    if (mode !== 'exam' && objCount === 0) {
      setLocalWarning('Đề này chỉ có câu tự luận. Hãy chọn Thi thử thật hoặc thêm câu trắc nghiệm / trả lời ngắn!');
      return;
    }
    setLocalWarning(null);
    setModePickerExam(null);
    onCreateRoom(exam, mode);
  };

  const selectAvatar = (avatarId: AvatarId) => {
    const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId);
    onUpdateProfile({
      ...profile,
      avatarId,
      color: opt?.bodyColor ?? '#4A6FA5',
    });
    setShowAvatarPicker(false);
  };

  const formatJoinDisplay = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 6);
    if (digits.length > 3) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return digits;
  };

  return (
    <div className="space-y-12 pb-16">
      {/* HERO 2-COLUMN SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white dark:bg-[#182235] rounded-2xl p-6 sm:p-8 shadow-sm border border-[#E2EAF5] dark:border-[#26344E]">
          <div className="space-y-3">
            <p className="text-sm font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">
              Blueberry Study · 4 Chế độ chơi chất lượng cao
            </p>
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-[#22324A] dark:text-[#F1F5FB] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Thi thử chuẩn thật &amp; Leo Núi Việt Quất cực vui
            </h1>
            <p className="text-sm sm:text-base text-[#526580] dark:text-[#A9BAD3] max-w-lg">
              Tự dán API Key AI riêng (Gemini / OpenAI / Groq / DeepSeek) để tạo đề siêu tốc &amp; chấm tự luận chi tiết. Mở phòng 6 số cùng cả lớp!
            </p>
          </div>

          <div className="mt-6 space-y-4">
            {(localWarning || errorMessage) && (
              <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-4 py-3 text-sm font-semibold text-[#9E2A35] dark:text-[#FFB3BA]">
                {localWarning || errorMessage}
              </div>
            )}

            {/* Account Status Bar */}
            {googleUser || authUser ? (
              <div className="space-y-2 p-3 rounded-xl bg-[#98D8AA]/18 border border-[#6BB884]/40">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setShowAvatarPicker((v) => !v)}
                      className="cursor-pointer shrink-0"
                      title="Đổi avatar"
                    >
                      <BlueberryAvatar avatarId={profile.avatarId} size={40} />
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] truncate">
                        {profile.nickname}
                      </p>
                      <p className="text-xs text-[#3D6E4C] dark:text-[#A9E0BA] truncate">
                        {googleUser
                          ? `${authUser ? `@${authUser.username} · ` : ''}Google: ${googleUser.email} · Đã lưu đám mây`
                          : `Tài khoản @${authUser!.username} · Chưa liên kết Google`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!googleUser && authUser && (
                      <button
                        type="button"
                        disabled={cloudSyncing}
                        onClick={onLinkGoogle}
                        className="h-9 px-3 rounded-lg bg-white dark:bg-[#101726] border border-[#6BB884] text-[#1E4D2D] dark:text-[#98D8AA] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <GoogleGIcon className="w-3.5 h-3.5" />
                        <span>{cloudSyncing ? 'Đang liên kết...' : 'Liên kết Google'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLogout}
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
                {!googleUser && authUser && (
                  <p className="text-[11px] font-semibold text-[#3D6E4C] dark:text-[#A9E0BA]">
                    Mẹo: Liên kết với Google để lưu đề vĩnh viễn trên Firebase, không bị mất khi server miễn phí khởi động lại.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D7E2F1] dark:border-[#2A3A57]">
                <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                  Đăng nhập Google để lưu đề thi &amp; lịch sử vĩnh viễn trên đám mây
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={onGoogleSignIn}
                    className="h-9 px-3 rounded-lg bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] hover:border-[#4A6FA5] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <GoogleGIcon className="w-3.5 h-3.5" />
                    <span>{cloudSyncing ? 'Đang vào...' : 'Google'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="h-9 px-3.5 rounded-lg bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Đăng nhập</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="h-9 px-3.5 rounded-lg bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2F4162] text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Tạo TK
                  </button>
                </div>
              </div>
            )}

            {/* Quick Nickname / Guest Join */}
            {!authUser && !googleUser && (
              <div className="flex gap-3 items-center">
                <button
                  type="button"
                  onClick={() => setShowAvatarPicker((v) => !v)}
                  className="p-1.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D7E2F1] dark:border-[#2A3A57] cursor-pointer shrink-0"
                  title="Chọn avatar"
                >
                  <BlueberryAvatar avatarId={profile.avatarId} size={36} />
                </button>
                <input
                  type="text"
                  maxLength={24}
                  value={profile.nickname}
                  onChange={(e) => {
                    setLocalWarning(null);
                    onUpdateProfile({ ...profile, nickname: e.target.value });
                  }}
                  placeholder="Hoặc nhập nhanh biệt danh chơi khách..."
                  className="flex-1 h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D7E2F1] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
                />
              </div>
            )}

            {showAvatarPicker && (
              <div className="p-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D7E2F1] dark:border-[#2A3A57]">
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {AVATAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => selectAvatar(opt.id)}
                      className={`flex flex-col items-center p-1.5 rounded-lg cursor-pointer ${
                        profile.avatarId === opt.id
                          ? 'bg-white dark:bg-[#1F2C44] ring-2 ring-[#4A6FA5]'
                          : 'hover:bg-white/70 dark:hover:bg-[#1A263B]'
                      }`}
                    >
                      <BlueberryAvatar avatarId={opt.id} size={32} />
                      <span className="text-[10px] font-semibold truncate max-w-full mt-1">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={formatJoinDisplay(joinCode)}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Mã phòng 6 số (VD: 839-201)"
                className="flex-1 h-12 px-4 rounded-xl bg-white dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2A3A57] font-mono tabular-nums tracking-widest text-base font-bold placeholder:font-sans placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
              />
              <button
                type="submit"
                className="h-12 px-6 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white font-bold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Vào phòng</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right Hero Illustration */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden shadow-sm border border-[#E2EAF5] dark:border-[#26344E] bg-[#DCE8F8] dark:bg-[#162033] min-h-[280px] lg:min-h-[380px]">
          {!heroImgFailed ? (
            <img
              src={HERO_MOUNTAIN_IMG}
              alt="Đỉnh núi Việt Quất pixel art"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center pixel-art"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
              <PixelCrown size={56} className="mb-3 animate-blueberry-bob" />
              <p className="text-lg font-bold text-[#4A6FA5]">Blueberry Exam Arena</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1A2942]/85 via-[#1A2942]/40 to-transparent p-6 text-white">
            <p className="font-display font-bold text-lg">
              4 Chế Độ Tinh Gọn · Cực Mượt &amp; Sống Động
            </p>
            <p className="text-sm text-white/90 mt-0.5">
              Thi Thử Thật · Leo Núi Việt Quất · Đua Tốc Độ Nitro · Sinh Tồn 3 Tim
            </p>
          </div>
        </div>
      </section>

      {/* SAVED EXAMS LIBRARY */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCE6F3] dark:border-[#24324A] pb-4">
          <div>
            <h2 className="text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
              Kho đề thi của bạn
            </h2>
            <p className="text-sm text-[#526580] dark:text-[#A9BAD3] mt-1">
              {googleUser
                ? `Lưu vĩnh viễn trên Google (${googleUser.email})`
                : authUser
                  ? `Lưu trên tài khoản @${authUser.username}`
                  : 'Lưu tạm trên trình duyệt'}{' '}
              · {exams.length === 0 ? 'Chưa có đề thi nào' : `${exams.length} đề thi`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenAiSettings}
              className={`btn-tactile h-10 px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                hasCustomAiKey
                  ? 'bg-[#E8F7EC] border-[#6BB884] text-[#1E4D2D]'
                  : 'bg-[#FFF7D6] border-[#D4A900] text-[#5A4200]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{hasCustomAiKey ? 'AI Key: Đã gắn' : 'Cài đặt AI'}</span>
            </button>
            <button
              type="button"
              disabled={uploadingFile}
              onClick={onUploadExamFileClick}
              className="btn-tactile h-10 px-4 rounded-xl bg-white dark:bg-[#182235] border-2 border-[#4A6FA5] border-b-[#2E4970] text-[#4A6FA5] dark:text-[#8FB2E5] font-bold text-xs flex items-center gap-1.5 hover:bg-[#4A6FA5]/8 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>
                {uploadingFile
                  ? `Đang đọc file (${uploadElapsedSec}s)...`
                  : 'Tải file (PDF/DOCX/TXT/Ảnh)'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenAiGenerate}
              className="btn-tactile h-10 px-4 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] border-[#4D9465] text-[#1E3B28] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              <span>AI tạo đề</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio(undefined, true)}
              className="btn-tactile h-10 px-4 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] border-[#C99800] text-[#22324A] font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>Dán đề AI</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="btn-tactile h-10 px-4 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo đề mới</span>
            </button>
          </div>
        </div>

        {exams.length === 0 ? (
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-8 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-5">
              <div className="rounded-xl overflow-hidden bg-[#F4F7FC] dark:bg-[#101726] aspect-[4/3]">
                {!emptyImgFailed ? (
                  <img
                    src={EMPTY_STUDIO_IMG}
                    alt="Bàn học pixel art gọn gàng"
                    referrerPolicy="no-referrer"
                    onError={() => setEmptyImgFailed(true)}
                    className="w-full h-full object-cover pixel-art"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <BlueberryAvatar avatarId="scholar" size={72} />
                  </div>
                )}
              </div>
            </div>
            <div className="md:col-span-7 space-y-4">
              <h3 className="text-xl sm:text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
                Chưa có đề thi nào — tải file đề lên để bắt đầu ngay!
              </h3>
              <p className="text-sm text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                Bạn có thể để <strong>AI tự tạo đề mới theo chủ đề</strong>, hoặc tải thẳng file đề <strong>.PDF, .DOCX (Word), .TXT, .MD, .CSV, ảnh chụp hoặc .JSON</strong> lên — hệ thống sẽ tự chuyển thành đề thi tương tác để chạy cả Thi thật lẫn 3 đấu trường game đua top.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onOpenAiGenerate}
                  className="h-11 px-5 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] text-[#1E3B28] font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>AI tạo đề theo chủ đề</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingFile}
                  onClick={onUploadExamFileClick}
                  className="h-11 px-5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingFile ? `Đang chuyển đổi (${uploadElapsedSec}s)...` : 'Chọn file đề (PDF/DOCX)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStudio()}
                  className="h-11 px-5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tự soạn thủ công</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Search, Subject Filter & Sort */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#6B7E99] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm bộ đề theo tên, môn học..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] text-sm font-semibold focus:outline-none focus:border-[#4A6FA5]"
                />
              </div>
              {subjects.length > 1 && (
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] text-xs font-bold cursor-pointer"
                >
                  <option value="ALL">Tất cả môn ({exams.length})</option>
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'questions' | 'title')}
                className="h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#DCE6F3] dark:border-[#26344E] text-xs font-bold cursor-pointer"
              >
                <option value="recent">Mới nhất</option>
                <option value="questions">Nhiều câu nhất</option>
                <option value="title">Tên A–Z</option>
              </select>
            </div>

            {filteredExams.length === 0 ? (
              <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-8 text-center text-sm font-semibold text-[#526580] dark:text-[#A9BAD3]">
                Không tìm thấy bộ đề phù hợp với từ khóa “{searchQuery}”.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredExams.map((exam) => {
                  const essayCount = exam.questions.filter((q) => q.type === 'essay').length;
                  const objCount = exam.questions.length - essayCount;
                  return (
                    <article
                      key={exam.id}
                      className="flex flex-col justify-between bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-5 shadow-sm hover:border-[#6B8EBF] transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                            {exam.subject || 'Tổng hợp'} · {exam.durationMinutes} phút
                          </p>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenFlashcards(exam)}
                              title="Ôn tập Flashcard"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#FFE066]/30 hover:text-[#6B4E00] cursor-pointer"
                            >
                              <BookOpen className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenOmr(exam)}
                              title="Phiếu tô 4 góc & Quét bài"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#4A6FA5]/15 hover:text-[#4A6FA5] cursor-pointer"
                            >
                              <ScanLine className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onShareExam(exam)}
                              title="Chia sẻ link bộ đề"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#98D8AA]/30 hover:text-[#1E4D2D] cursor-pointer"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenStudio(exam)}
                              title="Sửa đề"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onExportExam(exam)}
                              title="Xuất JSON"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteExam(exam.id)}
                              title="Xóa đề"
                              className="p-1.5 rounded-lg text-[#526580] hover:bg-[#FF8B94]/15 hover:text-[#B53440] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <h3 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB] line-clamp-2">
                          {exam.title}
                        </h3>
                        <p className="text-xs text-[#6B7E99] dark:text-[#96A9C6] tabular-nums">
                          {exam.questions.length} câu · {objCount} hợp lệ minigame
                          {essayCount > 0 ? ` · ${essayCount} tự luận` : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 mt-5 pt-4 border-t border-[#EDF2F9] dark:border-[#24324A]">
                        <button
                          type="button"
                          onClick={() => handleLaunchMode(exam, 'exam')}
                          className="btn-tactile h-10 px-3 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Thi thật</span>
                        </button>
                        <button
                          type="button"
                          disabled={objCount === 0}
                          onClick={() => setModePickerExam(exam)}
                          className="btn-tactile h-10 px-3 rounded-xl bg-[#98D8AA] hover:bg-[#7CC991] border-[#4D9465] disabled:opacity-45 text-[#1E3B28] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Gamepad2 className="w-3.5 h-3.5" />
                          <span>Chọn chế độ</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SHOWCASE THE 4 SIGNATURE MODES */}
      <section className="space-y-5 pt-4 border-t border-[#DCE6F3] dark:border-[#24324A]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
              4 Chế độ chơi chất lượng cao
            </h2>
            <p className="text-sm text-[#526580] dark:text-[#A9BAD3] mt-1">
              Tinh gọn tối đa để mỗi chế độ đều sâu, mượt và đã tay — Minigame tự động lọc câu Tự luận.
            </p>
          </div>
          <span className="hidden sm:flex items-center gap-1.5 text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5]">
            <Users className="w-4 h-4" />
            Phòng 6 số thời gian thực
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {GAME_MODES.map((m, idx) => (
            <div
              key={m.id}
              className="group bg-white dark:bg-[#182235] rounded-2xl border-2 border-[#DCE6F3] border-b-4 dark:border-[#26344E] overflow-hidden shadow-sm flex flex-col"
            >
              <div className="relative h-32 w-full overflow-hidden bg-[#DCE8F8] dark:bg-[#101726]">
                <img
                  src={MODE_THUMBNAILS[m.id]}
                  alt={m.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center pixel-art group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#16253E]/70 via-transparent to-transparent" />
                <span
                  className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold text-white shadow"
                  style={{ backgroundColor: m.accent }}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="absolute bottom-2 left-2.5 right-2.5 text-[11px] font-bold text-white/95 truncate drop-shadow">
                  {m.tagline}
                </span>
              </div>
              <div className="p-4 space-y-1.5 flex-1">
                <h3 className="font-bold text-base text-[#22324A] dark:text-[#F1F5FB]">{m.name}</h3>
                <p className="text-xs text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                  {m.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mode Picker Modal when launching an exam */}
      {modePickerExam && (
        <div className="fixed inset-0 z-50 bg-[#1B2B44]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#4A6FA5] dark:text-[#8FB2E5]">
                  Chọn chế độ mở phòng
                </p>
                <h3 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
                  {modePickerExam.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModePickerExam(null)}
                className="text-sm font-bold text-[#526580] hover:text-[#22324A] cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {GAME_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleLaunchMode(modePickerExam, m.id)}
                  className="group text-left rounded-2xl border-2 border-[#DCE6F3] border-b-4 dark:border-[#2A3A57] bg-[#F4F7FC] dark:bg-[#101726] hover:border-[#4A6FA5] transition-colors overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="relative h-24 w-full overflow-hidden bg-[#DCE8F8] dark:bg-[#162033]">
                    <img
                      src={MODE_THUMBNAILS[m.id]}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center pixel-art group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#16253E]/70 via-transparent to-transparent" />
                    <span className="absolute bottom-2 left-3 text-[11px] font-bold text-white drop-shadow">
                      {m.tagline}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="font-bold text-sm text-[#22324A] dark:text-[#F1F5FB]">{m.name}</p>
                    <p className="text-xs text-[#526580] dark:text-[#A9BAD3] line-clamp-2">
                      {m.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
