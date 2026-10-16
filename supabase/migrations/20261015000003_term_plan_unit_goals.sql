-- Official learning goals a term-plan unit covers. The plan's author (while the
-- plan is a draft) or the school's principal or admin links or unlinks a goal;
-- school staff can read the links. Unlinking archives the row, never deletes it.

CREATE TABLE IF NOT EXISTS public.term_plan_unit_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.medium_term_plans(id) ON DELETE RESTRICT,
  objective_id UUID NOT NULL REFERENCES public.learning_objectives(id) ON DELETE RESTRICT,
  linked_by UUID NOT NULL DEFAULT auth.uid(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS term_plan_unit_goals_one_active
  ON public.term_plan_unit_goals(unit_id, objective_id) WHERE is_active;

ALTER TABLE public.term_plan_unit_goals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.term_plan_unit_goals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.term_plan_unit_goals TO authenticated;
DROP POLICY IF EXISTS term_plan_unit_goals_read ON public.term_plan_unit_goals;
CREATE POLICY term_plan_unit_goals_read ON public.term_plan_unit_goals
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.medium_term_plans m JOIN public.schemes_of_work s ON s.id = m.scheme_id
    WHERE m.id = term_plan_unit_goals.unit_id AND public.can_read_scheme_of_work_file(s.school_id::text, s.id::text)));

CREATE OR REPLACE FUNCTION public.set_term_plan_unit_goal(p_unit_id UUID, p_objective_id UUID, p_linked BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_scheme UUID;
  v_subject UUID;
BEGIN
  SELECT s.school_id, s.id, s.subject_id INTO v_school, v_scheme, v_subject
  FROM public.medium_term_plans m JOIN public.schemes_of_work s ON s.id = m.scheme_id WHERE m.id = p_unit_id;
  IF v_school IS NULL OR NOT public.can_write_scheme_of_work_file(v_school::text, v_scheme::text) THEN
    RAISE EXCEPTION 'You cannot change the goals of this term plan' USING ERRCODE = '42501';
  END IF;
  IF p_linked IS NULL THEN
    RAISE EXCEPTION 'Say whether to link or unlink the goal' USING ERRCODE = '22023';
  END IF;
  -- Only an official goal of the curriculum the school links to this plan's subject.
  IF NOT EXISTS (
    SELECT 1 FROM public.learning_objectives lo
    JOIN public.school_curriculum_subject_maps sm ON sm.curriculum_subject_id = lo.subject_id
    JOIN public.school_curriculum_adoptions a ON a.id = sm.adoption_id AND a.status = 'active' AND a.version_id = lo.version_id
    WHERE lo.id = p_objective_id AND lo.is_authoritative AND sm.school_id = v_school AND sm.subject_id = v_subject
  ) THEN
    RAISE EXCEPTION 'This is not an official goal for the plan''s subject' USING ERRCODE = '22023';
  END IF;
  IF p_linked THEN
    INSERT INTO public.term_plan_unit_goals(unit_id, objective_id) VALUES (p_unit_id, p_objective_id)
    ON CONFLICT (unit_id, objective_id) WHERE is_active DO NOTHING;
  ELSE
    UPDATE public.term_plan_unit_goals SET is_active = false, archived_at = now()
    WHERE unit_id = p_unit_id AND objective_id = p_objective_id AND is_active;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_term_plan_unit_goal(UUID, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_term_plan_unit_goal(UUID, UUID, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
