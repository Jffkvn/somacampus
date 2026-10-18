// Pupil and parent sign-ins: the rules, kept apart from Supabase so they can be tested.
// The class teacher (for their class) or the office creates sign-ins and prints slips; the
// slip goes home and the parent photographs it. Pupils (Year 3 and up) keep the password they
// are given; parents may choose their own. A parent can reset their own child's password.
// No email or SMS is sent.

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

export const PUPIL_SIGN_IN_FROM_YEAR = 3;
export const PUPIL_EMAIL_DOMAIN = 'pupils.somacampus.invalid';
export const PARENT_EMAIL_DOMAIN = 'parents.somacampus.invalid';

export interface Guardian {
  personId: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  authUserId: string | null;
  relationship: string | null;
}

export interface Pupil {
  studentId: string;
  personId: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
  authUserId: string | null;
  guardians: Guardian[];
}

export interface ClassRow { id: string; schoolId: string; name: string; stageLevel: string | null }

export interface FamilyStore {
  getCallerRoles(userId: string): Promise<Array<{ school_id: string; role_id: string }>>;
  getCallerEmployeeId(userId: string, schoolId: string): Promise<string | null>;
  isClassTeacher(employeeId: string, classId: string): Promise<boolean>;
  getClass(classId: string): Promise<ClassRow | null>;
  listClassPupils(classId: string): Promise<Pupil[]>;
  getPupil(studentId: string): Promise<(Pupil & { classId: string; schoolId: string }) | null>;
  getGuardian(personId: string): Promise<(Guardian & { schoolId: string; classIds: string[] }) | null>;
  isGuardianOf(userId: string, studentId: string): Promise<boolean>;
  /** The sign-in address of each login, to show the username people actually use. */
  getLoginEmails(userIds: string[]): Promise<Record<string, string>>;
  /** Creates a confirmed login. Throws USERNAME_TAKEN if the username is already used. */
  createAccount(input: { email: string; password: string; fullName: string; appMetadata: Record<string, unknown> }): Promise<string>;
  setPassword(userId: string, password: string, appMetadata: Record<string, unknown>): Promise<void>;
  undoCreatedAccount(userId: string): Promise<void>;
  attach(input: { personId: string; userId: string; role: 'student' | 'parent'; schoolId: string; email: string | null; doneBy: string }): Promise<void>;
  logReset(input: { schoolId: string; personId: string; role: 'student' | 'parent'; userId: string; doneBy: string }): Promise<void>;
}

// Short, familiar words a child can read and type.
const WORDS = [
  'lion', 'zebra', 'tiger', 'eagle', 'camel', 'hippo', 'rhino', 'koala', 'panda', 'otter',
  'mango', 'lemon', 'melon', 'guava', 'apple', 'grape', 'peach', 'maize', 'beans', 'honey',
  'river', 'cloud', 'storm', 'stone', 'leaf', 'tree', 'sun', 'moon', 'star', 'rain',
  'drum', 'flute', 'kite', 'ball', 'boat', 'train', 'bike', 'tent', 'lamp', 'book',
  'red', 'blue', 'green', 'gold', 'pink', 'brown', 'happy', 'brave', 'quick', 'smart',
  'goat', 'duck', 'frog', 'fish', 'bird', 'crab', 'bee', 'ant', 'owl', 'cow',
];

function randomInt(max: number, random: (n: number) => Uint8Array): number {
  const limit = 256 - (256 % max);
  for (;;) {
    for (const b of random(8)) if (b < limit) return b % max;
  }
}
const defaultRandom = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const digits = (count: number, random: (n: number) => Uint8Array) => Array.from({ length: count }, () => randomInt(10, random)).join('');

/** A pupil's password, for example "lion-472". Easy to read off a slip and type. */
export function pupilPassword(random = defaultRandom): string {
  return `${WORDS[randomInt(WORDS.length, random)]}-${digits(3, random)}`;
}

/** A parent's first password, for example "mango-river-47". They may change it. */
export function parentPassword(random = defaultRandom): string {
  return `${WORDS[randomInt(WORDS.length, random)]}-${WORDS[randomInt(WORDS.length, random)]}-${digits(2, random)}`;
}

/** The login behind a pupil's admission number (no real email; nothing is ever sent). */
export function pupilLoginEmail(admissionNumber: string): string {
  const slug = admissionNumber.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) throw new HttpError(400, 'NO_ADMISSION_NUMBER', 'This pupil has no admission number. Add it to their record first.');
  return `${slug}@${PUPIL_EMAIL_DOMAIN}`;
}

