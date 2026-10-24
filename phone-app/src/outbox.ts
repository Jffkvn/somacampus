/**
 * Saving without signal (docs/plans/2026-10-23-phone-app-step4.md): the morning register and lesson
 * records are kept on the phone and sent when the signal returns. The server still decides: nothing
 * is called sent until it accepts, a refusal is kept with its reason, and a register someone else
 * already took is shown to the teacher instead of being overwritten.
 */
import { useSyncExternalStore } from 'react';
import { clearTeacherTodayCache, teacherService } from '@/modules/teacher/teacherService';
import { submitLesson } from '@/modules/teaching/lessonService';
import type { LessonSubmission } from '@/types/domain';

export type Mark = 'present' | 'absent' | 'late' | 'excused';

export interface RegisterPayload {
  schoolId: string;
  classId: string;
  streamId?: string;
  className: string;
  date: string;
  classTeacherId: string;
  recordedByTeacherId: string;
  records: Array<{ studentId: string; name: string; status: Mark }>;
  /** A correction of a register already taken: the reason, and each pupil's mark as the teacher saw it. */
  correction?: { reason: string; expected: Record<string, Mark> };
}

export interface LessonPayload {
  timetableEntryId: string;
  classId: string;
  label: string;
  lessonDate: string;
  /** As planned, partly, or not taught (the phone's three choices). */
  status: Extract<LessonSubmission['status'], 'completed' | 'partial' | 'not_completed'>;
  schoolId: string;
  whatWasTaught: string;
  visibleNote: string;
}

export type OutboxState = 'waiting' | 'sending' | 'refused' | 'conflict';

interface Base {
  id: string;
  userId: string;
  /** When the teacher tapped Save, on this phone's clock. */
  savedAt: string;
  state: OutboxState;
  message?: string;
}
export type OutboxItem =
  | (Base & { kind: 'register'; payload: RegisterPayload; saved?: { by: string; at: string | null; statuses: Record<string, Mark> } })
  | (Base & { kind: 'lesson'; payload: LessonPayload });

const KEY = 'somacampus.outbox.v1';
let items: OutboxItem[] = read();
const listeners = new Set<() => void>();

function read(): OutboxItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
    // A send cut off by closing the app is simply waiting again.
    return list.map((i) => (i.state === 'sending' ? { ...i, state: 'waiting' } : i));
  } catch {
    return [];
  }
}

/** Thrown when the phone could not keep an item: nothing is called saved, and the form stays open. */
export class OutboxStorageError extends Error {
  constructor() {
    super('This phone could not keep it (its storage is full or blocked). Your entries are still here: free some space, or save again when you have signal.');
  }
}

/** Store the list; true only when the phone's storage holds exactly this list afterwards. */
function persist(next: OutboxItem[]): boolean {
  try {
    const text = JSON.stringify(next);
    window.localStorage.setItem(KEY, text);
    return window.localStorage.getItem(KEY) === text;
  } catch {
    return false;
  }
}

/** Changes of state (sending, refused, sent): kept in memory even if storage fails. */
function write(next: OutboxItem[]): void {
  items = next;
  persist(next);
  listeners.forEach((l) => l());
}

/** A new item counts as kept only once storage confirms it; otherwise nothing changes. */
function keep(next: OutboxItem[]): void {
  if (!persist(next)) {
    persist(items);
    throw new OutboxStorageError();
  }
  items = next;
  listeners.forEach((l) => l());
}

/** Still on this phone (not sent, dropped or removed by signing out). */
const alive = (id: string) => items.some((i) => i.id === id);

