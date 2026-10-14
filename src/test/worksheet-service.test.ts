import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn(), create: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('../modules/teaching/resourceLibraryService', () => ({ resourceLibraryService: { createResource: mocks.create } }));
import { worksheetService } from '../modules/teaching/worksheetService';
import { restoreWorksheet } from '../modules/teaching/worksheetDomain';
const request = { schoolId: 'school', teacherId: 'teacher', level: 'Year 2', subject: 'Mathematics', topic: 'Counting', difficulty: 'simple' as const, questionCount: 2, classId: 'class', subjectId: 'maths' };
const draft = { title: 'Counting', instructions: 'Count each group.', questions: [{ prompt: 'Draw two circles.', answerLines: 3 }, { prompt: 'Draw three stars.', answerLines: 3 }], teacherNotes: 'Teacher answer guide.' };
beforeEach(() => { vi.clearAllMocks(); mocks.invoke.mockResolvedValue({ data: draft, error: null }); mocks.create.mockResolvedValue({ id: 'resource' }); });
describe('worksheet service boundary', () => {
  it('uses server AI with bounded timeout and retains the selected teacher topic context', async () => {
    expect(await worksheetService.generate(request)).toEqual(draft);
    expect(mocks.invoke).toHaveBeenCalledWith('ai-teaching-assistant', { body: { action: 'generate_worksheet', payload: request }, timeout: 35000 });
  });
  it('fails closed on provider error, even in test mode', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: { message: 'provider unavailable' } });
    await expect(worksheetService.generate(request)).rejects.toThrow(/provider unavailable/);
  });
  it('rejects malformed drafts and keeps a short one for the teacher', async () => {
    mocks.invoke.mockResolvedValue({ data: { ...draft, questions: [] }, error: null });
    await expect(worksheetService.generate(request)).rejects.toThrow(/incomplete/);
    // A different number of questions is kept for the teacher to adjust (the page shows a note).
    mocks.invoke.mockResolvedValue({ data: { ...draft, questions: [draft.questions[0]] }, error: null });
    await expect(worksheetService.generate(request)).resolves.toMatchObject({ questions: [draft.questions[0]] });
  });
  it('never saves unreviewed content and persists teacher approval with full reusable content', async () => {
    await expect(worksheetService.save('school', 'Sarah', request, draft, false)).rejects.toThrow(/Review and approve/);
    expect(mocks.create).not.toHaveBeenCalled();
    await worksheetService.save('school', 'Sarah', request, draft, true);
    const saved = mocks.create.mock.calls[0][0];
    expect(saved.approvalState).toBe('teacher_approved'); expect(saved.curriculumObjectiveCode).toBe('TEACHER_TOPIC');
    expect(saved.curriculumObjectiveText).toContain('Not an official curriculum objective'); expect(restoreWorksheet(saved.contentText).draft).toEqual(draft);
  });
});

it('gives teacher-friendly optional AI wording for an unconfigured provider without exposing secret settings', async () => {
  mocks.invoke.mockResolvedValue({ data: null, error: { message: 'Edge function returned non-2xx', context: new Response(JSON.stringify({ error: 'AI_PROVIDER_UNCONFIGURED', message: 'GEMINI_API_KEY is missing' }), { status: 503 }) } });
  await expect(worksheetService.generate(request)).rejects.toThrow('AI worksheet generation is not set up yet. You can write your own questions.');
  expect(mocks.create).not.toHaveBeenCalled();
});

describe('worksheet service limits', () => {
  it('never asks the AI for kindergarten worksheets or for more pictures than questions', async () => {
    const { worksheetService } = await import('../modules/teaching/worksheetService');
    await expect(worksheetService.generate({ ...request, level: 'Kindergarten' })).rejects.toThrow(/uploaded or written by the teacher/);
    await expect(worksheetService.generate({ ...request, figureCount: 3 })).rejects.toThrow(/between 0 and the number of questions/);
  });
});

describe('worksheet request errors', () => {
  it('shows the server\'s plain reason for a refused request, such as an unassigned class', async () => {
    const { supabase } = await import('../lib/supabase');
    const { worksheetService } = await import('../modules/teaching/worksheetService');
    const context = new Response(JSON.stringify({ error: 'TEACHING_ALLOCATION_REQUIRED', message: 'This class and subject are not assigned to you.' }), { status: 403 });
    vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({ data: null, error: Object.assign(new Error('Edge Function returned a non-2xx status code'), { context }) } as never);
    await expect(worksheetService.generate(request)).rejects.toThrow('Could not prepare the worksheet: This class and subject are not assigned to you.');
  });
});
