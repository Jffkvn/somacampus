import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, Link } from 'react-router-dom';
import { StudentQuizPanel } from '../modules/learning/StudentQuizPanel';
import { QuizEditorPage } from '../modules/learning/QuizEditorPage';

const mocks = vi.hoisted(() => ({
  getAttempt: vi.fn(), getPack: vi.fn(), start: vi.fn(), save: vi.fn(),
}));
vi.mock('../modules/learning/quizService', () => ({ quizService: {
  getLearnerQuizAttempt: mocks.getAttempt,
  getQuizWithQuestions: mocks.getPack,
  startOrResumeAttempt: mocks.start,
  saveQuizDraft: mocks.save,
  setHomeworkSettings: async () => {},
  listReusableQuizzes: async () => [],
} }));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ schoolId: 'school', role: 'admin' }) }));
vi.mock('../modules/auth/identity', () => ({ resolveMyEmployeeId: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => {
  const data = table === 'classes' ? [{ id: 'class', name: 'Stage 5' }]
    : table === 'subjects' ? [{ id: 'subject', name: 'Science' }] : [];
  const query: any = { select: () => query, eq: () => query, is: () => query, order: () => query,
    then: (resolve: any) => Promise.resolve({ data, error: null }).then(resolve) };
  return query;
} } }));

const quiz = { id: 'quiz', title: 'Capital quiz', instructions: null, maxAttempts: 1,
  allowRetakes: false, releaseResultsAt: null, passMark: 1, shuffleQuestions: false, shuffleOptions: false };
const attempt = { id: 'attempt', quizId: 'quiz', studentId: 'pupil', attemptNo: 1,
  state: 'draft', answers: {}, expiresAt: null, score: null, maxScore: 1 };
const pack = { quiz, items: [{ question: { id: 'question', questionType: 'short_answer',
  prompt: 'Capital?', options: [], answerKey: { accepted: ['Kampala'] }, defaultMarks: 1 }, marks: 1, sortOrder: 1 }] };
const routers: ReturnType<typeof createMemoryRouter>[] = [];

function mount(page: React.ReactNode, route: string) {
  const router = createMemoryRouter([
    { path: '/home', element: <div>Home destination</div> },
    { path: '/teaching/quizzes/saved/edit', element: <div>Saved quiz destination</div> },
    { path: route, element: <>{page}<Link to="/home">Sidebar home</Link></> },
  ], { initialEntries: ['/home', route, '/home'], initialIndex: 1 });
  routers.push(router);
  return { router, ...render(<RouterProvider router={router} />) };
}

beforeEach(() => {
  mocks.getAttempt.mockResolvedValue(attempt);
  mocks.getPack.mockResolvedValue(pack);
  mocks.start.mockReset();
  mocks.save.mockResolvedValue('saved');
  sessionStorage.clear();
});
afterEach(() => { cleanup(); routers.splice(0).forEach(r => r.dispose()); vi.restoreAllMocks(); });

for (const page of ['pupil', 'editor'] as const) {
  describe(`${page} quiz navigation`, () => {
    async function dirtyPage() {
      const route = page === 'pupil' ? '/quiz' : '/teaching/quizzes/new';
      if (page === 'pupil') sessionStorage.setItem('quiz_draft_attempt', JSON.stringify({ question: { text: 'Kampala' } }));
      const app = mount(page === 'pupil'
        ? <StudentQuizPanel schoolId="school" studentId="pupil" quizId="quiz" />
        : <QuizEditorPage />, route);
      const input = await app.findByPlaceholderText(page === 'pupil' ? 'Your answer' : 'e.g. Fractions quiz', {}, { timeout: 500 });
      if (page === 'editor') fireEvent.change(input, { target: { value: 'Unsaved teacher quiz' } });
      return { ...app, route, input };
    }
    it('Cancel keeps the route and unsaved values on Back, Forward and sidebar navigation', async () => {
      const app = await dirtyPage();
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await act(async () => { await app.router.navigate(-1); });
      expect(app.router.state.location.pathname).toBe(app.route);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(app.input).toHaveValue(page === 'pupil' ? 'Kampala' : 'Unsaved teacher quiz');
      await act(async () => { await app.router.navigate(1); });
      expect(app.router.state.location.pathname).toBe(app.route);
      expect(confirm).toHaveBeenCalledTimes(2);
      fireEvent.click(app.getByText('Sidebar home'));
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(3), { timeout: 500 });
      expect(app.router.state.location.pathname).toBe(app.route);
    });
    it('Confirm allows departure with one warning', async () => {
      const app = await dirtyPage();
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      await act(async () => { await app.router.navigate(-1); });
      expect(app.router.state.location.pathname).toBe('/home');
      expect(confirm).toHaveBeenCalledTimes(1);
    });
  });
}

it('completed pupil review shows the score without starting another attempt', async () => {
  mocks.getAttempt.mockResolvedValue({ ...attempt, state: 'scored', score: 1 });
  const app = mount(<StudentQuizPanel schoolId="school" studentId="pupil" quizId="quiz" />, '/quiz');
  await app.findByText('1 / 1', {}, { timeout: 500 });
  expect(mocks.start).not.toHaveBeenCalled();
  expect(app.queryByText(/Try again/)).toBeNull();
});

it('a confirmed teacher save navigates without a discard warning', async () => {
  const app = mount(<QuizEditorPage />, '/teaching/quizzes/new');
  const input = await app.findByPlaceholderText('e.g. Fractions quiz', {}, { timeout: 500 });
  fireEvent.change(input, { target: { value: 'Saved teacher draft' } });
  fireEvent.change(app.getByRole('option', { name: 'Stage 5' }).parentElement!, { target: { value: 'class' } });
  fireEvent.change(app.getByRole('option', { name: 'Science' }).parentElement!, { target: { value: 'subject' } });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(app.getAllByRole('button', { name: 'Save draft' })[0]);
  await app.findByText('Saved quiz destination', {}, { timeout: 500 });
  expect(confirm).not.toHaveBeenCalled();
});
