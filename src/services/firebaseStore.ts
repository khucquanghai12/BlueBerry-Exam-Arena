import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';
import type { AvatarId, Exam, GameMode, HistoryEntry, PlayerProfile, Question, SharedExam } from '../types';

const VALID_AVATARS: AvatarId[] = [
  'scholar',
  'crown',
  'leaf',
  'glasses',
  'cap',
  'star',
  'sleepy',
  'chef',
];

const VALID_MODES: GameMode[] = ['exam', 'peak', 'race', 'survival'];

export interface GoogleAccountInfo {
  uid: string;
  email: string;
  nickname: string;
  avatarId: AvatarId;
  color: string;
  photoURL?: string;
  linkedUsername?: string;
}

export function toValidDocId(raw: string, prefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function safeAvatarId(val: unknown): AvatarId {
  return VALID_AVATARS.includes(val as AvatarId) ? (val as AvatarId) : 'scholar';
}

function safeMode(val: unknown): GameMode {
  return VALID_MODES.includes(val as GameMode) ? (val as GameMode) : 'exam';
}

function timestampToMs(val: unknown, fallback = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const s = Number((val as { seconds: number }).seconds);
    if (Number.isFinite(s)) return s * 1000;
  }
  return fallback;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeQuestion(q: Question, idx: number): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: toValidDocId(q.id || `q_${idx}`, 'q'),
    type: q.type || 'mcq_single',
    prompt: String(q.prompt ?? '').slice(0, 8000),
    points: typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0 ? q.points : 1,
  };
  if (Array.isArray(q.options)) {
    clean.options = q.options.slice(0, 12).map((o, oi) => ({
      id: String(o.id || ['A', 'B', 'C', 'D', 'E', 'F'][oi] || `opt_${oi}`).slice(0, 16),
      text: String(o.text ?? '').slice(0, 2000),
    }));
  }
  if (Array.isArray(q.correctOptionIds)) {
    clean.correctOptionIds = q.correctOptionIds.slice(0, 12).map((s) => String(s).slice(0, 16));
  }
  if (Array.isArray(q.subStatements)) {
    clean.subStatements = q.subStatements.slice(0, 8).map((s, si) => ({
      id: String(s.id || ['a', 'b', 'c', 'd'][si] || `s_${si}`).slice(0, 16),
      text: String(s.text ?? '').slice(0, 2000),
      isTrue: Boolean(s.isTrue),
    }));
  }
  if (Array.isArray(q.shortAnswers)) {
    clean.shortAnswers = q.shortAnswers.slice(0, 20).map((s) => String(s).slice(0, 500));
  }
  if (typeof q.numericTolerance === 'number' && Number.isFinite(q.numericTolerance)) {
    clean.numericTolerance = q.numericTolerance;
  }
  if (q.rubric) clean.rubric = String(q.rubric).slice(0, 3000);
  if (q.sampleSolution) clean.sampleSolution = String(q.sampleSolution).slice(0, 4000);
  if (q.explanation) clean.explanation = String(q.explanation).slice(0, 3000);
  if (typeof q.timeLimitSec === 'number' && Number.isFinite(q.timeLimitSec)) {
    clean.timeLimitSec = q.timeLimitSec;
  }
  return stripUndefinedDeep(clean);
}

export async function signInWithGooglePopup(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Bạn đã đóng cửa sổ đăng nhập Google.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Trình duyệt đã chặn cửa sổ bật lên (popup). Hãy cho phép popup rồi thử lại.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('Tên miền hiện tại chưa được cấp phép trong Firebase Authentication.');
    }
    throw new Error(
      err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google, vui lòng thử lại.'
    );
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth).catch(() => {});
}

const inflightProfileEnsures = new Map<string, Promise<GoogleAccountInfo>>();

