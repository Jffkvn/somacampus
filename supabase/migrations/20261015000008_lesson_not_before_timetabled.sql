-- A lesson cannot be recorded for a day before it was put on the timetable
-- (late recording would otherwise allow back-filling days that had no such lesson).
CREATE OR REPLACE FUNCTION public.guard_lesson_timetable_in_use()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_added DATE;
BEGIN
  IF NEW.timetable_entry_id IS NOT NULL THEN
    SELECT (te.created_at AT TIME ZONE COALESCE(NULLIF(s.timezone, ''), 'Africa/Kampala'))::date INTO v_added
    FROM public.timetable_entries te JOIN public.timetables t ON t.id = te.timetable_id JOIN public.schools s ON s.id = t.school_id
    WHERE te.id = NEW.timetable_entry_id AND COALESCE(t.is_active, true) AND t.status = 'published';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'This lesson is not on the timetable in use.' USING ERRCODE = '22023';
    END IF;
    IF NEW.lesson_date IS NOT NULL AND v_added IS NOT NULL AND NEW.lesson_date < v_added THEN
      RAISE EXCEPTION 'This lesson was not on the timetable on that day.' USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_lesson_timetable_in_use() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
