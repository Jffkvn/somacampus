-- Archive-Never-Delete (Trust Gate #5): official appointments and calendar
-- events must keep history. Close validity / soft-cancel instead of hard DELETE.

ALTER TABLE public.teacher_official_subjects
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

COMMENT ON COLUMN public.teacher_official_subjects.revoked_at IS
  'Set when the appointment is removed from current views; row is retained as history.';
COMMENT ON COLUMN public.calendar_events.cancelled_at IS
  'Set when the event is cancelled; row is retained as history.';
