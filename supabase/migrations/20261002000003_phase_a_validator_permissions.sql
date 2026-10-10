-- Supabase default privileges grant new functions directly to anon as well as PUBLIC.
-- Publication validation is only exposed to authenticated callers.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';
REVOKE ALL ON FUNCTION public.validate_learning_quiz_publication(JSONB, JSONB) FROM anon;
COMMIT;
