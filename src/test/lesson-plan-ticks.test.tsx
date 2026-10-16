import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const plan = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../modules/planning/lessonPlanService', async (original) => ({
  ...(await original<typeof import('../modules/planning/lessonPlanService')>()),
  lessonPlanService: { getPlanForLesson: plan.get },
}));

import { weekOfTerm, unitForWeek } from '../modules/planning/lessonPlanService';
import { LessonPlanTicks } from '../modules/planning/LessonPlanTicks';

describe('which unit is due this week', () => {
  it('counts weeks from the first day of term', () => {
    expect(weekOfTerm('2026-09-01', '2026-09-01')).toBe(1);
    expect(weekOfTerm('2026-09-01', '2026-09-07')).toBe(1);
    expect(weekOfTerm('2026-09-01', '2026-09-08')).toBe(2);
    expect(weekOfTerm('2026-09-01', '2026-10-15')).toBe(7);
    expect(weekOfTerm('2026-09-01', '2026-08-30')).toBeNull();
  });
  it('picks the unit whose weeks include this week, or the nearest', () => {
    const units = [{ id: 'u1', weekStart: 1, weekEnd: 3 }, { id: 'u2', weekStart: 4, weekEnd: 7 }, { id: 'u3', weekStart: 10, weekEnd: 11 }];
    expect(unitForWeek(units, 5)).toBe('u2');
    expect(unitForWeek(units, 9)).toBe('u3');
    expect(unitForWeek(units, 20)).toBe('u3');
    expect(unitForWeek(units, null)).toBe('u1');
    expect(unitForWeek([], 3)).toBeNull();
  });
});

describe('lesson card: goals from the teacher\'s plan', () => {
  const lessonPlan = { schemeId: 's', schemeTitle: 'Year 2 Maths', status: 'approved', termName: 'Term 1', weekNumber: 5, currentUnitId: 'u2',
    units: [
      { id: 'u1', unitNumber: 1, title: 'Numbers', weekStart: 1, weekEnd: 3, goals: [{ id: 'g1', code: '2Nc.01', description: 'Count to 100.' }] },
      { id: 'u2', unitNumber: 2, title: 'Adding', weekStart: 4, weekEnd: 7, goals: [{ id: 'g2', code: '2Ni.04', description: 'Add two digits.' }] },
    ] };
  const show = (onChange = vi.fn()) => { render(<MemoryRouter><LessonPlanTicks schoolId="s" classId="c" subjectId="m" date="2026-10-01" onChange={onChange} /></MemoryRouter>); return onChange; };

  it('opens on this week\'s unit and reports ticked goals', async () => {
    plan.get.mockResolvedValue(lessonPlan);
    const onChange = show();
    expect(await screen.findByText('In your plan this week')).toBeDefined();
    fireEvent.click(screen.getByLabelText('Taught 2Ni.04'));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ unitId: 'u2', unitTitle: 'Adding', objectiveIds: ['g2'] }));
  });
  it('clears ticks when the teacher switches unit', async () => {
    plan.get.mockResolvedValue(lessonPlan);
    const onChange = show();
    fireEvent.click(await screen.findByLabelText('Taught 2Ni.04'));
    fireEvent.change(screen.getByLabelText('Unit taught'), { target: { value: 'u1' } });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ unitId: 'u1', unitTitle: 'Numbers', objectiveIds: [] }));
    expect(screen.getByLabelText('Taught 2Nc.01')).toBeDefined();
  });
  it('lets the lesson be recorded when there is no plan', async () => {
    plan.get.mockResolvedValue(null);
    show();
    expect(await screen.findByText(/no term plan for this class and subject this term yet/)).toBeDefined();
  });
});
