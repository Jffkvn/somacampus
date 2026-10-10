-- Cross-audit follow-on: record_exam_mark writes learning_results with
-- assignment_id NULL and no learning_activity_id, but
-- learning_results_target_present required num_nonnulls(activity, assignment) >= 1.
-- Exam scores are a first-class gradebook source (result_source='exam') and are
-- linked via exam_marks.sitting_id, not a class assignment.

ALTER TABLE public.learning_results
  DROP CONSTRAINT IF EXISTS learning_results_target_present;

ALTER TABLE public.learning_results
  ADD CONSTRAINT learning_results_target_present
  CHECK (
    num_nonnulls(learning_activity_id, assignment_id) >= 1
    OR result_source = 'exam'
  );
