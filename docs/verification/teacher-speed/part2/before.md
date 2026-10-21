# Teacher speed: before

Measured 2026-10-21T10:57:30.427Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. No database changes by this run.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | 4913 | 1274 | 864 | 2 |
| 2 | 5899 | 2675 | 868 | 0 |
| 3 | 2354 | 1681 | 871 | 0 |

**Diagnostic only: API/browser errors prevent a clean pass.**
- API/browser errors; timings are diagnostic, not a pass

Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 58 | 1421 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 1489 | 991 | 401 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 1490 | 1345 | 200 | with #2 |
| 4 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 2868 | 438 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 2885 | 335 | 200 | with #4 |
| 6 | GET /rest/v1/people (id) | 2885 | 805 | 200 | with #4, #5 |
| 7 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 3171 | 761 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 3312 | 324 | 200 | with #6, #7 |
| 9 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 3313 | 402 | 200 | with #6, #7, #8 |
| 10 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 3314 | 767 | 200 | with #6, #7, #8, #9 |
| 11 | GET /rest/v1/lessons (timetable_entry_id) | 3315 | 550 | 200 | with #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 3694 | 300 | 200 | with #7, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 4082 | 418 | 200 | no earlier request in flight |
| 14 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 4082 | 444 | 200 | with #13 |
| 15 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 4551 | 479 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 4553 | 313 | 200 | with #15 |
| 17 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 4869 | 449 | 200 | with #15 |
| 18 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 5031 | 299 | 200 | with #17 |
| 19 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 5033 | 521 | 200 | with #17, #18 |
| 20 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 5554 | 440 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 21 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 362 | 531 | 200 | no earlier request in flight |
| 22 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 423 | 470 | 200 | with #21 |
| 23 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 424 | 469 | 200 | with #21, #22 |
| 24 | GET /rest/v1/online_sessions (offering_id) | 424 | 572 | 200 | with #21, #22, #23 |
| 25 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 425 | 746 | 200 | with #21, #22, #23, #24 |
| 26 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 895 | pending at navigation | — | with #24, #25 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 45 | 587 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 637 | 481 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 638 | 327 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 988 | 407 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 988 | 452 | 200 | with #2, #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 997 | 312 | 200 | with #2, #4, #5 |
| 7 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 1313 | 308 | 200 | with #4, #5 |
| 8 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 1315 | 279 | 200 | with #4, #5, #7 |
| 9 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 1316 | 308 | 200 | with #4, #5, #7, #8 |
| 10 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1441 | 521 | 200 | with #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 7 | 288 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 63 | 365 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quizzes (*) | 65 | 364 | 200 | with #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 65 | 771 | 200 | with #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 841 | pending at navigation | — | no earlier request in flight |

Errors:

- HTTP 401 /rest/v1/employees
- Browser console error

## Sample 2

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 55 | 4807 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 4867 | 358 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 4869 | 355 | 200 | with #2 |
| 4 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 5239 | 289 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 5241 | 347 | 200 | with #4 |
| 6 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 5242 | 268 | 200 | with #4, #5 |
| 7 | GET /rest/v1/lessons (timetable_entry_id) | 5242 | 286 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 5257 | 358 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/people (id) | 5258 | 463 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 5552 | 267 | 200 | with #5, #8, #9 |
| 11 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 5589 | 271 | 200 | with #8, #9, #10 |
| 12 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 5590 | 272 | 200 | with #8, #9, #10, #11 |
| 13 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 5722 | 2482 | 200 | with #10, #11, #12 |
| 14 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 5878 | 3163 | 200 | with #13 |
| 15 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 5881 | 307 | 200 | with #13, #14 |
| 16 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 6189 | 303 | 200 | with #13, #14 |
| 17 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 9044 | 281 | 200 | no earlier request in flight |
| 18 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 9045 | 356 | 200 | with #17 |
| 19 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 9403 | 290 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 20 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 366 | 1503 | 200 | no earlier request in flight |
| 21 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 880 | 274 | 200 | with #20 |
| 22 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 882 | 286 | 200 | with #20, #21 |
| 23 | GET /rest/v1/online_sessions (offering_id) | 882 | 1680 | 200 | with #20, #21, #22 |
| 24 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 882 | 301 | 200 | with #20, #21, #22, #23 |
| 25 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 1871 | 690 | 200 | with #23 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 37 | 517 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 559 | 322 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 561 | 517 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1096 | 314 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1096 | 341 | 200 | with #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1099 | 334 | 200 | with #4, #5 |
| 7 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 1437 | 314 | 200 | no earlier request in flight |
| 8 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 1438 | 313 | 200 | with #7 |
| 9 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 1439 | 312 | 200 | with #7, #8 |
| 10 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1440 | 298 | 200 | with #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 10 | 288 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 67 | 281 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quizzes (*) | 68 | 280 | 200 | with #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 69 | 616 | 200 | with #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 691 | pending at navigation | — | no earlier request in flight |

## Sample 3

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 37 | 545 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 589 | 349 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 590 | 315 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 941 | 276 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 942 | 317 | 200 | with #4 |
| 6 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 943 | 286 | 200 | with #4, #5 |
| 7 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 945 | 333 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 945 | 276 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/lessons (timetable_entry_id) | 946 | 429 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1222 | 269 | 200 | with #5, #6, #7, #9 |
| 11 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1260 | 270 | 200 | with #7, #9, #10 |
| 12 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 1378 | 274 | 200 | with #10, #11 |
| 13 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1379 | 604 | 200 | with #10, #11, #12 |
| 14 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 2004 | 414 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 2007 | 291 | 200 | with #14 |
| 16 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 2299 | 298 | 200 | with #14 |
| 17 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 2420 | 282 | 200 | with #16 |
| 18 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 2421 | 349 | 200 | with #16, #17 |
| 19 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2772 | 294 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 20 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 347 | 297 | 200 | no earlier request in flight |
| 21 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 646 | 284 | 200 | no earlier request in flight |
| 22 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 884 | 295 | 200 | with #21 |
| 23 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 885 | 429 | 200 | with #21, #22 |
| 24 | GET /rest/v1/online_sessions (offering_id) | 885 | 288 | 200 | with #21, #22, #23 |
| 25 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 885 | 308 | 200 | with #21, #22, #23, #24 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 34 | 599 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 637 | 394 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 638 | 546 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1205 | 287 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1206 | 339 | 200 | with #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1207 | 331 | 200 | with #4, #5 |
| 7 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 1547 | 306 | 200 | no earlier request in flight |
| 8 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 1547 | 285 | 200 | with #7 |
| 9 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 1548 | 306 | 200 | with #7, #8 |
| 10 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1549 | 284 | 200 | with #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 7 | 293 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 65 | 291 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quizzes (*) | 67 | 288 | 200 | with #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 68 | 388 | 200 | with #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 462 | 288 | 200 | no earlier request in flight |
