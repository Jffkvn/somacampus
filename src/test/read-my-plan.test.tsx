import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { authorizeAndValidate, type GroundingStore } from '../../supabase/functions/ai-teaching-assistant/guard';
import * as providerApi from '../../supabase/functions/ai-teaching-assistant/provider';

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), rpc: vi.fn(), list: vi.fn(), download: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: {
  functions: { invoke: mocks.invoke }, rpc: mocks.rpc,
  storage: { from: () => ({ download: mocks.download }) },
} }));
vi.mock('../modules/planning/termPlanFileService', () => ({ termPlanFileService: { list: mocks.list } }));

import { checkUnitRows, termPlanReadingService } from '../modules/planning/termPlanReadingService';
import { PlanUnitsEditor } from '../modules/planning/PlanUnitsEditor';

const SCHOOL = 'school-a';
const PAGE = 'data:image/jpeg;base64,QUJD';
const row = (title: string, weekStart = '1', weekEnd = '', learningFocus = '') => ({ title, weekStart, weekEnd, learningFocus });

function store(scheme: { schoolId: string; status: string; createdByEmployeeId: string | null } | null, role = 'teacher'): GroundingStore {
  return {
    getUserRoles: async () => [{ school_id: SCHOOL, role_id: role }],
    getClassSchool: async () => SCHOOL, getStreamSchool: async () => SCHOOL, getSubjectSchool: async () => SCHOOL,
    getEmployeeSchool: async () => SCHOOL, getEmployeeIdForAuthUser: async () => 'teacher-1',
    isStudentInSchool: async () => true, getResourceSchool: async () => SCHOOL, objectiveExists: async () => true,
    getScheme: async () => scheme,
  };
}
const ask = (s: GroundingStore, pages: unknown = [PAGE]) => authorizeAndValidate(s, 'user-1', 'read_term_plan', { schoolId: SCHOOL, schemeId: 'scheme-1', pages });

beforeEach(() => { mocks.invoke.mockReset(); mocks.rpc.mockReset(); mocks.list.mockReset(); mocks.download.mockReset(); });

describe('read my plan: who may have a plan read (server guard)', () => {
  const draft = { schoolId: SCHOOL, status: 'draft', createdByEmployeeId: 'teacher-1' };
  it('lets the author of a draft plan have it read', async () => {
    await expect(ask(store(draft))).resolves.toMatchObject({ schoolId: SCHOOL });
  });
  it('refuses another teacher, an approved plan, and a plan from another school', async () => {
    await expect(ask(store({ ...draft, createdByEmployeeId: 'teacher-2' }))).rejects.toMatchObject({ status: 403, code: 'TERM_PLAN_LOCKED' });
    await expect(ask(store({ ...draft, status: 'active' }))).rejects.toMatchObject({ status: 403, code: 'TERM_PLAN_LOCKED' });
    await expect(ask(store({ ...draft, schoolId: 'school-b' }))).rejects.toMatchObject({ status: 403, code: 'TENANT_MISMATCH' });
    await expect(ask(store(null))).rejects.toMatchObject({ status: 403 });
  });
  it('lets leadership read any plan in their school, but not a parent', async () => {
    await expect(ask(store({ ...draft, status: 'active', createdByEmployeeId: 'someone' }, 'principal'))).resolves.toBeDefined();
    await expect(ask(store(draft, 'parent'))).rejects.toMatchObject({ status: 403 });
  });
  it('accepts only 1 to 4 photo pages as image data', async () => {
    const s = store(draft);
    await expect(ask(s, [])).rejects.toMatchObject({ code: 'INVALID_PLAN_PAGES' });
    await expect(ask(s, [PAGE, PAGE, PAGE, PAGE, PAGE])).rejects.toMatchObject({ code: 'INVALID_PLAN_PAGES' });
    await expect(ask(s, ['https://example.com/page.jpg'])).rejects.toMatchObject({ code: 'INVALID_PLAN_PAGES' });
    await expect(ask(s, ['data:application/pdf;base64,QUJD'])).rejects.toMatchObject({ code: 'INVALID_PLAN_PAGES' });
  });
});

