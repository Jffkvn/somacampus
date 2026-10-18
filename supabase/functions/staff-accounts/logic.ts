// Staff sign-in accounts: the rules, kept apart from Supabase so they can be tested.
// The school's admin or principal creates a staff login with a temporary password,
// resets a forgotten password, or turns a login off and on. The staff member chooses
// their own password at first sign-in. No email is sent.

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export const STAFF_ROLES = ['teacher', 'principal', 'admin', 'bursar'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
const LEADERSHIP = ['admin', 'principal'];

export interface EmployeeRow {
  id: string;
  schoolId: string;
  fullName: string;
  email: string | null;
  authUserId: string | null;
}

export interface SignInAccount {
  email: string | null;
  turnedOff: boolean;
  mustChangePassword: boolean;
  lastSignInAt: string | null;
}

export type SignInEvent = 'created' | 'password_reset' | 'turned_off' | 'turned_on' | 'password_changed';

export interface StaffAccountStore {
  getCallerRoles(userId: string): Promise<Array<{ school_id: string; role_id: string }>>;
  getEmployee(employeeId: string): Promise<EmployeeRow | null>;
  getEmployeeBySignIn(userId: string): Promise<EmployeeRow | null>;
  getAccount(userId: string): Promise<SignInAccount | null>;
  getSchoolRoles(userId: string, schoolId: string): Promise<string[]>;
  /** Creates a confirmed login that must change its password. Throws EMAIL_TAKEN if the email is used. */
  createAccount(input: { email: string; password: string; fullName: string }): Promise<string>;
  setPassword(userId: string, password: string, mustChange: boolean): Promise<void>;
  setTurnedOff(userId: string, off: boolean): Promise<void>;
  /** Only to undo a login created a moment ago when linking it failed. */
  undoCreatedAccount(userId: string): Promise<void>;
  attach(input: { employeeId: string; userId: string; role: StaffRole; email: string; doneBy: string }): Promise<void>;
  logEvent(input: { schoolId: string; employeeId: string; userId: string | null; action: SignInEvent; role?: string | null; doneBy: string }): Promise<void>;
}

// No 0/O, 1/l/I: the password is read off a printed slip.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * A temporary password such as "hK7m-pQ3x-Za9r": 12 random characters (about 69 bits),
 * always with a lower-case letter, a capital and a number so any password policy accepts it.
 */
export function temporaryPassword(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const limit = 256 - (256 % ALPHABET.length);
  for (;;) {
    const out: string[] = [];
    while (out.length < 12) {
      for (const b of random(16)) {
        if (b < limit && out.length < 12) out.push(ALPHABET[b % ALPHABET.length]);
      }
    }
    const s = out.join('');
    if (/[a-z]/.test(s) && /[A-Z]/.test(s) && /[0-9]/.test(s)) {
      return [s.slice(0, 4), s.slice(4, 8), s.slice(8)].join('-');
    }
  }
}

export function normaliseEmail(raw: unknown): string {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpError(400, 'BAD_EMAIL', 'Enter a valid email address. It is their username for signing in.');
  }
  return email;
}

export function checkNewPassword(raw: unknown): string {
  const password = String(raw ?? '');
  if (password.length < 8) throw new HttpError(400, 'WEAK_PASSWORD', 'Use at least 8 characters.');
  if (password.length > 72) throw new HttpError(400, 'WEAK_PASSWORD', 'Use at most 72 characters.');
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Use at least one letter and one number.');
  }
  return password;
}

async function requireLeadership(store: StaffAccountStore, callerId: string, employeeId: unknown): Promise<EmployeeRow> {
  if (typeof employeeId !== 'string' || !employeeId) throw new HttpError(400, 'BAD_REQUEST', 'Choose a staff member.');
  const employee = await store.getEmployee(employeeId);
  if (!employee) throw new HttpError(404, 'NOT_FOUND', 'Staff member not found.');
  const roles = await store.getCallerRoles(callerId);
  if (!roles.some((r) => r.school_id === employee.schoolId && LEADERSHIP.includes(r.role_id))) {
    throw new HttpError(403, 'FORBIDDEN', "Only the school's admin or principal can manage staff sign-ins.");
  }
  return employee;
}

