import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from: mocks.from } }));
import { teachingCurriculumService } from '../modules/curriculum/teachingCurriculumService';
let results: Record<string, { data: any; error: any }>;
let calls: Array<{ table: string; method: string; args: any[] }>;
beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  results = {
    classes: { data: { stage_level: 'Year 2' }, error: null },
    school_curriculum_adoptions: { data: [{ id: 'adopted', version_id: 'school-version', framework_id: 'chosen-framework' }], error: null },
    school_curriculum_subject_maps: { data: [{ adoption_id: 'adopted', curriculum_subject_id: 'curriculum-science' }], error: null },
    curriculum_subjects: { data: [{ id: 'curriculum-science', name: 'Science', code: 'SCI', version_id: 'school-version' }], error: null },
    curriculum_stages: { data: [{ id: 'stage2', stage_number: 2 }, { id: 'stage5', stage_number: 5 }], error: null },
    curriculum_frameworks: { data: [{ id: 'cambridge-global', code: 'CAMBRIDGE_PRIMARY', name: 'Global Cambridge' }, { id: 'chosen-framework', code: 'SCHOOL_ADOPTED', name: 'School-approved framework' }], error: null },
    curriculum_versions: { data: { version_code: 'approved-edition' }, error: null },
    learning_objectives: { data: [{ id: 'goal', code: '2S.1', title: 'Plants', description: 'Learn about plants.', version_id: 'school-version', subject_id: 'curriculum-science', stage_id: 'stage2', is_authoritative: true }], error: null },
    teaching_allocations: { data: [{ class_id: 'class2', subject_id: 'science', classes: { name: 'Year 2 Blue', stage_level: 'Year 2' }, subjects: { name: 'Science' } }], error: null },
  };
  mocks.from.mockImplementation((table: string) => {
    const b: any = {};
    for (const method of ['select', 'eq', 'in', 'or', 'order', 'limit']) b[method] = (...args: any[]) => { calls.push({ table, method, args }); return b; };
    b.maybeSingle = () => Promise.resolve(results[table]);
    b.then = (resolve: any, reject: any) => Promise.resolve(results[table]).then(resolve, reject);
    return b;
  });
});
describe('school-adopted teaching context', () => {
  it('uses actual school adoption, mapped subject and class year instead of global Cambridge defaults', async () => {
    const context = await teachingCurriculumService.getTeachingCurriculum('school', 'class2', 'science');
    expect(context.frameworkName).toBe('School-approved framework'); expect(context.stageNumber).toBe(2); expect(context.subjectName).toBe('Science');
    expect(calls).toContainEqual({ table: 'classes', method: 'eq', args: ['school_id', 'school'] });
    expect(calls).toContainEqual({ table: 'school_curriculum_subject_maps', method: 'eq', args: ['subject_id', 'science'] });
    expect(calls).toContainEqual({ table: 'learning_objectives', method: 'eq', args: ['stage_id', 'stage2'] });
    expect(calls).toContainEqual({ table: 'learning_objectives', method: 'eq', args: ['version_id', 'school-version'] });
  });
  it('reports adoption read failures instead of a no-curriculum state or global fallback', async () => {
    results.school_curriculum_adoptions = { data: null, error: { message: 'read unavailable' } };
    await expect(teachingCurriculumService.getTeachingCurriculum('school', 'class2', 'science')).rejects.toThrow(/read unavailable/);
    expect(mocks.from).not.toHaveBeenCalledWith('curriculum_frameworks');
  });
  it('requires explicit configuration when no adoption or more than one mapping exists', async () => {
    results.school_curriculum_adoptions.data = [];
    await expect(teachingCurriculumService.getTeachingCurriculum('school', 'class2', 'science')).rejects.toThrow(/not selected its curriculum/);
    results.school_curriculum_adoptions.data = [{ id: 'adopted', version_id: 'school-version', framework_id: 'chosen-framework' }];
    results.school_curriculum_subject_maps.data.push({ adoption_id: 'adopted', curriculum_subject_id: 'another' });
    await expect(teachingCurriculumService.getTeachingCurriculum('school', 'class2', 'science')).rejects.toThrow(/More than one/);
  });
  it('filters teacher choices by their institutional employee identity and live allocations', async () => {
    const choices = await teachingCurriculumService.getTeachingChoices('school', 'employee');
    expect(choices[0].stageLevel).toBe('Year 2');
    expect(calls).toContainEqual({ table: 'teaching_allocations', method: 'eq', args: ['teacher_id', 'employee'] });
    expect(calls).toContainEqual({ table: 'teaching_allocations', method: 'in', args: ['status', ['approved', 'active']] });
    results.teaching_allocations = { data: null, error: { message: 'allocations unavailable' } };
    await expect(teachingCurriculumService.getTeachingChoices('school', 'employee')).rejects.toThrow(/allocations unavailable/);
  });
});

