-- Term progress.
-- 1. A unit of a term plan can be marked "done" (its goals count as taught, a
--    safety net for goals not ticked in lessons) or "moved" to a later term with
--    a reason. The plan's author (at any stage, since teaching happens after
--    approval) or the school's principal or admin records this. Changing it
--    archives the previous record; nothing is deleted.
-- 2. record_lesson also refuses lessons from a timetable that is not in use.

CREATE TABLE IF NOT EXISTS public.term_plan_unit_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.medium_term_plans(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('done', 'moved')),
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  recorded_by UUID NOT NULL DEFAULT auth.uid(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS term_plan_unit_progress_one_active ON public.term_plan_unit_progress(unit_id) WHERE is_active;

ALTER TABLE public.term_plan_unit_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.term_plan_unit_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.term_plan_unit_progress TO authenticated;
DROP POLICY IF EXISTS term_plan_unit_progress_read ON public.term_plan_unit_progress;
CREATE POLICY term_plan_unit_progress_read ON public.term_plan_unit_progress
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.medium_term_plans m JOIN public.schemes_of_work s ON s.id = m.scheme_id
    WHERE m.id = term_plan_unit_progress.unit_id AND public.can_read_scheme_of_work_file(s.school_id::text, s.id::text)));

-- p_status: 'done', 'moved' (needs a reason) or 'open' (clears the mark).
CREATE OR REPLACE FUNCTION public.set_term_plan_unit_progress(p_unit_id UUID, p_status TEXT, p_note TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_author UUID;
BEGIN
  SELECT s.school_id, s.created_by_employee_id INTO v_school, v_author
  FROM public.medium_term_plans m JOIN public.schemes_of_work s ON s.id = m.scheme_id
  WHERE m.id = p_unit_id AND s.status <> 'archived';
  IF v_school IS NULL THEN
    RAISE EXCEPTION 'This unit is not on a current term plan.' USING ERRCODE = '22023';
  END IF;
  IF NOT public.is_school_academic_manager(v_school) AND NOT EXISTS (
    SELECT 1 FROM public.employees e JOIN public.people p ON p.id = e.person_id
    JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = v_school AND ur.role_id = 'teacher'
    WHERE e.id = v_author AND e.school_id = v_school AND p.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Only the teacher who wrote this plan, or school leadership, can record its progress.' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('done', 'moved', 'open') THEN
    RAISE EXCEPTION 'Choose done, moved or open.' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'moved' AND length(btrim(COALESCE(p_note, ''))) = 0 THEN
    RAISE EXCEPTION 'Say why the unit was moved.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.term_plan_unit_progress SET is_active = false, archived_at = now() WHERE unit_id = p_unit_id AND is_active;
  IF p_status <> 'open' THEN
    INSERT INTO public.term_plan_unit_progress(unit_id, status, note) VALUES (p_unit_id, p_status, NULLIF(btrim(COALESCE(p_note, '')), ''));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_term_plan_unit_progress(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_term_plan_unit_progress(UUID, TEXT, TEXT) TO authenticated;

-- Only lessons of a timetable in use can be recorded.
CREATE OR REPLACE FUNCTION public.guard_lesson_timetable_in_use()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.timetable_entry_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.timetable_entries te JOIN public.timetables t ON t.id = te.timetable_id
    WHERE te.id = NEW.timetable_entry_id AND COALESCE(t.is_active, true) AND t.status = 'published'
  ) THEN
    RAISE EXCEPTION 'This lesson is not on the timetable in use.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_lesson_timetable_in_use() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_lesson_timetable_in_use ON public.lessons;
CREATE TRIGGER trg_lesson_timetable_in_use BEFORE INSERT ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.guard_lesson_timetable_in_use();

NOTIFY pgrst, 'reload schema';
