import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state: Record<string, unknown> = {};
const submit = vi.fn();
vi.mock('@/lib/authContext', () => ({ useAuth: () => ({ role: 'student', schoolId: 's1', user: { id: 'u1' } }) }));
vi.mock('@/modules/learning/useQuizAttempt', () => ({ useQuizAttempt: () => state }));
vi.mock('@/modules/learning/quizService', () => ({
  quizService: { getMyQuizReview: vi.fn(async () => ({ available: false, reason: 'tries_left', from: null })) },
}));
vi.mock('../src/family', () => ({
  useMyPupil: () => ({ data: { studentId: 'st1', firstName: 'Amari' }, error: null }),
  useChildren: () => ({ data: null, error: null }),
}));

import { QuizScreen } from '../src/screens/QuizScreen';

const question = (id: string, prompt: string) => ({
  question: { id, questionType: 'mcq', prompt, options: [{ id: `${id}a`, text: '3/8' }, { id: `${id}b`, text: '3/4' }] },
  marks: 1,
  sortOrder: 1,
});

const show = () =>
  render(
    <MemoryRouter initialEntries={['/student/quiz/q1']}>
      <Routes>
        <Route path="/student/quiz/:quizId" element={<QuizScreen />} />
      </Routes>
    </MemoryRouter>,
  );

describe('quiz on the phone', () => {
  beforeEach(() => {
    submit.mockReset();
    Object.assign(state, {
      pack: { quiz: { id: 'q1', title: 'Adding fractions', allowRetakes: true, maxAttempts: 1 } },
      attempt: { id: 'a1', state: 'draft', attemptNo: 1 },
      answers: {},
      error: null,
      isLoading: false,
      isSaving: false,
      result: null,
      clockLeft: null,
      displayItems: [question('x', 'What is 1/4 + 2/4?'), question('y', 'What is 2/5 + 1/5?')],
      current: 0,
      setCurrent: vi.fn(),
      isAnswered: () => false,
      setAnswer: vi.fn(),
      saveDraft: vi.fn(),
      submit,
      handleRetake: vi.fn(),
    });
  });

  it('shows a calm skeleton while loading, never "Unavailable"', () => {
    state.isLoading = true;
    show();
    expect(screen.getByLabelText('Loading the quiz')).toBeInTheDocument();
    expect(screen.queryByText(/Unavailable/i)).toBeNull();
  });

  it('shows one big question with lettered answers', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('What is');
    expect(screen.queryByText('What is 2/5 + 1/5?')).toBeNull();
    const answers = screen.getAllByRole('radio');
    expect(answers).toHaveLength(2);
    expect(answers[0].textContent?.startsWith('A')).toBe(true);
    expect(answers[1].textContent?.startsWith('B')).toBe(true);
    expect(screen.getByText(/Take your time/)).toBeInTheDocument();
  });

  it('asks in the page (not a browser box) when questions have no answer', () => {
    state.current = 1;
    submit.mockImplementation((confirm: (m: number[]) => boolean) => confirm([1]));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Hand in' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Question 1 has no answer');
    expect(screen.getByRole('button', { name: 'Go to question 1' })).toBeInTheDocument();
  });

  it('after handing in: stars, the mark, and Done', async () => {
    state.result = { score: 4, maxScore: 4, passed: true };
    state.attempt = { id: 'a1', state: 'scored', attemptNo: 1 };
    show();
    expect(screen.getByText('4 out of 4')).toBeInTheDocument();
    expect(screen.getByLabelText('3 of 3 stars')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/student/today');
    expect(await screen.findByText(/You can try again/)).toBeInTheDocument();
  });
});
