import { describe, it, expect, vi } from 'vitest';
import {
  handleFamilyAction, pupilPassword, parentPassword, pupilLoginEmail, parentLogin, normalisePhone, classYear,
  type FamilyStore, type Pupil,
} from '../../supabase/functions/family-accounts/logic';
import { toSignInEmail } from '../lib/signInUsername';
import { notificationLine, type NotificationItem } from '../modules/notifications/notificationService';
import { familySlipsHtml, whatsAppLink } from '../modules/students/familySlips';
import { splitPupilQuizzes } from '../modules/learning/PupilHomePage';

vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn(), auth: {} } }));

const SCHOOL = 'school';
const amari: Pupil = {
  studentId: 'st-amari', personId: 'p-amari', firstName: 'Amari', lastName: 'Kyo', admissionNumber: 'GCC-2024-009', authUserId: null,
  guardians: [{ personId: 'p-florence', firstName: 'Florence', lastName: 'Kyo', phone: '0754 435 679', email: null, authUserId: null, relationship: 'mother' }],
};
const brian: Pupil = { studentId: 'st-brian', personId: 'p-brian', firstName: 'Brian', lastName: 'Kig', admissionNumber: 'GCC-2024-003', authUserId: null, guardians: [] };

function makeStore(opts: { year?: string; classTeacher?: boolean; pupils?: Pupil[]; guardianOf?: string[] } = {}) {
  const pupils = opts.pupils ?? [amari, brian];
  const store = {
    getCallerRoles: vi.fn(async (id: string) => (id === 'office' ? [{ school_id: SCHOOL, role_id: 'admin' }] : id === 'parent' ? [{ school_id: SCHOOL, role_id: 'parent' }] : [{ school_id: SCHOOL, role_id: 'teacher' }])),
    getCallerEmployeeId: vi.fn(async (id: string) => (id === 'teacher' ? 'emp-teacher' : null)),
    isClassTeacher: vi.fn(async () => opts.classTeacher ?? true),
    getClass: vi.fn(async (id: string) => (id === 'class' ? { id, schoolId: SCHOOL, name: 'Stage 5', stageLevel: opts.year ?? 'Stage 5' } : null)),
    listClassPupils: vi.fn(async () => pupils.map((p) => ({ ...p, guardians: p.guardians.map((g) => ({ ...g })) }))),
    getPupil: vi.fn(async (id: string) => {
      const p = pupils.find((x) => x.studentId === id);
      return p ? { ...p, authUserId: 'u-' + p.studentId, classId: 'class', schoolId: SCHOOL } : null;
    }),
    getGuardian: vi.fn(async () => ({ ...amari.guardians[0], authUserId: 'u-florence', schoolId: SCHOOL, classIds: ['class'] })),
    isGuardianOf: vi.fn(async (_u: string, studentId: string) => (opts.guardianOf ?? ['st-amari']).includes(studentId)),
    getLoginEmails: vi.fn(async () => ({})),
    createAccount: vi.fn(async (input: { email: string }) => `u-${input.email}`),
    setPassword: vi.fn(async () => {}),
    undoCreatedAccount: vi.fn(async () => {}),
    attach: vi.fn(async () => {}),
    logReset: vi.fn(async () => {}),
  } satisfies FamilyStore;
  return store;
}

const refusal = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as { status: number; message: string }; } throw new Error('expected a refusal'); };

