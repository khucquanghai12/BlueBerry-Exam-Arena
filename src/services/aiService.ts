import type { AnswerValue, EssayGradeResult, Exam, Question } from '../types';

export type AiProvider = 'gemini' | 'openai' | 'compatible';

export interface ByokAiConfig {
  provider: AiProvider;
  apiKey: string;
  modelName: string;
  baseUrl: string;
}

export const AI_STORAGE_KEY = 'blueberry_arena_byok_ai_v1';

export const COMPATIBLE_PRESETS = [
  {
    id: 'groq',
    label: 'Groq (Nhanh)',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelName: 'llama-3.3-70b-versatile',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    modelName: 'deepseek-chat',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelName: 'google/gemini-2.5-flash',
  },
] as const;

export const GEMINI_MODEL_PRESETS = [
  { id: 'gemini-4-helium', label: 'Gemini 4 Helium (Free)', note: 'Miễn phí trên Google AI Studio · 1M context' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', note: 'Nhanh & ổn định' },
] as const;

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  gemini: 'gemini-4-helium',
  openai: 'gpt-4o-mini',
  compatible: 'llama-3.3-70b-versatile',
};

export const DEFAULT_AI_CONFIG: ByokAiConfig = {
  provider: 'gemini',
  apiKey: '',
  modelName: 'gemini-4-helium',
  baseUrl: 'https://api.groq.com/openai/v1',
};

export function loadAiConfig(): ByokAiConfig {
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ByokAiConfig>;
    const provider: AiProvider =
      parsed.provider === 'openai' || parsed.provider === 'compatible' ? parsed.provider : 'gemini';
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      modelName:
        typeof parsed.modelName === 'string' && parsed.modelName.trim()
          ? parsed.modelName.trim()
          : DEFAULT_MODELS[provider],
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim()
          : DEFAULT_AI_CONFIG.baseUrl,
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(config: ByokAiConfig): void {
  try {
    localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAiKey(): ByokAiConfig {
  const current = loadAiConfig();
  const next: ByokAiConfig = { ...current, apiKey: '' };
  saveAiConfig(next);
  return next;
}

export function hasAiKey(cfg?: ByokAiConfig): boolean {
  const active = cfg ?? loadAiConfig();
  return active.apiKey.trim().length > 0;
}

export function getProviderLabel(provider: AiProvider): string {
  if (provider === 'gemini') return 'Google Gemini';
  if (provider === 'openai') return 'OpenAI';
  return 'Groq / DeepSeek / OpenRouter';
}

function validateBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('Vui lòng nhập Base URL cho nhà cung cấp AI.');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Base URL không hợp lệ (ví dụ: https://api.groq.com/openai/v1).');
  }
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('Base URL phải bắt đầu bằng https:// để đảm bảo an toàn.');
  }
  return trimmed;
}

function formatFetchError(err: unknown): string {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return 'Kết nối quá thời gian chờ. Hãy thử lại hoặc đổi model nhanh hơn.';
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'MISSING_AI_KEY') return msg;
  if (/failed to fetch|networkerror|cors/i.test(msg)) {
    return 'Lỗi mạng hoặc CORS từ trình duyệt. Nhà cung cấp này có thể chặn gọi trực tiếp từ web (thử dùng Gemini, OpenRouter hoặc Groq).';
  }
  return msg;
}

const LATEX_N_CMD = /^n(?:eq|e|u|abla|eg|ot|otin|exists|mid|subseteq|cong|leq|geq|parallel|atural|orm|ewline|ormalsize|oindent|cap|cup|sim)(?![a-zA-ZÀ-ỹ])/;
const LATEX_T_CMD = /^t(?:ext|extbf|extit|extrm|exttt|extsc|extsf|imes|an|anh|heta|au|o|op|riangle|riangleleft|riangleright|ilde|herefore|frac|binom|ag)(?![a-zA-ZÀ-ỹ])/i;
const LATEX_R_CMD = /^r(?:ight|ightarrow|ightleftarrows|ightharpoonup|ightharpoondown|ho|angle|ceil|floor|m|ef|oot|ule|enewcommand)(?![a-zA-ZÀ-ỹ])/i;
const LATEX_B_CMD = /^b(?:eta|ar|egin|inom|ig|igl|igr|igm|igg|iggl|iggr|f|m|oxed|ullet|ot|owtie|ackslash|oldsymbol|matrix|mod)(?![a-zA-ZÀ-ỹ])/i;
const LATEX_F_CMD = /^f(?:rac|orall|rown|lat|box|loor|actorial)(?![a-zA-ZÀ-ỹ])/i;

