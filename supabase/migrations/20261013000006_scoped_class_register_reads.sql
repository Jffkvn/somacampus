-- Class registers are private school records. Families receive only their own
-- child's rows, never another pupil's marks, whole-class totals or staff audit.
BEGIN;

CREATE OR REPLACE FUNCTION public.can_read_class_register_session(
  p_school_id UUID, p_class_id UUID, p_stream_id UUID, p_date DATE
)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND p_date IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class_id AND c.school_id = p_school_id)
    AND (p_stream_id IS NULL OR EXISTS (
      SELECT 1 FROM public.streams s WHERE s.id = p_stream_id AND s.class_id = p_class_id
    ))
    AND (
      EXISTS (
        SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()
          AND ur.school_id = p_school_id AND ur.role_id IN ('admin', 'principal', 'bursar')
      )
      OR public.is_authorised_daily_attendance_recorder(p_school_id, p_class_id, p_stream_id, p_date)
    );
$$;
REVOKE ALL ON FUNCTION public.can_read_class_register_session(UUID, UUID, UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_class_register_session(UUID, UUID, UUID, DATE) TO authenticated;

-- SECURITY DEFINER looks up the stored row and session without RLS recursion.
-- Old attendance rows predating stream_id may have NULL on the pupil row:
-- derive that scope from its actual session instead of exposing other streams
-- or silently removing legitimate historical records.
CREATE OR REPLACE FUNCTION public.can_read_pupil_attendance_record(p_record_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.student_attendance_records r
    JOIN public.student_attendance_sessions s ON s.id = r.session_id
      AND s.school_id = r.school_id AND s.class_id = r.class_id AND s.date = r.date
      AND (r.stream_id IS NULL OR s.stream_id IS NULL OR r.stream_id = s.stream_id)
    JOIN public.students pupil ON pupil.id = r.student_id
    JOIN public.people learner ON learner.id = pupil.person_id
    JOIN public.classes c ON c.id = r.class_id AND c.school_id = r.school_id
    WHERE r.id = p_record_id
      AND EXISTS (
        SELECT 1 FROM public.student_enrolments se
        WHERE se.student_id = r.student_id AND se.school_id = r.school_id AND se.class_id = r.class_id
          AND (COALESCE(r.stream_id, s.stream_id) IS NULL OR se.stream_id = COALESCE(r.stream_id, s.stream_id))
          AND se.start_date <= r.date AND (se.end_date IS NULL OR se.end_date >= r.date)
      )
      AND (
        public.can_read_class_register_session(r.school_id, r.class_id, COALESCE(r.stream_id, s.stream_id), r.date)
        OR learner.auth_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.student_guardians sg
          JOIN public.people guardian ON guardian.id = sg.guardian_person_id AND guardian.auth_user_id = auth.uid()
          WHERE sg.student_id = r.student_id
        )
      )
  );
$$;
REVOKE ALL ON FUNCTION public.can_read_pupil_attendance_record(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_pupil_attendance_record(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_read_class_register_audit(
  p_record_id UUID, p_session_id UUID, p_student_id UUID
)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.student_attendance_records r
    JOIN public.student_attendance_sessions s ON s.id = r.session_id
    WHERE r.id = p_record_id AND r.session_id = p_session_id AND r.student_id = p_student_id
      AND public.can_read_pupil_attendance_record(r.id)
      -- Family/self permission never grants staff correction histories.
      AND public.can_read_class_register_session(r.school_id, r.class_id, COALESCE(r.stream_id, s.stream_id), r.date)
  );
$$;
REVOKE ALL ON FUNCTION public.can_read_class_register_audit(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_class_register_audit(UUID, UUID, UUID) TO authenticated;

ALTER TABLE public.student_attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_attendance_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_attendance_records_select ON public.student_attendance_records;
DROP POLICY IF EXISTS student_attendance_records_scoped_read ON public.student_attendance_records;
CREATE POLICY student_attendance_records_scoped_read ON public.student_attendance_records
  FOR SELECT TO authenticated USING (public.can_read_pupil_attendance_record(id));
DROP POLICY IF EXISTS student_attendance_records_read_boundary ON public.student_attendance_records;
CREATE POLICY student_attendance_records_read_boundary ON public.student_attendance_records
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_pupil_attendance_record(id));

DROP POLICY IF EXISTS student_attendance_sessions_auth_read ON public.student_attendance_sessions;
DROP POLICY IF EXISTS student_attendance_sessions_scoped_read ON public.student_attendance_sessions;
CREATE POLICY student_attendance_sessions_scoped_read ON public.student_attendance_sessions
  FOR SELECT TO authenticated USING (public.can_read_class_register_session(school_id, class_id, stream_id, date));
DROP POLICY IF EXISTS student_attendance_sessions_read_boundary ON public.student_attendance_sessions;
CREATE POLICY student_attendance_sessions_read_boundary ON public.student_attendance_sessions
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_class_register_session(school_id, class_id, stream_id, date));

DROP POLICY IF EXISTS student_attendance_audit_logs_read ON public.student_attendance_audit_logs;
DROP POLICY IF EXISTS student_attendance_audit_logs_scoped_read ON public.student_attendance_audit_logs;
CREATE POLICY student_attendance_audit_logs_scoped_read ON public.student_attendance_audit_logs
  FOR SELECT TO authenticated USING (public.can_read_class_register_audit(attendance_record_id, session_id, student_id));
DROP POLICY IF EXISTS student_attendance_audit_logs_read_boundary ON public.student_attendance_audit_logs;
CREATE POLICY student_attendance_audit_logs_read_boundary ON public.student_attendance_audit_logs
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_class_register_audit(attendance_record_id, session_id, student_id));

-- Authenticated SELECT remains available through RLS; anonymous access cannot
-- inherit an old PUBLIC/table grant. Trusted server workers retain their grant.
REVOKE SELECT ON public.student_attendance_records, public.student_attendance_sessions,
  public.student_attendance_audit_logs FROM PUBLIC, anon;
GRANT SELECT ON public.student_attendance_records, public.student_attendance_sessions,
  public.student_attendance_audit_logs TO authenticated, service_role;

COMMIT;
