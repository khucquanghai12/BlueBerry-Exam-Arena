import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Cloud, Copy, Download, Loader2, Server, Share2, X } from 'lucide-react';
import type { Exam } from '../types';
import { publishSharedExam } from '../services/shareExamService';
import { exportExamAsJson } from '../services/storage';

interface ShareExamModalProps {
  exam: Exam;
  authorName: string;
  googleUid?: string;
  onShared?: () => void;
  onClose: () => void;
}

export const ShareExamModal: React.FC<ShareExamModalProps> = ({
  exam,
  authorName,
  googleUid,
  onShared,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [shareUrl, setShareUrl] = useState('');
  const [storedIn, setStoredIn] = useState<'firebase' | 'server'>('firebase');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await publishSharedExam(exam, authorName, googleUid);
        if (!active) return;
        setShareUrl(result.url);
        setStoredIn(result.storedIn);
        onShared?.();
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không thể tạo link chia sẻ.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#DCE6F3] dark:border-[#26344E] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5" />
              <span>Chia sẻ bộ đề qua Link</span>
            </p>
            <h3 className="text-lg font-bold text-[#22324A] dark:text-[#F1F5FB] truncate mt-0.5">
              {exam.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-sm font-semibold text-[#526580] dark:text-[#A9BAD3]">
            <Loader2 className="w-7 h-7 animate-spin text-[#4A6FA5]" />
            <span>Đang tạo đường link chia sẻ...</span>
          </div>
        )}

        {!loading && error && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#FF8B94]/15 border border-[#FF8B94]/40 px-4 py-3 text-sm font-semibold text-[#9E2A35] dark:text-[#FFB3BA]">
              {error}
            </div>
            <button
              type="button"
              onClick={() => exportExamAsJson(exam)}
              className="btn-tactile w-full h-11 rounded-xl bg-[#4A6FA5] border-[#2E4970] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Tải file JSON để gửi thủ công</span>
            </button>
          </div>
        )}

        {!loading && shareUrl && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#24324A]">
              <div className="p-2.5 bg-white rounded-xl border border-[#DCE6F3] shadow-sm shrink-0">
                <QRCodeSVG value={shareUrl} size={112} fgColor="#22324A" bgColor="#FFFFFF" />
              </div>
              <div className="space-y-2 text-center sm:text-left min-w-0 flex-1">
                <p className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB]">
                  Gửi link hoặc quét QR để lưu đề ngay!
                </p>
                <p className="text-xs text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
                  {exam.questions.length} câu hỏi · {exam.subject || 'Tổng hợp'} · Người nhận có thể xem trước, lưu về kho đề riêng hoặc mở phòng chơi ngay.
                </p>
                <p className="text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1 text-[#3E8255] dark:text-[#98D8AA]">
                  {storedIn === 'firebase' ? (
                    <>
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Lưu vĩnh viễn trên đám mây Firebase</span>
                    </>
                  ) : (
                    <>
                      <Server className="w-3.5 h-3.5" />
                      <span>Lưu trên máy chủ (đăng nhập Google để giữ vĩnh viễn)</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#C9D7EA] dark:border-[#2A3A57] text-xs font-mono font-bold text-[#22324A] dark:text-[#E8EFFA]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`btn-tactile h-11 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  copied
                    ? 'bg-[#98D8AA] border-[#4D9465] text-[#1E3B28]'
                    : 'bg-[#4A6FA5] border-[#2E4970] text-white'
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã chép!' : 'Chép link'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#EDF2F9] dark:border-[#24324A]">
              <button
                type="button"
                onClick={() => exportExamAsJson(exam)}
                className="text-xs font-bold text-[#526580] hover:text-[#4A6FA5] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải thêm bản JSON dự phòng</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-bold text-[#4A6FA5] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
