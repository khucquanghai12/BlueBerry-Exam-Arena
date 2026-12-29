import React from 'react';
import { ExternalLink, KeyRound, Sparkles, X } from 'lucide-react';
import { BlueberryAvatar } from './PixelAssets';

interface AiKeyPromptModalProps {
  featureName?: string;
  onClose: () => void;
  onOpenSettings: () => void;
}

export const AiKeyPromptModal: React.FC<AiKeyPromptModalProps> = ({
  featureName = 'tính năng AI',
  onClose,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-[60] bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#FFE066] p-6 space-y-5 shadow-2xl text-center">
        <div className="flex justify-end -mb-2">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <BlueberryAvatar avatarId="scholar" size={72} className="mx-auto animate-blueberry-bob" />

        <div className="space-y-2">
          <h3 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center justify-center gap-1.5">
            <KeyRound className="w-5 h-5 text-[#4A6FA5]" />
            <span>Bạn chưa dán API Key!</span>
          </h3>
          <p className="text-sm text-[#526580] dark:text-[#A9BAD3] leading-relaxed">
            Để dùng <strong>{featureName}</strong>, hãy vào mục <strong>Cài đặt AI</strong> để dán
            Key riêng của bạn (Gemini, OpenAI, Groq, DeepSeek hoặc OpenRouter). Key chỉ lưu trên
            trình duyệt của bạn.
          </p>
        </div>

        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#2A3A57] rounded-xl px-4 py-2.5 hover:border-[#4A6FA5]"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#E0A100]" />
          <span>Hướng dẫn lấy Key Gemini 4 Helium miễn phí trên Google AI Studio</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-b-4 border-[#C9D7EA] dark:border-[#2A3A57] active:border-b-0 active:translate-y-1 font-bold text-sm cursor-pointer transition-all"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="flex-1 h-11 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-b-4 border-[#2E4970] active:border-b-0 active:translate-y-1 text-white font-bold text-sm cursor-pointer transition-all"
          >
            Mở Cài đặt AI
          </button>
        </div>
      </div>
    </div>
  );
};
