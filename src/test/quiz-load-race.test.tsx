import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ attempt: vi.fn(), pack: vi.fn() }));
vi.mock('../modules/learning/quizService', () => ({ quizService: { getLearnerQuizAttempt: m.attempt, getQuizWithQuestions: m.pack } }));
vi.mock('../lib/useUnsavedChangesGuard', () => ({ useUnsavedChangesGuard: () => undefined }));
import { useQuizAttempt } from '../modules/learning/useQuizAttempt';
it('cannot replace the next pupil quiz with an older pending load', async () => {
  let oldAttempt!: (a: any) => void;
  m.attempt.mockImplementationOnce(() => new Promise(resolve => { oldAttempt = resolve; }))
    .mockResolvedValue({ id: 'new-attempt', state: 'draft', answers: {}, expiresAt: null });
  m.pack.mockResolvedValue({ quiz: { id: 'quiz', title: 'Numbers' }, items: [] });
  const { result, rerender } = renderHook(({ studentId }) => useQuizAttempt({ schoolId: 'school', studentId, quizId: 'quiz' }), { initialProps: { studentId: 'first-pupil' } });
  rerender({ studentId: 'second-pupil' });
  await waitFor(() => expect(result.current.attempt?.id).toBe('new-attempt'));
  await act(async () => { oldAttempt({ id: 'old-attempt', state: 'draft', answers: {}, expiresAt: null }); });
  expect(result.current.attempt?.id).toBe('new-attempt');
});
