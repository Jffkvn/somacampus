import { supabase } from '../../lib/supabase';

export interface ClassParentStatus { personId: string; name: string; relationship: string | null; hasSignIn: boolean; username: string | null; phone: string | null }
export interface ClassPupilStatus { studentId: string; name: string; admissionNumber: string; hasSignIn: boolean; username: string | null; parents: ClassParentStatus[] }
export interface ClassSignInStatus { className: string; year: number | null; pupilsCanSignIn: boolean; pupils: ClassPupilStatus[] }

export interface ParentSlip { personId: string; name: string; username: string; password: string; phone: string | null }
/** One slip per family: the pupil's sign-in and any parent sign-ins made at the same time. */
export interface FamilySlip { studentId: string; pupilName: string; className: string; pupil: { username: string; password: string } | null; parents: ParentSlip[] }

/** Calls the family-accounts server function; refusals carry a plain message for the teacher. */
async function call<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('family-accounts', { body: { action, payload } });
  if (error) {
    let message = '';
    try { message = (await (error as any).context?.json?.())?.message ?? ''; } catch { /* no readable body */ }
    throw new Error(message || 'The server could not be reached. Check the internet connection and try again.');
  }
  if ((data as any)?.error) throw new Error((data as any).message || (data as any).error);
  return data as T;
}

export const familyAccountService = {
  classStatus: (classId: string) => call<ClassSignInStatus>('class_status', { classId }),
  createClassSignIns: (classId: string, parents = true) =>
    call<{ className: string; pupilsCanSignIn: boolean; slips: FamilySlip[]; skipped: Array<{ name: string; reason: string }> }>('create_class_sign_ins', { classId, parents }),
  resetPupil: (studentId: string) => call<{ studentId: string; pupilName: string; username: string; password: string }>('reset_pupil', { studentId }),
  resetParent: (personId: string) => call<ParentSlip>('reset_parent', { personId }),
  /** A parent resetting their own child's password (no need to reach the school). */
  resetMyChild: (studentId: string) => call<{ pupilName: string; username: string; password: string }>('reset_my_child', { studentId }),
};