export async function ensureUserProfile(
  user: User,
  defaults?: { nickname?: string; avatarId?: AvatarId; color?: string; linkedUsername?: string }
): Promise<GoogleAccountInfo> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const email = (user.email || '').trim().slice(0, 254);

  const key = `${user.uid}__${defaults?.linkedUsername || ''}`;
  const existingPromise = inflightProfileEnsures.get(key);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<GoogleAccountInfo> => {
    try {
      return await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          const currentEmail = typeof data.email === 'string' ? data.email : '';
          const currentLinked =
            typeof data.linkedUsername === 'string' ? data.linkedUsername : undefined;

          const nextLinked =
            defaults?.linkedUsername?.trim().slice(0, 40) || currentLinked;

          if (email && email !== currentEmail) {
            tx.update(ref, { email, updatedAt: serverTimestamp() });
          } else if (defaults?.linkedUsername && nextLinked !== currentLinked) {
            tx.update(ref, { linkedUsername: nextLinked, updatedAt: serverTimestamp() });
          }

          return {
            uid: user.uid,
            email: email || currentEmail,
            nickname:
              typeof data.nickname === 'string' && data.nickname.trim()
                ? data.nickname
                : (user.displayName || 'Học viên').slice(0, 40),
            avatarId: safeAvatarId(data.avatarId),
            color: typeof data.color === 'string' && data.color.trim() ? data.color : '#4A6FA5',
            photoURL: user.photoURL || undefined,
            linkedUsername: nextLinked,
          };
        }

        const nickname = (
          defaults?.nickname ||
          user.displayName ||
          email.split('@')[0] ||
          'Học viên'
        )
          .trim()
          .slice(0, 40);
        const avatarId = safeAvatarId(defaults?.avatarId);
        const color = (defaults?.color || '#4A6FA5').slice(0, 20);

        const payload: Record<string, unknown> = {
          uid: user.uid,
          email: email || 'user@example.com',
          nickname: nickname || 'Học viên',
          avatarId,
          color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (defaults?.linkedUsername?.trim()) {
          payload.linkedUsername = defaults.linkedUsername.trim().slice(0, 40);
        }

        tx.set(ref, payload);
        return {
          uid: user.uid,
          email: String(payload.email),
          nickname: String(payload.nickname),
          avatarId,
          color,
          photoURL: user.photoURL || undefined,
          linkedUsername: defaults?.linkedUsername?.trim().slice(0, 40),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      inflightProfileEnsures.delete(key);
    }
  })();

  inflightProfileEnsures.set(key, task);
  return task;
}

