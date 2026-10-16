-- Cleaning up the resource library without losing history.
-- A teacher asks for a resource to be removed and says why; the principal or
-- admin decides. "Removed" means archived: it leaves the library, the row and
-- the reason stay. Nothing here deletes a row.

ALTER TABLE public.school_resources
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.school_resource_removal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  resource_id UUID NOT NULL REFERENCES public.school_resources(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (btrim(reason) <> ''),
  requested_by_person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE RESTRICT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'removed', 'kept')),
  decided_by_person_id UUID REFERENCES public.people(id) ON DELETE RESTRICT,
  decided_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_removal_one_pending
  ON public.school_resource_removal_requests (resource_id) WHERE status = 'pending';

ALTER TABLE public.school_resource_removal_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_resource_removal_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.school_resource_removal_requests TO authenticated;
DROP POLICY IF EXISTS resource_removal_requests_staff_read ON public.school_resource_removal_requests;
CREATE POLICY resource_removal_requests_staff_read ON public.school_resource_removal_requests
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = school_resource_removal_requests.school_id
      AND ur.role_id IN ('admin', 'principal', 'teacher')
  ));

-- Only the principal or admin can take a resource out of the library or put it
-- back. Teachers keep their existing edit access to everything else.
CREATE OR REPLACE FUNCTION public.guard_school_resource_active()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' AND NEW.is_active IS NOT TRUE)
     OR (TG_OP = 'UPDATE' AND NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF NOT public.is_school_academic_manager(NEW.school_id) THEN
      RAISE EXCEPTION 'Only school leadership can remove or restore a library resource'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_school_resource_active() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_school_resource_active ON public.school_resources;
CREATE TRIGGER trg_school_resource_active
  BEFORE INSERT OR UPDATE ON public.school_resources
  FOR EACH ROW EXECUTE FUNCTION public.guard_school_resource_active();

CREATE OR REPLACE FUNCTION public.request_school_resource_removal(p_resource_id UUID, p_reason TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_active BOOLEAN;
  v_person UUID;
  v_id UUID;
BEGIN
  SELECT school_id, is_active INTO v_school, v_active FROM public.school_resources WHERE id = p_resource_id;
  IF v_school IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = v_school AND ur.role_id IN ('admin', 'principal', 'teacher')
  ) THEN
    RAISE EXCEPTION 'You cannot request removal of this resource' USING ERRCODE = '42501';
  END IF;
  IF NOT v_active THEN
    RAISE EXCEPTION 'This resource has already been removed' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Give a reason for removing this resource' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.school_resource_removal_requests WHERE resource_id = p_resource_id AND status = 'pending') THEN
    RAISE EXCEPTION 'Removal has already been requested for this resource' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Your staff identity could not be verified' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.school_resource_removal_requests (school_id, resource_id, reason, requested_by_person_id)
  VALUES (v_school, p_resource_id, btrim(p_reason), v_person) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Leadership decision on a teacher's request: remove (archive) or keep.
CREATE OR REPLACE FUNCTION public.decide_school_resource_removal(p_request_id UUID, p_decision TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_request public.school_resource_removal_requests%ROWTYPE;
  v_person UUID;
BEGIN
  SELECT * INTO v_request FROM public.school_resource_removal_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_school_academic_manager(v_request.school_id) THEN
    RAISE EXCEPTION 'Only school leadership can decide a removal request' USING ERRCODE = '42501';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('remove', 'keep') THEN
    RAISE EXCEPTION 'The decision must be remove or keep' USING ERRCODE = '22023';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been decided' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Your staff identity could not be verified' USING ERRCODE = '42501';
  END IF;
  IF p_decision = 'remove' THEN
    UPDATE public.school_resources SET is_active = false, updated_at = now() WHERE id = v_request.resource_id;
  END IF;
  UPDATE public.school_resource_removal_requests
    SET status = CASE WHEN p_decision = 'remove' THEN 'removed' ELSE 'kept' END,
        decided_by_person_id = v_person, decided_at = now()
    WHERE id = p_request_id;
  RETURN p_request_id;
END;
$$;

-- Leadership clean-up without a prior request. The reason is still recorded.
CREATE OR REPLACE FUNCTION public.remove_school_resource(p_resource_id UUID, p_reason TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_active BOOLEAN;
  v_person UUID;
  v_id UUID;
BEGIN
  SELECT school_id, is_active INTO v_school, v_active FROM public.school_resources WHERE id = p_resource_id FOR UPDATE;
  IF v_school IS NULL OR NOT public.is_school_academic_manager(v_school) THEN
    RAISE EXCEPTION 'Only school leadership can remove a library resource' USING ERRCODE = '42501';
  END IF;
  IF NOT v_active THEN
    RAISE EXCEPTION 'This resource has already been removed' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Give a reason for removing this resource' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Your staff identity could not be verified' USING ERRCODE = '42501';
  END IF;
  UPDATE public.school_resources SET is_active = false, updated_at = now() WHERE id = p_resource_id;
  -- An open teacher request for the same resource is closed by this removal.
  UPDATE public.school_resource_removal_requests
    SET status = 'removed', decided_by_person_id = v_person, decided_at = now()
    WHERE resource_id = p_resource_id AND status = 'pending' RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    INSERT INTO public.school_resource_removal_requests
      (school_id, resource_id, reason, requested_by_person_id, status, decided_by_person_id, decided_at)
    VALUES (v_school, p_resource_id, btrim(p_reason), v_person, 'removed', v_person, now()) RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.request_school_resource_removal(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_school_resource_removal(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_school_resource(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_school_resource_removal(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_school_resource_removal(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_school_resource(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
