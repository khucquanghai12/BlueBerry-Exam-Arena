import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import mammoth from 'mammoth';
import type {
  AnswerValue,
  AuthUser,
  AvatarId,
  ChatStickerMessage,
  Exam,
  GameMode,
  HistoryEntry,
  PlayerSubmissionSummary,
  PowerUpId,
  Question,
  QuestionResult,
  QuestionStat,
  ReactionBurst,
  RoomPlayer,
  RoomSettings,
  RoomSnapshot,
  RoomStatus,
  SabotageEvent,
  ViolationLog,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '15mb' }));

// =========================================================================
// PERSISTENT SERVER-SIDE JSON STORE (No Firebase required!)
// Set DATA_DIR env var when deploying to Render/Railway/Fly.io/VPS volume
// =========================================================================

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const STORE_FILE = path.join(DATA_DIR, 'store.json');

interface StoredUser extends AuthUser {
  passwordHash: string;
  salt: string;
}

interface StoredHistoryEntry extends HistoryEntry {
  ownerId: string;
}

interface StoreShape {
  users: StoredUser[];
  exams: Exam[];
  histories: StoredHistoryEntry[];
}

function loadStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreShape>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        histories: Array.isArray(parsed.histories) ? parsed.histories : [],
      };
    }
  } catch (err) {
    console.error('Error loading persistent store:', err);
  }
  return { users: [], exams: [], histories: [] };
}

const store: StoreShape = loadStore();

function persistStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error('Error saving persistent store:', err);
  }
}

// =========================================================================
// CUSTOM USERNAME / PASSWORD AUTH (scrypt + Bearer token in memory)
// =========================================================================

const sessions = new Map<string, { userId: string; expiresAt: number }>();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function publicUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    nickname: u.nickname,
    avatarId: u.avatarId,
    color: u.color,
    createdAt: u.createdAt,
  };
}

function createSessionToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

interface AuthedRequest extends Request {
  user?: StoredUser;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản để thực hiện.' });
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' });
  }
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Tài khoản không tồn tại.' });
  }
  req.user = user;
  req.authToken = token;
  next();
}

app.post('/api/auth/register', (req: Request, res: Response) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const nickname =
    typeof req.body?.nickname === 'string' && req.body.nickname.trim()
      ? req.body.nickname.trim().slice(0, 24)
      : rawUsername;
  const avatarId = (typeof req.body?.avatarId === 'string' ? req.body.avatarId : 'scholar') as AvatarId;
  const color = typeof req.body?.color === 'string' ? req.body.color : '#4A6FA5';

  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(rawUsername)) {
    return res.status(400).json({
      error: 'Tên đăng nhập dài 3–24 ký tự, chỉ gồm chữ không dấu, số, dấu gạch dưới hoặc chấm.',
    });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
  }

  const lower = rawUsername.toLowerCase();
  if (store.users.some((u) => u.username.toLowerCase() === lower)) {
    return res.status(409).json({ error: 'Tên đăng nhập này đã được sử dụng.' });
  }

  const { hash, salt } = hashPassword(password);
  const user: StoredUser = {
    id: `u_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    username: rawUsername,
    nickname,
    avatarId,
    color,
    createdAt: Date.now(),
    passwordHash: hash,
    salt,
  };
  store.users.push(user);
  persistStore();

  const token = createSessionToken(user.id);
  res.status(201).json({ token, user: publicUser(user) });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!rawUsername || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  const user = store.users.find((u) => u.username.toLowerCase() === rawUsername.toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }

  const token = createSessionToken(user.id);
  res.json({ token, user: publicUser(user) });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.authToken) sessions.delete(req.authToken);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: publicUser(req.user!) });
});

app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  if (typeof req.body?.nickname === 'string' && req.body.nickname.trim()) {
    user.nickname = req.body.nickname.trim().slice(0, 24);
  }
  if (typeof req.body?.avatarId === 'string') {
    user.avatarId = req.body.avatarId as AvatarId;
  }
  if (typeof req.body?.color === 'string') {
    user.color = req.body.color;
  }
  persistStore();
  res.json({ user: publicUser(user) });
});

// =========================================================================
// ONLINE EXAMS & HISTORY CRUD (Protected by Bearer token)
// =========================================================================

app.get('/api/exams', requireAuth, (req: AuthedRequest, res: Response) => {
  const list = store.exams
    .filter((e) => e.ownerId === req.user!.id)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  res.json({ exams: list });
});

app.post('/api/exams', requireAuth, (req: AuthedRequest, res: Response) => {
  const body = req.body as Partial<Exam>;
  if (!Array.isArray(body?.questions) || body.questions.length === 0) {
    return res.status(400).json({ error: 'Đề thi phải có ít nhất 1 câu hỏi.' });
  }
  const now = Date.now();
  const existingIdx = body.id
    ? store.exams.findIndex((e) => e.id === body.id && e.ownerId === req.user!.id)
    : -1;

  const exam: Exam = {
    id: existingIdx >= 0 ? body.id! : `exam_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: req.user!.id,
    title: String(body.title ?? 'Đề thi mới').trim().slice(0, 140),
    subject: String(body.subject ?? 'Tổng hợp').trim().slice(0, 80),
    description: String(body.description ?? '').trim().slice(0, 400),
    durationMinutes: Math.min(180, Math.max(1, Number(body.durationMinutes) || 15)),
    questions: body.questions,
    createdAt: existingIdx >= 0 ? store.exams[existingIdx].createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) store.exams[existingIdx] = exam;
  else store.exams.unshift(exam);
  persistStore();
  res.json({ exam });
});

app.delete('/api/exams/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id);
  const idx = store.exams.findIndex((e) => e.id === id && e.ownerId === req.user!.id);
  if (idx < 0) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
  store.exams.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

app.get('/api/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const list = store.histories
    .filter((h) => h.ownerId === req.user!.id)
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, 40);
  res.json({ history: list });
});

app.post('/api/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const entry = req.body as HistoryEntry;
  if (!entry?.examTitle) return res.status(400).json({ error: 'Dữ liệu lịch sử không hợp lệ.' });
  const stored: StoredHistoryEntry = {
    ...entry,
    id: entry.id || `h_${Date.now().toString(36)}`,
    ownerId: req.user!.id,
    playedAt: entry.playedAt || Date.now(),
  };
  store.histories.unshift(stored);
  if (store.histories.length > 500) store.histories.length = 500;
  persistStore();
  res.json({ entry: stored });
});

app.delete('/api/history', requireAuth, (req: AuthedRequest, res: Response) => {
  store.histories = store.histories.filter((h) => h.ownerId !== req.user!.id);
  persistStore();
  res.json({ ok: true });
});

