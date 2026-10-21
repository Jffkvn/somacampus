import type { LearningQuiz } from './quizService';
import { AUTH_CLEARED_EVENT } from '../../lib/authEvents';

let generation = 0;
const headers = new Map<string, { at: number; quiz: LearningQuiz }>();
export const learnerQuizGeneration = () => generation;
export function clearLearnerQuizHeaders(): void { ++generation; headers.clear(); }
if (typeof window !== 'undefined') window.addEventListener(AUTH_CLEARED_EVENT, clearLearnerQuizHeaders);

export function rememberLearnerQuizzes(schoolId: string, studentId: string, quizzes: LearningQuiz[], version: number): void {
  if (version !== generation) return; // Discard a signed-out person's late list.
  for (const quiz of quizzes) {
    if (quiz.schoolId === schoolId) headers.set(`${schoolId}:${studentId}:${quiz.id}`, { at: Date.now(), quiz });
  }
}
export function loadedLearnerQuiz(schoolId: string, studentId: string, quizId: string): LearningQuiz | undefined {
  const hit = headers.get(`${schoolId}:${studentId}:${quizId}`);
  return hit && Date.now() - hit.at < 60_000 ? hit.quiz : undefined;
}