describe('pupil and parent sign-ins (server rules)', () => {
  it('the class teacher creates sign-ins for Year 3+ pupils and their parents, with slips', async () => {
    const store = makeStore();
    const r: any = await handleFamilyAction(store, 'teacher', 'create_class_sign_ins', { classId: 'class' });
    expect(r.slips).toHaveLength(2);
    const a = r.slips.find((s: any) => s.studentId === 'st-amari');
    expect(a.pupil.username).toBe('GCC-2024-009');
    expect(a.pupil.password).toMatch(/^[a-z]+-\d{3}$/);
    expect(a.parents[0]).toMatchObject({ name: 'Florence Kyo', username: '0754 435 679' });
    expect(a.parents[0].password).toMatch(/^[a-z]+-[a-z]+-\d{2}$/);
    expect(store.createAccount).toHaveBeenCalledWith(expect.objectContaining({ email: 'gcc-2024-009@pupils.somacampus.invalid', appMetadata: {} }));
    expect(store.createAccount).toHaveBeenCalledWith(expect.objectContaining({ email: '256754435679@parents.somacampus.invalid', appMetadata: { given_password: true } }));
    expect(store.attach).toHaveBeenCalledWith(expect.objectContaining({ personId: 'p-florence', role: 'parent', email: null }));
  });

  it('below Year 3 only parents get sign-ins', async () => {
    const store = makeStore({ year: 'Year 2' });
    const r: any = await handleFamilyAction(store, 'teacher', 'create_class_sign_ins', { classId: 'class' });
    expect(r.pupilsCanSignIn).toBe(false);
    expect(r.slips.every((s: any) => s.pupil === null)).toBe(true);
    expect(r.slips[0].parents).toHaveLength(1);
  });

  it('refuses a teacher who is not the class teacher; the office may do any class', async () => {
    expect((await refusal(handleFamilyAction(makeStore({ classTeacher: false }), 'teacher', 'class_status', { classId: 'class' }))).status).toBe(403);
    await expect(handleFamilyAction(makeStore({ classTeacher: false }), 'office', 'class_status', { classId: 'class' })).resolves.toMatchObject({ className: 'Stage 5' });
  });

  it('a parent without a phone or email is listed as not done, and a failed link removes the new login', async () => {
    const noContact: Pupil = { ...brian, guardians: [{ personId: 'p-x', firstName: 'No', lastName: 'Contact', phone: null, email: null, authUserId: null, relationship: null }] };
    const store = makeStore({ pupils: [noContact] });
    store.attach.mockRejectedValueOnce(new Error('This person already has a sign-in.'));
    const r: any = await handleFamilyAction(store, 'teacher', 'create_class_sign_ins', { classId: 'class' });
    expect(r.skipped.map((s: any) => s.reason)).toEqual(['This person already has a sign-in.', 'No phone number or email on their record.']);
    expect(store.undoCreatedAccount).toHaveBeenCalledTimes(1);
  });

  it('a parent resets only their own child\'s password', async () => {
    const store = makeStore();
    const r: any = await handleFamilyAction(store, 'parent', 'reset_my_child', { studentId: 'st-amari' });
    expect(r).toMatchObject({ username: 'GCC-2024-009' });
    expect(store.setPassword).toHaveBeenCalledWith('u-st-amari', r.password, {});
    expect((await refusal(handleFamilyAction(store, 'parent', 'reset_my_child', { studentId: 'st-brian' }))).status).toBe(403);
  });

  it('usernames and passwords are readable and normalised', () => {
    for (let i = 0; i < 50; i++) { expect(pupilPassword()).toMatch(/^[a-z]+-\d{3}$/); expect(parentPassword()).toMatch(/^[a-z]+-[a-z]+-\d{2}$/); }
    expect(pupilLoginEmail(' GCC/2024 009 ')).toBe('gcc-2024-009@pupils.somacampus.invalid');
    expect(normalisePhone('+256 754 435679')).toBe('256754435679');
    expect(normalisePhone('754435679')).toBe('256754435679');
    expect(normalisePhone('12345')).toBeNull();
    expect(parentLogin({ phone: null, email: 'Mum@Example.com' })).toEqual({ username: 'mum@example.com', email: 'mum@example.com' });
    expect(classYear({ stageLevel: 'Stage 5' })).toBe(5);
    expect(classYear({ name: 'KG 2' })).toBeNull();
  });

  it('the sign-in page maps what people type to the same logins the server made', () => {
    expect(toSignInEmail('0754 435 679')).toBe(parentLogin({ phone: '0754 435 679', email: null })!.email);
    expect(toSignInEmail('GCC-2024-009')).toBe(pupilLoginEmail('GCC-2024-009'));
  });
});

