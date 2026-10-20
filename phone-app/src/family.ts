/**
 * Data for the family screens, always through the shared services (same reads, same
 * access rules as the computer pages). Results are kept for one minute so moving between
 * tabs does not load everything again on mobile data.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { parentService } from '@/modules/parent/parentService';
import { quizService } from '@/modules/learning/quizService';
import { pupilService, type MyPupil } from '@/modules/learning/pupilService';
import { announcementService, type Announcement } from '@/modules/communication/announcementService';
import type { ParentChildOverview, ParentChildSummary } from '@/types/domain';
import { ROLE_KNOWN_EVENT, SIGNED_IN_EVENT } from '@/lib/authEvents';
import { PUPIL_EMAIL_DOMAIN } from '@/lib/signInUsername';

export type LearnerQuiz = Awaited<ReturnType<typeof quizService.listLearnerQuizzes>>[number];

const KEEP_MS = 60_000;
const cache = new Map<string, { at: number; promise: Promise<unknown> }>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.promise as Promise<T>;
  const promise = load();
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

/** Forget everything loaded, for example when someone signs out on a shared phone. */
export function clearFamilyData(): void {
  cache.clear();
  selected = null;
  try {
    window.sessionStorage.removeItem(SELECTED_KEY);
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith('somacampus.lastRole.'))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Private browsing: nothing stored.
  }
  emit();
}

export interface Loaded<T> {
  data: T | null;
  error: string | null;
}

/** Loads once per key (or uses what was loaded in the last minute). */
export function useLoad<T>(key: string | null, load: () => Promise<T>, failure: string): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, error: null });
  useEffect(() => {
    if (!key) return;
    let active = true;
    setState({ data: null, error: null });
    cached(key, load)
      .then((data) => active && setState({ data, error: null }))
      .catch(() => active && setState({ data: null, error: failure }));
    return () => {
      active = false;
    };
    // The key names the data; `load` is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export const useChildren = (schoolId: string | null) =>
  useLoad<ParentChildSummary[]>(schoolId && `children:${schoolId}`, () => parentService.getParentChildren(schoolId!), 'Your children could not be loaded. Check your signal and try again.');

export const useChildOverview = (schoolId: string | null, studentId: string | null) =>
  useLoad<ParentChildOverview | null>(
    schoolId && studentId && `overview:${schoolId}:${studentId}`,
    () => parentService.getChildOverview(schoolId!, studentId!),
    'This page could not be loaded. Check your signal and try again.',
  );

export const useLearnerQuizzes = (schoolId: string | null, studentId: string | null) =>
  useLoad<LearnerQuiz[]>(
    schoolId && studentId && `quizzes:${schoolId}:${studentId}`,
    () => loadQuizzes(schoolId!, studentId!),
    'Homework could not be loaded. Check your signal and try again.',
  );

export const useSchoolNews = (schoolId: string | null) =>
  useLoad<Announcement[]>(schoolId && `news:${schoolId}`, () => announcementService.getAnnouncements(schoolId!), 'School news could not be loaded.');

const loadMyPupil = (userId: string) => cached(`pupil:${userId}`, () => pupilService.findMyPupil(userId));
const loadQuizzes = (schoolId: string, studentId: string) =>
  cached(`quizzes:${schoolId}:${studentId}`, () => quizService.listLearnerQuizzes(schoolId, studentId));

export const useMyPupil = (userId: string | null) =>
  useLoad<MyPupil>(userId && `pupil:${userId}`, () => loadMyPupil(userId!), 'Your pupil record was not found. Ask your class teacher.');

/**
 * As soon as a pupil's sign-in is accepted, start loading their record and quizzes, while the
 * app is still checking their role, so their home page is ready sooner. Results land in the
 * same one-minute store the screens read from.
 */
const ROLE_KEY = (userId: string) => `somacampus.lastRole.${userId}`;
const rememberedRole = (userId: string): string | null => {
  try {
    return window.localStorage.getItem(ROLE_KEY(userId));
  } catch {
    return null;
  }
};

export function warmPupilHome(userId: string, email: string): void {
  // A pupil: an admission-number sign-in, or this phone remembers the person was a pupil.
  if (!email.endsWith(`@${PUPIL_EMAIL_DOMAIN}`) && rememberedRole(userId) !== 'student') return;
  loadMyPupil(userId)
    .then((me) => (me.schoolId ? loadQuizzes(me.schoolId, me.studentId) : undefined))
    .catch(() => undefined);
}

if (typeof window !== 'undefined') {
  window.addEventListener(ROLE_KNOWN_EVENT, (event) => {
    const detail = (event as CustomEvent<{ userId: string; role: string }>).detail;
    if (!detail?.userId) return;
    try {
      window.localStorage.setItem(ROLE_KEY(detail.userId), detail.role);
    } catch {
      // Private browsing: the early start simply waits for the role check.
    }
  });
  window.addEventListener(SIGNED_IN_EVENT, (event) => {
    const detail = (event as CustomEvent<{ userId: string; email: string }>).detail;
    if (detail?.userId) warmPupilHome(detail.userId, detail.email);
  });
}

/* ---- which child a parent is looking at, shared by all tabs ---- */
const SELECTED_KEY = 'somacampus.phone.child';
let selected: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
try {
  selected = window.sessionStorage.getItem(SELECTED_KEY);
} catch {
  selected = null;
}

export function selectChild(studentId: string): void {
  selected = studentId;
  try {
    window.sessionStorage.setItem(SELECTED_KEY, studentId);
  } catch {
    // Private browsing: the choice lasts until the app closes.
  }
  emit();
}

/** The chosen child, or the first child when none is chosen (or the chosen one is not this parent's). */
export function useSelectedChild(children: ParentChildSummary[] | null): ParentChildSummary | null {
  const id = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selected,
    () => null,
  );
  if (!children || children.length === 0) return null;
  return children.find((c) => c.studentId === id) ?? children[0];
}

/* ---- simple sorting shared by the screens ---- */

/** Quizzes still to do (soonest first) and finished ones (newest first): the same rule as the computer pages. */
export { splitPupilQuizzes as splitQuizzes } from '@/modules/learning/PupilHomePage';

/** Paper homework still waiting to be handed in. */
export const isDueAssignment = (status: string) => status === 'pending' || status === 'missing';
