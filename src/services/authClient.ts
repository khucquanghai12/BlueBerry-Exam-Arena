import type { AuthUser, AvatarId, Exam, HistoryEntry } from '../types';

// Auth token is held strictly in JS memory (never localStorage/sessionStorage).
let authToken: string | null = null;

export function getAuthToken(): string | null {
  return authToken;
}

export function setAuthToken(token: string | null) {
  authToken = token;
}

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return headers;
}

export async function registerAccount(params: {
  username: string;
  password: string;
  nickname: string;
  avatarId: AvatarId;
  color: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể đăng ký tài khoản.');
  authToken = data.token;
  return data;
}

export async function loginAccount(params: {
  username: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại.');
  authToken = data.token;
  return data;
}

export async function logoutAccount(): Promise<void> {
  if (authToken) {
    await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
  }
  authToken = null;
}

export async function updateAccountProfile(params: {
  nickname: string;
  avatarId: AvatarId;
  color: string;
}): Promise<AuthUser> {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể cập nhật hồ sơ.');
  return data.user;
}

export async function fetchOnlineExams(): Promise<Exam[]> {
  const res = await fetch('/api/exams', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải danh sách đề thi.');
  return data.exams ?? [];
}

export async function saveOnlineExam(exam: Exam): Promise<Exam> {
  const res = await fetch('/api/exams', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(exam),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể lưu đề thi lên máy chủ.');
  return data.exam;
}

export async function deleteOnlineExam(id: string): Promise<void> {
  const res = await fetch(`/api/exams/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Không thể xóa đề thi.');
  }
}

export async function fetchOnlineHistory(): Promise<HistoryEntry[]> {
  const res = await fetch('/api/history', { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải lịch sử.');
  return data.history ?? [];
}

export async function saveOnlineHistory(entry: HistoryEntry): Promise<void> {
  await fetch('/api/history', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(entry),
  }).catch(() => {});
}

export async function clearOnlineHistory(): Promise<void> {
  await fetch('/api/history', {
    method: 'DELETE',
    headers: authHeaders(),
  }).catch(() => {});
}
