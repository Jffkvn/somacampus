import { describe, expect, it, vi } from 'vitest';

const { findMyPupil, listLearnerQuizzes } = vi.hoisted(() => ({
  findMyPupil: vi.fn(async () => ({ studentId: 'st1', schoolId: 's1', firstName: 'Amari' })),
  listLearnerQuizzes: vi.fn(async () => []),
}));
vi.mock('@/modules/learning/pupilService', () => ({ pupilService: { findMyPupil } }));
vi.mock('@/modules/learning/quizService', () => ({ quizService: { listLearnerQuizzes } }));
vi.mock('@/modules/parent/parentService', () => ({ parentService: {} }));
vi.mock('@/modules/communication/announcementService', () => ({ announcementService: {} }));

import { ROLE_KNOWN_EVENT, SIGNED_IN_EVENT } from '@/lib/authEvents';
import '../src/family';

const fire = (email: string) =>
  window.dispatchEvent(new CustomEvent(SIGNED_IN_EVENT, { detail: { userId: `u-${email}`, email } }));

describe('a pupil’s home starts loading as soon as sign-in is accepted', () => {
  it('loads the pupil and their quizzes for a pupil sign-in', async () => {
    fire('adm-1043@pupils.somacampus.invalid');
    await vi.waitFor(() => expect(listLearnerQuizzes).toHaveBeenCalledWith('s1', 'st1'));
    expect(findMyPupil).toHaveBeenCalledTimes(1);
  });

  it('does nothing for parents and staff', async () => {
    findMyPupil.mockClear();
    fire('256772123456@parents.somacampus.invalid');
    fire('teacher@school.ac.ug');
    await new Promise((r) => setTimeout(r, 10));
    expect(findMyPupil).not.toHaveBeenCalled();
  });

  it('also starts early for a pupil with an older email sign-in, once this phone has seen them as a pupil', async () => {
    findMyPupil.mockClear();
    window.dispatchEvent(new CustomEvent(ROLE_KNOWN_EVENT, { detail: { userId: 'u-old', role: 'student' } }));
    window.dispatchEvent(new CustomEvent(SIGNED_IN_EVENT, { detail: { userId: 'u-old', email: 'student@somacampus.ug' } }));
    await vi.waitFor(() => expect(findMyPupil).toHaveBeenCalledTimes(1));
  });
});