describe('curriculum page: browse by subject and year', () => {
  beforeEach(() => {
    results.school_curriculum_subject_maps = { data: [
      { adoption_id: 'adopted', curriculum_subject_id: 'curriculum-science', subject_id: 'science', subjects: { id: 'science', name: 'Science' } },
      { adoption_id: 'adopted', curriculum_subject_id: 'curriculum-english', subject_id: 'english', subjects: { id: 'english', name: 'English' } },
    ], error: null };
  });

  it('shows leadership every linked subject, and a teacher only the subjects they teach', async () => {
    expect((await teachingCurriculumService.getCurriculumSubjects('school', '', true)).map((s) => s.subjectName)).toEqual(['English', 'Science']);
    expect((await teachingCurriculumService.getCurriculumSubjects('school', 'employee', false)).map((s) => s.subjectName)).toEqual(['Science']);
    expect(calls.some((c) => c.table === 'teaching_allocations' && c.method === 'eq' && c.args[0] === 'teacher_id' && c.args[1] === 'employee')).toBe(true);
  });

  it('groups a year by strand and sub-strand and names the official source and document', async () => {
    results.school_curriculum_subject_maps = { data: [{ adoption_id: 'adopted', curriculum_subject_id: 'curriculum-science' }], error: null };
    results.curriculum_strands = { data: [{ id: 'strand-b', code: 'B', name: 'Biology', subject_id: 'curriculum-science', version_id: 'school-version' }], error: null };
    results.curriculum_sub_strands = { data: [{ id: 'ss-bp', strand_id: 'strand-b', code: 'Bp', name: 'Plants' }], error: null };
    results.curriculum_documents = { data: [{ title: 'Official framework', storage_path: 'cambridge-primary/science.pdf' }], error: null };
    results.learning_objectives = { data: [
      { id: 'g2', code: '2Bp.02', title: 'Second', description: 'Second goal.', stage_id: 'stage2', strand_id: 'strand-b', sub_strand_id: 'ss-bp', progression_order: 2, is_authoritative: true, provenance_source: 'Official framework v2' },
      { id: 'g1', code: '2Bp.01', title: 'First', description: 'First goal.', stage_id: 'stage2', strand_id: 'strand-b', sub_strand_id: 'ss-bp', progression_order: 1, is_authoritative: true, provenance_source: 'Official framework v2' },
    ], error: null };
    const view = await teachingCurriculumService.getCurriculumStage('school', 'science', 2);
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0].name).toBe('Biology');
    expect(view.groups[0].subStrands[0].name).toBe('Plants');
    expect(view.groups[0].subStrands[0].goals.map((g) => g.code)).toEqual(['2Bp.01', '2Bp.02']);
    expect(view).toMatchObject({ total: 2, isOfficial: true, source: 'Official framework v2', stageNumbers: [2, 5],
      document: { title: 'Official framework', storagePath: 'cambridge-primary/science.pdf' } });
  });

  it('does not call demonstration content official', async () => {
    results.school_curriculum_subject_maps = { data: [{ adoption_id: 'adopted', curriculum_subject_id: 'curriculum-science' }], error: null };
    results.curriculum_strands = { data: [], error: null };
    results.curriculum_documents = { data: [], error: null };
    results.learning_objectives = { data: [{ id: 'g', code: '2S.1', description: 'Demo.', stage_id: 'stage2', is_authoritative: false }], error: null };
    const view = await teachingCurriculumService.getCurriculumStage('school', 'science', 2);
    expect(view).toMatchObject({ isOfficial: false, source: null, document: null });
  });

  it('fails closed when the official document list cannot be read', async () => {
    results.school_curriculum_subject_maps = { data: [{ adoption_id: 'adopted', curriculum_subject_id: 'curriculum-science' }], error: null };
    results.curriculum_strands = { data: [], error: null };
    results.curriculum_documents = { data: null, error: { message: 'permission denied' } };
    await expect(teachingCurriculumService.getCurriculumStage('school', 'science', 2)).rejects.toThrow(/official document could not|Could not load the official document/);
  });
});
