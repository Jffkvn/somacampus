-- Speed (plan: docs/plans/2026-10-21-speed-and-safety-brief.md, task 3, first batch).
-- Three per-row checks mean "the signed-in person has one of these roles at this school":
--   is_school_staff_role(school, roles), is_school_academic_manager(school), has_school_finance_access(school).
-- Each policy below now decides that once per query: school IN (SELECT private.my_role_school_ids(roles)).
-- Same meaning, same roles; generated from the live policies on 21 October 2026.
-- The helper lives in a schema the API does not expose (industry standard); policies may still call it.
-- Proof: supabase/tests/role_school_checks_once.sql (identical rows for six roles, before and after).

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.my_role_school_ids(p_roles TEXT[])
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ur.school_id FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.role_id = ANY (p_roles);
$$;
REVOKE ALL ON FUNCTION private.my_role_school_ids(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.my_role_school_ids(TEXT[]) TO authenticated;

ALTER POLICY "leave_entitlements_self_read" ON public."leave_entitlements"
  USING (((employee_id = current_employee_id_for_school(school_id)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "activity_clearances_write_finance" ON public."activity_clearances"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "payroll_tax_configurations_access" ON public."payroll_tax_configurations"
  USING (((school_id IS NULL) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "employee_payroll_profiles_finance" ON public."employee_payroll_profiles"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "payroll_periods_finance" ON public."payroll_periods"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_payroll_runs_finance" ON public."school_payroll_runs"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_payroll_items_finance" ON public."school_payroll_items"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "advance_repayments_finance" ON public."advance_repayments"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "leave_requests_self_and_finance" ON public."leave_requests"
  USING (((employee_id = current_employee_id_for_school(school_id)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))))
  WITH CHECK (((employee_id = current_employee_id_for_school(school_id)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "staff_advances_self_and_finance" ON public."staff_advances"
  USING (((employee_id = current_employee_id_for_school(school_id)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))))
  WITH CHECK (((employee_id = current_employee_id_for_school(school_id)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "activity_clearances_finance_read" ON public."activity_clearances"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "activity_enrolments_finance_read" ON public."activity_enrolments"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "activity_clearances_finance_only" ON public."activity_clearances"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "financial_audit_logs_insert" ON public."financial_audit_logs"
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "fee_structures_read" ON public."fee_structures"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "fee_structures_insert" ON public."fee_structures"
  WITH CHECK (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))) AND ((approval_status = 'draft'::text) OR is_fee_approver_in_school(school_id))));

ALTER POLICY "fee_categories_finance" ON public."fee_categories"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "student_charges_finance" ON public."student_charges"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "fee_payments_finance" ON public."fee_payments"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "payment_allocations_finance" ON public."payment_allocations"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "fee_adjustments_finance" ON public."fee_adjustments"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "student_fee_accounts_finance" ON public."student_fee_accounts"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_expenses_finance" ON public."school_expenses"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_expense_categories_finance" ON public."school_expense_categories"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "financial_audit_logs_finance" ON public."financial_audit_logs"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_activities_write_finance" ON public."school_activities"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "activity_enrolments_finance_only" ON public."activity_enrolments"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_activities_finance_read" ON public."school_activities"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_activities_finance_only" ON public."school_activities"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))));

ALTER POLICY "school_calendars_academic_insert" ON public."school_calendars"
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "school_calendars_academic_update" ON public."school_calendars"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "calendar_events_academic_insert" ON public."calendar_events"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM school_calendars c
  WHERE ((c.id = calendar_events.school_calendar_id) AND (c.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))))));

ALTER POLICY "calendar_events_academic_update" ON public."calendar_events"
  USING ((EXISTS ( SELECT 1
   FROM school_calendars c
  WHERE ((c.id = calendar_events.school_calendar_id) AND (c.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM school_calendars c
  WHERE ((c.id = calendar_events.school_calendar_id) AND (c.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))))));

ALTER POLICY "timetable_policies_write" ON public."school_timetable_policies"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "subject_preferences_write" ON public."timetable_subject_preferences"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "teacher_official_subjects_write" ON public."teacher_official_subjects"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "family_sign_in_events_leadership_read" ON public."family_sign_in_events"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "teacher_observations_visibility_read" ON public."teacher_observations"
  USING (((teacher_id IN ( SELECT my_employee_ids() AS my_employee_ids)) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR ((visibility = ANY (ARRAY['academic_team'::text, 'parent_visible'::text])) AND (EXISTS ( SELECT 1
   FROM employees e
  WHERE ((e.id IN ( SELECT my_employee_ids() AS my_employee_ids)) AND (e.school_id = teacher_observations.school_id) AND (e.status = 'active'::text) AND e.is_teacher)))) OR ((visibility = 'parent_visible'::text) AND ((student_id IN ( SELECT current_guardian_student_ids_for_school(teacher_observations.school_id) AS current_guardian_student_ids_for_school)) OR ((student_id IN ( SELECT my_child_student_ids() AS my_child_student_ids)) AND (EXISTS ( SELECT 1
   FROM online_enrolments oe
  WHERE ((oe.student_id = teacher_observations.student_id) AND (oe.school_id = teacher_observations.school_id) AND (oe.status = 'active'::text)))))))));

ALTER POLICY "teacher_observations_auth_update" ON public."teacher_observations"
  USING ((can_write_teacher_observation(teacher_id, school_id, student_id, class_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))))
  WITH CHECK ((can_write_teacher_observation(teacher_id, school_id, student_id, class_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))));

ALTER POLICY "teacher_attendance_auth_read" ON public."teacher_attendance"
  USING ((is_my_employee_at(employee_id, school_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "teacher_attendance_auth_insert" ON public."teacher_attendance"
  WITH CHECK ((is_my_employee_at(employee_id, school_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))));

ALTER POLICY "teacher_attendance_auth_update" ON public."teacher_attendance"
  USING ((is_my_employee_at(employee_id, school_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))))
  WITH CHECK ((is_my_employee_at(employee_id, school_id) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text])))));

