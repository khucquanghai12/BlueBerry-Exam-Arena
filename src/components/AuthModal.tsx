import React, { useState } from 'react';
import { Cloud, Loader2, LogIn, UserPlus, X } from 'lucide-react';
import type { AuthUser, AvatarId } from '../types';
import { AVATAR_OPTIONS, BlueberryAvatar } from './PixelAssets';
import { loginAccount, registerAccount } from '../services/authClient';

export const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11C3.25 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.27A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.37-2.27V6.62H1.27A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.11z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.7 1.27 6.62l4 3.11c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (user: AuthUser, shouldLinkGoogle?: boolean) => void;
  onGoogleSignIn: () => Promise<void>;
  defaultTab?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onSuccess,
  onGoogleSignIn,
  defaultTab = 'login',
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('scholar');
  const [linkGoogleAfterRegister, setLinkGoogleAfterRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        const res = await loginAccount({ username, password });
        onSuccess(res.user, false);
      } else {
        const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId);
        const res = await registerAccount({
          username,
          password,
          nickname: nickname.trim() || username.trim(),
          avatarId,
          color: opt?.bodyColor ?? '#4A6FA5',
        });
        onSuccess(res.user, linkGoogleAfterRegister);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BlueberryAvatar avatarId={avatarId} size={46} />
            <div>
              <h2 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
                {tab === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản mới'}
              </h2>
              <p className="text-xs text-[#526580] dark:text-[#A9BAD3]">
                Lưu đề thi &amp; lịch sử vĩnh viễn trên Google (Firebase) hoặc tài khoản riêng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* One-Click Google Sign-In */}
        <button
          type="button"
          disabled={googleBusy || busy}
          onClick={handleGoogleClick}
          className="btn-tactile w-full h-12 px-4 rounded-xl bg-white dark:bg-[#101726] border-2 border-[#C9D7EA] border-b-[#9FB8DB] dark:border-[#2E4263] hover:border-[#4A6FA5] text-[#22324A] dark:text-[#F1F5FB] font-bold text-sm flex items-center justify-center gap-2.5 disabled:opacity-55 cursor-pointer"
        >
          {googleBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleGIcon className="w-5 h-5" />}
          <span>Tiếp tục với Google (Lưu đề đám mây)</span>
        </button>

        <div className="flex items-center gap-3 text-[11px] font-bold text-[#7A8CA8]">
          <span className="h-px flex-1 bg-[#DCE6F3] dark:bg-[#26344E]" />
          <span>hoặc dùng tài khoản thường</span>
          <span className="h-px flex-1 bg-[#DCE6F3] dark:bg-[#26344E]" />
        </div>

        {/* Tab Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F4F7FC] dark:bg-[#101726]">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'login'
                ? 'bg-white dark:bg-[#1F2C44] text-[#4A6FA5] dark:text-[#8FB2E5] shadow-sm'
                : 'text-[#526580]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'register'
                ? 'bg-white dark:bg-[#1F2C44] text-[#4A6FA5] dark:text-[#8FB2E5] shadow-sm'
                : 'text-[#526580]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Đăng ký</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
              Tên đăng nhập (không dấu, 3–24 ký tự)
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="vd: vietquat_2026"
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
              Mật khẩu (tối thiểu 6 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu..."
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
            />
          </div>

          {tab === 'register' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                  Tên hiển thị trong phòng thi
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="vd: Minh Anh"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#4A6FA5]/40"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#526580] dark:text-[#A9BAD3]">
                  Chọn nhân vật Việt Quất
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {AVATAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatarId(opt.id)}
                      className={`p-1.5 rounded-lg flex flex-col items-center cursor-pointer ${
                        avatarId === opt.id
                          ? 'bg-[#4A6FA5]/12 ring-2 ring-[#4A6FA5]'
                          : 'bg-[#F4F7FC] dark:bg-[#101726]'
                      }`}
                    >
                      <BlueberryAvatar avatarId={opt.id} size={32} />
                      <span className="text-[10px] font-semibold mt-1 truncate max-w-full">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#E8F7EC] dark:bg-[#152A1D] border border-[#6BB884]/45 cursor-pointer">
                <input
                  type="checkbox"
                  checked={linkGoogleAfterRegister}
                  onChange={(e) => setLinkGoogleAfterRegister(e.target.checked)}
                  className="mt-0.5 accent-[#4A6FA5] w-4 h-4 shrink-0"
                />
                <span className="text-xs leading-snug text-[#1E4D2D] dark:text-[#C5F2D2]">
                  <strong className="flex items-center gap-1">
                    <Cloud className="w-3.5 h-3.5" /> Liên kết luôn với Google sau khi tạo
                  </strong>
                  <span className="opacity-85">
                    Đồng bộ &amp; lưu vĩnh viễn đề thi trên Firebase Firestore (không mất khi đổi máy hay server ngủ).
                  </span>
                </span>
              </label>
            </>
          )}

          {error && (
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-3.5 py-2.5 text-xs font-bold text-[#9E2A35] dark:text-[#FFB3BA]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full h-12 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{tab === 'login' ? 'Đăng nhập ngay' : 'Tạo tài khoản'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
