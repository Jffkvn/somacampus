import { supabase } from '../../lib/supabase';

export interface StaffIdentity {
  id: string;
  schoolId: string;
  firstName: string;
  lastName: string;
  teachingLevel: 'kindergarten' | 'primary' | null;
}

// Own-identity display data only. RLS still decides every database read/write.
// One user-bound, short-lived promise shares both pending and completed reads.
let current: { userId: string; at: number; promise: Promise<StaffIdentity[]> } | null = null;
export function clearStaffIdentity(): void { current = null; }

export async function loadMyStaffRecords(userId: string): Promise<StaffIdentity[]> {
  if (!userId) return Promise.reject(new Error('Sign in to load your staff record.'));
  if (current?.userId === userId && Date.now() - current.at < 60_000) return current.promise;
  const promise = Promise.resolve(supabase.from('employees')
    .select('id, school_id, teaching_level, person:people!inner(first_name, last_name, auth_user_id)')
    .eq('person.auth_user_id', userId)).then(({ data, error }) => {
    if (error) throw new Error(`Staff identity could not be loaded: ${error.message}`);
    return (data ?? []).map((row: any): StaffIdentity => {
      const person = Array.isArray(row.person) ? row.person[0] : row.person;
      return { id: row.id, schoolId: row.school_id, firstName: person?.first_name ?? '', lastName: person?.last_name ?? '',
        teachingLevel: row.teaching_level === 'kindergarten' || row.teaching_level === 'primary' ? row.teaching_level : null };
    });
  });
  current = { userId, at: Date.now(), promise };
  promise.catch(() => { if (current?.promise === promise) current = null; });
  return promise;
}

export async function resolveMyStaffIdentity(schoolId: string, authUserId?: string): Promise<StaffIdentity | null> {
  if (!schoolId) throw new Error('Staff identity requires a schoolId.');
  let userId = authUserId;
  if (!userId) {
    // Read the existing session locally. The authenticated database checks the
    // JWT; a repeated auth/user round trip is not an authorization boundary.
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    userId = data.session?.user.id;
  }
  if (!userId) return null;
  const matches = (await loadMyStaffRecords(userId)).filter((row) => row.schoolId === schoolId);
  if (matches.length > 1) throw new Error('A unique staff assignment could not be found for this school.');
  return matches[0] ?? null;
}
