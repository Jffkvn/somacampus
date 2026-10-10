-- ==============================================================================
-- Migration: 20261001000007_score_quiz_answers_numeric_marks.sql
-- Description: Updates score_quiz_answers to use NUMERIC for marks and scores,
--              preventing 'invalid input syntax for type integer: "2.00"' when
--              evaluating NUMERIC(6,2) question marks from learning_quiz_items.
-- ==============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.score_quiz_answers(
  p_items JSONB,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item JSONB;
  v_qid TEXT;
  v_qtype TEXT;
  v_marks NUMERIC;
  v_ans JSONB;
  v_key JSONB;
  v_score NUMERIC := 0;
  v_max_score NUMERIC := 0;
  v_breakdown JSONB := '{}'::jsonb;
  v_item_score NUMERIC;
  v_correct BOOLEAN;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('score', 0, 'max_score', 0, 'breakdown', '{}'::jsonb);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qid := v_item->>'question_id';
    v_qtype := v_item->>'question_type';
    v_marks := COALESCE((v_item->>'marks')::NUMERIC, 1);
    v_key := COALESCE(v_item->'answer_key', '{}'::jsonb);
    v_ans := p_answers->v_qid;

    v_max_score := v_max_score + v_marks;
    v_item_score := 0;
    v_correct := FALSE;

    IF v_ans IS NOT NULL THEN
      IF v_qtype = 'mcq' THEN
        DECLARE
          v_chosen TEXT := COALESCE(v_ans->>'optionId', v_ans->>'option_id');
        BEGIN
          IF v_chosen IS NOT NULL AND v_chosen = (v_key->>'correct_option_id') THEN
            v_correct := TRUE;
            v_item_score := v_marks;
          END IF;
        END;

      ELSIF v_qtype = 'true_false' THEN
        IF (v_ans->>'value')::BOOLEAN = (v_key->>'correct_value')::BOOLEAN THEN
          v_correct := TRUE;
          v_item_score := v_marks;
        END IF;

      ELSIF v_qtype = 'short_answer' THEN
        DECLARE
          v_given TEXT := lower(trim(COALESCE(v_ans->>'text', '')));
          v_expected TEXT := lower(trim(COALESCE(v_key->>'expected_text', '')));
          v_accept JSONB := v_key->'acceptable_variants';
          v_variant JSONB;
          v_matched BOOLEAN := FALSE;
        BEGIN
          IF v_given <> '' THEN
            IF v_given = v_expected THEN
              v_matched := TRUE;
            ELSIF v_accept IS NOT NULL THEN
              FOR v_variant IN SELECT * FROM jsonb_array_elements(v_accept)
              LOOP
                IF v_given = lower(trim(v_variant#>>'{}')) THEN
                  v_matched := TRUE;
                  EXIT;
                END IF;
              END LOOP;
            END IF;
          END IF;
          IF v_matched THEN
            v_correct := TRUE;
            v_item_score := v_marks;
          END IF;
        END;

      ELSIF v_qtype = 'matching' THEN
        -- Exact bijection matching algorithm:
        -- 1. Number of submitted pairs equals number of key pairs
        -- 2. Number of unique left terms equals key pairs (no duplicate left terms)
        -- 3. Every submitted pair matches a distinct key pair
        DECLARE
          v_key_pairs JSONB := COALESCE(v_key->'correct_pairs', '[]'::jsonb);
          v_user_pairs JSONB := COALESCE(v_ans->'pairs', '[]'::jsonb);
          v_key_cnt INT := jsonb_array_length(v_key_pairs);
          v_user_cnt INT := jsonb_array_length(v_user_pairs);
          v_unique_left_cnt INT := 0;
          v_match_cnt INT := 0;
        BEGIN
          IF v_key_cnt > 0 AND v_user_cnt = v_key_cnt THEN
            SELECT count(DISTINCT p->>'left') INTO v_unique_left_cnt
            FROM jsonb_array_elements(v_user_pairs) p;

            IF v_unique_left_cnt = v_key_cnt THEN
              SELECT count(*) INTO v_match_cnt
              FROM jsonb_array_elements(v_user_pairs) up
              WHERE EXISTS (
                SELECT 1 FROM jsonb_array_elements(v_key_pairs) kp
                WHERE kp->>'left' = up->>'left' AND kp->>'right' = up->>'right'
              );

              IF v_match_cnt = v_key_cnt THEN
                v_correct := TRUE;
                v_item_score := v_marks;
              END IF;
            END IF;
          END IF;
        END;
      END IF;
    END IF;

    v_score := v_score + v_item_score;
    v_breakdown := v_breakdown || jsonb_build_object(
      v_qid, jsonb_build_object(
        'awarded', v_item_score,
        'max', v_marks,
        'correct', v_correct
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'score', v_score,
    'max_score', v_max_score,
    'breakdown', v_breakdown
  );
END;
$$;

REVOKE ALL ON FUNCTION public.score_quiz_answers(JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.score_quiz_answers(JSONB, JSONB) TO authenticated;

COMMIT;