ALTER POLICY "lessons_select_policy" ON public."lessons"
  USING (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR (EXISTS ( SELECT 1
   FROM (employees e
     JOIN people p ON ((p.id = e.person_id)))
  WHERE ((p.auth_user_id = auth.uid()) AND (e.school_id = lessons.school_id) AND ((e.id = lessons.teacher_id) OR (EXISTS ( SELECT 1
           FROM teaching_allocations ta
          WHERE ((ta.teacher_id = e.id) AND (ta.school_id = lessons.school_id) AND (ta.class_id = lessons.class_id) AND (ta.subject_id = lessons.subject_id) AND (ta.status = ANY (ARRAY['approved'::text, 'active'::text])))))))))));

ALTER POLICY "fee_structures_update" ON public."fee_structures"
  USING (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text]))) AND ((approval_status = 'draft'::text) OR is_fee_approver_in_school(school_id))))
  WITH CHECK ((is_fee_approver_in_school(school_id) OR (approval_status = 'draft'::text)));

ALTER POLICY "employee_payroll_profiles_self_read" ON public."employee_payroll_profiles"
  USING (((employee_id = current_employee_id()) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "staff_sign_in_events_leadership_read" ON public."staff_sign_in_events"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "ai_gateway_audit_staff_read" ON public."ai_gateway_audit"
  USING (((school_id IS NULL) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'bursar'::text])))));

ALTER POLICY "community_posts_staff_write" ON public."community_posts"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "community_members_staff" ON public."community_members"
  USING ((EXISTS ( SELECT 1
   FROM learning_communities c
  WHERE ((c.id = community_members.community_id) AND (c.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text])))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM learning_communities c
  WHERE ((c.id = community_members.community_id) AND (c.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text])))))));

