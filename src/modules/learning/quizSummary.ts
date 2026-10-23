import { supabase } from '../../lib/supabase';

/** One quiz, for its class: who it is for, who handed in, scores, and each question's right answers. */
export interface QuizClassSummary {
  quizId: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  expected: number;
  handedIn: number;
  averageScore: number | null;
  maxScore: number | null;
  questions: Array<{ number: number; questionId: string; prompt: string; answered: number; correct: number }>;
  pupils: Array<{
    studentId: string;
    name: string;
    admissionNumber: string | null;
    stream: string | null;
    score: number | null;
    maxScore: number | null;
    submittedAt: string | null;
  }>;
}

export async function getQuizClassSummary(quizId: string): Promise<QuizClassSummary> {
  const { data, error } = await supabase.rpc('quiz_class_summary', { p_quiz_id: quizId });
  if (error) throw new Error(error.message);
  const j = (data ?? {}) as any;
  return {
    quizId: j.quizId,
    title: j.title ?? 'Quiz',
    dueDate: j.dueDate ?? null,
    dueTime: j.dueTime ? String(j.dueTime).slice(0, 5) : null,
    expected: Number(j.expected ?? 0),
    handedIn: Number(j.handedIn ?? 0),
    averageScore: j.averageScore == null ? null : Number(j.averageScore),
    maxScore: j.maxScore == null ? null : Number(j.maxScore),
    questions: (j.questions ?? []).map((q: any) => ({
      number: Number(q.number), questionId: q.questionId, prompt: q.prompt ?? '',
      answered: Number(q.answered ?? 0), correct: Number(q.correct ?? 0),
    })),
    pupils: (j.pupils ?? []).map((p: any) => ({
      studentId: p.studentId, name: p.name ?? 'Pupil', admissionNumber: p.admissionNumber ?? null,
      stream: p.stream ?? null,
      score: p.score == null ? null : Number(p.score), maxScore: p.maxScore == null ? null : Number(p.maxScore),
      submittedAt: p.submittedAt ?? null,
    })),
  };
}

/** The question most pupils got wrong (only when at least one pupil got it wrong). */
export function mostMissed(s: QuizClassSummary): { number: number; wrong: number; answered: number } | null {
  let best: { number: number; wrong: number; answered: number } | null = null;
  for (const q of s.questions) {
    const wrong = q.answered - q.correct;
    if (wrong > 0 && (!best || wrong > best.wrong)) best = { number: q.number, wrong, answered: q.answered };
  }
  return best;
}

/** When hand-in closes: the due day at its time (or the end of the day). */
export function handInClosesAt(dueDate: string | null, dueTime: string | null): Date | null {
  if (!dueDate) return null;
  return new Date(`${dueDate}T${dueTime ? `${dueTime}:00` : '23:59:59'}`);
}

export function handInLabel(dueDate: string | null, dueTime: string | null): string | null {
  const at = handInClosesAt(dueDate, dueTime);
  if (!at) return null;
  const day = at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return dueTime ? `${day}, ${at.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}` : day;
}

/** Summaries this teacher has closed, and any follow-up of pupils who did not hand in. */
export interface QuizSummaryReview {
  quizId: string;
  quizTitle: string;
  followUpCount: number;
  followUpDone: boolean;
}

export async function listMyQuizSummaryReviews(): Promise<QuizSummaryReview[]> {
  const { data, error } = await supabase
    .from('quiz_summary_reviews')
    .select('quiz_id, follow_up_student_ids, follow_up_done_at, quiz:learning_quizzes(title)');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => {
    const quiz = Array.isArray(r.quiz) ? r.quiz[0] : r.quiz;
    return {
      quizId: r.quiz_id,
      quizTitle: quiz?.title ?? 'Quiz',
      followUpCount: (r.follow_up_student_ids ?? []).length,
      followUpDone: Boolean(r.follow_up_done_at),
    };
  });
}

/** Done on a summary; followUp keeps the pupils who did not hand in on the To do list. */
export async function closeQuizSummary(quizId: string, followUp: boolean): Promise<void> {
  const { error } = await supabase.rpc('close_quiz_summary', { p_quiz_id: quizId, p_follow_up: followUp });
  if (error) throw new Error(error.message);
}

export async function finishQuizFollowUp(quizId: string): Promise<void> {
  const { error } = await supabase.rpc('finish_quiz_follow_up', { p_quiz_id: quizId });
  if (error) throw new Error(error.message);
}
