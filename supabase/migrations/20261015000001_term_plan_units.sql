-- Units of a term plan (medium_term_plans) could be added or changed by any
-- teacher of the school, on any plan, including an approved one. They now follow
-- the plan: its author while it is a draft, or the school's principal or admin.
-- Units are added through add_term_plan_units, which checks every row and
-- numbers them after the plan's existing units. Units are never deleted.

DROP POLICY IF EXISTS mtp_insert ON public.medium_term_plans;
CREATE POLICY mtp_insert ON public.medium_term_plans
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.schemes_of_work s WHERE s.id = medium_term_plans.scheme_id
    AND public.can_write_scheme_of_work_file(s.school_id::text, s.id::text)));

DROP POLICY IF EXISTS mtp_update ON public.medium_term_plans;
CREATE POLICY mtp_update ON public.medium_term_plans
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.schemes_of_work s WHERE s.id = medium_term_plans.scheme_id
    AND public.can_write_scheme_of_work_file(s.school_id::text, s.id::text)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.schemes_of_work s WHERE s.id = medium_term_plans.scheme_id
    AND public.can_write_scheme_of_work_file(s.school_id::text, s.id::text)));

REVOKE DELETE, TRUNCATE ON public.medium_term_plans FROM authenticated;

-- p_units: [{"title": "...", "weekStart": 1, "weekEnd": 3, "learningFocus": "..."}]
CREATE OR REPLACE FUNCTION public.add_term_plan_units(p_scheme_id UUID, p_units JSONB)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_next INTEGER;
  v_unit JSONB;
  v_title TEXT;
  v_focus TEXT;
  v_start INTEGER;
  v_end INTEGER;
  v_count INTEGER := 0;
BEGIN
  SELECT school_id INTO v_school FROM public.schemes_of_work WHERE id = p_scheme_id FOR UPDATE;
  IF v_school IS NULL OR NOT public.can_write_scheme_of_work_file(v_school::text, p_scheme_id::text) THEN
    RAISE EXCEPTION 'You cannot add units to this term plan' USING ERRCODE = '42501';
  END IF;
  IF p_units IS NULL OR jsonb_typeof(p_units) <> 'array' OR jsonb_array_length(p_units) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Add between 1 and 20 units at a time' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(MAX(unit_number), 0) + 1 INTO v_next FROM public.medium_term_plans WHERE scheme_id = p_scheme_id;

  FOR v_unit IN SELECT value FROM jsonb_array_elements(p_units) LOOP
    v_title := btrim(v_unit ->> 'title');
    v_focus := NULLIF(btrim(COALESCE(v_unit ->> 'learningFocus', '')), '');
    IF jsonb_typeof(v_unit -> 'weekStart') <> 'number' OR jsonb_typeof(v_unit -> 'weekEnd') <> 'number' THEN
      RAISE EXCEPTION 'Each unit needs a first and last week' USING ERRCODE = '22023';
    END IF;
    v_start := (v_unit ->> 'weekStart')::numeric::integer;
    v_end := (v_unit ->> 'weekEnd')::numeric::integer;
    IF v_title IS NULL OR length(v_title) NOT BETWEEN 1 AND 200 OR length(COALESCE(v_focus, '')) > 1000
      OR v_start NOT BETWEEN 1 AND 20 OR v_end NOT BETWEEN v_start AND 20 THEN
      RAISE EXCEPTION 'Check each unit: a title up to 200 characters and weeks between 1 and 20' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.medium_term_plans(scheme_id, unit_number, title, week_start, week_end, learning_focus, display_order)
      VALUES (p_scheme_id, v_next, v_title, v_start, v_end, v_focus, v_next);
    v_next := v_next + 1;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.add_term_plan_units(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_term_plan_units(UUID, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';