/**
 * Repairs unescaped LaTeX backslashes, stray control chars, and trailing commas
 * inside AI-generated JSON strings so formulas like \frac, \sqrt, \text, \alpha
 * never trigger "Bad escaped character in JSON" or get corrupted into control chars.
 */
function repairJsonString(raw: string): string {
  let out = '';
  let inString = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];

    if (!inString) {
      if (ch === '"') {
        inString = true;
        out += ch;
        i += 1;
        continue;
      }
      // Drop trailing commas before } or ]
      if (ch === ',') {
        let j = i + 1;
        while (j < raw.length && /\s/.test(raw[j])) j += 1;
        if (raw[j] === '}' || raw[j] === ']') {
          i += 1;
          continue;
        }
      }
      out += ch;
      i += 1;
      continue;
    }

    // Inside a JSON double-quoted string
    if (ch === '"') {
      inString = false;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '\\') {
      if (i + 1 >= raw.length) {
        out += '\\\\';
        i += 1;
        continue;
      }
      const next = raw[i + 1];
      if (next === '\\' || next === '"' || next === '/') {
        out += '\\' + next;
        i += 2;
        continue;
      }
      if (next === 'u') {
        const hex = raw.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += '\\u' + hex;
          i += 6;
        } else {
          out += '\\\\u';
          i += 2;
        }
        continue;
      }
      const rest = raw.slice(i + 1);
      if (
        (next === 'n' && LATEX_N_CMD.test(rest)) ||
        (next === 't' && LATEX_T_CMD.test(rest)) ||
        (next === 'r' && LATEX_R_CMD.test(rest)) ||
        (next === 'b' && LATEX_B_CMD.test(rest)) ||
        (next === 'f' && LATEX_F_CMD.test(rest))
      ) {
        out += '\\\\' + next;
        i += 2;
        continue;
      }
      if (next === 'n' || next === 't' || next === 'r' || next === 'b' || next === 'f') {
        out += '\\' + next;
        i += 2;
        continue;
      }
      // Any other escape sequence (\s, \a, \p, \l, \d, \c, \(, \), \[, \], \{, \}, etc.)
      // is invalid JSON — double-escape it so JSON.parse keeps the literal LaTeX backslash!
      out += '\\\\' + next;
      i += 2;
      continue;
    }

    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      if (ch === '\n') out += '\\n';
      else if (ch === '\r') out += '\\r';
      else if (ch === '\t') out += '\\t';
      else out += `\\u${code.toString(16).padStart(4, '0')}`;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = (fenced ? fenced[1] : cleaned).trim();

  if (!candidate.startsWith('{')) {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      candidate = candidate.slice(start, end + 1);
    }
  }

  const repaired = repairJsonString(candidate);
  try {
    return JSON.parse(repaired) as Record<string, unknown>;
  } catch (err) {
    // Secondary fallback: try trimming to last closing brace in case of stray trailing text
    const start = repaired.indexOf('{');
    const end = repaired.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(repaired.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        // fall through to clear error message
      }
    }
    // Check if the model response looks truncated (unclosed braces)
    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    if (openBraces > closeBraces) {
      throw new Error(
        'Nội dung đề trong file quá dài nên phản hồi AI bị cắt giữa chừng. Hãy thử tách file PDF thành từng phần nhỏ hơn (5–10 trang) rồi tải lên lại.'
      );
    }
    const detail = err instanceof Error ? err.message : '';
    throw new Error(
      `AI trả về JSON chưa hợp lệ${detail ? ` (${detail})` : ''}. Hãy thử bấm lại hoặc đổi sang model khác (VD: gemini-2.5-flash).`
    );
  }
}

interface CallPromptOptions {
  systemInstruction: string;
  userText: string;
  jsonMode?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
  documentBase64?: string;
  documentMimeType?: string;
  timeoutMs?: number;
  configOverride?: ByokAiConfig;
}

