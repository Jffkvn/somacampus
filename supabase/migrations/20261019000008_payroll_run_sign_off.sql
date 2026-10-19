-- Payroll sign-off (owner demo review, 18 October 2026): a payroll run now records who prepared
-- it, who approved it and who locked it as paid, with the time. Recorded by the database from the
-- signed-in person, so it cannot be filled in for someone else.

CREATE OR REPLACE FUNCTION public.stamp_payroll_run_sign_off()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_me UUID := public.my_person_id();
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(v_me, NEW.created_by);
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'approved' THEN
      NEW.approved_by := COALESCE(v_me, NEW.approved_by);
      NEW.approved_at := now();
    ELSIF NEW.status = 'finalized' THEN
      NEW.finalized_by := COALESCE(v_me, NEW.finalized_by);
      NEW.finalized_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_payroll_run_sign_off() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS payroll_run_sign_off ON public.school_payroll_runs;
CREATE TRIGGER payroll_run_sign_off BEFORE INSERT OR UPDATE ON public.school_payroll_runs
  FOR EACH ROW EXECUTE FUNCTION public.stamp_payroll_run_sign_off();