describe('what families see', () => {
  const n = (eventType: string, payload: Record<string, unknown>): NotificationItem => ({
    id: '1', eventId: 'e', eventType, title: { quiz_set: 'New quiz', quiz_due: 'Quiz due tomorrow', quiz_marked: 'Quiz marked' }[eventType] ?? eventType,
    payload, channel: 'in_app', status: 'sent', sentAt: null, readAt: null, createdAt: '2026-10-18', unread: true,
  });

  it('the bell names the child for parents and opens the quiz', () => {
    const p = { studentId: 'st-amari', childName: 'Amari', quizId: 'q1', quizTitle: 'Adding fractions', dueDate: '2026-10-23' };
    expect(notificationLine(n('quiz_set', p), 'parent')).toEqual({ title: 'Amari: new quiz', detail: '"Adding fractions", hand in by Fri 23 Oct', link: '/parent/quiz/st-amari/q1' });
    expect(notificationLine(n('quiz_set', p), 'student')).toEqual({ title: 'New quiz', detail: '"Adding fractions", hand in by Fri 23 Oct', link: '/student/quiz/q1' });
    expect(notificationLine(n('quiz_marked', { ...p, score: 4, maxScore: 5 }), 'parent').detail).toBe('"Adding fractions": 4 out of 5');
    expect(notificationLine(n('announcement_published', {}), 'parent')).toEqual({ title: 'announcement_published', detail: null, link: null });
  });

  it('slips and WhatsApp messages carry the logins, safely', () => {
    const slip = { studentId: 's', pupilName: '<b>Amari</b>', className: 'Stage 5', pupil: { username: 'GCC-1', password: 'lion-472' }, parents: [{ personId: 'g', name: 'Florence', username: '0754435679', password: 'mango-river-47', phone: '0754435679' }] };
    const html = familySlipsHtml([slip], 'Grace', 'https://app.example');
    expect(html).toContain('&lt;b&gt;Amari&lt;/b&gt;');
    expect(html).toContain('lion-472');
    expect(html).toContain('mango-river-47');
    expect(whatsAppLink('0754435679', 'hi')).toBe('https://wa.me/256754435679?text=hi');
    expect(whatsAppLink('123', 'hi')).toBeNull();
  });

  it('the pupil home puts what is due first, soonest first', () => {
    const item = (id: string, dueDate: string | null, state?: string) => ({ quiz: { id, dueDate, status: 'published' }, attempt: state ? { state } : null }) as any;
    const { toDo, done } = splitPupilQuizzes([item('later', '2026-10-30'), item('done', '2026-10-01', 'scored'), item('soon', '2026-10-20'), item('none', null), item('draft', '2026-10-25', 'draft')]);
    expect(toDo.map((i) => i.quiz.id)).toEqual(['soon', 'draft', 'later', 'none']);
    expect(done.map((i) => i.quiz.id)).toEqual(['done']);
  });
});

describe('fractions are written as children write them', () => {
  it('finds fractions but leaves dates and plain numbers alone', async () => {
    const { splitFractions } = await import('../components/ui/MathText');
    expect(splitFractions('What is 1/2 + 1/4?')).toEqual(['What is ', { top: '1', bottom: '2' }, ' + ', { top: '1', bottom: '4' }, '?']);
    expect(splitFractions('11/10 = 1 1/10')).toEqual([{ top: '11', bottom: '10' }, ' = 1 ', { top: '1', bottom: '10' }]);
    expect(splitFractions('Due 23/10/2026')).toEqual(['Due 23/10/2026']);
    expect(splitFractions('Score 4 out of 5')).toEqual(['Score 4 out of 5']);
  });
});
