-- Staff sign-in accounts, created by the school's admin or principal (owner decision 18 October 2026).
-- The `staff-accounts` edge function creates the login with a temporary password; the staff member
-- chooses their own password at first sign-in. No email is needed.
--
-- 1. staff_sign_in_events: who created, reset, turned off or turned on a staff login, and when.
--    Readable by the school's admin and principal. Written only by the server.
-- 2. attach_staff_sign_in: links a new login to the staff record and gives it its school role,
--    in one step. Callable only by the server (service role).
-- 3. A person's sign-in link (people.auth_user_id) can no longer be set or changed from the app
--    directly, so nobody can attach their own login to someone else's staff record.

CREATE TABLE IF NOT EXISTS public.staff_sign_in_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id),
  employee_id UUID NOT NULL REFERENCES public.employees(id),
  auth_user_id UUID,
  action TEXT NOT NULL CHECK (action IN ('created', 'password_reset', 'turned_off', 'turned_on', 'password_changed')),
  role_id TEXT,
  done_by UUID NOT NULL,
  done_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_sign_in_events_employee_idx ON public.staff_sign_in_events(employee_id, done_at DESC);

ALTER TABLE public.staff_sign_in_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_sign_in_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staff_sign_in_events TO authenticated;
GRANT SELECT, INSERT ON public.staff_sign_in_events TO service_role;

DROP POLICY IF EXISTS staff_sign_in_events_leadership_read ON public.staff_sign_in_events;
CREATE POLICY staff_sign_in_events_leadership_read ON public.staff_sign_in_events
  FOR SELECT TO authenticated
  USING (public.is_school_staff_role(school_id, 'admin', 'principal'));

CREATE OR REPLACE FUNCTION public.attach_staff_sign_in(
  p_employee_id UUID,
  p_auth_user_id UUID,
  p_role_id TEXT,
  p_email TEXT,
  p_done_by UUID
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_person UUID;
  v_school UUID;
  v_existing UUID;
BEGIN
  IF p_role_id IS NULL OR p_role_id NOT IN ('teacher', 'principal', 'admin', 'bursar') THEN
    RAISE EXCEPTION 'Choose a staff role: teacher, principal, admin or bursar.' USING ERRCODE = '22023';
  END IF;
  SELECT e.person_id, e.school_id, p.auth_user_id INTO v_person, v_school, v_existing
  FROM public.employees e JOIN public.people p ON p.id = e.person_id
  WHERE e.id = p_employee_id
  FOR UPDATE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found.' USING ERRCODE = '22023';
  END IF;
  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'This staff member already has a sign-in.' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM public.people WHERE auth_user_id = p_auth_user_id) THEN
    RAISE EXCEPTION 'This sign-in already belongs to someone else.' USING ERRCODE = '23505';
  END IF;

  UPDATE public.people SET auth_user_id = p_auth_user_id, email = COALESCE(NULLIF(email, ''), p_email)
  WHERE id = v_person;
  INSERT INTO public.user_roles(user_id, school_id, role_id) VALUES (p_auth_user_id, v_school, p_role_id)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.staff_sign_in_events(school_id, employee_id, auth_user_id, action, role_id, done_by)
  VALUES (v_school, p_employee_id, p_auth_user_id, 'created', p_role_id, p_done_by);
END;
$$;
REVOKE ALL ON FUNCTION public.attach_staff_sign_in(UUID, UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_staff_sign_in(UUID, UUID, TEXT, TEXT, UUID) TO service_role;

-- The sign-in link is set only by the server (service role or SECURITY DEFINER functions).
CREATE OR REPLACE FUNCTION public.guard_person_sign_in_link() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND (
    (TG_OP = 'INSERT' AND NEW.auth_user_id IS NOT NULL) OR
    (TG_OP = 'UPDATE' AND NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id)
  ) THEN
    RAISE EXCEPTION 'Sign-in accounts are linked by the school office, not edited directly.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_person_sign_in_link ON public.people;
CREATE TRIGGER guard_person_sign_in_link BEFORE INSERT OR UPDATE ON public.people
  FOR EACH ROW EXECUTE FUNCTION public.guard_person_sign_in_link();