/** Ugandan numbers become 256 and nine digits; other countries keep their own code. */
export function normalisePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const plus = raw.trim().startsWith('+');
  const d = raw.replace(/\D/g, '');
  if (d.length < 9) return null;
  if (d.length === 9) return `256${d}`;
  if (d.length === 10 && d.startsWith('0')) return `256${d.slice(1)}`;
  if (plus || d.startsWith('256')) return d;
  return d;
}

export function parentLogin(g: Pick<Guardian, 'phone' | 'email'>): { username: string; email: string } | null {
  const phone = normalisePhone(g.phone);
  if (phone) return { username: (g.phone ?? '').trim(), email: `${phone}@${PARENT_EMAIL_DOMAIN}` };
  const email = (g.email ?? '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { username: email, email };
  return null;
}

export function classYear(c: { name?: string | null; stageLevel?: string | null }): number | null {
  const text = `${c.stageLevel ?? ''} ${c.name ?? ''}`.toLowerCase();
  if (/\b(kg|kindergarten|nursery|reception|baby|middle|top class)\b/.test(text)) return null;
  const m = text.match(/(?:year|stage|grade|primary|p\.?)\s*(\d{1,2})/);
  return m ? Number(m[1]) : null;
}

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const LEADERSHIP = ['admin', 'principal'];

async function isLeader(store: FamilyStore, callerId: string, schoolId: string) {
  return (await store.getCallerRoles(callerId)).some((r) => r.school_id === schoolId && LEADERSHIP.includes(r.role_id));
}

/** The class teacher of this class, or the school's admin or principal. */
async function requireClassManager(store: FamilyStore, callerId: string, classId: unknown): Promise<ClassRow> {
  if (typeof classId !== 'string' || !classId) throw new HttpError(400, 'BAD_REQUEST', 'Choose a class.');
  const cls = await store.getClass(classId);
  if (!cls) throw new HttpError(404, 'NOT_FOUND', 'Class not found.');
  if (await isLeader(store, callerId, cls.schoolId)) return cls;
  const employeeId = await store.getCallerEmployeeId(callerId, cls.schoolId);
  if (employeeId && await store.isClassTeacher(employeeId, cls.id)) return cls;
  throw new HttpError(403, 'FORBIDDEN', 'Only the class teacher or the school office can manage sign-ins for this class.');
}

export interface ParentSlip { personId: string; name: string; username: string; password: string; phone: string | null }
export interface FamilySlip { studentId: string; pupilName: string; className: string; pupil: { username: string; password: string } | null; parents: ParentSlip[] }

export async function handleFamilyAction(store: FamilyStore, callerId: string, action: string, payload: Record<string, unknown>) {
  switch (action) {
    case 'class_status': {
      const cls = await requireClassManager(store, callerId, payload.classId);
      const year = classYear(cls);
      const pupils = await store.listClassPupils(cls.id);
      const emails = await store.getLoginEmails(pupils.flatMap((p) => [p.authUserId, ...p.guardians.map((g) => g.authUserId)]).filter((u): u is string => Boolean(u)));
      // Logins made here use the admission number or phone; older ones use an email.
      const shown = (userId: string | null, own: string | null) => {
        const email = userId ? emails[userId] : undefined;
        if (!email) return own;
        return email.endsWith(`@${PUPIL_EMAIL_DOMAIN}`) || email.endsWith(`@${PARENT_EMAIL_DOMAIN}`) ? own : email;
      };
      return {
        className: cls.name,
        year,
        pupilsCanSignIn: year !== null && year >= PUPIL_SIGN_IN_FROM_YEAR,
        pupils: pupils.map((p) => ({
          studentId: p.studentId, name: fullName(p), admissionNumber: p.admissionNumber, hasSignIn: Boolean(p.authUserId),
          username: p.authUserId ? shown(p.authUserId, p.admissionNumber) : null,
          parents: p.guardians.map((g) => {
            const login = parentLogin(g);
            return { personId: g.personId, name: fullName(g), relationship: g.relationship, hasSignIn: Boolean(g.authUserId),
              username: g.authUserId ? shown(g.authUserId, login?.username ?? null) : login?.username ?? null, phone: g.phone };
          }),
        })),
      };
    }

    case 'create_class_sign_ins': {
      const cls = await requireClassManager(store, callerId, payload.classId);
      const withParents = payload.parents !== false;
      const year = classYear(cls);
      const pupilsToo = year !== null && year >= PUPIL_SIGN_IN_FROM_YEAR;
      const slips: FamilySlip[] = [];
      const skipped: Array<{ name: string; reason: string }> = [];
      const doneParents = new Set<string>();
      for (const p of await store.listClassPupils(cls.id)) {
        const slip: FamilySlip = { studentId: p.studentId, pupilName: fullName(p), className: cls.name, pupil: null, parents: [] };
        if (pupilsToo && !p.authUserId) {
          try {
            const email = pupilLoginEmail(p.admissionNumber);
            const password = pupilPassword();
            const userId = await store.createAccount({ email, password, fullName: fullName(p), appMetadata: {} });
            try { await store.attach({ personId: p.personId, userId, role: 'student', schoolId: cls.schoolId, email: null, doneBy: callerId }); }
            catch (e) { await store.undoCreatedAccount(userId); throw e; }
            slip.pupil = { username: p.admissionNumber, password };
          } catch (e) {
            skipped.push({ name: fullName(p), reason: e instanceof Error ? e.message : 'Could not create the sign-in.' });
          }
        }
        if (withParents) {
          for (const g of p.guardians) {
            if (g.authUserId || doneParents.has(g.personId)) continue;
            doneParents.add(g.personId);
            const login = parentLogin(g);
            if (!login) { skipped.push({ name: `${fullName(g)} (parent of ${p.firstName})`, reason: 'No phone number or email on their record.' }); continue; }
            try {
              const password = parentPassword();
              const userId = await store.createAccount({ email: login.email, password, fullName: fullName(g), appMetadata: { given_password: true } });
              try { await store.attach({ personId: g.personId, userId, role: 'parent', schoolId: cls.schoolId, email: login.email.endsWith(PARENT_EMAIL_DOMAIN) ? null : login.email, doneBy: callerId }); }
              catch (e) { await store.undoCreatedAccount(userId); throw e; }
              slip.parents.push({ personId: g.personId, name: fullName(g), username: login.username, password, phone: g.phone });
            } catch (e) {
              skipped.push({ name: `${fullName(g)} (parent of ${p.firstName})`, reason: e instanceof Error ? e.message : 'Could not create the sign-in.' });
            }
          }
        }
        if (slip.pupil || slip.parents.length) slips.push(slip);
      }
      return { className: cls.name, pupilsCanSignIn: pupilsToo, slips, skipped };
    }

    case 'reset_pupil': {
      const pupil = await store.getPupil(String(payload.studentId ?? ''));
      if (!pupil) throw new HttpError(404, 'NOT_FOUND', 'Pupil not found.');
      await requireClassManager(store, callerId, pupil.classId);
      if (!pupil.authUserId) throw new HttpError(409, 'NO_SIGN_IN', 'This pupil has no sign-in yet.');
      const password = pupilPassword();
      await store.setPassword(pupil.authUserId, password, {});
      await store.logReset({ schoolId: pupil.schoolId, personId: pupil.personId, role: 'student', userId: pupil.authUserId, doneBy: callerId });
      return { studentId: pupil.studentId, pupilName: fullName(pupil), username: pupil.admissionNumber, password };
    }

    case 'reset_parent': {
      const g = await store.getGuardian(String(payload.personId ?? ''));
      if (!g) throw new HttpError(404, 'NOT_FOUND', 'Parent not found.');
      let allowed = await isLeader(store, callerId, g.schoolId);
      if (!allowed) {
        const employeeId = await store.getCallerEmployeeId(callerId, g.schoolId);
        for (const classId of g.classIds) if (employeeId && await store.isClassTeacher(employeeId, classId)) { allowed = true; break; }
      }
      if (!allowed) throw new HttpError(403, 'FORBIDDEN', "Only a class teacher of this parent's child, or the school office, can reset it.");
      if (!g.authUserId) throw new HttpError(409, 'NO_SIGN_IN', 'This parent has no sign-in yet.');
      const login = parentLogin(g);
      const password = parentPassword();
      await store.setPassword(g.authUserId, password, { given_password: true });
      await store.logReset({ schoolId: g.schoolId, personId: g.personId, role: 'parent', userId: g.authUserId, doneBy: callerId });
      return { personId: g.personId, name: fullName(g), username: login?.username ?? '', password, phone: g.phone };
    }

    case 'reset_my_child': {
      const studentId = String(payload.studentId ?? '');
      if (!studentId || !await store.isGuardianOf(callerId, studentId)) {
        throw new HttpError(403, 'FORBIDDEN', 'You can only reset the password of your own child.');
      }
      const pupil = await store.getPupil(studentId);
      if (!pupil?.authUserId) throw new HttpError(409, 'NO_SIGN_IN', 'Your child has no sign-in yet. Ask the class teacher.');
      const password = pupilPassword();
      await store.setPassword(pupil.authUserId, password, {});
      await store.logReset({ schoolId: pupil.schoolId, personId: pupil.personId, role: 'student', userId: pupil.authUserId, doneBy: callerId });
      return { pupilName: fullName(pupil), username: pupil.admissionNumber, password };
    }

    default:
      throw new HttpError(400, 'UNKNOWN_ACTION', 'Unknown action.');
  }
}
