# Teacher speed: before

Production bundle, three samples, anonymous key + test-user sessions. Diagnostic: each quiz-list load returned HTTP 400 for an obsolete column. No database changes.

## Sample 1

{'teacherToday': 3361, 'teacherQuizzes': 3209, 'pupilQuiz': 1876}

### teacher-today

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 48 | 730 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 783 | 471 | 200 | none |
| 3 | GET /auth/v1/user () | 1293 | 426 | 200 | none |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1293 | 301 | 200 | 3 |
| 5 | GET /rest/v1/people (id) | 1293 | 469 | 200 | 3, 4 |
| 6 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1588 | 437 | 200 | 3, 4, 5 |
| 7 | GET /rest/v1/people (id,first_name,last_name) | 1592 | 313 | 200 | 3, 4, 5, 6 |
| 8 | GET /rest/v1/people (id) | 1719 | 444 | 200 | 5, 6, 7 |
| 9 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1764 | 494 | 200 | 6, 7, 8 |
| 10 | GET /rest/v1/employees (id,school_id) | 1906 | 298 | 200 | 6, 8, 9 |
| 11 | GET /rest/v1/employees (id) | 2168 | 275 | 200 | 9, 10 |
| 12 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 2211 | 284 | 200 | 9, 11 |
| 13 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 2212 | 513 | 200 | 9, 11, 12 |
| 14 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 2212 | 298 | 200 | 9, 11, 12, 13 |
| 15 | GET /rest/v1/lessons (timetable_entry_id) | 2212 | 515 | 200 | 9, 11, 12, 13, 14 |
| 16 | GET /rest/v1/employees (teaching_level) | 2445 | 477 | 200 | 12, 13, 14, 15 |
| 17 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2729 | 279 | 200 | 16 |
| 18 | GET /rest/v1/student_attendance_sessions (id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 3010 | 292 | 200 | none |
| 19 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 3325 | 411 | 200 | none |
| 20 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 3327 | 441 | 200 | 19 |

### teacher-homework-quizzes

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 21 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 340 | 286 | 200 | none |
| 22 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 341 | 2463 | 200 | 21 |
| 23 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 367 | 314 | 200 | 21, 22 |
| 24 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 373 | 485 | 200 | 21, 22, 23 |
| 25 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 683 | 298 | 200 | 22, 24 |
| 26 | GET /auth/v1/user () | 915 | 415 | 200 | 22, 25 |
| 27 | GET /rest/v1/people (id) | 1332 | 449 | 200 | 22 |
| 28 | GET /rest/v1/employees (id) | 1783 | 433 | 200 | 22 |
| 29 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 2220 | 305 | 200 | 22 |
| 30 | GET /rest/v1/online_offerings (id) | 2221 | 433 | 400 | 22, 29 |
| 31 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 2656 | 449 | 200 | 22 |
| 32 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2806 | 290 | 200 | 31 |

### pupil-sign-in

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 43 | 517 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 568 | 438 | 200 | none |
| 3 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1029 | 269 | 200 | none |
| 4 | GET /rest/v1/people (id) | 1030 | 341 | 200 | 3 |

### pupil-existing-attempt-discovery

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 5 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 3 | 352 | 200 | none |
| 6 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 5 | 318 | 200 | 5 |

### pupil-open-quiz

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 4 | 278 | 200 | none |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 24 | 351 | 200 | 7 |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 24 | 313 | 200 | 7, 8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 25 | 311 | 200 | 7, 8, 9 |
| 11 | POST /rest/v1/rpc/get_learner_quiz_attempt () | 61 | 765 | 200 | 7, 8, 9, 10 |
| 12 | GET /rest/v1/learning_quizzes (*) | 61 | 764 | 200 | 7, 8, 9, 10, 11 |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 827 | 733 | 200 | none |
| 14 | POST /rest/v1/rpc/get_my_quiz_review () | 1567 | 291 | 200 | none |

Errors:

- HTTP 400 /rest/v1/online_offerings
- Browser console error

## Sample 2

{'teacherToday': 3369, 'teacherQuizzes': 2707, 'pupilQuiz': 1361}

### teacher-today

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 36 | 590 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 631 | 294 | 200 | none |
| 3 | GET /auth/v1/user () | 968 | 414 | 200 | none |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 968 | 416 | 200 | 3 |
| 5 | GET /rest/v1/people (id) | 968 | 426 | 200 | 3, 4 |
| 6 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1246 | 272 | 200 | 3, 4, 5 |
| 7 | GET /rest/v1/people (id,first_name,last_name) | 1247 | 282 | 200 | 3, 4, 5, 6 |
| 8 | GET /rest/v1/people (id) | 1383 | 291 | 200 | 4, 5, 6, 7 |
| 9 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1396 | 415 | 200 | 6, 7, 8 |
| 10 | GET /rest/v1/employees (id,school_id) | 1529 | 266 | 200 | 8, 9 |
| 11 | GET /rest/v1/employees (id) | 1676 | 274 | 200 | 9, 10 |
| 12 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1802 | 285 | 200 | 9, 11 |
| 13 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1804 | 505 | 200 | 9, 11, 12 |
| 14 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1804 | 429 | 200 | 9, 11, 12, 13 |
| 15 | GET /rest/v1/lessons (timetable_entry_id) | 1804 | 449 | 200 | 9, 11, 12, 13, 14 |
| 16 | GET /rest/v1/employees (teaching_level) | 1950 | 277 | 200 | 12, 13, 14, 15 |
| 17 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2310 | 269 | 200 | none |
| 18 | GET /rest/v1/student_attendance_sessions (id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 2580 | 280 | 200 | none |
| 19 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 2874 | 420 | 200 | none |
| 20 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 2876 | 592 | 200 | 19 |
| 21 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 3297 | 454 | 200 | 20 |
| 22 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 3299 | 2335 | 200 | 20, 21 |

### teacher-homework-quizzes

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 23 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 70 | 450 | 200 | none |
| 24 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 350 | 461 | 200 | 23 |
| 25 | GET /auth/v1/user () | 416 | 408 | 200 | 23, 24 |
| 26 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 813 | 271 | 200 | 25 |
| 27 | GET /rest/v1/people (id) | 825 | 296 | 200 | 26 |
| 28 | GET /rest/v1/employees (id) | 1123 | 269 | 200 | none |
| 29 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 1397 | 285 | 200 | none |
| 30 | GET /rest/v1/online_offerings (id) | 1399 | 274 | 400 | 29 |
| 31 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 1683 | 525 | 200 | none |
| 32 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2232 | 285 | 200 | none |

### pupil-sign-in

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 30 | 555 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 589 | 444 | 200 | none |
| 3 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1044 | 413 | 200 | none |
| 4 | GET /rest/v1/people (id) | 1044 | 334 | 200 | 3 |

### pupil-existing-attempt-discovery

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 5 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 2 | 346 | 200 | none |
| 6 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 2 | 314 | 200 | 5 |

### pupil-open-quiz

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 15 | 275 | 200 | none |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 51 | 469 | 200 | 7 |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 53 | 305 | 200 | 7, 8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 53 | 299 | 200 | 7, 8, 9 |
| 11 | POST /rest/v1/rpc/get_learner_quiz_attempt () | 55 | 459 | 200 | 7, 8, 9, 10 |
| 12 | GET /rest/v1/learning_quizzes (*) | 55 | 311 | 200 | 7, 8, 9, 10, 11 |
| 13 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 368 | 737 | 200 | 8, 11 |
| 14 | POST /rest/v1/rpc/get_my_quiz_review () | 1113 | pending | — | none |

Errors:

- HTTP 400 /rest/v1/online_offerings
- Browser console error

## Sample 3

{'teacherToday': 3351, 'teacherQuizzes': 3159, 'pupilQuiz': 1350}

### teacher-today

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 46 | 523 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 572 | 431 | 200 | none |
| 3 | GET /auth/v1/user () | 1037 | 413 | 200 | none |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1037 | 279 | 200 | 3 |
| 5 | GET /rest/v1/people (id) | 1037 | 288 | 200 | 3, 4 |
| 6 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1323 | 276 | 200 | 3, 5 |
| 7 | GET /rest/v1/people (id,first_name,last_name) | 1324 | 433 | 200 | 3, 5, 6 |
| 8 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1326 | 274 | 200 | 3, 6, 7 |
| 9 | GET /rest/v1/people (id) | 1452 | 428 | 200 | 6, 7, 8 |
| 10 | GET /rest/v1/employees (id,school_id) | 1759 | 273 | 200 | 9 |
| 11 | GET /rest/v1/employees (id) | 1882 | 405 | 200 | 10 |
| 12 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 2033 | 282 | 200 | 11 |
| 13 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 2034 | 520 | 200 | 11, 12 |
| 14 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 2035 | 426 | 200 | 11, 12, 13 |
| 15 | GET /rest/v1/lessons (timetable_entry_id) | 2035 | 301 | 200 | 11, 12, 13, 14 |
| 16 | GET /rest/v1/employees (teaching_level) | 2289 | 408 | 200 | 12, 13, 14, 15 |
| 17 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2555 | 271 | 200 | 16 |
| 18 | GET /rest/v1/student_attendance_sessions (id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 2826 | 283 | 200 | none |
| 19 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 3119 | 430 | 200 | none |
| 20 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 3120 | 595 | 200 | 19 |

### teacher-homework-quizzes

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 21 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 157 | 273 | 200 | none |
| 22 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 157 | 2361 | 200 | 21 |
| 23 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 325 | 337 | 200 | 21, 22 |
| 24 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 351 | 320 | 200 | 21, 22, 23 |
| 25 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 672 | 269 | 200 | 22 |
| 26 | GET /auth/v1/user () | 881 | 412 | 200 | 22, 25 |
| 27 | GET /rest/v1/people (id) | 1294 | 298 | 200 | 22 |
| 28 | GET /rest/v1/employees (id) | 1593 | 407 | 200 | 22 |
| 29 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 2001 | 415 | 200 | 22 |
| 30 | GET /rest/v1/online_offerings (id) | 2001 | 270 | 400 | 22, 29 |
| 31 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 2417 | 294 | 200 | 22 |
| 32 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2519 | 292 | 200 | 31 |

### pupil-sign-in

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token () | 42 | 616 | 200 | none |
| 2 | POST /rest/v1/rpc/resolve_my_app_roles () | 661 | 567 | 200 | none |

### pupil-existing-attempt-discovery

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 3 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1 | 291 | 200 | none |
| 4 | GET /rest/v1/people (id) | 2 | 348 | 200 | 3 |
| 5 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 3 | 385 | 200 | 3, 4 |
| 6 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 6 | 316 | 200 | 3, 4, 5 |

### pupil-open-quiz

| # | Request (selected fields) | Start ms | Duration ms | HTTP | Overlap |
|---|---|---:|---:|---:|---|
| 7 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 28 | 376 | 200 | none |
| 8 | POST /rest/v1/rpc/get_learner_quiz_attempt () | 67 | 445 | 200 | 7 |
| 9 | GET /rest/v1/learning_quizzes (*) | 68 | 336 | 200 | 7, 8 |
| 10 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 417 | 725 | 200 | 8 |
| 11 | POST /rest/v1/rpc/get_my_quiz_review () | 1150 | pending | — | none |

Errors:

- HTTP 400 /rest/v1/online_offerings
- Browser console error
