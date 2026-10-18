import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke }, from: vi.fn() } }));
import { authorizeAndValidate, type GroundingStore } from '../../supabase/functions/ai-teaching-assistant/guard';
import { quizAiService, toQuestionDraft } from '../modules/learning/quizAiService';
import { scoreQuiz } from '../modules/learning/quizDomain';

function store(role = 'teacher', teaches = true): GroundingStore {
  return {
    getUserRoles: async () => [{ school_id: 'school', role_id: role }], getClassSchool: async () => 'school', getStreamSchool: async () => 'school',
    getSubjectSchool: async () => 'school', getEmployeeSchool: async () => 'school', getEmployeeIdForAuthUser: async () => (role === 'parent' ? null : 'teacher'),
    isStudentInSchool: async () => true, getResourceSchool: async () => 'school', objectiveExists: async () => true, canTeachClassSubject: async () => teaches,
  };
}
const base = { schoolId: 'school', classId: 'class', subjectId: 'maths', topic: 'adding fractions', difficulty: 'standard', questionCount: 10, trueFalse: 'some' };

describe('AI quiz: who may make one, and what they may ask for', () => {
  it('lets a teacher of the class and subject make a quiz', async () => {
    await expect(authorizeAndValidate(store(), 'auth', 'generate_quiz', base)).resolves.toMatchObject({ schoolId: 'school' });
  });
  it('refuses a class the teacher does not teach, a parent, and out-of-range requests', async () => {
    await expect(authorizeAndValidate(store('teacher', false), 'auth', 'generate_quiz', base)).rejects.toThrow(/not assigned/i);
    await expect(authorizeAndValidate(store('parent'), 'auth', 'generate_quiz', base)).rejects.toThrow(/staff/i);
    await expect(authorizeAndValidate(store(), 'auth', 'generate_quiz', { ...base, questionCount: 50 })).rejects.toThrow(/1–20/);
    await expect(authorizeAndValidate(store(), 'auth', 'generate_quiz', { ...base, topic: '' })).rejects.toThrow(/topic/i);
    await expect(authorizeAndValidate(store(), 'auth', 'generate_quiz', { ...base, classId: undefined })).rejects.toThrow(/class and subject/i);
  });
});

describe('AI quiz output', () => {
  const mcq = { type: 'mcq' as const, prompt: 'What is 1/2 + 1/4?', choices: ['2/6', '3/4', '2/4', '1/8'], correct: 1, explanation: 'Change 1/2 to 2/4 first, then add.' };
  const tf = { type: 'truefalse' as const, prompt: '1/2 is bigger than 1/4.', answer: true, explanation: 'Halves are bigger than quarters.' };

  it('accepts four choices with one right answer and true/false, and rejects anything else', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { title: 'Fractions', questions: [mcq, tf] }, error: null });
    const made = await quizAiService.generate({ ...base, difficulty: 'standard', trueFalse: 'some' });
    expect(made.questions.map((q) => q.questionType)).toEqual(['mcq', 'true_false']);
    for (const bad of [{ ...mcq, choices: ['a', 'b', 'c'] }, { ...mcq, correct: 4 }, { ...tf, explanation: '' }]) {
      mocks.invoke.mockResolvedValueOnce({ data: { title: 'Fractions', questions: [bad] }, error: null });
      await expect(quizAiService.generate({ ...base, difficulty: 'standard', trueFalse: 'some' })).rejects.toThrow(/incomplete/);
    }
  });

  it('becomes editable questions that mark correctly and keep the explanation', () => {
    const q1 = { ...toQuestionDraft(mcq), id: 'q1' };
    const q2 = { ...toQuestionDraft(tf), id: 'q2' };
    expect(q1.answerKey).toEqual({ correct_option_id: 'b', explanation: 'Change 1/2 to 2/4 first, then add.' });
    expect(q2.answerKey).toEqual({ correct: true, explanation: 'Halves are bigger than quarters.' });
    const questions = [q1, q2].map((q) => ({ id: q.id, questionType: q.questionType, prompt: q.prompt, options: q.options, answerKey: q.answerKey, defaultMarks: 1 }));
    const result = scoreQuiz(questions, [{ questionId: 'q1', marks: 1 }, { questionId: 'q2', marks: 1 }], { q1: { optionId: 'b' }, q2: { value: false } });
    expect(result.score).toBe(1);
  });

  it('shows the school\'s plain message when the server refuses', async () => {
    const body = new Response(JSON.stringify({ error: 'QUIZ_YEAR_TOO_YOUNG', message: 'Online quizzes are for Year 3 and up. Set homework on paper for this class.' }), { status: 400 });
    mocks.invoke.mockResolvedValueOnce({ data: null, error: { message: 'non-2xx', context: body } });
    await expect(quizAiService.generate({ ...base, difficulty: 'standard', trueFalse: 'none' })).rejects.toThrow(/Year 3 and up/);
  });
});
