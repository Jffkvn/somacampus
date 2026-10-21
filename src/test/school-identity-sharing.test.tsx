import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AUTH_CLEARED_EVENT } from '../lib/authEvents';
const m = vi.hoisted(() => ({ from: vi.fn(), userId: 'user-a', schoolId: 'school-a' }));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ user: { id: m.userId }, schoolId: m.schoolId }) }));
vi.mock('../lib/supabase', () => ({ supabase: { from: m.from } }));
import { useSchoolIdentity } from '../lib/useSchoolIdentity';
const Probe = ({ id }: { id: string }) => { const school = useSchoolIdentity(); return <p data-testid={id}>{school.status}:{school.name}</p>; };
beforeEach(() => {
  window.dispatchEvent(new Event(AUTH_CLEARED_EVENT)); m.from.mockClear(); m.userId = 'user-a'; m.schoolId = 'school-a';
  m.from.mockImplementation(() => {
    const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: m.schoolId, name: 'School A', settings: {} }, error: null }) };
    return q;
  });
});
it('shares one school read between the shell and Today, including a later mount', async () => {
  const view = render(<Probe id="shell" />);
  await waitFor(() => expect(screen.getByTestId('shell')).toHaveTextContent('verified:School A'));
  view.rerender(<><Probe id="shell" /><Probe id="today" /></>);
  await waitFor(() => expect(screen.getByTestId('today')).toHaveTextContent('verified:School A'));
  expect(m.from).toHaveBeenCalledTimes(1);
});
it('starts a fresh school read after an account change', async () => {
  const view = render(<Probe id="shell" />);
  await waitFor(() => expect(screen.getByTestId('shell')).toHaveTextContent('verified:School A'));
  act(() => { window.dispatchEvent(new Event(AUTH_CLEARED_EVENT)); m.userId = 'user-b'; });
  view.rerender(<Probe id="shell" />);
  await waitFor(() => expect(m.from).toHaveBeenCalledTimes(2));
});
