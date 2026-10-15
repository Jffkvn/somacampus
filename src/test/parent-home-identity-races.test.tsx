import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({ schoolId: 'school-a', user: { id: 'guardian-a' } }));
const mocks = vi.hoisted(() => ({ children: vi.fn(), overview: vi.fn(), online: vi.fn() }));
vi.mock('../lib/authContext', () => ({ useAuth: () => auth }));
vi.mock('../lib/useSchoolIdentity', () => ({ useSchoolIdentity: () => ({ status: 'verified', name: 'Our School' }) }));
vi.mock('../modules/parent/parentService', () => ({ parentService: { getParentChildren: mocks.children, getChildOverview: mocks.overview, getChildOnlineOverview: mocks.online } }));
import { ParentHomePage } from '../modules/parent/ParentHomePage';
const child = (id: string, name: string) => ({ studentId: id, name, admission: id, class: 'Year 2' });
const a = child('child-a', 'Amina'); const b = child('child-b', 'Ben');
const overview = (who: typeof a, note: string) => ({ child: who, academic: { studentId: who.studentId, recentLessonNotes: [], observations: [{ id: `obs-${who.studentId}`, date: '2026-10-13', teacherName: 'Sarah', text: note, subjectName: 'Science' }], assignments: [] }, attendance: { studentId: who.studentId, percentage: 100, total: 1, present: 1, absent: 0, late: 0, excused: 0, recentRecords: [] }, finance: null, activities: [] });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }
beforeEach(() => { vi.clearAllMocks(); auth.schoolId = 'school-a'; auth.user = { id: 'guardian-a' }; mocks.online.mockResolvedValue(null); });
afterEach(cleanup);
describe('parent home selected family identity', () => {
  it('does not render a slow previous sibling overview after selecting another child', async () => {
    const slowA = deferred<ReturnType<typeof overview>>();
    mocks.children.mockResolvedValue([a, b]); mocks.overview.mockImplementation((_school, id) => id === a.studentId ? slowA.promise : Promise.resolve(overview(b, 'Ben current note')));
    render(<ParentHomePage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Ben' }));
    expect(await screen.findByText('Ben current note')).toBeInTheDocument();
    await act(async () => { slowA.resolve(overview(a, 'Amina stale note')); });
    expect(screen.queryByText('Amina stale note')).not.toBeInTheDocument(); expect(screen.getByText('Ben current note')).toBeInTheDocument();
  });
  it('reloads and isolates child lists when another guardian signs in at the same school', async () => {
    const oldChildren = deferred<Array<typeof a>>();
    mocks.children.mockImplementation(() => auth.user.id === 'guardian-a' ? oldChildren.promise : Promise.resolve([b])); mocks.overview.mockResolvedValue(overview(b, 'Ben family note'));
    const view = render(<ParentHomePage />); await waitFor(() => expect(mocks.children).toHaveBeenCalledTimes(1));
    auth.user = { id: 'guardian-b' }; view.rerender(<ParentHomePage />);
    expect(await screen.findByText('Ben family note')).toBeInTheDocument();
    await act(async () => { oldChildren.resolve([a]); });
    expect(screen.queryByText('Amina')).not.toBeInTheDocument(); expect(screen.getByText('Ben family note')).toBeInTheDocument();
  });
  it('hides the old family overview immediately when signed-in identity changes', async () => {
    const nextChildren = deferred<Array<typeof b>>();
    mocks.children.mockImplementation(() => auth.user.id === 'guardian-a' ? Promise.resolve([a]) : nextChildren.promise); mocks.overview.mockResolvedValue(overview(a, 'Old private family note'));
    const view = render(<ParentHomePage />); await screen.findByText('Old private family note');
    auth.user = { id: 'guardian-b' }; view.rerender(<ParentHomePage />);
    expect(screen.queryByText('Old private family note')).not.toBeInTheDocument();
    await act(async () => { nextChildren.resolve([]); });
  });
});

it('keeps the current overview when the selected child tab is tapped again', async () => {
  mocks.children.mockResolvedValue([a, b]); mocks.overview.mockResolvedValue(overview(a, 'Current family note'));
  render(<ParentHomePage />); await screen.findByText('Current family note');
  fireEvent.click(screen.getByRole('tab', { name: 'Amina' }));
  expect(screen.getByText('Current family note')).toBeInTheDocument(); expect(mocks.overview).toHaveBeenCalledTimes(1);
});