// =========================================================================
// GEMINI AI PROXY ROUTES
// =========================================================================

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trên máy chủ.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeAiQuestions(rawQuestions: Array<Partial<Question>> | undefined): Question[] {
  return (rawQuestions ?? []).map((q, idx) => {
    const id = `q_${Date.now()}_${idx}_${crypto.randomBytes(2).toString('hex')}`;
    const options = Array.isArray(q.options)
      ? q.options.map((opt, oi) => ({
          id: opt.id || ['A', 'B', 'C', 'D', 'E', 'F'][oi] || `opt_${oi}`,
          text: String(opt.text ?? ''),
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
      type: q.type ?? 'mcq_single',
      prompt: String(q.prompt ?? '').trim(),
      points: typeof q.points === 'number' && q.points > 0 ? q.points : q.type === 'essay' ? 2 : 1,
      options,
      correctOptionIds: Array.isArray(q.correctOptionIds) ? q.correctOptionIds : undefined,
      subStatements,
      shortAnswers: Array.isArray(q.shortAnswers) ? q.shortAnswers.map(String) : undefined,
      rubric: q.rubric ? String(q.rubric) : undefined,
      sampleSolution: q.sampleSolution ? String(q.sampleSolution) : undefined,
      explanation: q.explanation ? String(q.explanation) : undefined,
    };
  });
}

const EXAM_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subject: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['mcq_single', 'mcq_multi', 'true_false', 'short_answer', 'essay'],
          },
          prompt: { type: 'string' },
          points: { type: 'number' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, text: { type: 'string' } },
              required: ['id', 'text'],
            },
          },
          correctOptionIds: { type: 'array', items: { type: 'string' } },
          subStatements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
                isTrue: { type: 'boolean' },
              },
              required: ['id', 'text', 'isTrue'],
            },
          },
          shortAnswers: { type: 'array', items: { type: 'string' } },
          rubric: { type: 'string' },
          sampleSolution: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['type', 'prompt', 'points'],
      },
    },
  },
  required: ['title', 'subject', 'questions'],
};

const PARSE_SYSTEM_PROMPT =
  'Bạn là trợ lý biên tập đề thi EdTech chuyên nghiệp cho Blueberry Exam Arena. ' +
  'Hãy chuyển đổi đề thi thành JSON chuẩn. Bắt buộc bọc mọi công thức toán/lý/hóa trong chuẩn LaTeX $...$ hoặc $$...$$. ' +
  'Phân loại chính xác vào: mcq_single, mcq_multi, true_false (mệnh đề a/b/c/d), short_answer (số/từ khóa), essay (tự luận). ' +
  'Nếu đề không ghi rõ đáp án đúng, hãy tự giải để xác định đáp án chính xác nhất.';

