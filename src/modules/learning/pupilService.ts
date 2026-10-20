import { supabase } from '../../lib/supabase';

export interface MyPupil {
  studentId: string;
  firstName: string;
}

/** The signed-in pupil's own record (RLS limits the read to their own row). */
export const pupilService = {
  async findMyPupil(authUserId: string): Promise<MyPupil> {
    const { data, error } = await supabase
      .from('students')
      .select('id, person:people!inner(first_name, auth_user_id)')
      .eq('person.auth_user_id', authUserId)
      .maybeSingle();
    if (error || !data) throw new Error('Your pupil record was not found. Ask your class teacher.');
    const row = data as { id: string; person: { first_name: string | null } | Array<{ first_name: string | null }> };
    const person = Array.isArray(row.person) ? row.person[0] : row.person;
    return { studentId: row.id, firstName: person?.first_name ?? '' };
  },
};
