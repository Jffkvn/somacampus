import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_KNOWN_EVENT } from '../lib/authEvents';

const staff = vi.hoisted(() => ({ load: vi.fn(async () => []), clear: vi.fn() }));
vi.mock('../modules/auth/staffIdentity', () => ({ loadMyStaffRecords: staff.load, clearStaffIdentity: staff.clear }));

const user = { id: 'u1', email: 'adm-1043@pupils.somacampus.invalid', user_metadata: { full_name: 'Amari Okello' } };
const session = { user, access_token: 't' };
let authListener: ((event: string, s: unknown) => void) | null = null;
const rpc = vi.fn(async () => ({ data: [{ school_id: 's1', role_id: 'student' }], error: null }));
let finishSignOut: () => void = () => undefined;
const signOut = vi.fn(() => new Promise<{ error: null }>((resolve) => { finishSignOut = () => resolve({ error: null }); }));

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...(args as [])),
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn((cb: (event: string, s: unknown) => void) => {
        authListener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
      signInWithPassword: vi.fn(async () => ({ data: { user, session }, error: null })),
      signOut: (...args: unknown[]) => signOut(...(args as [])),
    },
  },
}));

import { AuthProvider, useAuth } from '../lib/authContext';

let api: ReturnType<typeof useAuth> | null = null;
const Probe = () => {
  api = useAuth();
  return <p>{api.isLoading ? 'loading' : `${api.role}:${api.user ? 'in' : 'out'}`}</p>;
};

describe('signing in and out stays quick', () => {
  beforeEach(() => {
    rpc.mockClear();
    signOut.mockClear();
    authListener = null;
    staff.load.mockClear();
    staff.clear.mockClear();
  });

  it('looks up the role once, even when several sign-in events arrive', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await act(async () => {
      authListener?.('INITIAL_SESSION', session);
      authListener?.('TOKEN_REFRESHED', session);
      await new Promise((r) => setTimeout(r, 5));
    });
    await waitFor(() => expect(screen.getByText('student:in')).toBeInTheDocument());
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('never calls Supabase while Supabase is still inside its sign-in event', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('student:in')).toBeInTheDocument());
    rpc.mockClear();
    const staffCalls = staff.load.mock.calls.length;
    act(() => {
      authListener?.('SIGNED_IN', { ...session, user: { ...user, id: 'u2' } });
    });
    // Nothing during the event itself; the lookup runs just after.
    expect(rpc).not.toHaveBeenCalled();
    expect(staff.load).toHaveBeenCalledTimes(staffCalls);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  });

  it('forgets the person at once on sign-out, without waiting for the network', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('student:in')).toBeInTheDocument());
    await act(async () => {
      void api!.signOut();
    });
    expect(screen.getByText('teacher:out')).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    finishSignOut();
  });

  it('starts own staff identity while the role is pending, and ignores a late role after logout', async () => {
    let finishRole!: (value: any) => void;
    rpc.mockImplementationOnce(() => new Promise((resolve) => { finishRole = resolve; }));
    const known = vi.fn();
    window.addEventListener(ROLE_KNOWN_EVENT, known);
    try {
      render(<AuthProvider><Probe /></AuthProvider>);
      await waitFor(() => expect(staff.load).toHaveBeenCalledWith(user.id));
      expect(rpc).toHaveBeenCalledTimes(1);
      await act(async () => { void api!.signOut(); });
      await act(async () => { finishRole({ data: [{ school_id: 's1', role_id: 'student' }], error: null }); });
      expect(screen.getByText('teacher:out')).toBeInTheDocument();
      expect(api!.schoolId).toBeNull();
      expect(known).not.toHaveBeenCalled();
      expect(staff.clear).toHaveBeenCalled();
      finishSignOut();
    } finally {
      window.removeEventListener(ROLE_KNOWN_EVENT, known);
    }
  });
});
