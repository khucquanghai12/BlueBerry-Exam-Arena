import type { AnswerValue, EssayGradeResult, Question } from '../types';

export async function checkAiStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.available);
  } catch {
    return false;
  }
}

export async function parseExamWithAi(rawText: string): Promise<{
  title: string;
  subject: string;
  questions: Question[];
}> {
  const res = await fetch('/api/ai/parse-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tách đề thi bằng AI.');
  }
  return data;
}

export async function parseExamFileWithAi(file: File): Promise<{
  title: string;
  subject: string;
  questions: Question[];
}> {
  const isText =
    file.type.startsWith('text/') ||
    /\.(txt|md|csv)$/i.test(file.name);

  let payload: Record<string, string>;
  if (isText) {
    const textContent = await file.text();
    payload = { fileName: file.name, mimeType: file.type || 'text/plain', textContent };
  } else {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Không đọc được file đề thi.'));
      reader.readAsDataURL(file);
    });
    const isDocx = /\.docx$/i.test(file.name);
    payload = {
      fileName: file.name,
      mimeType:
        file.type ||
        (isDocx
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf'),
      base64Data,
    };
  }

  const res = await fetch('/api/ai/parse-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể chuyển đổi file đề thi.');
  }
  return data;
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
  extraNotes?: string;
}

export async function generateExamWithAi(params: GenerateExamParams): Promise<{
  title: string;
  subject: string;
  questions: Question[];
}> {
  const res = await fetch('/api/ai/generate-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tạo đề thi bằng AI.');
  }
  return data;
}

export async function formatLatexWithAi(text: string): Promise<string> {
  const res = await fetch('/api/ai/format-latex', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể chuẩn hóa công thức LaTeX.');
  }
  return data.formattedText;
}

export async function gradeEssayWithAi(params: {
  prompt: string;
  rubric?: string;
  maxPoints: number;
  studentText?: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<EssayGradeResult> {
  const res = await fetch('/api/ai/grade-essay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể chấm tự luận bằng AI.');
  }
  return data;
}

export async function explainQuestionWithAi(
  question: Question,
  userAnswer?: AnswerValue
): Promise<string> {
  const res = await fetch('/api/ai/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, userAnswer }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tạo lời giải thích AI.');
  }
  return data.explanation;
}
