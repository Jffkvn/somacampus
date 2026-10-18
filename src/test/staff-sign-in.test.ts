import { describe, it, expect, vi } from 'vitest';
import {
  handleStaffAccountAction, temporaryPassword, normaliseEmail, checkNewPassword, HttpError,
  type StaffAccountStore, type EmployeeRow,
} from '../../supabase/functions/staff-accounts/logic';
import { passwordProblem } from '../modules/auth/ChangePasswordPage';
import { signInErrorText } from '../modules/auth/LoginPage';
import { mustChangePassword } from '../modules/staff/staffAccountService';
import { loginSlipHtml } from '../modules/staff/loginSlip';

vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn(), auth: {} } }));

const SCHOOL = 'school-1';
const roles: Record<string, Array<{ school_id: string; role_id: string }>> = {
  admin: [{ school_id: SCHOOL, role_id: 'admin' }],
  principal: [{ school_id: SCHOOL, role_id: 'principal' }],
  teacher: [{ school_id: SCHOOL, role_id: 'teacher' }],
  otherPrincipal: [{ school_id: 'school-2', role_id: 'principal' }],
};

function makeStore(employee: Partial<EmployeeRow> = {}, account: { turnedOff?: boolean } = {}) {
  const emp: EmployeeRow = { id: 'emp-1', schoolId: SCHOOL, fullName: 'Sarah Namukasa', email: null, authUserId: null, ...employee };
  const store = {
    getCallerRoles: vi.fn(async (id: string) => roles[id] ?? []),
    getEmployee: vi.fn(async (id: string) => (id === emp.id ? emp : null)),
    getEmployeeBySignIn: vi.fn(async (uid: string) => (uid === emp.authUserId ? emp : null)),
    getAccount: vi.fn(async () => ({ email: 'sarah@school.ug', turnedOff: account.turnedOff ?? false, mustChangePassword: true, lastSignInAt: null })),
    getSchoolRoles: vi.fn(async () => ['teacher']),
    createAccount: vi.fn(async () => 'new-user'),
    setPassword: vi.fn(async () => {}),
    setTurnedOff: vi.fn(async () => {}),
    undoCreatedAccount: vi.fn(async () => {}),
    attach: vi.fn(async () => {}),
    logEvent: vi.fn(async () => {}),
  } satisfies StaffAccountStore;
  return store;
}

const refusal = async (p: Promise<unknown>) => {
  try { await p; } catch (e) { return e as HttpError; }
  throw new Error('expected a refusal');
};

