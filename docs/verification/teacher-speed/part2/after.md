# Teacher speed: after

Measured 2026-10-21T11:14:53.886Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. No database changes by this run.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | 3888 | 1677 | 853 | 0 |
| 2 | 3355 | 1669 | 858 | 0 |
| 3 | 3351 | 1673 | 847 | 0 |

Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 56 | 1208 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 1266 | 582 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 1266 | 512 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1815 | 312 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 1815 | 354 | 200 | with #2, #4 |
| 6 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 1853 | 545 | 200 | with #4, #5 |
| 7 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1854 | 349 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1855 | 461 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1855 | 1255 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 1855 | 436 | 200 | with #4, #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1855 | 339 | 200 | with #4, #5, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 2171 | 934 | 200 | with #6, #7, #8, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 3112 | 280 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 14 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 360 | 384 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 746 | 275 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 898 | 291 | 200 | with #15 |
| 17 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 900 | 303 | 200 | with #15, #16 |
| 18 | GET /rest/v1/online_sessions (offering_id) | 900 | 302 | 200 | with #15, #16, #17 |
| 19 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 900 | 354 | 200 | with #15, #16, #17, #18 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 43 | 771 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 818 | 355 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 818 | 341 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1185 | 269 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1185 | 304 | 200 | with #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1188 | 1149 | 200 | with #4, #5 |
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1491 | 1239 | 200 | with #6 |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 2346 | 302 | 200 | with #7 |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 2348 | 279 | 200 | with #7, #8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 2348 | 689 | 200 | with #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 10 | 291 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 57 | 377 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 59 | 403 | 200 | with #12 |
| 14 | POST /rest/v1/rpc/get_my_quiz_review | 468 | 285 | 200 | no earlier request in flight |

## Sample 2

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 35 | 851 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 893 | 475 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 894 | 336 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1262 | 284 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 1263 | 307 | 200 | with #2, #4 |
| 6 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 1373 | 441 | 200 | with #4, #5 |
| 7 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1375 | 282 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1376 | 364 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1376 | 277 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 1377 | 1047 | 200 | with #4, #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1378 | 302 | 200 | with #4, #5, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1572 | 271 | 200 | with #6, #7, #8, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2435 | 554 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 14 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 367 | 394 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 763 | 275 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 893 | 283 | 200 | with #15 |
| 17 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 893 | 279 | 200 | with #15, #16 |
| 18 | GET /rest/v1/online_sessions (offering_id) | 894 | 280 | 200 | with #15, #16, #17 |
| 19 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 894 | 305 | 200 | with #15, #16, #17, #18 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 37 | 539 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 579 | 1113 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 581 | 293 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 902 | 292 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 902 | 334 | 200 | with #2, #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 906 | 330 | 200 | with #2, #4, #5 |
| 7 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 1243 | 335 | 200 | with #2 |
| 8 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 1245 | 425 | 200 | with #2, #7 |
| 9 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 1246 | 332 | 200 | with #2, #7, #8 |
| 10 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1246 | 428 | 200 | with #2, #7, #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 9 | 279 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 59 | 275 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 60 | 390 | 200 | with #12 |
| 14 | POST /rest/v1/rpc/get_my_quiz_review | 455 | 278 | 200 | no earlier request in flight |

## Sample 3

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 38 | 518 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 561 | 610 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 562 | 292 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 881 | 283 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 882 | 727 | 200 | with #2, #4 |
| 6 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 1175 | 445 | 200 | with #5 |
| 7 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1176 | 276 | 200 | with #5, #6 |
| 8 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1177 | 674 | 200 | with #5, #6, #7 |
| 9 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1177 | 1432 | 200 | with #5, #6, #7, #8 |
| 10 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 1178 | 327 | 200 | with #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1179 | 277 | 200 | with #5, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1612 | 271 | 200 | with #6, #8, #9 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2611 | 271 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 14 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 353 | 296 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 651 | 269 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 884 | 343 | 200 | with #15 |
| 17 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 884 | 343 | 200 | with #15, #16 |
| 18 | GET /rest/v1/online_sessions (offering_id) | 885 | 343 | 200 | with #15, #16, #17 |
| 19 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 885 | 445 | 200 | with #15, #16, #17, #18 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 38 | 674 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 715 | 335 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 716 | 316 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1051 | 279 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1051 | 311 | 200 | with #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1054 | 1198 | 200 | with #4, #5 |
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1364 | 281 | 200 | with #6 |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 2254 | 293 | 200 | no earlier request in flight |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 2254 | 282 | 200 | with #8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 2254 | 282 | 200 | with #8, #9 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 8 | 439 | 200 | no earlier request in flight |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 56 | 357 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 56 | 390 | 200 | with #12 |
| 14 | POST /rest/v1/rpc/get_my_quiz_review | 452 | 280 | 200 | no earlier request in flight |