describe('read my plan: AI instructions and transport', () => {
  it('tells the AI to copy, not invent, and to mark unreadable words', () => {
    const source = readFileSync(resolve(__dirname, '../../supabase/functions/ai-teaching-assistant/index.ts'), 'utf8');
    expect(source).toMatch(/Copy only what is written\. Never add, invent or improve/);
    expect(source).toMatch(/write \[\?\] in its place/);
  });
  it('sends every page to OpenAI as a separate image', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"units":[]}' } }] })));
    const call = providerApi.callProviderJson as unknown as (...args: unknown[]) => Promise<unknown>;
    await call({ provider: 'openai', apiKey: 'k', model: 'm' }, 'Read', [PAGE, PAGE], 3000, fetcher, 90000);
    const content = JSON.parse(fetcher.mock.calls[0][1].body).messages[0].content;
    expect(content.filter((part: { type: string }) => part.type === 'image_url')).toHaveLength(2);
  });
});

describe('read my plan: checking units before saving', () => {
  it('accepts a checked unit and uses the first week when no last week is given', () => {
    expect(checkUnitRows([row(' Numbers to 100 ', '1', '', ' Count in tens ')])).toEqual({ units: [{ title: 'Numbers to 100', weekStart: 1, weekEnd: 1, learningFocus: 'Count in tens' }] });
  });
  it('names the unit and the problem in plain words', () => {
    expect(checkUnitRows([])).toEqual({ problem: 'Add at least one unit.' });
    expect(checkUnitRows([row('Shapes', '')])).toEqual({ problem: 'Unit 1: write the first week (1 to 20).' });
    expect(checkUnitRows([row('Shapes'), row('Time', '5', '3')])).toEqual({ problem: 'Unit 2: the last week must be from week 5 to 20.' });
    expect(checkUnitRows([row('Telling [?]')])).toEqual({ problem: 'Unit 1: replace [?] with the word from your plan.' });
  });
  it('does not call the AI when the plan only has a PDF', async () => {
    await expect(termPlanReadingService.read(SCHOOL, 'scheme-1', [{ id: 'f', schemeId: 'scheme-1', storagePath: 'p', fileName: 'plan.pdf', mimeType: 'application/pdf', sizeBytes: 1, createdAt: '' }]))
      .rejects.toThrow(/PDFs cannot be read yet/);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

describe('read my plan: units editor', () => {
  it('lets the teacher type units and saves them through the server', async () => {
    mocks.rpc.mockResolvedValue({ data: 1, error: null });
    const onSaved = vi.fn();
    render(<PlanUnitsEditor schoolId={SCHOOL} schemeId="scheme-1" onSaved={onSaved} />);
    fireEvent.click(screen.getByText('Type the units'));
    fireEvent.click(screen.getByText('Save unit'));
    expect((await screen.findByRole('alert')).textContent).toBe('Unit 1: write the topic.');
    fireEvent.change(screen.getByLabelText('Unit 1 topic'), { target: { value: 'Numbers to 100' } });
    fireEvent.change(screen.getByLabelText('Unit 1 first week'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Unit 1 last week'), { target: { value: '3' } });
    fireEvent.click(screen.getByText('Save unit'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith('add_term_plan_units', { p_scheme_id: 'scheme-1', p_units: [{ title: 'Numbers to 100', weekStart: 1, weekEnd: 3, learningFocus: '' }] });
  });

  it('shows the server refusal instead of pretending the units were saved', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'You cannot add units to this term plan' } });
    const onSaved = vi.fn();
    render(<PlanUnitsEditor schoolId={SCHOOL} schemeId="scheme-1" onSaved={onSaved} />);
    fireEvent.click(screen.getByText('Type the units'));
    fireEvent.change(screen.getByLabelText('Unit 1 topic'), { target: { value: 'Shapes' } });
    fireEvent.change(screen.getByLabelText('Unit 1 first week'), { target: { value: '2' } });
    fireEvent.click(screen.getByText('Save unit'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/You cannot add units/);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('explains plainly when the plan has no photos to read', async () => {
    mocks.list.mockResolvedValue([]);
    render(<PlanUnitsEditor schoolId={SCHOOL} schemeId="scheme-1" onSaved={vi.fn()} />);
    fireEvent.click(screen.getByText('Read my plan'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Add a photo of the plan first/);
  });
});