app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({ available: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/parse-exam', async (req: Request, res: Response) => {
  try {
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
    if (!rawText) return res.status(400).json({ error: 'Vui lòng dán nội dung đề thi.' });
    if (rawText.length > 40000) return res.status(400).json({ error: 'Văn bản quá dài.' });

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: PARSE_SYSTEM_PROMPT,
      input: `Bóc tách đề thi sau thành JSON:\n\n${rawText}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: EXAM_JSON_SCHEMA },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      title: parsed.title || 'Đề thi mới',
      subject: parsed.subject || 'Tổng hợp',
      questions: normalizeAiQuestions(parsed.questions),
    });
  } catch (err) {
    console.error('AI parse-exam error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi tách đề AI.' });
  }
});

// Convert uploaded exam file (PDF, image, TXT, MD, CSV) into interactive web exam!
app.post('/api/ai/parse-file', async (req: Request, res: Response) => {
  try {
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName : 'de-thi';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
    const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent : '';

    if (!base64Data && !textContent.trim()) {
      return res.status(400).json({ error: 'Không nhận được nội dung file đề thi.' });
    }

    const ai = getGeminiClient();
    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    if (base64Data) {
      const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const isDocx =
        /\.docx$/i.test(fileName) ||
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      if (isDocx) {
        const buffer = Buffer.from(clean, 'base64');
        const extracted = await mammoth.extractRawText({ buffer });
        const docText = (extracted.value || '').trim();
        if (!docText) {
          return res.status(400).json({
            error: 'File .docx này không chứa văn bản đọc được (nếu là ảnh quét, hãy xuất ra PDF/PNG).',
          });
        }
        inputBlocks.push({
          type: 'text',
          text: `Chuyển đổi nội dung file Word "${fileName}" sau đây thành JSON đề thi chuẩn kèm LaTeX $...$:\n\n${docText.slice(0, 40000)}`,
        });
      } else if (mimeType === 'application/pdf' || /\.pdf$/i.test(fileName)) {
        inputBlocks.push({ type: 'document', mime_type: 'application/pdf', data: clean });
        inputBlocks.push({
          type: 'text',
          text: `Trích xuất nhanh toàn bộ câu hỏi, đáp án và công thức toán (bọc $...$) trong file PDF "${fileName}" thành JSON chuẩn. Bỏ qua phần lời chào, header/footer thừa.`,
        });
      } else if (/^image\/(png|jpeg|jpg|webp)$/i.test(mimeType)) {
        inputBlocks.push({
          type: 'image',
          mime_type: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
          data: clean,
        });
        inputBlocks.push({
          type: 'text',
          text: `Đọc kỹ toàn bộ đề thi trong ảnh "${fileName}" và chuyển thành JSON chuẩn kèm công thức LaTeX $...$.`,
        });
      } else {
        return res.status(400).json({
          error: 'Định dạng file chưa hỗ trợ. Hãy dùng PDF, DOCX, ảnh PNG/JPG, TXT, MD, CSV hoặc JSON.',
        });
      }
    } else {
      inputBlocks.push({
        type: 'text',
        text: `Chuyển đổi nội dung file đề thi "${fileName}" sau đây thành JSON chuẩn:\n\n${textContent.slice(0, 40000)}`,
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: PARSE_SYSTEM_PROMPT,
      input: inputBlocks,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: EXAM_JSON_SCHEMA },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      title: parsed.title || fileName.replace(/\.[^.]+$/, ''),
      subject: parsed.subject || 'Tổng hợp',
      questions: normalizeAiQuestions(parsed.questions),
    });
  } catch (err) {
    console.error('AI parse-file error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Không thể chuyển đổi file đề thi.',
    });
  }
});

// Generate a brand-new exam directly from topic/grade/difficulty/question counts via Gemini API
app.post('/api/ai/generate-exam', async (req: Request, res: Response) => {
  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'Tổng hợp';
    const level = typeof req.body?.level === 'string' ? req.body.level.trim() : 'THPT';
    const difficulty = typeof req.body?.difficulty === 'string' ? req.body.difficulty.trim() : 'Trung bình';
    const extraNotes = typeof req.body?.extraNotes === 'string' ? req.body.extraNotes.trim() : '';

    const mcqSingleCount = Math.min(25, Math.max(0, Number(req.body?.mcqSingleCount) || 0));
    const mcqMultiCount = Math.min(10, Math.max(0, Number(req.body?.mcqMultiCount) || 0));
    const trueFalseCount = Math.min(10, Math.max(0, Number(req.body?.trueFalseCount) || 0));
    const shortAnswerCount = Math.min(15, Math.max(0, Number(req.body?.shortAnswerCount) || 0));
    const essayCount = Math.min(5, Math.max(0, Number(req.body?.essayCount) || 0));

    const total = mcqSingleCount + mcqMultiCount + trueFalseCount + shortAnswerCount + essayCount;
    if (!topic) {
      return res.status(400).json({ error: 'Vui lòng nhập chủ đề hoặc tên bài học cần tạo đề.' });
    }
    if (total === 0) {
      return res.status(400).json({ error: 'Hãy chọn ít nhất 1 câu hỏi để AI tạo đề.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Bạn là chuyên gia ra đề thi EdTech tiếng Việt cho hệ thống Blueberry Exam Arena. ' +
        'Hãy biên soạn đề thi chính xác về kiến thức, rõ ràng, không sai sót đáp án. ' +
        'Mọi công thức toán/lý/hóa bắt buộc bọc trong chuẩn LaTeX $...$ (inline) hoặc $$...$$ (display). ' +
        'Với câu true_false luôn tạo đủ 4 mệnh đề a/b/c/d. Với câu mcq_single và mcq_multi luôn tạo đủ 4 lựa chọn A/B/C/D. ' +
        'Với câu essay bắt buộc có rubric chấm điểm chi tiết từng ý và sampleSolution chuẩn. ' +
        'Mọi câu hỏi nên kèm explanation ngắn gọn dễ hiểu.',
      input:
        `Hãy tạo một đề thi mới hoàn toàn bằng tiếng Việt theo yêu cầu:\n` +
        `- Môn học: ${subject}\n` +
        `- Chủ đề: ${topic}\n` +
        `- Trình độ: ${level}\n` +
        `- Độ khó: ${difficulty}\n` +
        `- Cơ cấu câu hỏi chính xác:\n` +
        `  + Chọn 1 đáp án (mcq_single): ${mcqSingleCount} câu\n` +
        `  + Chọn nhiều đáp án (mcq_multi): ${mcqMultiCount} câu\n` +
        `  + Đúng/Sai 4 mệnh đề (true_false): ${trueFalseCount} câu\n` +
        `  + Trả lời ngắn (short_answer): ${shortAnswerCount} câu\n` +
        `  + Tự luận (essay): ${essayCount} câu\n` +
        (extraNotes ? `- Ghi chú thêm: ${extraNotes}\n` : ''),
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: EXAM_JSON_SCHEMA },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      title: parsed.title || `Đề ôn tập: ${topic}`,
      subject: parsed.subject || subject,
      questions: normalizeAiQuestions(parsed.questions),
    });
  } catch (err) {
    console.error('AI generate-exam error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Không thể tạo đề thi bằng AI.',
    });
  }
});

app.post('/api/ai/format-latex', async (req: Request, res: Response) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ error: 'Chưa có nội dung để định dạng.' });
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Chỉ trả về văn bản đã chuẩn hóa mọi công thức toán/lý/hóa sang LaTeX hợp lệ ($...$ hoặc $$...$$). Không thêm giải thích.',
      input: text,
      store: false,
      generation_config: { thinking_level: 'low' },
    });
    res.json({ formattedText: interaction.output_text?.trim() || text });
  } catch (err) {
    console.error('AI format-latex error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi chuẩn hóa LaTeX.' });
  }
});

app.post('/api/ai/grade-essay', async (req: Request, res: Response) => {
  try {
    const { prompt = '', rubric = '', maxPoints = 2, studentText = '', imageBase64, imageMimeType } =
      req.body ?? {};
    if (!prompt) return res.status(400).json({ error: 'Thiếu đề bài tự luận.' });
    if (!studentText?.trim() && !imageBase64) {
      return res.status(400).json({ error: 'Học sinh chưa nhập bài làm hoặc tải ảnh.' });
    }

    const ai = getGeminiClient();
    const inputBlocks: Array<
      { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
    > = [];
    if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
      const clean = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const mime =
        typeof imageMimeType === 'string' && /^image\/(png|jpeg|jpg|webp)$/i.test(imageMimeType)
          ? imageMimeType
          : 'image/jpeg';
      inputBlocks.push({
        type: 'image',
        mime_type: mime === 'image/jpg' ? 'image/jpeg' : mime,
        data: clean,
      });
    }
    inputBlocks.push({
      type: 'text',
      text: `Đề bài:\n${prompt}\n\nRubric:\n${rubric || 'Chấm công tâm theo kiến thức chuẩn.'}\n\nĐiểm tối đa: ${maxPoints}\n\nBài làm học sinh:\n${studentText || '(Xem ảnh đính kèm)'}`,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Bạn là giáo viên chấm tự luận của Blueberry Exam Arena. Trả về JSON gồm: score, maxPoints, breakdown, mistakes, missingKeywords, modelAnswer, encouragement. Mọi công thức toán bọc trong $...$.',
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'number' },
            maxPoints: { type: 'number' },
            breakdown: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  criterion: { type: 'string' },
                  earned: { type: 'number' },
                  max: { type: 'number' },
                  comment: { type: 'string' },
                },
                required: ['criterion', 'earned', 'max', 'comment'],
              },
            },
            mistakes: { type: 'array', items: { type: 'string' } },
            missingKeywords: { type: 'array', items: { type: 'string' } },
            modelAnswer: { type: 'string' },
            encouragement: { type: 'string' },
          },
          required: ['score', 'maxPoints', 'breakdown', 'mistakes', 'missingKeywords', 'modelAnswer', 'encouragement'],
        },
      },
    });
    res.json(JSON.parse(interaction.output_text?.trim() || '{}'));
  } catch (err) {
    console.error('AI grade-essay error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi chấm tự luận AI.' });
  }
});

app.post('/api/ai/explain', async (req: Request, res: Response) => {
  try {
    const { question, userAnswer } = req.body ?? {};
    if (!question?.prompt) return res.status(400).json({ error: 'Thiếu thông tin câu hỏi.' });
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Bạn là gia sư Blueberry Study. Giải thích ngắn gọn bằng tiếng Việt (tối đa 160 từ), mọi công thức toán bọc trong $...$.',
      input: `Câu hỏi: ${JSON.stringify(question)}\nTrả lời học sinh: ${JSON.stringify(userAnswer ?? 'Bỏ trống')}`,
      store: false,
      generation_config: { thinking_level: 'low' },
    });
    res.json({ explanation: interaction.output_text?.trim() || '' });
  } catch (err) {
    console.error('AI explain error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Lỗi giải thích AI.' });
  }
});

// =========================================================================
// REALTIME MULTIPLAYER ROOMS (4 Core Modes: Exam, Peak, Race, Survival)
// =========================================================================

const ALLOWED_MODES: GameMode[] = ['exam', 'peak', 'race', 'survival'];
const ATTACK_ITEMS: PowerUpId[] = ['earthquake', 'ink_splat', 'freeze', 'shuffle_trap'];
const RACE_TARGET_DISTANCE = 1000;

interface ServerRoom {
  code: string;
  hostId: string;
  status: RoomStatus;
  locked: boolean;
  examTitle: string;
  examSubject: string;
  originalQuestions: Question[];
  activeQuestions: Question[];
  filteredOutEssayCount: number;
  settings: RoomSettings;
  players: Map<string, RoomPlayer>;
  sockets: Map<string, WebSocket>;
  countdownEndsAt?: number;
  startedAt?: number;
  endsAt?: number;
  winnerId?: string;
  winnerTeam?: 'blue' | 'gold' | 'draw';
  tugPosition: number;
  bossHp: number;
  bossMaxHp: number;
  tileMultipliers: Record<string, number>;
  sabotageFeed: SabotageEvent[];
  stickers: ChatStickerMessage[];
  violations: ViolationLog[];
  submissions: Map<string, PlayerSubmissionSummary>;
  answerLogs: Map<string, { attempts: number; correct: number }>;
  playerAnswers: Map<string, Map<string, AnswerValue>>;
  playerResults: Map<string, Map<string, QuestionResult>>;
  lastActivity: number;
  countdownTimer?: NodeJS.Timeout;
  endTimer?: NodeJS.Timeout;
}

const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  for (let i = 0; i < 60; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeQuestionForClient(q: Question, revealAnswers: boolean): Question {
  if (revealAnswers) return q;
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    points: q.points,
    options: q.options,
    subStatements: q.subStatements?.map((s) => ({ id: s.id, text: s.text, isTrue: false })),
    numericTolerance: q.numericTolerance,
    timeLimitSec: q.timeLimitSec,
  };
}

function computeQuestionStats(room: ServerRoom): QuestionStat[] {
  return room.activeQuestions.map((q) => {
    const stat = room.answerLogs.get(q.id) ?? { attempts: 0, correct: 0 };
    return {
      questionId: q.id,
      prompt: q.prompt,
      type: q.type,
      attempts: stat.attempts,
      correct: stat.correct,
      accuracy: stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : 0,
    };
  });
}

function buildSnapshot(room: ServerRoom, viewerId: string): RoomSnapshot {
  const isHost = viewerId === room.hostId;
  const revealAnswers = room.status === 'FINISHED' || isHost;
  const submissionsObj: Record<string, PlayerSubmissionSummary> = {};
  if (room.status === 'FINISHED' || isHost) {
    room.submissions.forEach((val, key) => (submissionsObj[key] = val));
  } else {
    const own = room.submissions.get(viewerId);
    if (own) submissionsObj[viewerId] = own;
  }

  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    locked: room.locked,
    examTitle: room.examTitle,
    examSubject: room.examSubject,
    totalQuestions: room.activeQuestions.length,
    filteredOutEssayCount: room.filteredOutEssayCount,
    settings: room.settings,
    players: Array.from(room.players.values()),
    questions: room.activeQuestions.map((q) => sanitizeQuestionForClient(q, revealAnswers)),
    countdownEndsAt: room.countdownEndsAt,
    startedAt: room.startedAt,
    endsAt: room.endsAt,
    winnerId: room.winnerId,
    winnerTeam: room.winnerTeam,
    tugPosition: room.tugPosition,
    bossHp: room.bossHp,
    bossMaxHp: room.bossMaxHp,
    tileMultipliers: room.status === 'FINISHED' ? room.tileMultipliers : {},
    sabotageFeed: room.sabotageFeed.slice(-12),
    stickers: room.stickers.slice(-30),
    violations: isHost || room.status === 'FINISHED' ? room.violations.slice(-60) : [],
    questionStats: room.status === 'FINISHED' || isHost ? computeQuestionStats(room) : [],
    submissions: submissionsObj,
    serverTime: Date.now(),
  };
}

function sendJson(ws: WebSocket | undefined, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom) {
  room.lastActivity = Date.now();
  room.sockets.forEach((ws, playerId) => {
    sendJson(ws, { type: 'room:state', snapshot: buildSnapshot(room, playerId) });
  });
}

function broadcastEvent(room: ServerRoom, payload: unknown, exceptPlayerId?: string) {
  room.sockets.forEach((ws, playerId) => {
    if (exceptPlayerId && playerId === exceptPlayerId) return;
    sendJson(ws, payload);
  });
}

function normalizeText(str: string): string {
  return str.trim().toLowerCase().replace(/\s+/g, ' ');
}

function evaluateObjectiveQuestion(q: Question, ans: AnswerValue | undefined): QuestionResult {
  if (!ans || q.type === 'essay') {
    return {
      questionId: q.id,
      isCorrect: false,
      earnedPoints: 0,
      maxPoints: q.points,
      autoGraded: q.type !== 'essay',
      explanation: q.explanation,
    };
  }
  if (q.type === 'mcq_single') {
    const picked = ans.selectedOptionIds ?? [];
    const correct = q.correctOptionIds ?? [];
    const ok = picked.length === 1 && correct.includes(picked[0]);
    return { questionId: q.id, isCorrect: ok, earnedPoints: ok ? q.points : 0, maxPoints: q.points, autoGraded: true, explanation: q.explanation };
  }
  if (q.type === 'mcq_multi') {
    const picked = [...new Set(ans.selectedOptionIds ?? [])].sort();
    const correct = [...new Set(q.correctOptionIds ?? [])].sort();
    const ok = picked.length === correct.length && picked.every((id, i) => id === correct[i]);
    return { questionId: q.id, isCorrect: ok, earnedPoints: ok ? q.points : 0, maxPoints: q.points, autoGraded: true, explanation: q.explanation };
  }
  if (q.type === 'true_false') {
    const subs = q.subStatements ?? [];
    if (subs.length === 0) return { questionId: q.id, isCorrect: false, earnedPoints: 0, maxPoints: q.points, autoGraded: true };
    const map = ans.trueFalseMap ?? {};
    let rightCount = 0;
    subs.forEach((s) => {
      if (typeof map[s.id] === 'boolean' && map[s.id] === s.isTrue) rightCount++;
    });
    let ratio = rightCount / subs.length;
    if (subs.length === 4) ratio = [0, 0.1, 0.25, 0.5, 1][rightCount] ?? 0;
    return {
      questionId: q.id,
      isCorrect: rightCount === subs.length,
      earnedPoints: Number((q.points * ratio).toFixed(2)),
      maxPoints: q.points,
      autoGraded: true,
      explanation: q.explanation,
    };
  }
  if (q.type === 'short_answer') {
    const raw = normalizeText(ans.shortText ?? '');
    const accepted = (q.shortAnswers ?? []).map(normalizeText).filter(Boolean);
    const tol = q.numericTolerance ?? 0.01;
    let ok = accepted.includes(raw);
    if (!ok && raw !== '') {
      const userNum = Number(raw.replace(',', '.'));
      if (!Number.isNaN(userNum)) {
        ok = accepted.some((acc) => {
          const accNum = Number(acc.replace(',', '.'));
          return !Number.isNaN(accNum) && Math.abs(userNum - accNum) <= tol;
        });
      }
    }
    return { questionId: q.id, isCorrect: ok, earnedPoints: ok ? q.points : 0, maxPoints: q.points, autoGraded: true, explanation: q.explanation };
  }
  return { questionId: q.id, isCorrect: false, earnedPoints: 0, maxPoints: q.points, autoGraded: true };
}

function defaultPowerUps(_enabled: boolean): Record<PowerUpId, number> {
  // Players start with 0 items — all sabotage/shield items are earned via 10% (20% on streak >= 3) drops!
  return { earthquake: 0, ink_splat: 0, freeze: 0, shuffle_trap: 0, shield: 0 };
}

function grantRandomSabotage(p: RoomPlayer): PowerUpId {
  const pool: PowerUpId[] = ['earthquake', 'ink_splat', 'freeze', 'shuffle_trap', 'shield'];
  const picked = pool[Math.floor(Math.random() * pool.length)];
  p.powerUps[picked] = Math.min(3, (p.powerUps[picked] ?? 0) + 1);
  return picked;
}

function prepareActiveQuestions(room: ServerRoom): { questions: Question[]; filteredOut: number } {
  const isGame = room.settings.mode !== 'exam';
  let filteredOut = 0;
  let list = room.originalQuestions.filter((q) => {
    if (isGame && q.type === 'essay') {
      filteredOut++;
      return false;
    }
    return true;
  });

  if (room.settings.shuffleQuestions || isGame) {
    list = shuffleArray(list);
  }
  if (room.settings.shuffleOptions || isGame) {
    list = list.map((q) => {
      if ((q.type === 'mcq_single' || q.type === 'mcq_multi') && q.options) {
        return { ...q, options: shuffleArray(q.options) };
      }
      return q;
    });
  }

  return { questions: list, filteredOut };
}

function generateTileMultipliers(questions: Question[]): Record<string, number> {
  const choices = [1, 1, 1.5, 1.5, 2, 2, 3];
  const map: Record<string, number> = {};
  questions.forEach((q) => {
    map[q.id] = choices[Math.floor(Math.random() * choices.length)];
  });
  return map;
}

function autoBalanceTeam(room: ServerRoom): 'blue' | 'gold' {
  let blue = 0;
  let gold = 0;
  room.players.forEach((p) => {
    if (p.team === 'blue') blue++;
    else gold++;
  });
  return blue <= gold ? 'blue' : 'gold';
}

function resetPlayerForMatch(p: RoomPlayer, settings: RoomSettings) {
  p.score = 0;
  p.step = 0;
  p.streak = 0;
  p.maxStreak = 0;
  p.correctCount = 0;
  p.wrongCount = 0;
  p.answeredCount = 0;
  p.currentQuestionIndex = 0;
  p.submitted = false;
  p.submittedAt = undefined;
  p.violationsCount = 0;
  p.lives = 3;
  p.eliminated = false;
  p.raceDistance = 0;
  p.nitroActive = false;
  p.bossDamage = 0;
  p.gold = 0;
  p.shieldActive = false;
  p.doubleActive = false;
  p.frozenUntil = 0;
  p.earthquakeUntil = 0;
  p.shuffleTrapUntil = 0;
  p.dazedUntil = 0;
  p.powerUps = defaultPowerUps(settings.enablePowerUps);
}

function rankRoomPlayers(room: ServerRoom): RoomPlayer[] {
  return Array.from(room.players.values()).sort((a, b) => {
    if (room.settings.mode === 'peak' && b.step !== a.step) return b.step - a.step;
    if (room.settings.mode === 'race' && b.raceDistance !== a.raceDistance) {
      return b.raceDistance - a.raceDistance;
    }
    if (room.settings.mode === 'survival') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.lives !== a.lives) return b.lives - a.lives;
    }
    if (b.score !== a.score) return b.score - a.score;
    return (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity);
  });
}

function finalizeRoom(room: ServerRoom, explicitWinnerId?: string, explicitWinnerTeam?: 'blue' | 'gold' | 'draw') {
  if (room.status === 'FINISHED') return;
  if (room.countdownTimer) clearTimeout(room.countdownTimer);
  if (room.endTimer) clearTimeout(room.endTimer);
  room.status = 'FINISHED';

  if (room.settings.mode === 'exam') {
    room.players.forEach((player) => {
      if (!player.submitted) {
        commitPlayerSubmission(room, player.id, room.playerAnswers.get(player.id) ?? new Map());
      }
    });
  } else {
    const maxScore = room.activeQuestions.reduce((acc, q) => acc + q.points, 0);
    room.players.forEach((player) => {
      const answersObj: Record<string, AnswerValue> = {};
      const resultsObj: Record<string, QuestionResult> = {};
      room.playerAnswers.get(player.id)?.forEach((v, k) => (answersObj[k] = v));
      room.playerResults.get(player.id)?.forEach((v, k) => (resultsObj[k] = v));
      room.submissions.set(player.id, {
        playerId: player.id,
        nickname: player.nickname,
        avatarId: player.avatarId,
        score: player.score,
        maxScore,
        correctCount: player.correctCount,
        wrongCount: player.wrongCount,
        step: player.step,
        maxStreak: player.maxStreak,
        submittedAt: player.submittedAt,
        violationsCount: player.violationsCount,
        answers: answersObj,
        results: resultsObj,
      });
    });
  }

  const ranked = rankRoomPlayers(room);
  room.winnerId = explicitWinnerId ?? ranked[0]?.id;
  broadcastRoom(room);
}

function commitPlayerSubmission(room: ServerRoom, playerId: string, answerMap: Map<string, AnswerValue>) {
  const player = room.players.get(playerId);
  if (!player) return;
  let totalScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let maxScore = 0;
  const answersObj: Record<string, AnswerValue> = {};
  const resultsObj: Record<string, QuestionResult> = {};

  room.activeQuestions.forEach((q) => {
    maxScore += q.points;
    const ans = answerMap.get(q.id);
    if (ans) answersObj[q.id] = ans;
    const result = evaluateObjectiveQuestion(q, ans);
    resultsObj[q.id] = result;
    totalScore += result.earnedPoints;
    if (q.type !== 'essay') {
      const log = room.answerLogs.get(q.id) ?? { attempts: 0, correct: 0 };
      log.attempts += 1;
      if (result.isCorrect) {
        correctCount++;
        log.correct += 1;
      } else wrongCount++;
      room.answerLogs.set(q.id, log);
    }
  });

  player.score = Number(totalScore.toFixed(2));
  player.correctCount = correctCount;
  player.wrongCount = wrongCount;
  player.answeredCount = answerMap.size;
  player.submitted = true;
  player.submittedAt = Date.now();
  room.playerAnswers.set(playerId, answerMap);
  room.playerResults.set(playerId, new Map(Object.entries(resultsObj)));
  room.submissions.set(playerId, {
    playerId: player.id,
    nickname: player.nickname,
    avatarId: player.avatarId,
    score: player.score,
    maxScore,
    correctCount,
    wrongCount,
    step: player.step,
    maxStreak: player.maxStreak,
    submittedAt: player.submittedAt,
    violationsCount: player.violationsCount,
    answers: answersObj,
    results: resultsObj,
  });
}

setInterval(() => {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  rooms.forEach((room, code) => {
    if (room.lastActivity < cutoff) {
      if (room.countdownTimer) clearTimeout(room.countdownTimer);
      if (room.endTimer) clearTimeout(room.endTimer);
      rooms.delete(code);
    }
  });
}, 30 * 60 * 1000);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws: WebSocket) => {
  let currentRoomCode: string | null = null;
  let currentPlayerId: string | null = null;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      const type = String(msg?.type ?? '');

      if (type === 'room:create') {
        const exam = msg.exam as Exam | undefined;
        const player = msg.player as { id: string; nickname: string; avatarId: AvatarId; color: string } | undefined;
        const settings = msg.settings as Partial<RoomSettings> | undefined;
        if (!exam || !Array.isArray(exam.questions) || exam.questions.length === 0) {
          sendJson(ws, { type: 'error', message: 'Đề thi phải có ít nhất 1 câu hỏi.' });
          return;
        }
        if (!player?.id || !player.nickname?.trim()) {
          sendJson(ws, { type: 'error', message: 'Vui lòng đăng nhập hoặc nhập biệt danh trước.' });
          return;
        }

        const mode: GameMode = ALLOWED_MODES.includes(settings?.mode as GameMode)
          ? (settings!.mode as GameMode)
          : 'exam';

        const code = generateRoomCode();
        const roomSettings: RoomSettings = {
          mode,
          mountainSteps: Math.min(30, Math.max(5, Number(settings?.mountainSteps) || 10)),
          shuffleQuestions: settings?.shuffleQuestions !== false,
          shuffleOptions: settings?.shuffleOptions !== false,
          enablePowerUps: settings?.enablePowerUps !== false,
          durationMinutes: Math.min(180, Math.max(1, Number(settings?.durationMinutes) || exam.durationMinutes || 10)),
          allowInstantFeedback: settings?.allowInstantFeedback !== false,
          antiCheatEnabled: settings?.antiCheatEnabled !== false,
          slipOnWrong: settings?.slipOnWrong !== false,
        };

        const room: ServerRoom = {
          code,
          hostId: player.id,
          status: 'LOBBY',
          locked: false,
          examTitle: exam.title || 'Đề thi mới',
          examSubject: exam.subject || 'Tổng hợp',
          originalQuestions: exam.questions,
          activeQuestions: [],
          filteredOutEssayCount: 0,
          settings: roomSettings,
          players: new Map(),
          sockets: new Map(),
          tugPosition: 0,
          bossHp: 1000,
          bossMaxHp: 1000,
          tileMultipliers: {},
          sabotageFeed: [],
          stickers: [],
          violations: [],
          submissions: new Map(),
          answerLogs: new Map(),
          playerAnswers: new Map(),
          playerResults: new Map(),
          lastActivity: Date.now(),
        };

        const prep = prepareActiveQuestions(room);
        room.activeQuestions = prep.questions;
        room.filteredOutEssayCount = prep.filteredOut;
        if (room.settings.mode === 'peak') {
          room.settings.mountainSteps = Math.max(1, prep.questions.length);
        }
        room.tileMultipliers = generateTileMultipliers(prep.questions);

        const hostPlayer: RoomPlayer = {
          id: player.id,
          nickname: player.nickname.trim().slice(0, 24),
          avatarId: player.avatarId || 'scholar',
          color: player.color || '#4A6FA5',
          isHost: true,
          connected: true,
          team: 'blue',
          score: 0,
          step: 0,
          streak: 0,
          maxStreak: 0,
          correctCount: 0,
          wrongCount: 0,
          answeredCount: 0,
          currentQuestionIndex: 0,
          submitted: false,
          violationsCount: 0,
          lives: 3,
          eliminated: false,
          raceDistance: 0,
          nitroActive: false,
          bossDamage: 0,
          gold: 0,
          shieldActive: false,
          doubleActive: false,
          frozenUntil: 0,
          earthquakeUntil: 0,
          shuffleTrapUntil: 0,
          dazedUntil: 0,
          powerUps: defaultPowerUps(roomSettings.enablePowerUps),
        };

        room.players.set(hostPlayer.id, hostPlayer);
        room.sockets.set(hostPlayer.id, ws);
        rooms.set(code, room);
        currentRoomCode = code;
        currentPlayerId = hostPlayer.id;

        sendJson(ws, { type: 'room:joined', code, playerId: hostPlayer.id });
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const cleanCode = String(msg.code ?? '').replace(/\D/g, '').slice(0, 6);
        const player = msg.player as { id: string; nickname: string; avatarId: AvatarId; color: string } | undefined;
        const room = rooms.get(cleanCode);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Không tìm thấy phòng #${cleanCode}.` });
          return;
        }
        if (!player?.id || !player.nickname?.trim()) {
          sendJson(ws, { type: 'error', message: 'Vui lòng nhập biệt danh hoặc đăng nhập.' });
          return;
        }
        const existing = room.players.get(player.id);
        if (!existing && room.locked) {
          sendJson(ws, { type: 'error', message: 'Phòng này đã bị chủ phòng khóa.' });
          return;
        }

        if (existing) {
          existing.connected = true;
          existing.nickname = player.nickname.trim().slice(0, 24);
          existing.avatarId = player.avatarId || existing.avatarId;
        } else {
          room.players.set(player.id, {
            id: player.id,
            nickname: player.nickname.trim().slice(0, 24),
            avatarId: player.avatarId || 'scholar',
            color: player.color || '#6B8EBF',
            isHost: player.id === room.hostId,
            connected: true,
            team: autoBalanceTeam(room),
            score: 0,
            step: 0,
            streak: 0,
            maxStreak: 0,
            correctCount: 0,
            wrongCount: 0,
            answeredCount: 0,
            currentQuestionIndex: 0,
            submitted: false,
            violationsCount: 0,
            lives: 3,
            eliminated: false,
            raceDistance: 0,
            nitroActive: false,
            bossDamage: 0,
            gold: 0,
            shieldActive: false,
            doubleActive: false,
            frozenUntil: 0,
            earthquakeUntil: 0,
            shuffleTrapUntil: 0,
            dazedUntil: 0,
            powerUps: defaultPowerUps(room.settings.enablePowerUps),
          });
        }

        room.sockets.set(player.id, ws);
        currentRoomCode = cleanCode;
        currentPlayerId = player.id;
        sendJson(ws, { type: 'room:joined', code: cleanCode, playerId: player.id });
        broadcastRoom(room);
        return;
      }

      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const sender = room.players.get(currentPlayerId);
      if (!sender) return;

      if (type === 'room:leave') {
        room.sockets.delete(currentPlayerId);
        if (room.status === 'LOBBY' && currentPlayerId !== room.hostId) {
          room.players.delete(currentPlayerId);
        } else sender.connected = false;
        currentRoomCode = null;
        currentPlayerId = null;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:switch_team' && room.status === 'LOBBY') {
        sender.team = sender.team === 'blue' ? 'gold' : 'blue';
        broadcastRoom(room);
        return;
      }

      if (type === 'room:update_settings' && currentPlayerId === room.hostId && room.status === 'LOBBY') {
        const next = msg.settings as Partial<RoomSettings>;
        const nextMode = ALLOWED_MODES.includes(next.mode as GameMode)
          ? (next.mode as GameMode)
          : room.settings.mode;
        room.settings = {
          ...room.settings,
          ...next,
          mode: nextMode,
          mountainSteps: Math.min(30, Math.max(5, Number(next.mountainSteps ?? room.settings.mountainSteps))),
          durationMinutes: Math.min(180, Math.max(1, Number(next.durationMinutes ?? room.settings.durationMinutes))),
        };
        const prep = prepareActiveQuestions(room);
        room.activeQuestions = prep.questions;
        room.filteredOutEssayCount = prep.filteredOut;
        if (room.settings.mode === 'peak') {
          room.settings.mountainSteps = Math.max(1, prep.questions.length);
        }
        room.players.forEach((p) => (p.powerUps = defaultPowerUps(room.settings.enablePowerUps)));
        broadcastRoom(room);
        return;
      }

      if (type === 'room:toggle_lock' && currentPlayerId === room.hostId) {
        room.locked = !room.locked;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:kick' && currentPlayerId === room.hostId) {
        const targetId = String(msg.targetId ?? '');
        if (targetId && targetId !== room.hostId) {
          sendJson(room.sockets.get(targetId), { type: 'room:kicked', message: 'Bạn đã được chủ phòng mời ra.' });
          room.sockets.delete(targetId);
          room.players.delete(targetId);
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'room:reaction') {
        const kind = String(msg.kind ?? 'berry') as ReactionBurst['kind'];
        const allowed = ['heart', 'clap', 'laugh', 'fire', 'berry', 'wow'];
        broadcastEvent(room, {
          type: 'room:reaction',
          burst: {
            id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            playerId: sender.id,
            nickname: sender.nickname,
            kind: allowed.includes(kind) ? kind : 'berry',
            timestamp: Date.now(),
          },
        });
        return;
      }

      if (type === 'room:sticker') {
        room.stickers.push({
          id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: sender.id,
          nickname: sender.nickname,
          avatarId: sender.avatarId,
          stickerId: String(msg.stickerId ?? 'cheer').slice(0, 24),
          text: String(msg.text ?? '').slice(0, 80),
          timestamp: Date.now(),
        });
        if (room.stickers.length > 50) room.stickers.shift();
        broadcastRoom(room);
        return;
      }

      if (type === 'room:start' && currentPlayerId === room.hostId && room.status === 'LOBBY') {
        const prep = prepareActiveQuestions(room);
        if (prep.questions.length === 0) {
          sendJson(ws, {
            type: 'error',
            message: 'Chế độ Minigame không có câu trắc nghiệm / trả lời ngắn nào (các câu Tự luận đã bị lọc).',
          });
          return;
        }
        room.activeQuestions = prep.questions;
        room.filteredOutEssayCount = prep.filteredOut;
        if (room.settings.mode === 'peak') {
          // Strict rule: X questions = X mountain steps (e.g. 50 questions -> 50 steps!)
          room.settings.mountainSteps = Math.max(1, prep.questions.length);
        }
        room.tileMultipliers = generateTileMultipliers(prep.questions);
        room.tugPosition = 0;
        room.bossMaxHp = Math.max(800, room.players.size * 450);
        room.bossHp = room.bossMaxHp;
        room.winnerId = undefined;
        room.winnerTeam = undefined;
        room.submissions.clear();
        room.answerLogs.clear();
        room.playerAnswers.clear();
        room.playerResults.clear();
        room.violations = [];
        room.sabotageFeed = [];
        room.players.forEach((p) => resetPlayerForMatch(p, room.settings));

        room.status = 'COUNTDOWN';
        room.countdownEndsAt = Date.now() + 3300;
        broadcastRoom(room);

        if (room.countdownTimer) clearTimeout(room.countdownTimer);
        room.countdownTimer = setTimeout(() => {
          room.status = 'PLAYING';
          room.startedAt = Date.now();
          room.endsAt = room.startedAt + room.settings.durationMinutes * 60 * 1000;
          broadcastRoom(room);
          if (room.endTimer) clearTimeout(room.endTimer);
          room.endTimer = setTimeout(() => finalizeRoom(room), room.settings.durationMinutes * 60 * 1000);
        }, 3300);
        return;
      }

      if (type === 'room:end' && currentPlayerId === room.hostId && room.status === 'PLAYING') {
        finalizeRoom(room);
        return;
      }

      if (type === 'room:reset_to_lobby' && currentPlayerId === room.hostId) {
        if (room.countdownTimer) clearTimeout(room.countdownTimer);
        if (room.endTimer) clearTimeout(room.endTimer);
        room.status = 'LOBBY';
        room.startedAt = undefined;
        room.endsAt = undefined;
        room.countdownEndsAt = undefined;
        room.winnerId = undefined;
        room.winnerTeam = undefined;
        room.tugPosition = 0;
        room.players.forEach((p) => resetPlayerForMatch(p, room.settings));
        broadcastRoom(room);
        return;
      }

      if (type === 'exam:progress' && room.status === 'PLAYING') {
        sender.currentQuestionIndex = Number(msg.currentQuestionIndex) || 0;
        sender.answeredCount = Number(msg.answeredCount) || 0;
        broadcastRoom(room);
        return;
      }

      if (type === 'exam:violation' && room.status === 'PLAYING') {
        const reason = (['tab_switch', 'fullscreen_exit', 'window_blur'].includes(msg.reason)
          ? msg.reason
          : 'tab_switch') as ViolationLog['reason'];
        sender.violationsCount += 1;
        room.violations.push({
          id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: sender.id,
          nickname: sender.nickname,
          reason,
          timestamp: Date.now(),
        });
        broadcastRoom(room);
        return;
      }

      if (type === 'exam:submit' && room.status === 'PLAYING' && !sender.submitted) {
        const rawAnswers = (msg.answers ?? {}) as Record<string, AnswerValue>;
        commitPlayerSubmission(room, sender.id, new Map(Object.entries(rawAnswers)));
        broadcastRoom(room);
        return;
      }

      if (type === 'game:use_powerup' && room.status === 'PLAYING' && room.settings.mode !== 'exam') {
        const powerId = msg.powerUpId as PowerUpId;
        if (!room.settings.enablePowerUps || !sender.powerUps[powerId] || sender.powerUps[powerId] <= 0) return;

        if (powerId === 'shield') {
          sender.powerUps.shield -= 1;
          sender.shieldActive = true;
          sendJson(ws, { type: 'game:powerup_ack', powerUpId: 'shield', message: '🛡️ Đã bật Khiên Lá bảo vệ!' });
          broadcastRoom(room);
          return;
        }

        if (!ATTACK_ITEMS.includes(powerId)) return;

        // Pick target: specified targetId or top opponent (or self fallback in solo test)
        const opponents = Array.from(room.players.values()).filter(
          (p) => p.id !== sender.id && !p.eliminated && p.connected
        );
        const requestedTargetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target =
          opponents.find((p) => p.id === requestedTargetId) ||
          opponents.sort((a, b) => b.step - a.step || b.score - a.score)[0];

        if (!target) {
          sendJson(ws, { type: 'game:powerup_ack', powerUpId: powerId, message: 'Chưa có đối thủ online để phá đám!' });
          return;
        }

        sender.powerUps[powerId] -= 1;
        const now = Date.now();
        let blockedByShield = false;
        let message = '';

        if (target.shieldActive) {
          target.shieldActive = false;
          blockedByShield = true;
          message = `${sender.nickname} tấn công ${target.nickname}, nhưng Khiên Lá đã chặn đứng! 🛡️`;
          sendJson(room.sockets.get(target.id), {
            type: 'game:shield_blocked',
            fromNickname: sender.nickname,
            kind: powerId,
          });
        } else if (powerId === 'earthquake') {
          target.earthquakeUntil = now + 5000;
          target.dazedUntil = now + 5000;
          message = `${sender.nickname} vừa gây Động đất làm rung chuyển núi của ${target.nickname}! 🫨`;
          sendJson(room.sockets.get(target.id), {
            type: 'game:sabotaged',
            kind: 'earthquake',
            fromNickname: sender.nickname,
            durationMs: 5000,
          });
        } else if (powerId === 'ink_splat') {
          target.dazedUntil = now + 4000;
          message = `${sender.nickname} vừa ném bom nước việt quất vào ${target.nickname}! 🫐`;
          sendJson(room.sockets.get(target.id), {
            type: 'game:sabotaged',
            kind: 'ink_splat',
            fromNickname: sender.nickname,
            blobs: 5,
          });
        } else if (powerId === 'freeze') {
          target.frozenUntil = now + 4000;
          target.dazedUntil = now + 4000;
          message = `${sender.nickname} vừa Đóng băng ${target.nickname} trong 4 giây! 🧊`;
          sendJson(room.sockets.get(target.id), {
            type: 'game:frozen',
            byNickname: sender.nickname,
            until: target.frozenUntil,
          });
        } else if (powerId === 'shuffle_trap') {
          target.shuffleTrapUntil = now + 12000;
          target.dazedUntil = now + 4000;
          message = `${sender.nickname} vừa Xáo trộn nút đáp án của ${target.nickname}! 🔀`;
          sendJson(room.sockets.get(target.id), {
            type: 'game:sabotaged',
            kind: 'shuffle_trap',
            fromNickname: sender.nickname,
            durationMs: 12000,
          });
        }

        const event: SabotageEvent = {
          id: `sab_${now}_${Math.random().toString(36).slice(2, 6)}`,
          kind: powerId,
          fromId: sender.id,
          fromNickname: sender.nickname,
          targetId: target.id,
          targetNickname: target.nickname,
          blockedByShield,
          message,
          timestamp: now,
        };
        room.sabotageFeed.push(event);
        if (room.sabotageFeed.length > 25) room.sabotageFeed.shift();

        broadcastEvent(room, { type: 'game:sabotage_banner', event });
        sendJson(ws, { type: 'game:powerup_ack', powerUpId: powerId, message });
        broadcastRoom(room);
        return;
      }

      if (type === 'game:answer' && room.status === 'PLAYING' && room.settings.mode !== 'exam') {
        if (sender.eliminated) return;
        const questionId = String(msg.questionId ?? '');
        const answer = msg.answer as AnswerValue | undefined;
        const elapsedMs = Math.max(0, Math.min(60000, Number(msg.elapsedMs) || 4000));
        const timedOut = Boolean(msg.timedOut);
        const q = room.activeQuestions.find((item) => item.id === questionId);
        if (!q) return;
        if (sender.frozenUntil > Date.now()) return;

        // Clear single-question shuffle trap after answering
        sender.shuffleTrapUntil = 0;

        const evalRes = timedOut
          ? { questionId: q.id, isCorrect: false, earnedPoints: 0, maxPoints: q.points, autoGraded: true, explanation: q.explanation }
          : evaluateObjectiveQuestion(q, answer);

        const log = room.answerLogs.get(q.id) ?? { attempts: 0, correct: 0 };
        log.attempts += 1;
        if (evalRes.isCorrect) log.correct += 1;
        room.answerLogs.set(q.id, log);

        const ansMap = room.playerAnswers.get(sender.id) ?? new Map();
        if (answer) ansMap.set(q.id, answer);
        room.playerAnswers.set(sender.id, ansMap);
        const resMap = room.playerResults.get(sender.id) ?? new Map();
        resMap.set(q.id, evalRes);
        room.playerResults.set(sender.id, resMap);

        const mode = room.settings.mode;
        let stepDelta = 0;
        let pointsAwarded = 0;
        let shieldSaved = false;
        let lifeLost = false;
        let grantedItem: PowerUpId | undefined;
        let raceJump = 0;

        if (evalRes.isCorrect) {
          sender.correctCount += 1;
          sender.streak += 1;
          sender.maxStreak = Math.max(sender.maxStreak, sender.streak);

          const base = Math.max(100, q.points * 100);
          const speedBonus = Math.round(Math.max(0, 12000 - elapsedMs) / 100);

          if (mode === 'peak') {
            // Exact rule: +1 step per right answer; streak boosts points & item drop rate (10% -> 20% at streak >= 3)
            stepDelta = 1;
            pointsAwarded = base + speedBonus + sender.streak * 30;
            sender.step = Math.min(room.settings.mountainSteps, sender.step + 1);

            if (room.settings.enablePowerUps) {
              const dropChance = sender.streak >= 3 ? 0.2 : 0.1;
              if (Math.random() < dropChance) {
                grantedItem = grantRandomSabotage(sender);
              }
            }
          } else if (mode === 'race') {
            const nitro = sender.streak >= 3;
            sender.nitroActive = nitro;
            const speedMeters = Math.round(Math.max(20, 130 - elapsedMs / 110));
            raceJump = nitro ? Math.round(speedMeters * 1.45) : speedMeters;
            sender.raceDistance = Math.min(RACE_TARGET_DISTANCE, sender.raceDistance + raceJump);
            pointsAwarded = (base + speedBonus) * (nitro ? 2 : 1);
          } else if (mode === 'survival') {
            pointsAwarded = base + speedBonus + sender.streak * 35;
          }

          sender.score += pointsAwarded;
        } else {
          sender.wrongCount += 1;
          sender.streak = 0;
          sender.nitroActive = false;

          if (mode === 'peak' && room.settings.slipOnWrong) {
            if (sender.shieldActive) {
              sender.shieldActive = false;
              shieldSaved = true;
            } else {
              stepDelta = -1;
              sender.step = Math.max(0, sender.step - 1);
            }
          } else if (mode === 'survival') {
            if (sender.shieldActive) {
              sender.shieldActive = false;
              shieldSaved = true;
            } else {
              sender.lives = Math.max(0, sender.lives - 1);
              lifeLost = true;
              if (sender.lives === 0) sender.eliminated = true;
            }
          }
        }

        sender.answeredCount += 1;

        sendJson(ws, {
          type: 'game:answer_result',
          questionId: q.id,
          isCorrect: evalRes.isCorrect,
          stepDelta,
          pointsAwarded,
          shieldSaved,
          lifeLost,
          timedOut,
          grantedItem,
          raceJump,
          nitroActive: sender.nitroActive,
          explanation: q.explanation,
        });

        // Win checks per mode
        if (mode === 'peak' && sender.step >= room.settings.mountainSteps) {
          finalizeRoom(room, sender.id);
        } else if (mode === 'race' && sender.raceDistance >= RACE_TARGET_DISTANCE) {
          finalizeRoom(room, sender.id);
        } else if (mode === 'survival' && room.players.size > 1) {
          const alive = Array.from(room.players.values()).filter((p) => !p.eliminated);
          if (alive.length <= 1) finalizeRoom(room, alive[0]?.id);
          else broadcastRoom(room);
        } else if (mode === 'survival' && sender.eliminated) {
          finalizeRoom(room, sender.id);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'room:essay_graded' && (currentPlayerId === room.hostId || currentPlayerId === msg.targetPlayerId)) {
        const targetPlayerId = String(msg.targetPlayerId ?? '');
        const questionId = String(msg.questionId ?? '');
        const essayGrade = msg.essayGrade;
        const sub = room.submissions.get(targetPlayerId);
        if (sub && sub.results[questionId]) {
          const prev = sub.results[questionId].earnedPoints;
          sub.results[questionId] = {
            ...sub.results[questionId],
            earnedPoints: Number(essayGrade.score) || 0,
            isCorrect: Number(essayGrade.score) >= sub.results[questionId].maxPoints * 0.6,
            essayGrade,
          };
          sub.score = Number((sub.score - prev + (Number(essayGrade.score) || 0)).toFixed(2));
          const p = room.players.get(targetPlayerId);
          if (p) p.score = sub.score;
          broadcastRoom(room);
        }
      }
    } catch (err) {
      console.error('WebSocket message error:', err);
    }
  });

  ws.on('close', () => {
    if (!currentRoomCode || !currentPlayerId) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    const player = room.players.get(currentPlayerId);
    if (room.sockets.get(currentPlayerId) === ws) {
      room.sockets.delete(currentPlayerId);
      if (player) {
        player.connected = false;
        broadcastRoom(room);
      }
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Blueberry Exam Arena running at http://localhost:${PORT} (store: ${STORE_FILE})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
