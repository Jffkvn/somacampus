-- Term plans: a teacher drafts the plan for a class and subject; the principal
-- or admin approves it or returns it with a note. Approval is enforced here,
-- not by hiding a button: a teacher cannot change a plan's status.

ALTER TABLE public.schemes_of_work
  ADD COLUMN IF NOT EXISTS reviewed_by_person_id UUID REFERENCES public.people(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_note TEXT;
ALTER TABLE public.schemes_of_work ALTER COLUMN status SET DEFAULT 'draft';

CREATE OR REPLACE FUNCTION public.enforce_scheme_of_work_review()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_owns BOOLEAN;
BEGIN
  -- Migrations and maintenance run without a signed-in user.
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.school_id IS DISTINCT FROM OLD.school_id THEN
    RAISE EXCEPTION 'A term plan cannot move to another school' USING ERRCODE = '42501';
  END IF;
  IF public.is_school_academic_manager(NEW.school_id) THEN RETURN NEW; END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.employees e
    JOIN public.people p ON p.id = e.person_id
    WHERE e.id = NEW.created_by_employee_id AND e.school_id = NEW.school_id
      AND p.auth_user_id = auth.uid()
  ) INTO v_owns;
  IF NOT v_owns THEN
    RAISE EXCEPTION 'A teacher can only write their own term plan' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'A new term plan starts as a draft' USING ERRCODE = '42501';
    END IF;
    NEW.reviewed_by_person_id := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_note := NULL;
    RETURN NEW;
  END IF;

  IF OLD.status <> 'draft' OR NEW.status <> 'draft' THEN
    RAISE EXCEPTION 'Only school leadership can approve a term plan or change an approved one'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.created_by_employee_id IS DISTINCT FROM OLD.created_by_employee_id
     OR NEW.reviewed_by_person_id IS DISTINCT FROM OLD.reviewed_by_person_id
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.review_note IS DISTINCT FROM OLD.review_note THEN
    RAISE EXCEPTION 'A teacher cannot change who wrote or reviewed a term plan' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_scheme_of_work_review() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_scheme_of_work_review ON public.schemes_of_work;
CREATE TRIGGER trg_scheme_of_work_review
  BEFORE INSERT OR UPDATE ON public.schemes_of_work
  FOR EACH ROW EXECUTE FUNCTION public.enforce_scheme_of_work_review();

-- Approve makes the plan active, which is what lesson planning already reads.
-- Return keeps it a draft and records what the teacher should change.
CREATE OR REPLACE FUNCTION public.decide_scheme_of_work(
  p_scheme_id UUID, p_decision TEXT, p_note TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_scheme public.schemes_of_work%ROWTYPE;
  v_person UUID;
BEGIN
  SELECT * INTO v_scheme FROM public.schemes_of_work WHERE id = p_scheme_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_school_academic_manager(v_scheme.school_id) THEN
    RAISE EXCEPTION 'Only school leadership can decide a term plan' USING ERRCODE = '42501';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approve', 'return') THEN
    RAISE EXCEPTION 'The decision must be approve or return' USING ERRCODE = '22023';
  END IF;
  IF v_scheme.status <> 'draft' THEN
    RAISE EXCEPTION 'This term plan is not awaiting approval' USING ERRCODE = '22023';
  END IF;
  IF p_decision = 'return' AND COALESCE(btrim(p_note), '') = '' THEN
    RAISE EXCEPTION 'A note is required when returning a term plan' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Your staff identity could not be verified' USING ERRCODE = '42501';
  END IF;

  UPDATE public.schemes_of_work SET
    status = CASE WHEN p_decision = 'approve' THEN 'active' ELSE 'draft' END,
    reviewed_by_person_id = v_person,
    reviewed_at = now(),
    review_note = CASE WHEN p_decision = 'return' THEN btrim(p_note) ELSE NULL END,
    updated_at = now()
  WHERE id = p_scheme_id;
  RETURN p_scheme_id;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_scheme_of_work(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_scheme_of_work(UUID, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