function requireAccount(employee: EmployeeRow): string {
  if (!employee.authUserId) throw new HttpError(409, 'NO_SIGN_IN', 'This staff member has no sign-in yet.');
  return employee.authUserId;
}

function notOwnAccount(employee: EmployeeRow, callerId: string, what: string) {
  if (employee.authUserId === callerId) throw new HttpError(403, 'OWN_ACCOUNT', `You cannot ${what} your own sign-in. Ask another admin or the principal.`);
}

export async function handleStaffAccountAction(store: StaffAccountStore, callerId: string, action: string, payload: Record<string, unknown>) {
  switch (action) {
    case 'status': {
      const employee = await requireLeadership(store, callerId, payload.employeeId);
      if (!employee.authUserId) return { hasSignIn: false, email: employee.email };
      const account = await store.getAccount(employee.authUserId);
      const roles = await store.getSchoolRoles(employee.authUserId, employee.schoolId);
      return { hasSignIn: true, email: account?.email ?? employee.email, roles, turnedOff: account?.turnedOff ?? false,
        mustChangePassword: account?.mustChangePassword ?? false, lastSignInAt: account?.lastSignInAt ?? null };
    }
    case 'create': {
      const employee = await requireLeadership(store, callerId, payload.employeeId);
      if (employee.authUserId) throw new HttpError(409, 'HAS_SIGN_IN', 'This staff member already has a sign-in. Use Reset password instead.');
      const role = payload.role as StaffRole;
      if (!STAFF_ROLES.includes(role)) throw new HttpError(400, 'BAD_ROLE', 'Choose a role: Teacher, Principal / Director, Administrator or Finance / Bursar.');
      const email = normaliseEmail(payload.email);
      const password = temporaryPassword();
      const userId = await store.createAccount({ email, password, fullName: employee.fullName });
      try {
        await store.attach({ employeeId: employee.id, userId, role, email, doneBy: callerId });
      } catch (e) {
        await store.undoCreatedAccount(userId);
        throw e;
      }
      return { email, temporaryPassword: password, role };
    }
    case 'reset_password': {
      const employee = await requireLeadership(store, callerId, payload.employeeId);
      const userId = requireAccount(employee);
      notOwnAccount(employee, callerId, 'reset');
      const account = await store.getAccount(userId);
      if (account?.turnedOff) throw new HttpError(409, 'TURNED_OFF', 'This sign-in is turned off. Turn it on first.');
      const password = temporaryPassword();
      await store.setPassword(userId, password, true);
      await store.logEvent({ schoolId: employee.schoolId, employeeId: employee.id, userId, action: 'password_reset', doneBy: callerId });
      return { email: account?.email ?? employee.email, temporaryPassword: password };
    }
    case 'set_turned_off': {
      const employee = await requireLeadership(store, callerId, payload.employeeId);
      const userId = requireAccount(employee);
      const off = payload.off === true;
      if (off) notOwnAccount(employee, callerId, 'turn off');
      await store.setTurnedOff(userId, off);
      await store.logEvent({ schoolId: employee.schoolId, employeeId: employee.id, userId, action: off ? 'turned_off' : 'turned_on', doneBy: callerId });
      return { turnedOff: off };
    }
    case 'change_my_password': {
      const password = checkNewPassword(payload.password);
      await store.setPassword(callerId, password, false);
      const employee = await store.getEmployeeBySignIn(callerId);
      if (employee) {
        await store.logEvent({ schoolId: employee.schoolId, employeeId: employee.id, userId: callerId, action: 'password_changed', doneBy: callerId });
      }
      return { changed: true };
    }
    default:
      throw new HttpError(400, 'UNKNOWN_ACTION', 'Unknown action.');
  }
}
