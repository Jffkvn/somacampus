-- A class can be retired without deleting it or its history (archive, never delete).
-- Archived classes keep their pupils' past enrolments, marks and quizzes, but take
-- no new pupils or teaching assignments, and drop out of the lists people choose from.

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

COMMENT ON COLUMN public.classes.archived_at IS
  'When the class was retired. NULL = in use. Archived classes keep their history but take no new enrolments or teaching assignments.';

CREATE INDEX IF NOT EXISTS idx_classes_school_in_use
  ON public.classes (school_id, name) WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION public.refuse_archived_class()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.classes c WHERE c.id = NEW.class_id AND c.archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This class has been archived. Choose a class that is in use.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enrolment_class_in_use ON public.student_enrolments;
CREATE TRIGGER trg_enrolment_class_in_use
  BEFORE INSERT ON public.student_enrolments
  FOR EACH ROW EXECUTE FUNCTION public.refuse_archived_class();

DROP TRIGGER IF EXISTS trg_allocation_class_in_use ON public.teaching_allocations;
CREATE TRIGGER trg_allocation_class_in_use
  BEFORE INSERT ON public.teaching_allocations
  FOR EACH ROW EXECUTE FUNCTION public.refuse_archived_class();

DROP TRIGGER IF EXISTS trg_class_teacher_class_in_use ON public.class_teachers;
CREATE TRIGGER trg_class_teacher_class_in_use
  BEFORE INSERT ON public.class_teachers
  FOR EACH ROW EXECUTE FUNCTION public.refuse_archived_class();
