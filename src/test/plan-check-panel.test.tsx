import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), rpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke }, rpc: mocks.rpc } }));

import { PlanCheckPanel } from '../modules/planning/PlanCheckPanel';
import { termPlanCheckService } from '../modules/planning/termPlanCheckService';

const units = [{ id: 'u1', unitNumber: 1, title: 'Numbers to 100', weekStart: 1, weekEnd: 3 }, { id: 'u2', unitNumber: 2, title: 'Time', weekStart: 4, weekEnd: 5 }];
const result = {
  year: 2, subjectName: 'Mathematics', summary: 'A good start.', ignoredCodes: 1,
  units: [{ unitNumber: 1, goalCodes: ['2Nc.01'] }, { unitNumber: 2, goalCodes: [], note: 'No time goal matched.' }],
  notCovered: ['2Gt.01'], timing: ['Unit 2 looks short.'], order: [],
  goals: { '2Nc.01': { id: 'g1', description: 'Count objects from 0 to 100.' }, '2Gt.01': { id: 'g2', description: 'Order and compare units of time.' } },
};

beforeEach(() => { mocks.invoke.mockReset(); mocks.rpc.mockReset(); });

describe('check my plan panel', () => {
  it('shows suggestions with official wording and links a goal only when asked', async () => {
    mocks.invoke.mockResolvedValue({ data: result, error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const onLinksChanged = vi.fn();
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={units} links={[]} canEdit onLinksChanged={onLinksChanged} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    expect(await screen.findByText('Count objects from 0 to 100.')).toBeDefined();
    expect(screen.getByText(/AI suggestions and can be wrong/)).toBeDefined();
    expect(screen.getByText(/1 suggested code\(s\) were not official goals/)).toBeDefined();
    expect(screen.getByText('Order and compare units of time.')).toBeDefined();
    expect(screen.getByText('Unit 2 looks short.')).toBeDefined();
    expect(mocks.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Link 2Nc.01 to unit 1' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('set_term_plan_unit_goal', { p_unit_id: 'u1', p_objective_id: 'g1', p_linked: true }));
    expect(onLinksChanged).toHaveBeenCalled();
  });

  it('offers no link buttons to someone who may not change the plan', async () => {
    mocks.invoke.mockResolvedValue({ data: result, error: null });
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={units} links={[]} canEdit={false} onLinksChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    await screen.findByText('Count objects from 0 to 100.');
    expect(screen.queryByRole('button', { name: /Link 2Nc.01/ })).toBeNull();
  });

  it('shows the server reason when the check is refused', async () => {
    const response = new Response(JSON.stringify({ error: 'CURRICULUM_UNAVAILABLE', message: 'No official curriculum is loaded for this subject in Year 2.' }), { status: 400 });
    mocks.invoke.mockResolvedValue({ data: null, error: { message: 'non-2xx', context: response } });
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={units} links={[]} canEdit onLinksChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No official curriculum is loaded/);
  });

  it('rejects a response that names a goal without official wording', async () => {
    mocks.invoke.mockResolvedValue({ data: { ...result, units: [{ unitNumber: 1, goalCodes: ['9Zz.99'] }] }, error: null });
    await expect(termPlanCheckService.check('s', 'p')).rejects.toThrow(/not in the curriculum/);
  });
});

describe('check my plan: link all suggestions', () => {
  it('links every suggested goal in one go and refreshes', async () => {
    mocks.invoke.mockResolvedValue({ data: { ...result, units: [{ unitNumber: 1, goalCodes: ['2Nc.01'] }, { unitNumber: 2, goalCodes: ['2Gt.01'] }] }, error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const onLinksChanged = vi.fn();
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={units} links={[]} canEdit onLinksChanged={onLinksChanged} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Link all 2 suggestions/ }));
    await waitFor(() => expect(onLinksChanged).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith('set_term_plan_unit_goal', { p_unit_id: 'u1', p_objective_id: 'g1', p_linked: true });
    expect(mocks.rpc).toHaveBeenCalledWith('set_term_plan_unit_goal', { p_unit_id: 'u2', p_objective_id: 'g2', p_linked: true });
  });
  it('is not offered to someone who may not change the plan', async () => {
    mocks.invoke.mockResolvedValue({ data: result, error: null });
    render(<PlanCheckPanel schoolId="s" schemeId="p" units={units} links={[]} canEdit={false} onLinksChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Check my plan/ }));
    await screen.findByText('Count objects from 0 to 100.');
    expect(screen.queryByRole('button', { name: /Link all/ })).toBeNull();
  });
});
