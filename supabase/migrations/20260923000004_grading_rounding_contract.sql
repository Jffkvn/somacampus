-- P2-01: gradingDomain sends rounding 'whole' | 'one_decimal' but the table
-- CHECK only allowed 'half_up' | 'floor' | 'none' — admin Save always failed.
-- Accept both vocabularies.

ALTER TABLE public.grading_scales
  DROP CONSTRAINT IF EXISTS grading_scales_rounding_check;

ALTER TABLE public.grading_scales
  ADD CONSTRAINT grading_scales_rounding_check
  CHECK (rounding IN ('half_up', 'floor', 'none', 'whole', 'one_decimal'));