async function callProviderText(options: CallPromptOptions): Promise<string> {
  const cfg = options.configOverride ?? loadAiConfig();
  const apiKey = cfg.apiKey.trim();
  if (!apiKey) {
    throw new Error('MISSING_AI_KEY');
  }
  const model = (cfg.modelName || DEFAULT_MODELS[cfg.provider]).trim();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 45000);

  try {
    if (cfg.provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const parts: Array<Record<string, unknown>> = [{ text: options.userText }];
      if (options.documentBase64) {
        const cleanDoc = options.documentBase64.includes(',')
          ? options.documentBase64.split(',')[1]
          : options.documentBase64;
        parts.unshift({
          inline_data: {
            mime_type: options.documentMimeType || 'application/pdf',
            data: cleanDoc,
          },
        });
      }
      if (options.imageBase64) {
        const cleanBase64 = options.imageBase64.includes(',')
          ? options.imageBase64.split(',')[1]
          : options.imageBase64;
        parts.unshift({
          inline_data: {
            mime_type: options.imageMimeType || 'image/jpeg',
            data: cleanBase64,
          },
        });
      }

      const body: Record<string, unknown> = {
        system_instruction: { parts: [{ text: options.systemInstruction }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.4,
          ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const detail =
          (errBody as { error?: { message?: string } })?.error?.message ||
          `HTTP ${res.status} ${res.statusText}`;
        throw new Error(`Gemini báo lỗi: ${detail}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
      if (!text) throw new Error('Gemini trả về nội dung rỗng.');
      return text;
    }

    // OpenAI or OpenAI-compatible (Groq / DeepSeek / OpenRouter)
    const base =
      cfg.provider === 'openai' ? 'https://api.openai.com/v1' : validateBaseUrl(cfg.baseUrl);
    const endpoint = `${base}/chat/completions`;

    const userContent: string | Array<Record<string, unknown>> = options.imageBase64
      ? [
          { type: 'text', text: options.userText },
          {
            type: 'image_url',
            image_url: {
              url: options.imageBase64.startsWith('data:')
                ? options.imageBase64
                : `data:${options.imageMimeType || 'image/jpeg'};base64,${options.imageBase64}`,
            },
          },
        ]
      : options.userText;

    const payload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: options.systemInstruction },
        { role: 'user', content: userContent },
      ],
      temperature: 0.4,
      ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const detail =
        (errBody as { error?: { message?: string } })?.error?.message ||
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(`${getProviderLabel(cfg.provider)} báo lỗi: ${detail}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) throw new Error('Nhà cung cấp AI trả về nội dung rỗng.');
    return text;
  } catch (err) {
    throw new Error(formatFetchError(err));
  } finally {
    window.clearTimeout(timer);
  }
}

function normalizeQuestions(rawList: unknown): Question[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((raw, idx) => {
    const q = (raw ?? {}) as Partial<Question>;
    const validTypes = ['mcq_single', 'mcq_multi', 'true_false', 'short_answer', 'essay'];
    const type = validTypes.includes(q.type ?? '') ? (q.type as Question['type']) : 'mcq_single';
    const id = `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const options = Array.isArray(q.options)
      ? q.options.map((o, oi) => ({
          id: o.id || ['A', 'B', 'C', 'D', 'E', 'F'][oi] || `opt_${oi}`,
          text: String(o.text ?? ''),
        }))
      : undefined;
    const subStatements = Array.isArray(q.subStatements)
      ? q.subStatements.map((s, si) => ({
          id: s.id || ['a', 'b', 'c', 'd'][si] || `s_${si}`,
          text: String(s.text ?? ''),
          isTrue: Boolean(s.isTrue),
        }))
      : undefined;
    return {
      id,
      type,
      prompt: String(q.prompt ?? '').trim(),
      points: typeof q.points === 'number' && q.points > 0 ? q.points : type === 'essay' ? 2 : 1,
      options,
      correctOptionIds: Array.isArray(q.correctOptionIds) ? q.correctOptionIds.map(String) : undefined,
      subStatements,
      shortAnswers: Array.isArray(q.shortAnswers) ? q.shortAnswers.map(String) : undefined,
      numericTolerance: typeof q.numericTolerance === 'number' ? q.numericTolerance : 0.01,
      rubric: q.rubric ? String(q.rubric) : undefined,
      sampleSolution: q.sampleSolution ? String(q.sampleSolution) : undefined,
      explanation: q.explanation ? String(q.explanation) : undefined,
    };
  });
}

export async function testAiConnection(config: ByokAiConfig): Promise<{
  ok: boolean;
  message: string;
  latencyMs: number;
}> {
  const start = Date.now();
  try {
    if (!config.apiKey.trim()) {
      return { ok: false, message: 'Bạn chưa dán API Key.', latencyMs: 0 };
    }
    const reply = await callProviderText({
      systemInstruction: 'Reply in 2–5 short words in Vietnamese or English.',
      userText: 'Hi',
      timeoutMs: 18000,
      configOverride: config,
    });
    return {
      ok: true,
      message: `Kết nối thành công! AI phản hồi: "${reply.slice(0, 60)}"`,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không thể kết nối tới AI.',
      latencyMs: Date.now() - start,
    };
  }
}

export interface GenerateExamParams {
  topic: string;
  subject: string;
  level: string;
  difficulty: string;
  mcqSingleCount: number;
  mcqMultiCount: number;
  trueFalseCount: number;
  shortAnswerCount: number;
  essayCount: number;
  durationMinutes: number;
  extraNotes?: string;
}

const EXAM_JSON_SHAPE_GUIDE = `QUAN TRỌNG VỀ ESCAPE JSON: Mọi dấu gạch chéo ngược của LaTeX BẮT BUỘC phải viết đôi (\\\\), ví dụ: "$\\\\frac{1}{2}$", "$\\\\sqrt{x}$", "$\\\\text{cm}$", "$\\\\alpha$". Không để chuỗi \\ đơn lẻ gây lỗi JSON.
Trả về DUY NHẤT một JSON object hợp lệ với cấu trúc:
{
  "title": "Tên đề thi",
  "subject": "Môn học",
  "questions": [
    {
      "type": "mcq_single" | "mcq_multi" | "true_false" | "short_answer" | "essay",
      "prompt": "Nội dung câu hỏi (bọc công thức toán bằng $...$)",
      "points": 1,
      "options": [{"id":"A","text":"..."},{"id":"B","text":"..."},{"id":"C","text":"..."},{"id":"D","text":"..."}],
      "correctOptionIds": ["A"],
      "subStatements": [{"id":"a","text":"...","isTrue":true},{"id":"b","text":"...","isTrue":false},{"id":"c","text":"...","isTrue":true},{"id":"d","text":"...","isTrue":false}],
      "shortAnswers": ["42"],
      "rubric": "Thang điểm chi tiết nếu là essay",
      "sampleSolution": "Lời giải mẫu nếu là essay",
      "explanation": "Giải thích ngắn gọn"
    }
  ]
}`;

export async function generateExamWithAi(params: GenerateExamParams): Promise<Exam> {
  const raw = await callProviderText({
    systemInstruction:
      'Bạn là chuyên gia biên soạn đề thi EdTech tiếng Việt cho Blueberry Exam Arena. ' +
      'Bắt buộc bọc mọi công thức toán/lý/hóa bằng LaTeX $...$ hoặc $$...$$. ' +
      'Với true_false tạo đủ 4 mệnh đề a/b/c/d. Với mcq_single/mcq_multi tạo đủ 4 lựa chọn A/B/C/D. ' +
      EXAM_JSON_SHAPE_GUIDE,
    userText:
      `Tạo đề thi mới bằng tiếng Việt:\n` +
      `- Môn: ${params.subject}\n- Chủ đề: ${params.topic}\n- Cấp lớp: ${params.level}\n- Độ khó: ${params.difficulty}\n` +
      `- Cơ cấu:\n  + mcq_single: ${params.mcqSingleCount}\n  + mcq_multi: ${params.mcqMultiCount}\n` +
      `  + true_false: ${params.trueFalseCount}\n  + short_answer: ${params.shortAnswerCount}\n  + essay: ${params.essayCount}\n` +
      (params.extraNotes ? `- Ghi chú: ${params.extraNotes}` : ''),
    jsonMode: true,
    timeoutMs: 60000,
  });

  const parsed = extractJsonObject(raw);
  const questions = normalizeQuestions(parsed.questions);
  if (questions.length === 0) {
    throw new Error('AI không tạo được câu hỏi nào. Hãy thử lại với chủ đề rõ hơn.');
  }
  const now = Date.now();
  return {
    id: `exam_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: String(parsed.title || `Đề ôn tập: ${params.topic}`),
    subject: String(parsed.subject || params.subject),
    description: `Tạo bằng AI (${getProviderLabel(loadAiConfig().provider)}) · ${params.level} · ${params.difficulty}`,
    durationMinutes: params.durationMinutes || 15,
    questions,
    createdAt: now,
    updatedAt: now,
  };
}

export async function parseExamTextWithAi(rawText: string): Promise<{
  title: string;
  subject: string;
  questions: Question[];
}> {
  const raw = await callProviderText({
    systemInstruction:
      'Bạn là trợ lý chuyển đổi đề thi sang JSON cho Blueberry Exam Arena. ' +
      'Bọc mọi công thức toán/lý/hóa bằng LaTeX $...$ hoặc $$...$$. ' +
      'Nếu đề chưa có đáp án đúng, hãy tự giải để xác định đáp án chuẩn. ' +
      EXAM_JSON_SHAPE_GUIDE,
    userText: `Bóc tách đề thi sau thành JSON:\n\n${rawText.slice(0, 35000)}`,
    jsonMode: true,
    timeoutMs: 60000,
  });

  const parsed = extractJsonObject(raw);
  const questions = normalizeQuestions(parsed.questions);
  if (questions.length === 0) {
    throw new Error('Không tìm thấy câu hỏi nào trong văn bản.');
  }
  return {
    title: String(parsed.title || 'Đề thi mới'),
    subject: String(parsed.subject || 'Tổng hợp'),
    questions,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được file đề thi.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Convert an uploaded exam file (PDF, DOCX, Image, TXT, MD, CSV) into questions
 * strictly using the user's own BYOK API key stored in localStorage.
 */
export async function parseExamFileWithUserAi(file: File): Promise<{
  title: string;
  subject: string;
  questions: Question[];
}> {
  const cfg = loadAiConfig();
  if (!cfg.apiKey.trim()) {
    throw new Error('MISSING_AI_KEY');
  }

  const isText = file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name);
  const isDocx =
    /\.docx$/i.test(file.name) ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImage =
    /^image\/(png|jpeg|jpg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);

  if (isText) {
    const textContent = await file.text();
    if (!textContent.trim()) {
      throw new Error('File văn bản trống, không có nội dung để bóc tách.');
    }
    return parseExamTextWithAi(textContent);
  }

  if (isDocx) {
    const base64Data = await readFileAsDataUrl(file);
    const res = await fetch('/api/utils/extract-docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: file.name, base64Data }),
    });
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
    if (!res.ok || !data.text?.trim()) {
      throw new Error(
        data.error ||
          'File .docx không chứa văn bản đọc được (nếu là ảnh quét, hãy xuất ra PDF/PNG).'
      );
    }
    return parseExamTextWithAi(data.text);
  }

  if (isPdf) {
    if (cfg.provider !== 'gemini') {
      throw new Error(
        `Nhà cung cấp ${getProviderLabel(cfg.provider)} chưa hỗ trợ đọc file PDF trực tiếp từ trình duyệt. Hãy đổi sang Google Gemini (miễn phí) trong Cài đặt AI, hoặc chuyển đề sang file .DOCX / .TXT / ảnh chụp.`
      );
    }
    const base64Data = await readFileAsDataUrl(file);
    const raw = await callProviderText({
      systemInstruction:
        'Bạn là trợ lý chuyển đổi đề thi sang JSON cho Blueberry Exam Arena. ' +
        'Bọc mọi công thức toán/lý/hóa bằng LaTeX $...$ hoặc $$...$$. ' +
        'Nếu đề chưa có đáp án đúng, hãy tự giải để xác định đáp án chuẩn. ' +
        EXAM_JSON_SHAPE_GUIDE,
      userText: `Trích xuất toàn bộ câu hỏi, đáp án và công thức toán trong file PDF "${file.name}" thành JSON chuẩn. Bỏ qua phần lời chào, header/footer thừa.`,
      documentBase64: base64Data,
      documentMimeType: 'application/pdf',
      jsonMode: true,
      timeoutMs: 90000,
    });
    const parsed = extractJsonObject(raw);
    const questions = normalizeQuestions(parsed.questions);
    if (questions.length === 0) {
      throw new Error('Không tìm thấy câu hỏi nào trong file PDF.');
    }
    return {
      title: String(parsed.title || file.name.replace(/\.[^.]+$/, '')),
      subject: String(parsed.subject || 'Tổng hợp'),
      questions,
    };
  }

  if (isImage) {
    const base64Data = await readFileAsDataUrl(file);
    const mimeType =
      file.type && /^image\/(png|jpeg|jpg|webp)$/i.test(file.type)
        ? file.type === 'image/jpg'
          ? 'image/jpeg'
          : file.type
        : /\.png$/i.test(file.name)
          ? 'image/png'
          : /\.webp$/i.test(file.name)
            ? 'image/webp'
            : 'image/jpeg';

    const raw = await callProviderText({
      systemInstruction:
        'Bạn là trợ lý chuyển đổi đề thi sang JSON cho Blueberry Exam Arena. ' +
        'Bọc mọi công thức toán/lý/hóa bằng LaTeX $...$ hoặc $$...$$. ' +
        'Nếu đề chưa có đáp án đúng, hãy tự giải để xác định đáp án chuẩn. ' +
        EXAM_JSON_SHAPE_GUIDE,
      userText: `Đọc kỹ toàn bộ đề thi trong ảnh "${file.name}" và chuyển thành JSON chuẩn kèm công thức LaTeX $...$.`,
      imageBase64: base64Data,
      imageMimeType: mimeType,
      jsonMode: true,
      timeoutMs: 75000,
    });
    const parsed = extractJsonObject(raw);
    const questions = normalizeQuestions(parsed.questions);
    if (questions.length === 0) {
      throw new Error('Không tìm thấy câu hỏi nào trong ảnh đề thi.');
    }
    return {
      title: String(parsed.title || file.name.replace(/\.[^.]+$/, '')),
      subject: String(parsed.subject || 'Tổng hợp'),
      questions,
    };
  }

  throw new Error(
    'Định dạng file chưa hỗ trợ. Hãy dùng PDF, DOCX, ảnh PNG/JPG/WEBP, TXT, MD, CSV hoặc JSON.'
  );
}

export async function gradeEssayWithAi(params: {
  prompt: string;
  rubric?: string;
  maxPoints: number;
  studentText?: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<EssayGradeResult> {
  const raw = await callProviderText({
    systemInstruction:
      'Bạn là giáo viên chấm tự luận công tâm của Blueberry Exam Arena. Mọi công thức toán bọc trong $...$. ' +
      'Trả về DUY NHẤT JSON object theo cấu trúc:\n' +
      `{"score": number, "maxPoints": ${params.maxPoints}, "breakdown": [{"criterion":"...","earned":number,"max":number,"comment":"..."}], "mistakes": ["..."], "missingKeywords": ["..."], "modelAnswer": "...", "encouragement": "..."}`,
    userText:
      `Đề bài:\n${params.prompt}\n\nThang điểm (Rubric):\n${params.rubric || 'Chấm công tâm theo kiến thức chuẩn.'}\n\n` +
      `Điểm tối đa: ${params.maxPoints}\n\nBài làm học sinh:\n${params.studentText || '(Xem ảnh bài làm viết tay đính kèm)'}`,
    jsonMode: true,
    imageBase64: params.imageBase64,
    imageMimeType: params.imageMimeType,
    timeoutMs: 45000,
  });

  const p = extractJsonObject(raw);
  return {
    score: Math.min(params.maxPoints, Math.max(0, Number(p.score) || 0)),
    maxPoints: params.maxPoints,
    breakdown: Array.isArray(p.breakdown)
      ? (p.breakdown as EssayGradeResult['breakdown'])
      : [],
    mistakes: Array.isArray(p.mistakes) ? p.mistakes.map(String) : [],
    missingKeywords: Array.isArray(p.missingKeywords) ? p.missingKeywords.map(String) : [],
    modelAnswer: String(p.modelAnswer ?? ''),
    encouragement: String(p.encouragement ?? 'Cố gắng phát huy nhé!'),
  };
}

export async function explainQuestionWithAi(
  q: Question,
  studentAnswer?: AnswerValue
): Promise<string> {
  return callProviderText({
    systemInstruction:
      'Giải thích câu hỏi ngắn gọn, dễ hiểu bằng tiếng Việt cho học sinh. Mọi công thức toán bọc bằng $...$.',
    userText:
      `Câu hỏi: ${q.prompt}\n` +
      (q.options ? `Lựa chọn: ${q.options.map((o) => `${o.id}. ${o.text}`).join(' | ')}\n` : '') +
      (q.correctOptionIds ? `Đáp án đúng: ${q.correctOptionIds.join(', ')}\n` : '') +
      (q.shortAnswers ? `Đáp án ngắn: ${q.shortAnswers.join(' / ')}\n` : '') +
      (studentAnswer ? `Bài làm học sinh: ${JSON.stringify(studentAnswer)}` : ''),
    jsonMode: false,
    timeoutMs: 30000,
  });
}

export async function formatLatexWithAi(text: string): Promise<string> {
  return callProviderText({
    systemInstruction:
      'Chỉ trả về văn bản gốc nhưng đã bọc chuẩn mọi công thức toán/lý/hóa bằng LaTeX ($...$ hoặc $$...$$). Không giải thích thêm.',
    userText: text,
    jsonMode: false,
    timeoutMs: 25000,
  });
}
