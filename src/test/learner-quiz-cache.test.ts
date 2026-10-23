import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AUTH_CLEARED_EVENT } from '../lib/authEvents';
import { clearLearnerQuizHeaders, learnerQuizGeneration, loadedLearnerQuiz, rememberLearnerQuizzes } from '../modules/learning/learnerQuizCache';
const quiz = { id: 'quiz', schoolId: 'school', title: 'Numbers' } as any;
beforeEach(clearLearnerQuizHeaders);
afterEach(() => vi.useRealTimers());
it('only reuses the named pupil, school and quiz within the list freshness window', () => {
  vi.useFakeTimers();
  rememberLearnerQuizzes('school', 'pupil', [quiz], learnerQuizGeneration());
  expect(loadedLearnerQuiz('school', 'pupil', 'quiz')).toBe(quiz);
  expect(loadedLearnerQuiz('other-school', 'pupil', 'quiz')).toBeUndefined();
  expect(loadedLearnerQuiz('school', 'other-pupil', 'quiz')).toBeUndefined();
  expect(loadedLearnerQuiz('school', 'pupil', 'other-quiz')).toBeUndefined();
  vi.advanceTimersByTime(60_001);
  expect(loadedLearnerQuiz('school', 'pupil', 'quiz')).toBeUndefined();
});
it('clears at sign-out and rejects an old session list that finishes afterwards', () => {
  const oldSession = learnerQuizGeneration();
  rememberLearnerQuizzes('school', 'pupil', [quiz], oldSession);
  window.dispatchEvent(new Event(AUTH_CLEARED_EVENT));
  expect(loadedLearnerQuiz('school', 'pupil', 'quiz')).toBeUndefined();
  rememberLearnerQuizzes('school', 'pupil', [quiz], oldSession);
  expect(loadedLearnerQuiz('school', 'pupil', 'quiz')).toBeUndefined();
});
