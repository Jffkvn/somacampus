import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({ results: {} as Record<string, { data: unknown; error: unknown }>, rpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: {
  rpc: db.rpc,
  from: (table: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'order', 'gte', 'lte']) b[m] = () => b;
    b.maybeSingle = () => Promise.resolve(db.results[table]);
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(db.results[table]).then(ok, bad);
    return b;
  },
} }));

import { termProgressService } from '../modules/planning/termProgressService';

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-15T09:00:00Z')); // Week 7 of a term starting 1 September.
  db.results = {
    schemes_of_work: { data: { class_id: 'c', subject_id: 'm', terms: { name: 'Term 1', start_date: '2026-09-01', end_date: '2026-12-18' } }, error: null },
    medium_term_plans: { data: [
      { id: 'u1', unit_number: 1, title: 'Numbers', week_start: 1, week_end: 3 },
      { id: 'u2', unit_number: 2, title: 'Adding', week_start: 4, week_end: 7 },
      { id: 'u3', unit_number: 3, title: 'Shapes', week_start: 8, week_end: 9 },
      { id: 'u4', unit_number: 4, title: 'Time', week_start: 2, week_end: 3 },
      { id: 'u5', unit_number: 5, title: 'Money', week_start: 1, week_end: 2 },
      { id: 'u6', unit_number: 6, title: 'Patterns', week_start: 1, week_end: 2 },
    ], error: null },
    term_plan_unit_goals: { data: [
      { unit_id: 'u1', objective_id: 'count', learning_objectives: { code: '2Nc.01', description: 'Count.' } },
      { unit_id: 'u2', objective_id: 'add', learning_objectives: { code: '2Ni.04', description: 'Add.' } },
      { unit_id: 'u2', objective_id: 'bonds', learning_objectives: { code: '2Ni.03', description: 'Bonds.' } },
      { unit_id: 'u4', objective_id: 'clock', learning_objectives: { code: '2Gt.02', description: 'Clock.' } },
      { unit_id: 'u5', objective_id: 'coins', learning_objectives: { code: '2Nm.01', description: 'Coins.' } },
    ], error: null },
    term_plan_unit_progress: { data: [{ unit_id: 'u4', status: 'moved', note: 'Sports week' }, { unit_id: 'u5', status: 'done', note: null }], error: null },
    lessons: { data: [
      { id: 'l1', lesson_date: '2026-10-08', lesson_status: 'completed', plan_unit_id: 'u2', recorded_late: false },
      { id: 'l2', lesson_date: '2026-10-15', lesson_status: 'struggled', plan_unit_id: 'u2', recorded_late: false },
      // A unit with no linked goals still counts as taught from its lessons.
      { id: 'l3', lesson_date: '2026-09-08', lesson_status: 'completed', plan_unit_id: 'u6', recorded_late: true },
    ], error: null },
    lesson_learning_objectives: { data: [{ lesson_id: 'l1', learning_objective_id: 'add' }, { lesson_id: 'l2', learning_objective_id: 'add' }], error: null },
  };
});
afterEach(() => { vi.useRealTimers(); });

describe('term progress for a plan', () => {
  it('says what was taught, how it went, and which units are behind', async () => {
    const p = await termProgressService.getPlanProgress('plan');
    expect(p.weekNumber).toBe(7);
    const state = Object.fromEntries(p.units.map((u) => [u.unitNumber, u.state]));
    expect(state).toEqual({ 1: 'behind', 2: 'this_week', 3: 'coming', 4: 'moved', 5: 'done', 6: 'covered' });
    expect(p.units[5]).toMatchObject({ lessons: 1, lateLessons: 1, goals: [] });
    expect(p.units[1]).toMatchObject({ lessons: 2, lateLessons: 0 });
    const add = p.units[1].goals.find((g) => g.code === '2Ni.04')!;
    expect(add).toMatchObject({ taught: true, byUnitMark: false });
    expect(add.lessons[0]).toEqual({ date: '2026-10-15', outcome: 'struggled' });
    expect(p.units[1].goals.find((g) => g.code === '2Ni.03')!.taught).toBe(false);
    expect(p.units[4].goals[0]).toMatchObject({ taught: true, byUnitMark: true });
    expect(p.units[3].goals[0]).toMatchObject({ taught: false, moved: true });
    expect(p.totals).toEqual({ goals: 5, taught: 2, moved: 1, notYet: 2, unitsBehind: 1, unitsTaught: 2, lateLessons: 1 });
    expect(p.lessonsRecorded).toBe(3);
  });

  it('fails closed when lessons cannot be read', async () => {
    db.results.lessons = { data: null, error: { message: 'permission denied' } };
    await expect(termProgressService.getPlanProgress('plan')).rejects.toThrow(/permission denied/);
  });

  it('marks a unit through the server, with the reason for a move', async () => {
    db.rpc.mockResolvedValue({ error: null });
    await termProgressService.setUnitMark('u2', 'moved', 'Exams week');
    expect(db.rpc).toHaveBeenCalledWith('set_term_plan_unit_progress', { p_unit_id: 'u2', p_status: 'moved', p_note: 'Exams week' });
  });
});
