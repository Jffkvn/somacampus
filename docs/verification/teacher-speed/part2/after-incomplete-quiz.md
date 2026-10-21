# Teacher speed: after

Measured 2026-10-21T11:12:58.342Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. No database changes by this run.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | 2908 | 1691 | — | 0 |

**Diagnostic only: API/browser errors prevent a clean pass.**
- locator.waitFor: Timeout 30000ms exceeded.
Call log:
  - waiting for getByLabel('Loading the quiz', { exact: true }) to be detached
    63 × locator resolved to visible <div class="space-y-4" aria-label="Loading the quiz">…</div>


Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 88 | 967 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 1058 | 467 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 1059 | 438 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1520 | 350 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 1520 | 393 | 200 | with #2, #4 |
| 6 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 1530 | 542 | 200 | with #4, #5 |
| 7 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1531 | 369 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1531 | 444 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1532 | 777 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 1532 | 410 | 200 | with #4, #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1532 | 776 | 200 | with #4, #5, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1914 | 1061 | 200 | with #6, #8, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2310 | 270 | 200 | with #12 |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 14 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 352 | 349 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 703 | 275 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 895 | 549 | 200 | with #15 |
| 17 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 896 | 288 | 200 | with #15, #16 |
| 18 | GET /rest/v1/online_sessions (offering_id) | 897 | 288 | 200 | with #15, #16, #17 |
| 19 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 897 | 394 | 200 | with #15, #16, #17, #18 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 30 | 530 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 564 | 475 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 565 | 432 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1030 | 271 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 1031 | 337 | 200 | with #2, #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1039 | 374 | 200 | with #4, #5 |
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1413 | 408 | 200 | no earlier request in flight |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 1414 | 408 | 200 | with #7 |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 1414 | 412 | 200 | with #7, #8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 1414 | 701 | 200 | with #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 12 | 412 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 56 | 316 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 57 | pending at navigation | — | with #12 |
