import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const db = vi.hoisted(() => ({ results: {} as Record<string, { data: unknown; error: unknown }>, calls: [] as Array<{ table: string; method: string; args: unknown[] }>, invoke: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: {
  functions: { invoke: db.invoke }, rpc: vi.fn(),
  from: (table: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'neq', 'in', 'order', 'limit', 'gte', 'lte']) b[m] = (...args: unknown[]) => { db.calls.push({ table, method: m, args }); return b; };
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(db.results[table]).then(ok, bad);
    return b;
  },
} }));

import { yearCoverageService, placementLabel } from '../modules/planning/yearCoverageService';
import { PlanCheckPanel } from '../modules/planning/PlanCheckPanel';

beforeEach(() => {
  db.calls = [];
  db.results = {
    terms: { data: [{ academic_year_id: 'year-2026', academic_years: { start_date: '2026-09-01', end_date: '2027-07-31' } }], error: null },
    lessons: { data: [{ id: 'l1', lesson_date: '2026-10-01', lesson_status: 'completed' }, { id: 'l2', lesson_date: '2026-10-15', lesson_status: 'struggled' }], error: null },
    lesson_learning_objectives: { data: [{ lesson_id: 'l1', learning_objective_id: 'fractions' }, { lesson_id: 'l2', learning_objective_id: 'fractions' }], error: null },
    term_plan_unit_progress: { data: [{ unit_id: 'u3' }], error: null },
    schemes_of_work: { data: [
      { id: 'p3', title: 'Term 3 plan', status: 'draft', terms: { name: 'Term 3', term_number: 3 } },
      { id: 'p1', title: 'Term 1 plan', status: 'approved', terms: { name: 'Term 1', term_number: 1 } },
    ], error: null },
    medium_term_plans: { data: [{ id: 'u1', scheme_id: 'p1' }, { id: 'u2', scheme_id: 'p1' }, { id: 'u3', scheme_id: 'p3' }], error: null },
    term_plan_unit_goals: { data: [
      { unit_id: 'u1', objective_id: 'fractions' }, { unit_id: 'u2', objective_id: 'fractions' }, { unit_id: 'u3', objective_id: 'fractions' },
      { unit_id: 'u3', objective_id: 'time' },
    ], error: null },
  };
});

describe('year plan per class and subject', () => {
  it('places each goal in the terms where it is linked, once per plan, in term order', async () => {
    const cov = await yearCoverageService.getYearCoverage('school', 'class', 'maths');
    expect(cov.planCount).toBe(2);
    expect(cov.byObjective.fractions.map(placementLabel)).toEqual(['Term 1 · approved', 'Term 3 · draft']);
    expect(cov.byObjective.time.map(placementLabel)).toEqual(['Term 3 · draft']);
    expect(cov.byObjective.unplanned).toBeUndefined();
  });

  it('shows a goal as taught from the latest lesson that ticked it, or from a unit marked done', async () => {
    const cov = await yearCoverageService.getYearCoverage('school', 'class', 'maths');
    expect(cov.taught.fractions).toEqual({ date: '2026-10-15', outcome: 'struggled' });
    expect(cov.taught.time).toEqual({ date: null, outcome: null });
    const lessonCalls = db.calls.filter((c) => c.table === 'lessons');
    expect(lessonCalls).toContainEqual({ table: 'lessons', method: 'gte', args: ['lesson_date', '2026-09-01'] });
  });

  it('counts only this school year and leaves archived plans out', async () => {
    await yearCoverageService.getYearCoverage('school', 'class', 'maths');
    const plans = db.calls.filter((c) => c.table === 'schemes_of_work');
    expect(plans).toContainEqual({ table: 'schemes_of_work', method: 'neq', args: ['status', 'archived'] });
    expect(plans).toContainEqual({ table: 'schemes_of_work', method: 'eq', args: ['academic_year_id', 'year-2026'] });
    expect(plans).toContainEqual({ table: 'schemes_of_work', method: 'eq', args: ['class_id', 'class'] });
  });

  it('fails closed when the planned goals cannot be read', async () => {
    db.results.term_plan_unit_goals = { data: null, error: { message: 'permission denied' } };
    await expect(yearCoverageService.getYearCoverage('school', 'class', 'maths')).rejects.toThrow(/permission denied/);
  });
});

describe('check my plan: goals planned in another term', () => {
  it('separates goals planned in another term from goals not planned anywhere', async () => {
    db.invoke.mockResolvedValue({ data: {
      year: 2, subjectName: 'Mathematics', summary: '', ignoredCodes: 0, timing: [], order: [],
      units: [{ unitNumber: 1, goalCodes: [] }], notCovered: ['2Nf.01', '2Gt.01'], elsewhere: { '2Nf.01': ['Term 1 (approved)'] },
      goals: { '2Nf.01': { id: 'g1', description: 'Fractions goal.' }, '2Gt.01': { id: 'g2', description: 'Time goal.' } },
    }, error: null });
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={[{ id: 'u', unitNumber: 1, title: 'Time', weekStart: 1, weekEnd: 2 }]} links={[]} canEdit onLinksChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    expect(await screen.findByText('Not planned anywhere yet (1)')).toBeDefined();
    expect(screen.getByText('Planned in another term (1)')).toBeDefined();
    expect(screen.getByText('Term 1 (approved)')).toBeDefined();
  });
});