function update(id: string, change: Partial<OutboxItem>): void {
  write(items.map((i) => (i.id === id ? ({ ...i, ...change } as OutboxItem) : i)));
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** This person's items only: on a shared phone nobody sees or sends someone else's. */
export function outboxFor(userId: string | null | undefined): OutboxItem[] {
  return userId ? items.filter((i) => i.userId === userId) : [];
}

export function useOutbox(userId: string | null | undefined): OutboxItem[] {
  const all = useSyncExternalStore(subscribeOutbox, () => items, () => items);
  return userId ? all.filter((i) => i.userId === userId) : [];
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Keep a register on the phone. A newer register for the same class and day replaces a waiting one. */
export function keepRegister(userId: string, payload: RegisterPayload): OutboxItem {
  const item: OutboxItem = { id: newId(), userId, savedAt: new Date().toISOString(), state: 'waiting', kind: 'register', payload };
  const same = (i: OutboxItem) => i.kind === 'register' && i.userId === userId && i.payload.classId === payload.classId
    && (i.payload.streamId ?? null) === (payload.streamId ?? null) && i.payload.date === payload.date;
  keep([...items.filter((i) => !same(i)), item]);
  return item;
}

/** Keep a lesson record on the phone. */
export function keepLesson(userId: string, payload: LessonPayload): OutboxItem {
  const item: OutboxItem = { id: newId(), userId, savedAt: new Date().toISOString(), state: 'waiting', kind: 'lesson', payload };
  const same = (i: OutboxItem) => i.kind === 'lesson' && i.userId === userId && i.payload.timetableEntryId === payload.timetableEntryId && i.payload.lessonDate === payload.lessonDate;
  keep([...items.filter((i) => !same(i)), item]);
  return item;
}

/** Drop an item: sent, refused and read, or the teacher kept the version already saved. */
export function dropItem(id: string): void {
  write(items.filter((i) => i.id !== id));
}

/** Bumped on sign-out: a send already under way stops before its next write. */
let epoch = 0;

/** On sign-out the teacher has already been warned: what is left is removed from this phone. */
export function clearOutboxFor(userId: string): void {
  epoch += 1;
  write(items.filter((i) => i.userId !== userId));
}

/** A failed fetch (no signal, dropped connection) rather than an answer from the server. */
export function isNetworkError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? '');
  return /failed to fetch|network|load failed|timed out|offline|ERR_INTERNET/i.test(text);
}

const sameMarks = (a: Record<string, Mark>, b: RegisterPayload['records']) =>
  b.length === Object.keys(a).length && b.every((r) => a[r.studentId] === r.status);

/** The server's refusal when the register changed after the teacher last saw it. */
const changedSince = (err: unknown) => err instanceof Error && /changed after you last saw it/i.test(err.message);

async function markConflict(item: Extract<OutboxItem, { kind: 'register' }>, message?: string): Promise<void> {
  const p = item.payload;
  const saved = await teacherService.getSavedRegister(p.schoolId, p.classId, p.streamId, p.date);
  if (!alive(item.id)) return;
  if (!saved) { update(item.id, { state: 'waiting', saved: undefined } as Partial<OutboxItem>); return; }
  const by = saved.recordedByTeacherId === p.recordedByTeacherId ? 'you' : saved.recordedByName ?? 'the school office';
  update(item.id, { state: 'conflict', saved: { by, at: saved.recordedAt, statuses: saved.statuses }, message } as Partial<OutboxItem>);
}

/** Send a correction of the marks the teacher saw; the database refuses it if they changed since. */
async function sendCorrection(item: Extract<OutboxItem, { kind: 'register' }>, reason: string, expected: Record<string, Mark>): Promise<void> {
  const p = item.payload;
  if (!alive(item.id)) return;
  try {
    await teacherService.recordDailyAttendance({
      schoolId: p.schoolId, classId: p.classId, streamId: p.streamId, date: p.date,
      classTeacherId: p.classTeacherId, recordedByTeacherId: p.recordedByTeacherId,
      records: p.records.map((r) => ({ studentId: r.studentId, status: r.status, correctionReason: expected[r.studentId] !== r.status ? reason : undefined })),
      expectedMarks: expected,
    });
  } catch (err) {
    if (!changedSince(err)) throw err;
    // Someone changed the register after the teacher saw it: show the new version and let them choose again.
    await markConflict(item, 'The register changed again after you saw it. Look at the saved version before sending yours.');
    return;
  }
  dropItem(item.id);
}

