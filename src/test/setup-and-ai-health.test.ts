import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authorizeAndValidate, type GroundingStore } from '../../supabase/functions/ai-teaching-assistant/guard';
import { checkAiHealth } from '../../supabase/functions/ai-teaching-assistant/provider';

const db = vi.hoisted(() => ({ results: {} as Record<string, { data: unknown; error: unknown }> }));
vi.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit']) b[m] = () => b;
  b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(db.results[table] ?? { data: [], error: null }).then(ok, bad);
  return b;
} } }));

import { setupStatusService } from '../modules/admin/setupStatusService';

const SCHOOL = 'school-a';
beforeEach(() => {
  db.results = {
    terms: { data: [{ id: 't1', name: 'Term 1', start_date: '2026-09-01', end_date: '2026-12-18' }], error: null },
    timetables: { data: [{ id: 'tt', term_id: 't1', status: 'published', is_active: true }], error: null },
    classes: { data: [{ id: 'c1', name: 'Year 1' }, { id: 'c2', name: 'Year 2' }], error: null },
    class_teachers: { data: [{ class_id: 'c1', effective_to: null }], error: null },
    employees: { data: [
      { id: 'e1', is_teacher: true, status: 'active', teaching_level: 'primary', people: { first_name: 'Sarah', last_name: 'N', auth_user_id: 'u1' } },
      { id: 'e2', is_teacher: true, status: 'active', teaching_level: null, people: { first_name: 'Grace', last_name: 'A', auth_user_id: null } },
    ], error: null },
    teacher_official_subjects: { data: [{ teacher_id: 'e1', revoked_at: null }], error: null },
    teaching_allocations: { data: [{ teacher_id: 'e1', class_id: 'c1', subject_id: 's1', status: 'approved' }], error: null },
    timetable_entries: { data: [{ teacher_id: 'e1', timetables: { is_active: true } }], error: null },
    schemes_of_work: { data: [], error: null },
    school_curriculum_subject_maps: { data: [{ subject_id: 's1' }], error: null },
    subjects: { data: [{ id: 's1', name: 'Mathematics' }, { id: 's2', name: 'Kiswahili' }], error: null },
  };
});

describe('school set-up status', () => {
  it('names what is missing in plain words', async () => {
    const checks = Object.fromEntries((await setupStatusService.getStatus(SCHOOL)).map((c) => [c.id, c]));
    expect(checks.term.state).toBe('ok');
    expect(checks.classes).toMatchObject({ state: 'attention', items: ['Year 2'] });
    expect(checks['teacher-signin']).toMatchObject({ state: 'attention', items: ['Grace A'] });
    expect(checks['teacher-level']).toMatchObject({ state: 'attention', items: ['Grace A'] });
    expect(checks['teacher-timetable'].items).toEqual(['Grace A']);
    expect(checks.plans).toMatchObject({ state: 'attention', items: ['Year 1 · Mathematics'] });
    // The official curriculum is optional: information, never a blocker.
    expect(checks.curriculum).toMatchObject({ state: 'info', items: ['Kiswahili'] });
  });
  it('says plainly when there is no current term', async () => {
    db.results.terms = { data: [], error: null };
    const checks = await setupStatusService.getStatus(SCHOOL);
    expect(checks.find((c) => c.id === 'term')).toMatchObject({ state: 'attention' });
    expect(checks.some((c) => c.id === 'plans')).toBe(false);
  });
  it('fails closed when staff cannot be read', async () => {
    db.results.employees = { data: null, error: { message: 'permission denied' } };
    await expect(setupStatusService.getStatus(SCHOOL)).rejects.toThrow(/permission denied/);
  });
});

describe('AI health for leadership', () => {
  const secrets: Record<string, string> = { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'k', OPENAI_MODEL: 'gpt-x', OPENAI_TRANSCRIBE_MODEL: 'gpt-transcribe' };
  it('reports a rejected key in plain words, without generating anything', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    const checks = await checkAiHealth((n) => secrets[n], fetcher);
    expect(checks[0]).toMatchObject({ ok: false, problem: expect.stringMatching(/key was rejected/) });
    expect(fetcher.mock.calls[0][0]).toBe('https://api.openai.com/v1/models/gpt-x');
  });
  it('reports both checks fine when the key and models are accepted', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    expect((await checkAiHealth((n) => secrets[n], fetcher)).every((c) => c.ok)).toBe(true);
  });
  it('reports a missing voice model', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const checks = await checkAiHealth((n) => (n === 'OPENAI_TRANSCRIBE_MODEL' ? undefined : secrets[n]), fetcher);
    expect(checks[1]).toMatchObject({ name: 'Voice notes', ok: false });
  });
  it('is for the principal or admin only', async () => {
    const store = (role: string): GroundingStore => ({
      getUserRoles: async () => [{ school_id: SCHOOL, role_id: role }], getClassSchool: async () => SCHOOL, getStreamSchool: async () => SCHOOL,
      getSubjectSchool: async () => SCHOOL, getEmployeeSchool: async () => SCHOOL, getEmployeeIdForAuthUser: async () => null,
      isStudentInSchool: async () => true, getResourceSchool: async () => SCHOOL, objectiveExists: async () => true,
    });
    await expect(authorizeAndValidate(store('principal'), 'u', 'ai_health', { schoolId: SCHOOL })).resolves.toBeDefined();
    await expect(authorizeAndValidate(store('teacher'), 'u', 'ai_health', { schoolId: SCHOOL })).rejects.toMatchObject({ code: 'LEADERSHIP_ONLY' });
  });
});
