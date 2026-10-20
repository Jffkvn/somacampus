import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    act(() => {
      authListener?.('SIGNED_IN', { ...session, user: { ...user, id: 'u2' } });
    });
    // Nothing during the event itself; the lookup runs just after.
    expect(rpc).not.toHaveBeenCalled();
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
});
