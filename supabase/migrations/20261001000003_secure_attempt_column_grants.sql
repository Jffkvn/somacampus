-- 20261001000003_secure_attempt_column_grants.sql
-- Enforce strict column-level SELECT privileges on learning_quiz_attempts.
-- Whole-table SELECT must be revoked from authenticated so that column-level grants take effect.
-- Direct reads on `score` and `auto_score_breakdown` are blocked by PostgreSQL engine permissions.
-- Scored results are read exclusively through `get_learner_quiz_attempt` (which respects release_results_at)
-- or `get_staff_quiz_submissions` (for authorized teachers/administrators).

REVOKE SELECT ON public.learning_quiz_attempts FROM authenticated;
GRANT SELECT (
  id,
  school_id,
  quiz_id,
  student_id,
  attempt_no,
  state,
  answers,
  started_at,
  submitted_at,
  expires_at,
  max_score,
  created_at,
  updated_at
) ON public.learning_quiz_attempts TO authenticated;
