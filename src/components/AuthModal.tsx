import React, { useState } from 'react';
import { Loader2, LogIn, UserPlus, X } from 'lucide-react';
import type { AuthUser, AvatarId } from '../types';
import { AVATAR_OPTIONS, BlueberryAvatar } from './PixelAssets';
import { loginAccount, registerAccount } from '../services/authClient';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  defaultTab?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onClose,
  onSuccess,
  defaultTab = 'login',
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('scholar');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        const res = await loginAccount({ username, password });
        onSuccess(res.user);
      } else {
        const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId);
        const res = await registerAccount({
          username,
          password,
          nickname: nickname.trim() || username.trim(),
          avatarId,
          color: opt?.bodyColor ?? '#4A6FA5',
        });
        onSuccess(res.user);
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
      <div className="w-full max-w-md bg-white dark:bg-[#182235] rounded-2xl border border-[#DCE6F3] dark:border-[#26344E] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BlueberryAvatar avatarId={avatarId} size={46} />
            <div>
              <h2 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB]">
                {tab === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản mới'}
              </h2>
              <p className="text-xs text-[#526580] dark:text-[#A9BAD3]">
                Lưu đề thi &amp; lịch sử trực tuyến trên máy chủ riêng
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
            </>
          )}

          {error && (
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-3.5 py-2.5 text-xs font-bold text-[#9E2A35] dark:text-[#FFB3BA]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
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
