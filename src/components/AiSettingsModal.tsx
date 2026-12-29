import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  COMPATIBLE_PRESETS,
  DEFAULT_MODELS,
  GEMINI_MODEL_PRESETS,
  clearAiKey,
  loadAiConfig,
  saveAiConfig,
  testAiConnection,
  type AiProvider,
  type ByokAiConfig,
} from '../services/aiService';
import { BlueberryAvatar } from './PixelAssets';

interface AiSettingsModalProps {
  onClose: () => void;
  onSaved?: (config: ByokAiConfig) => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({ onClose, onSaved }) => {
  const [config, setConfig] = useState<ByokAiConfig>(() => loadAiConfig());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleProviderChange = (provider: AiProvider) => {
    setTestResult(null);
    setConfig((prev) => ({
      ...prev,
      provider,
      modelName: DEFAULT_MODELS[provider],
      baseUrl:
        provider === 'compatible'
          ? prev.baseUrl || COMPATIBLE_PRESETS[0].baseUrl
          : prev.baseUrl,
    }));
  };

  const handleSave = () => {
    const trimmed: ByokAiConfig = {
      ...config,
      apiKey: config.apiKey.trim(),
      modelName: config.modelName.trim() || DEFAULT_MODELS[config.provider],
      baseUrl: config.baseUrl.trim(),
    };
    saveAiConfig(trimmed);
    setConfig(trimmed);
    setSavedNotice(true);
    onSaved?.(trimmed);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const trimmed: ByokAiConfig = {
      ...config,
      apiKey: config.apiKey.trim(),
      modelName: config.modelName.trim() || DEFAULT_MODELS[config.provider],
      baseUrl: config.baseUrl.trim(),
    };
    saveAiConfig(trimmed);
    onSaved?.(trimmed);
    const result = await testAiConnection(trimmed);
    setTestResult(result);
    setTesting(false);
  };

  const handleDeleteKey = () => {
    const next = clearAiKey();
    setConfig(next);
    setTestResult(null);
    onSaved?.(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B44]/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#C9DCF2] dark:border-[#2C3F60] p-6 sm:p-7 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF2F9] dark:border-[#24324A] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#2A3A57]">
              <BlueberryAvatar avatarId="glasses" size={40} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E0A100]" />
                <span>Cài đặt AI (BYOK)</span>
              </h2>
              <p className="text-xs font-semibold text-[#526580] dark:text-[#A9BAD3]">
                Dùng Key riêng cho toàn bộ AI: tạo đề, đọc file đề, LaTeX, chấm tự luận &amp; giải thích
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Security Assurance */}
        <div className="rounded-2xl bg-[#98D8AA]/20 border border-[#6BB884]/45 px-4 py-3 flex items-start gap-2.5 text-xs font-bold text-[#1E4D2D] dark:text-[#C5F2D2]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Key chỉ lưu trên trình duyệt của bạn (<span className="font-mono">localStorage</span>),
            an toàn tuyệt đối — không gửi lên GitHub và không lưu cứng trong mã nguồn.
          </p>
        </div>

        <div className="space-y-4">
          {/* Provider Dropdown */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#365480] dark:text-[#C5D6EE]">
              Nhà cung cấp AI
            </label>
            <select
              value={config.provider}
              onChange={(e) => handleProviderChange(e.target.value as AiProvider)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#D4DFEE] dark:border-[#2A3A57] text-sm font-bold focus:outline-none focus:border-[#4A6FA5]"
            >
              <option value="gemini">Google Gemini (Mặc định · Có gói miễn phí)</option>
              <option value="openai">OpenAI (gpt-4o-mini, gpt-4o...)</option>
              <option value="compatible">Groq / DeepSeek / OpenRouter (OpenAI-compatible)</option>
            </select>
          </div>

          {/* Compatible Presets + Base URL */}
          {config.provider === 'compatible' && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-[#F4F7FC] dark:bg-[#101726] border border-[#DCE6F3] dark:border-[#2A3A57]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                  Chọn nhanh:
                </span>
                {COMPATIBLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        baseUrl: preset.baseUrl,
                        modelName: preset.modelName,
                      }))
                    }
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2E4263] text-[11px] font-bold hover:border-[#4A6FA5] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#365480] dark:text-[#C5D6EE]">
                  Base URL
                </label>
                <input
                  type="url"
                  value={config.baseUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  placeholder="https://api.groq.com/openai/v1"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#182235] border border-[#C9D7EA] dark:border-[#2A3A57] font-mono text-xs font-semibold"
                />
              </div>
            </div>
          )}