export async function updateCloudProfile(
  uid: string,
  patch: { nickname?: string; avatarId?: AvatarId; color?: string; linkedUsername?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.nickname !== undefined) {
      updateData.nickname = patch.nickname.trim().slice(0, 40) || 'Học viên';
    }
    if (patch.avatarId !== undefined) updateData.avatarId = safeAvatarId(patch.avatarId);
    if (patch.color !== undefined) updateData.color = patch.color.slice(0, 20) || '#4A6FA5';
    if (patch.linkedUsername !== undefined) {
      updateData.linkedUsername = patch.linkedUsername.trim().slice(0, 40);
    }
    await updateDoc(doc(db, 'users', uid), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudExams(uid: string): Promise<Exam[]> {
  const path = `users/${uid}/exams`;
  try {
    const q = query(collection(db, 'users', uid, 'exams'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list: Exam[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        title: String(data.title ?? 'Đề thi không tên'),
        subject: String(data.subject ?? 'Tổng hợp'),
        description: String(data.description ?? ''),
        durationMinutes: Number(data.durationMinutes) || 15,
        questions: Array.isArray(data.questions) ? (data.questions as Question[]) : [],
        createdAt: timestampToMs(data.createdAt),
        updatedAt: timestampToMs(data.updatedAt),
      };
    });
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudExam(uid: string, exam: Exam): Promise<Exam> {
  const examId = toValidDocId(exam.id || `exam_${Date.now().toString(36)}`, 'exam');
  const path = `users/${uid}/exams/${examId}`;
  const ref = doc(db, 'users', uid, 'exams', examId);

  const sanitizedTitle = (exam.title || 'Đề thi mới').trim().slice(0, 200) || 'Đề thi mới';
  const sanitizedSubject = (exam.subject || 'Tổng hợp').trim().slice(0, 100);
  const sanitizedDesc = (exam.description || '').trim().slice(0, 1000);
  const sanitizedDuration = Math.min(300, Math.max(1, Number(exam.durationMinutes) || 15));
  const sanitizedQuestions = (exam.questions ?? []).slice(0, 150).map((q, i) => sanitizeQuestion(q, i));

  try {
    const existed = await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        tx.update(ref, {
          title: sanitizedTitle,
          subject: sanitizedSubject,
          description: sanitizedDesc,
          durationMinutes: sanitizedDuration,
          questions: sanitizedQuestions,
          updatedAt: serverTimestamp(),
        });
        return true;
      }
      tx.set(ref, {
        ownerId: uid,
        title: sanitizedTitle,
        subject: sanitizedSubject,
        description: sanitizedDesc,
        durationMinutes: sanitizedDuration,
        questions: sanitizedQuestions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return false;
    });
    const now = Date.now();
    return {
      ...exam,
      id: examId,
      ownerId: uid,
      title: sanitizedTitle,
      subject: sanitizedSubject,
      description: sanitizedDesc,
      durationMinutes: sanitizedDuration,
      updatedAt: now,
      createdAt: existed ? exam.createdAt || now : now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudExam(uid: string, examId: string): Promise<void> {
  const safeId = toValidDocId(examId, 'exam');
  const path = `users/${uid}/exams/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'exams', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudHistory(uid: string): Promise<HistoryEntry[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const list: HistoryEntry[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        roomCode: String(data.roomCode ?? ''),
        examTitle: String(data.examTitle ?? ''),
        examSubject: String(data.examSubject ?? ''),
        mode: safeMode(data.mode),
        playedAt: Number(data.playedAt) || timestampToMs(data.createdAt),
        score: Number(data.score) || 0,
        maxScore: Number(data.maxScore) || 0,
        correctCount: Number(data.correctCount) || 0,
        totalQuestions: Number(data.totalQuestions) || 0,
        rank: Number(data.rank) || 1,
        totalPlayers: Number(data.totalPlayers) || 1,
        wrongQuestions: Array.isArray(data.wrongQuestions)
          ? (data.wrongQuestions as Question[])
          : [],
        answers: {},
        results: {},
      };
    });
    return list.sort((a, b) => b.playedAt - a.playedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudHistory(uid: string, entry: HistoryEntry): Promise<void> {
  const histId = toValidDocId(entry.id || `h_${Date.now().toString(36)}`, 'h');
  const path = `users/${uid}/history/${histId}`;
  try {
    const ref = doc(db, 'users', uid, 'history', histId);
    const existing = await getDoc(ref);
    if (existing.exists()) return; // History records are append-only immutable

    await setDoc(ref, {
      ownerId: uid,
      roomCode: String(entry.roomCode ?? '').slice(0, 20),
      examTitle: String(entry.examTitle ?? '').slice(0, 200),
      examSubject: String(entry.examSubject ?? '').slice(0, 100),
      mode: safeMode(entry.mode),
      playedAt: Number(entry.playedAt) > 0 ? Number(entry.playedAt) : Date.now(),
      score: Number(entry.score) || 0,
      maxScore: Number(entry.maxScore) || 0,
      correctCount: Number(entry.correctCount) || 0,
      totalQuestions: Number(entry.totalQuestions) || 0,
      rank: Number(entry.rank) || 1,
      totalPlayers: Number(entry.totalPlayers) || 1,
      wrongQuestions: (entry.wrongQuestions ?? [])
        .slice(0, 150)
        .map((q, i) => sanitizeQuestion(q, i)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearCloudHistory(uid: string): Promise<void> {
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Links an existing username/local exam set with the signed-in Google account,
 * migrating any local exams & history not yet in Firestore so nothing is ever lost.
 */
export async function syncExamsAndHistoryToGoogle(
  user: User,
  currentProfile: PlayerProfile,
  localExams: Exam[],
  localHistory: HistoryEntry[],
  linkedUsername?: string
): Promise<{
  account: GoogleAccountInfo;
  exams: Exam[];
  history: HistoryEntry[];
  uploadedCount: number;
}> {
  const account = await ensureUserProfile(user, {
    nickname: currentProfile.nickname,
    avatarId: currentProfile.avatarId,
    color: currentProfile.color,
    linkedUsername,
  });

  const existingCloudExams = await fetchCloudExams(user.uid);
  const existingExamIds = new Set(existingCloudExams.map((e) => e.id));
  const existingExamKeys = new Set(
    existingCloudExams.map((e) => `${e.title.trim().toLowerCase()}__${e.questions.length}`)
  );

  let uploadedCount = 0;
  for (const ex of localExams.slice(0, 40)) {
    const safeId = toValidDocId(ex.id, 'exam');
    const dupKey = `${(ex.title || '').trim().toLowerCase()}__${ex.questions.length}`;
    if (!existingExamIds.has(safeId) && !existingExamKeys.has(dupKey)) {
      await saveCloudExam(user.uid, { ...ex, id: safeId });
      existingExamIds.add(safeId);
      existingExamKeys.add(dupKey);
      uploadedCount += 1;
    }
  }

  const existingCloudHistory = await fetchCloudHistory(user.uid);
  const existingHistIds = new Set(existingCloudHistory.map((h) => h.id));
  for (const h of localHistory.slice(0, 20)) {
    const safeId = toValidDocId(h.id, 'h');
    if (!existingHistIds.has(safeId)) {
      await saveCloudHistory(user.uid, { ...h, id: safeId });
      existingHistIds.add(safeId);
    }
  }

  const [mergedExams, mergedHistory] = await Promise.all([
    fetchCloudExams(user.uid),
    fetchCloudHistory(user.uid),
  ]);

  return { account, exams: mergedExams, history: mergedHistory, uploadedCount };
}

function generateShareCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'sh_';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createCloudSharedExam(
  uid: string,
  authorName: string,
  exam: Exam
): Promise<SharedExam> {
  const shareId = generateShareCode();
  const path = `sharedExams/${shareId}`;
  const cleanAuthor = (authorName || 'Học viên').trim().slice(0, 40) || 'Học viên';
  const sanitizedTitle = (exam.title || 'Đề thi chia sẻ').trim().slice(0, 200) || 'Đề thi chia sẻ';
  const sanitizedSubject = (exam.subject || 'Tổng hợp').trim().slice(0, 100);
  const sanitizedDesc = (exam.description || '').trim().slice(0, 1000);
  const sanitizedDuration = Math.min(300, Math.max(1, Number(exam.durationMinutes) || 15));
  const sanitizedQuestions = (exam.questions ?? []).slice(0, 150).map((q, i) => sanitizeQuestion(q, i));

  if (sanitizedQuestions.length === 0) {
    throw new Error('Đề thi phải có ít nhất 1 câu hỏi để chia sẻ.');
  }

  try {
    await setDoc(doc(db, 'sharedExams', shareId), {
      ownerId: uid,
      authorName: cleanAuthor,
      title: sanitizedTitle,
      subject: sanitizedSubject,
      description: sanitizedDesc,
      durationMinutes: sanitizedDuration,
      questions: sanitizedQuestions,
      visibility: 'link',
      createdAt: serverTimestamp(),
    });
    return {
      id: shareId,
      ownerId: uid,
      authorName: cleanAuthor,
      title: sanitizedTitle,
      subject: sanitizedSubject,
      description: sanitizedDesc,
      durationMinutes: sanitizedDuration,
      questions: exam.questions.slice(0, 150),
      visibility: 'link',
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudSharedExam(shareId: string): Promise<SharedExam | null> {
  const safeId = toValidDocId(shareId, 'sh');
  const path = `sharedExams/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedExams', safeId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
      authorName: String(data.authorName ?? 'Ẩn danh'),
      title: String(data.title ?? 'Đề thi chia sẻ'),
      subject: String(data.subject ?? 'Tổng hợp'),
      description: String(data.description ?? ''),
      durationMinutes: Number(data.durationMinutes) || 15,
      questions: Array.isArray(data.questions) ? (data.questions as Question[]) : [],
      visibility: 'link',
      createdAt: timestampToMs(data.createdAt),
    };
  } catch (error) {
    // Return null so fallback server store can be checked without crashing guests
    console.warn(`Could not read Firestore ${path}:`, error);
    return null;
  }
}

