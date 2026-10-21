/**
 * School-scoped employee identity — D7 hardening.
 *
 * Resolves the employee row for the signed-in user WITHIN one school:
 *   auth user -> people.auth_user_id -> employees(person_id + school_id)
 *
 * The school filter is mandatory. A person employed at two schools has two
 * employee rows; resolving without school context (LIMIT 1 across schools)
 * is ambiguous and can satisfy the wrong school's RLS check. DB enforcement
 * lives in public.current_employee_id_for_school(UUID); this helper is the
 * client-side counterpart for callers that must pass an explicit employee_id
 * (payroll self-service, leave, advances).
 */
import { resolveMyStaffIdentity } from './staffIdentity';

export async function resolveMyEmployeeId(schoolId: string): Promise<string | null> {
  if (!schoolId) throw new Error('resolveMyEmployeeId requires a schoolId.');
  return (await resolveMyStaffIdentity(schoolId))?.id ?? null;
}

/** School-owned display setting; never used as a server authorization grant. */
export async function resolveMyTeachingLevel(schoolId: string): Promise<'kindergarten' | 'primary' | null> {
  return (await resolveMyStaffIdentity(schoolId))?.teachingLevel ?? null;
}