describe('staff sign-in rules (server)', () => {
  it('lets the admin or principal of the school create a sign-in and returns the slip once', async () => {
    for (const caller of ['admin', 'principal']) {
      const store = makeStore();
      const r: any = await handleStaffAccountAction(store, caller, 'create', { employeeId: 'emp-1', email: ' Sarah@School.UG ', role: 'teacher' });
      expect(r.email).toBe('sarah@school.ug');
      expect(r.temporaryPassword).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
      expect(store.createAccount).toHaveBeenCalledWith({ email: 'sarah@school.ug', password: r.temporaryPassword, fullName: 'Sarah Namukasa' });
      expect(store.attach).toHaveBeenCalledWith({ employeeId: 'emp-1', userId: 'new-user', role: 'teacher', email: 'sarah@school.ug', doneBy: caller });
    }
  });

  it('refuses teachers and leadership of another school', async () => {
    for (const caller of ['teacher', 'otherPrincipal', 'stranger']) {
      const store = makeStore();
      const e = await refusal(handleStaffAccountAction(store, caller, 'create', { employeeId: 'emp-1', email: 'a@b.ug', role: 'teacher' }));
      expect(e.status).toBe(403);
      expect(store.createAccount).not.toHaveBeenCalled();
    }
  });

  it('refuses an unknown role, a bad email and a staff member who already has a sign-in', async () => {
    expect((await refusal(handleStaffAccountAction(makeStore(), 'admin', 'create', { employeeId: 'emp-1', email: 'a@b.ug', role: 'parent' }))).code).toBe('BAD_ROLE');
    expect((await refusal(handleStaffAccountAction(makeStore(), 'admin', 'create', { employeeId: 'emp-1', email: 'not-an-email', role: 'teacher' }))).code).toBe('BAD_EMAIL');
    expect((await refusal(handleStaffAccountAction(makeStore({ authUserId: 'u1' }), 'admin', 'create', { employeeId: 'emp-1', email: 'a@b.ug', role: 'teacher' }))).code).toBe('HAS_SIGN_IN');
  });

  it('removes the new login again if linking it to the staff record fails', async () => {
    const store = makeStore();
    store.attach.mockRejectedValueOnce(new HttpError(409, 'ATTACH_FAILED', 'This staff member already has a sign-in.'));
    await refusal(handleStaffAccountAction(store, 'admin', 'create', { employeeId: 'emp-1', email: 'a@b.ug', role: 'teacher' }));
    expect(store.undoCreatedAccount).toHaveBeenCalledWith('new-user');
  });

  it('resets a password to a new temporary one that must be changed, and logs it', async () => {
    const store = makeStore({ authUserId: 'sarah' });
    const r: any = await handleStaffAccountAction(store, 'principal', 'reset_password', { employeeId: 'emp-1' });
    expect(store.setPassword).toHaveBeenCalledWith('sarah', r.temporaryPassword, true);
    expect(store.logEvent).toHaveBeenCalledWith(expect.objectContaining({ action: 'password_reset', doneBy: 'principal' }));
  });

  it('will not reset or turn off your own sign-in, or reset one that is turned off', async () => {
    expect((await refusal(handleStaffAccountAction(makeStore({ authUserId: 'admin' }), 'admin', 'reset_password', { employeeId: 'emp-1' }))).code).toBe('OWN_ACCOUNT');
    expect((await refusal(handleStaffAccountAction(makeStore({ authUserId: 'admin' }), 'admin', 'set_turned_off', { employeeId: 'emp-1', off: true }))).code).toBe('OWN_ACCOUNT');
    expect((await refusal(handleStaffAccountAction(makeStore({ authUserId: 'sarah' }, { turnedOff: true }), 'admin', 'reset_password', { employeeId: 'emp-1' }))).code).toBe('TURNED_OFF');
  });

  it('turns a sign-in off and on, and logs both', async () => {
    const store = makeStore({ authUserId: 'sarah' });
    await handleStaffAccountAction(store, 'admin', 'set_turned_off', { employeeId: 'emp-1', off: true });
    await handleStaffAccountAction(store, 'admin', 'set_turned_off', { employeeId: 'emp-1', off: false });
    expect(store.setTurnedOff.mock.calls).toEqual([['sarah', true], ['sarah', false]]);
    expect((store.logEvent.mock.calls as unknown as Array<[{ action: string }]>).map((c) => c[0].action)).toEqual(['turned_off', 'turned_on']);
  });

  it('lets anyone signed in choose their own password, clearing the first-login step', async () => {
    const store = makeStore({ authUserId: 'sarah' });
    await handleStaffAccountAction(store, 'sarah', 'change_my_password', { password: 'Kampala2026' });
    expect(store.setPassword).toHaveBeenCalledWith('sarah', 'Kampala2026', false);
    expect(store.logEvent).toHaveBeenCalledWith(expect.objectContaining({ action: 'password_changed', doneBy: 'sarah' }));
    expect((await refusal(handleStaffAccountAction(store, 'sarah', 'change_my_password', { password: 'short1' }))).code).toBe('WEAK_PASSWORD');
  });

  it('only shows status to leadership', async () => {
    const r: any = await handleStaffAccountAction(makeStore({ authUserId: 'sarah' }), 'admin', 'status', { employeeId: 'emp-1' });
    expect(r).toMatchObject({ hasSignIn: true, roles: ['teacher'], mustChangePassword: true });
    expect((await refusal(handleStaffAccountAction(makeStore(), 'teacher', 'status', { employeeId: 'emp-1' }))).status).toBe(403);
  });
});

describe('temporary passwords and inputs', () => {
  it('are readable from a slip and always mix letters and numbers', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = temporaryPassword();
      expect(p).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}$/);
      expect(p).toMatch(/[a-z]/); expect(p).toMatch(/[A-Z]/); expect(p).toMatch(/[0-9]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });

  it('check emails and new passwords', () => {
    expect(normaliseEmail(' A@B.ug ')).toBe('a@b.ug');
    expect(() => checkNewPassword('abcdefgh')).toThrow(/letter and one number/);
    expect(checkNewPassword('abcdefg1')).toBe('abcdefg1');
    expect(passwordProblem('abcdefg1', 'abcdefg2')).toMatch(/do not match/);
    expect(passwordProblem('abc1', 'abc1')).toMatch(/8 characters/);
    expect(passwordProblem('abcdefg1', 'abcdefg1')).toBeNull();
  });
});

describe('sign-in screens', () => {
  it('sends a temporary-password sign-in to choose a password first', () => {
    expect(mustChangePassword({ app_metadata: { must_change_password: true } })).toBe(true);
    expect(mustChangePassword({ app_metadata: { must_change_password: false } })).toBe(false);
    expect(mustChangePassword({ app_metadata: {} })).toBe(false);
    expect(mustChangePassword(null)).toBe(false);
  });

  it('explains sign-in failures in plain words', () => {
    expect(signInErrorText('User is banned')).toMatch(/turned off/);
    expect(signInErrorText('Invalid login credentials')).toMatch(/username or password is not right/);
  });

  it('prints a login slip without letting names inject markup', () => {
    const html = loginSlipHtml({ staffName: '<b>Sarah</b>', schoolName: 'Grace', email: 's@x.ug', temporaryPassword: 'ab2C-defg-hj3K', address: 'https://somacampus.vercel.app' });
    expect(html).toContain('&lt;b&gt;Sarah&lt;/b&gt;');
    expect(html).toContain('ab2C-defg-hj3K');
    expect(html).toContain('Ask the school office to reset it');
  });
});
