-- Cross-audit P0: record_exam_mark inserts result_source='exam' but migration
-- 20260922000031 left the CHECK without 'exam' (Trust Gate Rule #2).
-- Also widen issued_reports_formula_check if domain ever sends preset names.

ALTER TABLE public.learning_results
  DROP CONSTRAINT IF EXISTS learning_results_result_source_check;

ALTER TABLE public.learning_results
  ADD CONSTRAINT learning_results_result_source_check
  CHECK (result_source IN ('rubric', 'score', 'observation', 'quiz', 'exam'));

-- Keep issued_reports aligned with gradingDomain ResultFormula
-- ('mean' | 'total' | 'aggregate_division'). Constraint already matches;
-- re-assert so a later drift is a single migration to inspect.
ALTER TABLE public.issued_reports
  DROP CONSTRAINT IF EXISTS issued_reports_formula_check;

ALTER TABLE public.issued_reports
  ADD CONSTRAINT issued_reports_formula_check
  CHECK (formula IN ('mean', 'total', 'aggregate_division'));
