import { supabase } from '../../lib/supabase';

/** The four roles a staff sign-in can have. */
export type StaffSignInRole = 'teacher' | 'principal' | 'admin' | 'bursar';

export const STAFF_SIGN_IN_ROLES: Array<{ id: StaffSignInRole; label: string }> = [
  { id: 'teacher', label: 'Teacher' },
  { id: 'principal', label: 'Principal / Director' },
  { id: 'admin', label: 'Administrator' },
  { id: 'bursar', label: 'Finance / Bursar' },
];

export const roleLabel = (id: string) => STAFF_SIGN_IN_ROLES.find((r) => r.id === id)?.label ?? id;

export type StaffSignInStatus =
  | { hasSignIn: false; email: string | null }
  | { hasSignIn: true; email: string | null; roles: string[]; turnedOff: boolean; mustChangePassword: boolean; lastSignInAt: string | null };

/** What the office hands to the staff member. The temporary password is shown once and never stored readably. */
export interface LoginSlip {
  email: string;
  temporaryPassword: string;
}

/**
 * Calls the staff-accounts server function. A refusal carries a message written for the
 * school office (for example "Another account already uses this email").
 */
async function call<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('staff-accounts', { body: { action, payload } });
  if (error) {
    let message = '';
    try {
      const body = await (error as any).context?.json?.();
      message = body?.message ?? '';
    } catch {
      /* the response had no readable body */
    }
    throw new Error(message || 'The server could not be reached. Check the internet connection and try again.');
  }
  if ((data as any)?.error) throw new Error((data as any).message || (data as any).error);
  return data as T;
}

export const staffAccountService = {
  getStatus: (employeeId: string) => call<StaffSignInStatus>('status', { employeeId }),
  createSignIn: (employeeId: string, email: string, role: StaffSignInRole) =>
    call<LoginSlip & { role: StaffSignInRole }>('create', { employeeId, email, role }),
  resetPassword: (employeeId: string) => call<LoginSlip>('reset_password', { employeeId }),
  setTurnedOff: (employeeId: string, off: boolean) => call<{ turnedOff: boolean }>('set_turned_off', { employeeId, off }),
  /**
   * Changes the signed-in person's own password. Changing it ends their other sessions, this one
   * included, so they are signed straight back in with the new password (which also clears the
   * first-login step).
   */
  async changeMyPassword(password: string): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession();
    const email = session?.user?.email;
    await call<{ changed: boolean }>('change_my_password', { password });
    const { error } = email
      ? await supabase.auth.signInWithPassword({ email, password })
      : { error: new Error('no email') };
    if (error) throw new Error('Your password was changed. Please sign in again with your new password.');
  },
};

/** True when the signed-in person must choose their own password before using SomaCampus. */
export function mustChangePassword(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return user?.app_metadata?.must_change_password === true;
}