async function sendRegister(item: Extract<OutboxItem, { kind: 'register' }>, choice?: { reason: string }): Promise<void> {
  const p = item.payload;
  // "Send mine" in Me: correct the version the teacher was shown there.
  if (choice) return sendCorrection(item, choice.reason, item.saved?.statuses ?? {});
  const saved = await teacherService.getSavedRegister(p.schoolId, p.classId, p.streamId, p.date);
  if (!alive(item.id)) return;
  if (saved && sameMarks(saved.statuses, p.records)) {
    dropItem(item.id);
    return;
  }
  if (saved && p.correction) return sendCorrection(item, p.correction.reason, p.correction.expected);
  if (saved) {
    await markConflict(item);
    return;
  }
  // Nothing saved yet: a first register.
  await teacherService.recordDailyAttendance({
    schoolId: p.schoolId, classId: p.classId, streamId: p.streamId, date: p.date,
    classTeacherId: p.classTeacherId, recordedByTeacherId: p.recordedByTeacherId,
    records: p.records.map((r) => ({ studentId: r.studentId, status: r.status })),
  });
  dropItem(item.id);
}

async function sendLesson(item: Extract<OutboxItem, { kind: 'lesson' }>): Promise<void> {
  const p = item.payload;
  if (!alive(item.id)) return;
  // The server takes the class, subject, teacher and times from the timetable entry.
  await submitLesson(
    { lessonId: '', timetableEntryId: p.timetableEntryId, status: p.status, whatWasTaught: p.whatWasTaught, visibleLessonNote: p.visibleNote,
      lessonDate: p.lessonDate, submittedAt: item.savedAt, submittedBy: item.userId },
    { schoolId: p.schoolId, classId: p.classId, subjectId: '', teacherId: '' },
  );
  clearTeacherTodayCache();
  dropItem(item.id);
}

async function sendOne(item: OutboxItem, choice?: { reason: string }): Promise<void> {
  update(item.id, { state: 'sending', message: undefined });
  try {
    if (item.kind === 'register') await sendRegister(item, choice);
    else await sendLesson(item);
  } catch (err) {
    console.warn('Outbox: not sent yet', err);
    if (!alive(item.id)) return;
    if (isNetworkError(err) || !navigator.onLine) {
      update(item.id, { state: 'waiting' });
      throw err;
    }
    // The server said no: keep it, with the reason, until the teacher has read it.
    update(item.id, { state: 'refused', message: err instanceof Error ? err.message : 'Not accepted.' });
  }
}

let running: Promise<void> | null = null;

/** Send this person's waiting items, oldest first. Stops at the first lost connection. */
export function sendWaiting(userId: string | null | undefined): Promise<void> {
  if (!userId || running || (typeof navigator !== 'undefined' && !navigator.onLine)) return running ?? Promise.resolve();
  const started = epoch;
  const run = (async () => {
    for (const listed of outboxFor(userId).filter((i) => i.state === 'waiting')) {
      // Signed out meanwhile, or the item was sent or removed: stop / skip.
      if (epoch !== started) return;
      const item = items.find((i) => i.id === listed.id);
      if (!item || item.state !== 'waiting') continue;
      try {
        await sendOne(item);
      } catch {
        return;
      }
    }
  })();
  // Cleared after it is stored: a run with nothing to send finishes before this line.
  running = run;
  void run.finally(() => { if (running === run) running = null; });
  return run;
}

/** The teacher chose to send their register as a correction of the one already saved. */
export async function sendAsCorrection(id: string, reason: string): Promise<void> {
  const item = items.find((i) => i.id === id);
  if (!item || item.kind !== 'register') return;
  if (!reason.trim()) throw new Error('Add a reason for the changes.');
  await sendOne(item, { reason: reason.trim() }).catch(() => undefined);
}

/** Words for a waiting item, as the teacher sees it. */
export function itemTitle(item: OutboxItem): string {
  return item.kind === 'register' ? `Morning register, ${item.payload.className}` : item.payload.label;
}

/** For tests only. */
export function resetOutboxForTests(): void {
  items = [];
  running = null;
  try { window.localStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
