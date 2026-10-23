import { supabase } from '../../lib/supabase';

export interface MyPupil {
  studentId: string;
  /** The school of the pupil's current enrolment (null if none is active). */
  schoolId: string | null;
  firstName: string;
}

type Row = {
  id: string;
  person: { first_name: string | null } | Array<{ first_name: string | null }>;
  enrolments: Array<{ school_id: string; status: string }> | null;
};

/** The signed-in pupil's own record (RLS limits the read to their own row). */
export const pupilService = {
  async findMyPupil(authUserId: string): Promise<MyPupil> {
    const { data, error } = await supabase
      .from('students')
      .select('id, person:people!inner(first_name, auth_user_id), enrolments:student_enrolments(school_id, status)')
      .eq('person.auth_user_id', authUserId)
      .maybeSingle();
    if (error || !data) throw new Error('Your pupil record was not found. Ask your class teacher.');
    const row = data as unknown as Row;
    const person = Array.isArray(row.person) ? row.person[0] : row.person;
    const active = (row.enrolments ?? []).find((e) => e.status === 'active');
    return { studentId: row.id, schoolId: active?.school_id ?? null, firstName: person?.first_name ?? '' };
  },
};
