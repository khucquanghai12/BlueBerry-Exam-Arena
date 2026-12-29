import type { Exam, SharedExam } from '../types';
import { createCloudSharedExam, fetchCloudSharedExam } from './firebaseStore';

/**
 * Creates a shareable exam link.
 * - If signed in with Google (Firebase), saves an immutable snapshot to Firestore `/sharedExams/{shareId}`
 *   so the link works permanently across devices even when free hosting restarts.
 * - Always also falls back to `/api/shared-exams` so guests / local accounts can share instantly too.
 */
export async function publishSharedExam(
  exam: Exam,
  authorName: string,
  googleUid?: string
): Promise<{ share: SharedExam; url: string; storedIn: 'firebase' | 'server' }> {
  const safeAuthor = (authorName || 'Học viên Blueberry').trim().slice(0, 40) || 'Học viên Blueberry';

  if (googleUid) {
    try {
      const share = await createCloudSharedExam(googleUid, safeAuthor, exam);
      const url = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(share.id)}`;
      return { share, url, storedIn: 'firebase' };
    } catch (err) {
      console.warn('Cloud share failed, falling back to server share:', err);
    }
  }

  const res = await fetch('/api/shared-exams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authorName: safeAuthor,
      exam: {
        title: exam.title,
        subject: exam.subject,
        description: exam.description,
        durationMinutes: exam.durationMinutes,
        questions: exam.questions,
      },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { share?: SharedExam; error?: string };
  if (!res.ok || !data.share) {
    throw new Error(data.error || 'Không thể tạo link chia sẻ bộ đề.');
  }
  const url = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(data.share.id)}`;
  return { share: data.share, url, storedIn: 'server' };
}

/**
 * Loads a shared exam by ID from either Firestore `/sharedExams/{id}` or `/api/shared-exams/:id`.
 */
export async function resolveSharedExam(shareId: string): Promise<SharedExam | null> {
  const cleaned = shareId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) return null;

  const fromCloud = await fetchCloudSharedExam(cleaned);
  if (fromCloud && fromCloud.questions.length > 0) return fromCloud;

  try {
    const res = await fetch(`/api/shared-exams/${encodeURIComponent(cleaned)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { share?: SharedExam };
    if (data.share && Array.isArray(data.share.questions) && data.share.questions.length > 0) {
      return data.share;
    }
  } catch {
    // ignore network failure
  }
  return null;
}