ALTER POLICY "issued_reports_staff_read" ON public."issued_reports"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text, 'bursar'::text]))));

ALTER POLICY "peer_review_tasks_staff_all" ON public."peer_review_tasks"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "peer_review_responses_learner_rw" ON public."peer_review_responses"
  USING (((author_student_id IN ( SELECT s.id
   FROM (students s
     JOIN people pp ON ((pp.id = s.person_id)))
  WHERE (pp.auth_user_id = auth.uid()))) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text])))))
  WITH CHECK (((NOT is_hidden) AND (author_student_id IN ( SELECT s.id
   FROM (students s
     JOIN people pp ON ((pp.id = s.person_id)))
  WHERE (pp.auth_user_id = auth.uid())))));

ALTER POLICY "peer_review_responses_read" ON public."peer_review_responses"
  USING (((NOT is_hidden) AND ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))) OR (work_student_id IN ( SELECT s.id
   FROM (students s
     JOIN people pp ON ((pp.id = s.person_id)))
  WHERE (pp.auth_user_id = auth.uid()))))));

ALTER POLICY "community_replies_staff_mod" ON public."community_replies"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "community_reports_staff" ON public."community_reports"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "grading_scales_staff" ON public."grading_scales"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text, 'bursar'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "exam_paper_templates_staff" ON public."exam_paper_templates"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "exam_papers_staff" ON public."exam_papers"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "exam_paper_versions_staff" ON public."exam_paper_versions"
  USING ((paper_id IN ( SELECT p.id
   FROM exam_papers p
  WHERE (p.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))))
  WITH CHECK ((paper_id IN ( SELECT p.id
   FROM exam_papers p
  WHERE (p.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))));

ALTER POLICY "promotion_records_staff" ON public."promotion_records"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))
  WITH CHECK ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))));

ALTER POLICY "exam_marks_write" ON public."exam_marks"
  USING (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))) AND i_may_mark(sitting_id, student_id)))
  WITH CHECK (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))) AND i_may_mark(sitting_id, student_id)));

ALTER POLICY "employees_self_or_school_staff" ON public."employees"
  USING (((person_id = my_person_id()) OR (school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text, 'bursar'::text])))));

ALTER POLICY "learning_quizzes_staff_read" ON public."learning_quizzes"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "learning_quiz_questions_staff_read" ON public."learning_quiz_questions"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "learning_quiz_items_staff_read" ON public."learning_quiz_items"
  USING ((quiz_id IN ( SELECT learning_quizzes.id
   FROM learning_quizzes
  WHERE (learning_quizzes.school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))))));

ALTER POLICY "learning_results_staff_read" ON public."learning_results"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text, 'bursar'::text]))));

ALTER POLICY "lessons_insert_policy" ON public."lessons"
  WITH CHECK (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR ((teacher_id = current_employee_id_for_school(school_id)) AND i_teach(school_id, class_id, stream_id, subject_id, COALESCE(lesson_date, CURRENT_DATE)))));

ALTER POLICY "lessons_auth_update" ON public."lessons"
  USING (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR (teacher_id = current_employee_id_for_school(school_id))))
  WITH CHECK (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR ((teacher_id = current_employee_id_for_school(school_id)) AND i_teach(school_id, class_id, stream_id, subject_id, COALESCE(lesson_date, CURRENT_DATE)))));

ALTER POLICY "exam_sittings_staff_read" ON public."exam_sittings"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));

ALTER POLICY "exam_sittings_write" ON public."exam_sittings"
  USING (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['teacher'::text]))) AND i_teach_any_stream(school_id, class_id, subject_id))))
  WITH CHECK (((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text]))) OR ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['teacher'::text]))) AND i_teach_any_stream(school_id, class_id, subject_id))));

ALTER POLICY "exam_marks_staff_read" ON public."exam_marks"
  USING ((school_id IN ( SELECT private.my_role_school_ids(ARRAY['admin'::text, 'principal'::text, 'teacher'::text]))));