          {/* Model Name */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#365480] dark:text-[#C5D6EE]">
              Tên Model (có thể tự gõ)
            </label>
            {config.provider === 'gemini' && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#526580] dark:text-[#A9BAD3]">
                  Gợi ý miễn phí:
                </span>
                {GEMINI_MODEL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, modelName: preset.id }))}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                      config.modelName === preset.id
                        ? 'bg-[#4A6FA5] text-white border-[#2E4970]'
                        : 'bg-[#F4F7FC] dark:bg-[#101726] border-[#C9D7EA] dark:border-[#2E4263] hover:border-[#4A6FA5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={config.modelName}
              onChange={(e) => setConfig((prev) => ({ ...prev, modelName: e.target.value }))}
              placeholder={DEFAULT_MODELS[config.provider]}
              className="w-full h-11 px-3.5 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#D4DFEE] dark:border-[#2A3A57] font-mono text-sm font-semibold focus:outline-none focus:border-[#4A6FA5]"
            />
          </div>

          {/* Step-by-step free Gemini 4 Helium API key guide */}
          {config.provider === 'gemini' && (
            <div className="rounded-2xl bg-[#EEF4FC] dark:bg-[#101B2E] border border-[#C6DAF2] dark:border-[#284066] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#22324A] dark:text-[#F1F5FB]">
                  Hướng dẫn lấy API Key Gemini 4 Helium miễn phí (4 bước)
                </p>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-[#4A6FA5] dark:text-[#8FB2E5] hover:underline flex items-center gap-1"
                >
                  <span>Mở Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs font-semibold text-[#3A4D68] dark:text-[#C5D6EE] leading-relaxed">
                <li>
                  Truy cập{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#4A6FA5] dark:text-[#8FB2E5]"
                  >
                    aistudio.google.com/apikey
                  </a>{' '}
                  và đăng nhập bằng tài khoản Google.
                </li>
                <li>
                  Bấm <strong>Create API Key</strong>, chọn dự án (hoặc tạo dự án mới) rồi sao chép
                  mã bắt đầu bằng <span className="font-mono">AIza...</span>
                </li>
                <li>
                  Dán mã vào ô <strong>API Key</strong> bên dưới và chọn model{' '}
                  <span className="font-mono font-bold text-[#2D7A47] dark:text-[#98D8AA]">
                    gemini-4-helium
                  </span>{' '}
                  (có gói miễn phí theo giới hạn lượt/phút &amp; lượt/ngày của Google AI Studio).
                </li>
                <li>
                  Bấm <strong>Kiểm tra kết nối</strong> thấy báo xanh rồi bấm{' '}
                  <strong>Lưu cài đặt</strong> là dùng được ngay!
                </li>
              </ol>
            </div>
          )}

          {/* API Key Input with Show/Hide & Clear */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#365480] dark:text-[#C5D6EE]">
                API Key
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-[#4A6FA5] dark:text-[#8FB2E5] hover:underline flex items-center gap-1"
              >
                <span>Lấy Key Gemini miễn phí</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={config.apiKey}
                  onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={
                    config.provider === 'gemini'
                      ? 'Dán AIza... của bạn vào đây'
                      : 'Dán sk-... của bạn vào đây'
                  }
                  autoComplete="off"
                  className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#D4DFEE] dark:border-[#2A3A57] font-mono text-sm font-semibold focus:outline-none focus:border-[#4A6FA5]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  title={showKey ? 'Ẩn Key' : 'Hiện Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#526580] hover:bg-white/70 dark:hover:bg-[#1F2D46] cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleDeleteKey}
                title="Xóa Key"
                className="h-11 px-3 rounded-xl bg-[#FF8B94]/20 hover:bg-[#FF8B94]/35 border-b-4 border-[#D66A73] active:border-b-0 active:translate-y-1 text-[#9E2A35] dark:text-[#FFB3BA] font-bold text-xs flex items-center gap-1 cursor-pointer transition-all"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Xóa Key</span>
              </button>
            </div>
          </div>
        </div>

        {/* Test Connection Output */}
        {testResult && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-start gap-2 border ${
              testResult.ok
                ? 'bg-[#98D8AA]/25 border-[#6BB884] text-[#1E4D2D] dark:text-[#C5F2D2]'
                : 'bg-[#FF8B94]/20 border-[#E06672] text-[#9E2A35] dark:text-[#FFB3BA]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p>{testResult.message}</p>
              {testResult.latencyMs > 0 && (
                <p className="font-mono opacity-75">Độ trễ: {testResult.latencyMs}ms</p>
              )}
            </div>
          </div>
        )}

        {savedNotice && (
          <p className="text-xs font-bold text-[#3D7A52] dark:text-[#98D8AA] text-center">
            Đã lưu cài đặt AI vào trình duyệt!
          </p>
        )}

        {/* Footer Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#EDF2F9] dark:border-[#24324A]">
          <button
            type="button"
            disabled={testing || !config.apiKey.trim()}
            onClick={handleTest}
            className="h-11 px-4 rounded-xl bg-[#FFE066] hover:bg-[#F5D247] disabled:opacity-45 border-b-4 border-[#D4A900] active:border-b-0 active:translate-y-1 text-[#22324A] font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{testing ? 'Đang gửi "Hi"...' : 'Kiểm tra kết nối'}</span>
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-b-4 border-[#C9D7EA] dark:border-[#2A3A57] active:border-b-0 active:translate-y-1 font-bold text-xs cursor-pointer transition-all"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-11 px-6 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-b-4 border-[#2E4970] active:border-b-0 active:translate-y-1 text-white font-bold text-xs cursor-pointer transition-all"
            >
              Lưu cài đặt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
