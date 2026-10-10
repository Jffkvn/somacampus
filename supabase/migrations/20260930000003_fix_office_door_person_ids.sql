-- School Office must resolve accountable admin/principal people even when
-- they have no employees row (seeded school leaders).
CREATE OR REPLACE FUNCTION public.parent_door_office_person_ids(p_school_id UUID)
RETURNS UUID[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::uuid[])
  FROM public.people p
  JOIN public.user_roles ur
    ON ur.user_id = p.auth_user_id
   AND ur.school_id = p_school_id
   AND ur.role_id IN ('admin', 'principal')
$$;
REVOKE ALL ON FUNCTION public.parent_door_office_person_ids(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_door_office_person_ids(UUID) TO authenticated;
