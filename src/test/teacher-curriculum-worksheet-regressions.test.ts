import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn(), from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke }, from: mocks.from } }));
import { authorizeAndValidate, type GroundingStore } from '../../supabase/functions/ai-teaching-assistant/guard';
import { teachingAiService, __setTeachingAiTestSeamOverride } from '../modules/teaching/teachingAiService';
import { curriculumService } from '../modules/curriculum/curriculumService';
import { resourceLibraryService } from '../modules/teaching/resourceLibraryService';
function store(role = 'teacher'): GroundingStore {
  return { getUserRoles: async () => [{ school_id: 'school', role_id: role }], getClassSchool: async () => 'school', getStreamSchool: async () => 'school', getSubjectSchool: async () => 'school', getEmployeeSchool: async () => 'school', getEmployeeIdForAuthUser: async () => 'teacher', isStudentInSchool: async () => true, getResourceSchool: async () => 'school', objectiveExists: async () => true };
}
beforeEach(() => {
  __setTeachingAiTestSeamOverride(false);
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
  mocks.invoke.mockResolvedValue({ data: { title: 'Homework', instructions: 'Complete these questions.', maxScore: 10, rubric: [{ criteria: 'Understanding', maxPoints: 10, guidance: 'Explain ideas.' }] }, error: null });
  const b: any = { select: () => b, eq: () => b, in: () => b, order: () => b, maybeSingle: async () => ({ data: null, error: { message: 'unavailable' } }), then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve) };
  mocks.from.mockReturnValue(b);
});
describe('teacher curriculum and worksheet boundaries', () => {
  it('rejects a Stage 5 objective when the selected class is Year 2', async () => {
    await expect(teachingAiService.generateAssignmentDraft({ objectiveCode: '5Nn.01', stageNumber: 2, subjectName: 'Mathematics', lessonContext: { schoolId: 'school', teacherId: 'teacher', className: 'Year 2', classId: 'class', subjectId: 'math', subjectName: 'Mathematics', teacherName: 'Sarah' } })).rejects.toThrow(/year|stage|match/i);
  });
  it('rejects a mathematics objective for a Science assignment', async () => {
    await expect(teachingAiService.generateAssignmentDraft({ objectiveCode: '5Nn.01', stageNumber: 5, subjectName: 'Science', lessonContext: { schoolId: 'school', teacherId: 'teacher', className: 'Year 5', classId: 'class', subjectId: 'science', subjectName: 'Science', teacherName: 'Sarah' } })).rejects.toThrow(/subject|match/i);
  });
  it('does not spend AI on kindergarten worksheets: those are uploaded or written by the teacher', async () => {
    await expect(authorizeAndValidate(store(), 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', level: 'Kindergarten', topic: 'Counting to five', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/uploaded or written by the teacher/i);
  });
  it('bounds the worksheet form options on the server', async () => {
    const base = { schoolId: 'school', teacherId: 'teacher', level: 'Year 2', topic: 'Plants', questionCount: 5, difficulty: 'simple' };
    for (const extra of [{ figureCount: 6 }, { figureCount: -1 }, { questionKinds: [] }, { questionKinds: ['essay'] }, { note: 'x'.repeat(301) }, { title: 'x'.repeat(121) }]) {
      await expect(authorizeAndValidate(store(), 'auth', 'generate_worksheet', { ...base, ...extra })).rejects.toThrow(/pictures, the kinds of question/i);
    }
  });
  it('denies a parent access to worksheet generation even with a known objective', async () => {
    await expect(authorizeAndValidate(store('parent'), 'auth', 'generate_worksheet', { schoolId: 'school', objectiveCode: '5Nn.01', level: 'Year 5', topic: 'Numbers', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/staff/i);
  });
  it('distinguishes an objective database failure from no objective', async () => {
    await expect(curriculumService.getObjectiveById('objective')).rejects.toThrow(/unavailable/i);
  });
  it('keeps the full saved worksheet text on resource reload', async () => {
    const b: any = { select: () => b, eq: () => b, maybeSingle: async () => ({ data: { id: 'worksheet', type: 'worksheet', title: 'Counting', content_text: 'Full questions and answer spaces', preview_text: 'Short preview' }, error: null }) };
    mocks.from.mockReturnValue(b);
    const res = await resourceLibraryService.getResourceById('school', 'worksheet');
    expect((res as any)?.contentText).toBe('Full questions and answer spaces');
  });
});

describe('additional worksheet guard limits', () => {
  it('denies an unallocated class and subject pair on the server', async () => {
    await expect(authorizeAndValidate({ ...store(), canTeachClassSubject: async () => false }, 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', classId: 'class', subjectId: 'science', level: 'Year 2', topic: 'Plants', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/not assigned/i);
  });
  it('rejects a supplied objective id when the school adoption/year/subject do not match', async () => {
    await expect(authorizeAndValidate({ ...store(), objectiveMatchesTeachingContext: async () => false }, 'auth', 'generate_assignment', { schoolId: 'school', teacherId: 'teacher', classId: 'class', subjectId: 'science', objectiveId: 'objective', objectiveCode: '5Nn.01' })).rejects.toThrow(/does not match/i);
  });
  it('rejects unbounded worksheet requests', async () => {
    await expect(authorizeAndValidate(store(), 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', level: 'Kindergarten', topic: 'Numbers', questionCount: 500, difficulty: 'simple' })).rejects.toThrow(/1–20/i);
  });
});

it('rejects a worksheet whose level does not match the selected class', async () => {
  const guardedStore = { ...store(), classMatchesWorksheetLevel: async () => false };
  await expect(authorizeAndValidate(guardedStore, 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', classId: 'class', subjectId: 'science', level: 'Year 6', topic: 'Plants', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/level.*class/i);
});

it('requires an allocated class and subject for Years 1–6 worksheets', async () => {
  await expect(authorizeAndValidate(store(), 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', level: 'Year 2', topic: 'Plants', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/class and subject/i);
});
it('rejects unbounded worksheet subject labels', async () => {
  await expect(authorizeAndValidate(store(), 'auth', 'generate_worksheet', { schoolId: 'school', teacherId: 'teacher', level: 'Kindergarten', subject: 'x'.repeat(1000), topic: 'Plants', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/learning area/i);
});
it('requires an institutional staff identity even if teacherId is omitted', async () => {
  await expect(authorizeAndValidate({ ...store(), getEmployeeIdForAuthUser: async () => null }, 'auth', 'generate_worksheet', { schoolId: 'school', level: 'Kindergarten', topic: 'Counting', questionCount: 5, difficulty: 'simple' })).rejects.toThrow(/staff identity/i);
});
