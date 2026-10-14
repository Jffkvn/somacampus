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
    for (const method of ['select', 'eq', 'in', 'or', 'order']) b[method] = (...args: any[]) => { calls.push({ table, method, args }); return b; };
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
