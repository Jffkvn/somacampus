import { describe, expect, it } from 'vitest';
import { handInClosesAt, handInLabel, mostMissed, type QuizClassSummary } from '../modules/learning/quizSummary';
import { quizTab } from '../modules/learning/TeacherQuizzesPage';

const summary = (questions: QuizClassSummary['questions']): QuizClassSummary => ({
  quizId: 'q', title: 'Fraction Practise', dueDate: '2026-10-26', dueTime: '06:30', expected: 20, handedIn: 17,
  averageScore: 7, maxScore: 10, questions, pupils: [],
});

describe('teacher clarity', () => {
  it('the most missed question is the one most pupils got wrong', () => {
    const s = summary([
      { number: 1, questionId: 'a', prompt: '', answered: 17, correct: 16 },
      { number: 4, questionId: 'b', prompt: '', answered: 17, correct: 5 },
    ]);
    expect(mostMissed(s)).toEqual({ number: 4, wrong: 12, answered: 17 });
    expect(mostMissed(summary([{ number: 1, questionId: 'a', prompt: '', answered: 3, correct: 3 }]))).toBeNull();
  });

  it('hand-in closes at the chosen time, or at the end of the day', () => {
    expect(handInClosesAt('2026-10-26', '06:30')?.getHours()).toBe(6);
    expect(handInClosesAt('2026-10-26', null)?.getHours()).toBe(23);
    expect(handInClosesAt(null, null)).toBeNull();
    expect(handInLabel('2026-10-26', '06:30')).toMatch(/26 Oct, 6:30/);
  });

  it('quizzes sort into open now, drafts, finished and archived', () => {
    const today = '2026-10-22';
    expect(quizTab({ status: 'published', isPublished: true, dueDate: '2026-10-26' } as any, today)).toBe('open');
    expect(quizTab({ status: 'published', isPublished: true, dueDate: '2026-10-20' } as any, today)).toBe('finished');
    expect(quizTab({ status: 'draft', isPublished: false, dueDate: null } as any, today)).toBe('drafts');
    expect(quizTab({ status: 'archived', isPublished: true, dueDate: null } as any, today)).toBe('archived');
  });
});
