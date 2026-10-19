/**
 * School-scoped guardian identity — Phase 8A parent portal.
 *
 * Resolves the student rows for the signed-in guardian WITHIN one school:
 *   auth user -> people.auth_user_id -> student_guardians(guardian_person_id)
 *   -> student_enrolments(student_id + school_id + active)
 *
 * The school filter is mandatory. A guardian with children enrolled at two
 * schools must resolve per-school; returning cross-school ids can satisfy the
 * wrong school's RLS check. DB enforcement lives in
 * public.current_guardian_student_ids_for_school(UUID); this helper is the
 * client-side counterpart for callers that must pass explicit student_ids
 * (parent portal views), and calls it directly. Mirrors resolveMyEmployeeId in ./identity.ts:
 * fail-closed [] when there is no link, throw on DB/network error.
 */
import { supabase } from '../../lib/supabase';

export async function resolveMyChildIds(schoolId: string): Promise<string[]> {
  if (!schoolId) throw new Error('resolveMyChildIds requires a schoolId.');

  // One call to the database's own lookup (guardian link + active enrolment at this school),
  // which works out the signed-in person itself and returns nothing when no one is signed in.
  // Reading student_guardians directly ran its row checks per row and took about 4.5 s for a
  // parent; this returns the same ids in a fraction of a second.
  const { data, error } = await supabase.rpc('current_guardian_student_ids_for_school', {
    p_school_id: schoolId,
  });
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return [...new Set((data as unknown[]).filter((id): id is string => typeof id === 'string' && id.length > 0))];
}
