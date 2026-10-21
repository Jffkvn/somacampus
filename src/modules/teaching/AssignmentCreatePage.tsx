import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';
import { resolveMyEmployeeId } from '../auth/identity';
import { teachingCurriculumService, objectiveGrounding, type TeachingCurriculum } from '../curriculum/teachingCurriculumService';
import { assignmentService } from './assignmentService';
import {
  teachingAiService,
  type GroundedAssignmentDraft,
} from './teachingAiService';
import {
  resourceLibraryService,
  type AcademicResource,
} from './resourceLibraryService';
import type { EvidenceTrack, SubmissionType } from '../../types/domain';
import { canSetOnlineQuiz, ONLINE_QUIZ_FROM_YEAR } from './onlineHomework';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import {
  Sparkles,
  BookOpen,
  Layers,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
} from 'lucide-react';

export const AssignmentCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { schoolId, fullName, role, user } = useAuth();
  const isLeadership = ['admin', 'principal', 'director'].includes(role);

  // Teaching context is derived from the linking timetable/lesson context
  // (LessonCockpit links here with ?lessonId=&classId=&streamId=&subjectId=&topic=).
  // No silent demo prefill: a missing class/subject blocks writes with an
  // explicit notice instead of falling back to demo UUIDs.
  // URL params seed the form; teacher can also pick class/subject here
  // (main "Create Assignment" button has no query string).
  const [prefillClassId, setPrefillClassId] = useState(searchParams.get('classId') || '');
  // Cleared when class/subject changes — URL lesson/stream must not leak across context.
  const [prefillStreamId, setPrefillStreamId] = useState(searchParams.get('streamId') || '');
  const [prefillSubjectId, setPrefillSubjectId] = useState(searchParams.get('subjectId') || '');
  const [prefillLessonId, setPrefillLessonId] = useState<string | undefined>(
    searchParams.get('lessonId') || undefined,
  );
  const prefillTopic = searchParams.get('topic') || '';
  const hasTeachingContext = Boolean(prefillClassId && prefillSubjectId);
  type AllocPair = { classId: string; streamId?: string | null; subjectId: string; className: string; subjectName: string; stageLevel?: string | null };
  const [allocPairs, setAllocPairs] = useState<AllocPair[]>([]);
  const [usingSchoolWide, setUsingSchoolWide] = useState(false);
  const [classLoadError, setClassLoadError] = useState<string | null>(null);
  const hasValidTeachingContext = hasTeachingContext && !classLoadError && allocPairs.some((p) => p.classId === prefillClassId && p.subjectId === prefillSubjectId);

  const clearCrossContext = () => {
    setPrefillStreamId('');
    setPrefillLessonId(undefined);
    setClassDisplayName(''); setSubjectDisplayName('');
    setSelectedObjectiveCode(''); setGroundedDraft(null); setIsAiApproved(false);
    setMatchingResources([]);
    if (groundedDraft) { setTitle(''); setInstructions(''); }
  };

  const classOptions = React.useMemo(() => {
    const rows = allocPairs.map((p) => ({ id: p.classId, name: p.className }));
    return Array.from(new Map(rows.map((r) => [r.id, r])).values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [allocPairs]);

  const subjectOptions = React.useMemo(() => {
    const scoped = prefillClassId
      ? allocPairs.filter((p) => p.classId === prefillClassId)
      : allocPairs;
    const rows = scoped.map((p) => ({ id: p.subjectId, name: p.subjectName }));
    return Array.from(new Map(rows.map((r) => [r.id, r])).values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [allocPairs, prefillClassId]);

  // Authenticated teacher identity — resolved per school, never a demo constant.
  // Writes stay disabled until the employee id resolves (fail closed).
  const [myTeacherId, setMyTeacherId] = useState<string | null>(null);
  const [isResolvingIdentity, setIsResolvingIdentity] = useState(false);
  useEffect(() => {
    if (!schoolId) {
      setMyTeacherId(null);
      return;
    }
    let cancelled = false;
    setMyTeacherId(null);
    setIsResolvingIdentity(true);
    resolveMyEmployeeId(schoolId)
      .then((id) => {
        if (!cancelled) setMyTeacherId(id);
      })
      .catch(() => {
        if (!cancelled) setMyTeacherId(null);
      })
      .finally(() => {
        if (!cancelled) setIsResolvingIdentity(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, user?.id]);

  useEffect(() => {
    if (!schoolId) { setAllocPairs([]); return; }
    setAllocPairs([]); setUsingSchoolWide(false);
    // Teachers need their employee id before we can scope allocations.
    if (!isLeadership && !myTeacherId) return;
    let cancelled = false;
    (async () => {
      try {
        setClassLoadError(null);
        const today = new Date().toISOString().slice(0, 10);
        let query = supabase
          .from('teaching_allocations')
          .select('class_id, stream_id, subject_id, status, teacher_id, effective_from, effective_to, classes(id, name, stage_level), subjects(id, name)')
          .eq('school_id', schoolId)
          .eq('status', 'approved')
          .or(`effective_from.is.null,effective_from.lte.${today}`)
          .or(`effective_to.is.null,effective_to.gte.${today}`);
        if (!isLeadership && myTeacherId) {
          query = query.eq('teacher_id', myTeacherId);
        }
        const alloc = await query.limit(300);
        if (alloc.error) throw new Error(alloc.error.message);
        const pairs: AllocPair[] = [];
        for (const row of (alloc.data ?? []) as any[]) {
          const c = Array.isArray(row.classes) ? row.classes[0] : row.classes;
          const s = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
          if (row.class_id && row.subject_id) {
            pairs.push({
              classId: String(row.class_id),
              streamId: row.stream_id ? String(row.stream_id) : null,
              subjectId: String(row.subject_id),
              className: String(c?.name ?? row.class_id),
              subjectName: String(s?.name ?? row.subject_id),
              stageLevel: c?.stage_level ?? null,
            });
          }
        }
        if (cancelled) return;
        if (pairs.length === 0) {
          if (isLeadership) {
            const [cls, sub] = await Promise.all([
              supabase.from('classes').select('id, name, stage_level').eq('school_id', schoolId).is('archived_at', null).order('name'),
              supabase.from('subjects').select('id, name').eq('school_id', schoolId).order('name'),
            ]);
            if (cls.error) throw new Error(cls.error.message);
            if (sub.error) throw new Error(sub.error.message);
            const clsRows = (cls.data ?? []) as any;
            const subRows = (sub.data ?? []) as any;
            setAllocPairs(
              clsRows.flatMap((c: any) =>
                subRows.map((s: any) => ({
                  classId: String(c.id),
                  subjectId: String(s.id),
                  className: String(c.name),
                  subjectName: String(s.name),
                  stageLevel: c.stage_level ?? null,
                })),
              ),
            );
            setUsingSchoolWide(true);
          } else {
            setAllocPairs([]);
            setUsingSchoolWide(false);
            // Keep this error visible — do not clear it after setting.
            setClassLoadError('No live teaching allocations for your account. Contact leadership if this is wrong.');
            return;
          }
        } else {
          setAllocPairs(pairs);
          setUsingSchoolWide(false);
        }
      } catch (e: any) {
        if (!cancelled) setClassLoadError(e?.message ?? 'load failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [schoolId, myTeacherId, isLeadership, user?.id]);


  // Display names: explicit context params first, then a best-effort
  // RLS-scoped lookup by id, then honest generic labels (never demo names).
  const [classDisplayName, setClassDisplayName] = useState(searchParams.get('className') || '');
  const [subjectDisplayName, setSubjectDisplayName] = useState(searchParams.get('subjectName') || '');
  // Streams of the chosen class; teachers see only the streams they teach this subject in.
  const [classStreams, setClassStreams] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    let active = true;
    if (!prefillClassId) { setClassStreams([]); return; }
    supabase.from('streams').select('id, name').eq('class_id', prefillClassId).order('name')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setClassLoadError(`The streams of this class could not be loaded: ${error.message}`);
        else setClassStreams((data ?? []) as Array<{ id: string; name: string }>);
      });
    return () => { active = false; };
  }, [prefillClassId]);
  const streamChoice = React.useMemo(() => {
    if (isLeadership) return { streams: classStreams, wholeClass: true };
    const mine = allocPairs.filter((p) => p.classId === prefillClassId && p.subjectId === prefillSubjectId);
    if (mine.some((p) => !p.streamId)) return { streams: classStreams, wholeClass: true };
    const taught = new Set(mine.map((p) => p.streamId));
    const visible = classStreams.filter((st) => taught.has(st.id));
    return { streams: visible, wholeClass: classStreams.length > 0 && visible.length === classStreams.length };
  }, [isLeadership, allocPairs, prefillClassId, prefillSubjectId, classStreams]);
  useEffect(() => {
    if (!prefillSubjectId || streamChoice.wholeClass) return;
    if (!streamChoice.streams.some((st) => st.id === prefillStreamId)) setPrefillStreamId(streamChoice.streams[0]?.id ?? '');
  }, [prefillSubjectId, streamChoice, prefillStreamId]);
  const streamDisplayName = classStreams.find((st) => st.id === prefillStreamId)?.name || searchParams.get('streamName') || '';
  useEffect(() => {
    let cancelled = false;
    if (!schoolId) {
      return () => {
        cancelled = true;
      };
    }
    if (prefillClassId && !classDisplayName) {
      Promise.resolve(
        supabase.from('classes').select('name').eq('school_id', schoolId).eq('id', prefillClassId).maybeSingle()
      )
        .then(({ data }) => {
          if (!cancelled && (data as any)?.name) setClassDisplayName((data as any).name);
        })
        .catch(() => {});
    }
    if (prefillSubjectId && !subjectDisplayName) {
      Promise.resolve(
        supabase.from('subjects').select('name').eq('school_id', schoolId).eq('id', prefillSubjectId).maybeSingle()
      )
        .then(({ data }) => {
          if (!cancelled && (data as any)?.name) setSubjectDisplayName((data as any).name);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [prefillClassId, prefillSubjectId, schoolId]);

  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [title, setTitle] = useState(prefillTopic ? `${prefillTopic} Practice` : '');
  const [instructions, setInstructions] = useState('');
  const [evidenceTrack, setEvidenceTrack] = useState<EvidenceTrack>('diagnostic_evidence');
  const [submissionType, setSubmissionType] = useState<SubmissionType>('homework');
  const [maxScore, setMaxScore] = useState<number | ''>(50);
  const [assignedDate, setAssignedDate] = useState(today);
  const [dueDate, setDueDate] = useState(nextWeek);
  // How pupils do it: on paper (printed sheet or exercise book) or an online quiz (Year 3 and up).
  const [doneHow, setDoneHow] = useState<'paper' | 'online'>(searchParams.get('how') === 'online' ? 'online' : 'paper');
  // A worksheet made for this homework (New homework → On paper → Make a worksheet with AI).
  const [worksheet, setWorksheet] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    const resourceId = searchParams.get('resourceId');
    if (!schoolId || !resourceId) return;
    let active = true;
    resourceLibraryService.getResourceById(schoolId, resourceId).then((r) => {
      if (!active || !r) return;
      setWorksheet({ id: r.id, title: r.title });
      setTitle((t) => t || r.title);
      setSubmissionType('worksheet');
      setInstructions((i) => i || `Do the worksheet "${r.title}". Your teacher gives you the printed sheet.`);
    }).catch(() => { /* The homework can still be written by hand. */ });
    return () => { active = false; };
  }, [schoolId, searchParams]);
  const worksheetLink = () => {
    const q = new URLSearchParams({ for: 'homework' });
    if (prefillClassId) q.set('classId', prefillClassId);
    if (prefillSubjectId) q.set('subjectId', prefillSubjectId);
    if (title.trim()) q.set('topic', title.trim());
    return `/teaching/worksheets?${q.toString()}`;
  };
  const selectedPair = allocPairs.find((p) => p.classId === prefillClassId);
  const onlineAllowed = !selectedPair || canSetOnlineQuiz({ name: selectedPair.className, stageLevel: selectedPair.stageLevel });
  const goToOnlineQuiz = () => {
    const q = new URLSearchParams();
    if (prefillClassId) q.set('classId', prefillClassId);
    if (prefillSubjectId) q.set('subjectId', prefillSubjectId);
    if (prefillStreamId) q.set('streamId', prefillStreamId);
    if (dueDate) q.set('due', dueDate);
    if (title.trim()) q.set('title', title.trim());
    navigate(`/teaching/quizzes/new?${q.toString()}`);
  };

  // AI Grounding Assist State (Track A Core Loop)
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [selectedObjectiveCode, setSelectedObjectiveCode] = useState('');
  const [customEvidenceNotes, setCustomEvidenceNotes] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [curriculumContext, setCurriculumContext] = useState<TeachingCurriculum | null>(null);
  const [curriculumError, setCurriculumError] = useState<string | null>(null);
  const activeContextKey = `${schoolId}:${user?.id ?? ''}:${myTeacherId ?? ''}:${prefillClassId}:${prefillSubjectId}:${selectedObjectiveCode}`;
  const contextKeyRef = useRef(activeContextKey);
  contextKeyRef.current = activeContextKey;
  const [groundedDraft, setGroundedDraft] = useState<GroundedAssignmentDraft | null>(null);
  const [isAiApproved, setIsAiApproved] = useState(false);

  // Layer 4 Resource Library Search-Before-Generate State
  const [matchingResources, setMatchingResources] = useState<AcademicResource[]>([]);
  const [isLoadingResources, setIsLoadingResources] = useState(false);
  const [resourceError, setResourceError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Query live school resources when objective changes in modal
  useEffect(() => {
    if (!isAiModalOpen || !schoolId || !selectedObjectiveCode) { setMatchingResources([]); return; }
    let isCancelled = false;
    setIsLoadingResources(true);
    setResourceError(null);
    resourceLibraryService
      .findMatchingResources(schoolId, selectedObjectiveCode)
      .then((res) => {
        if (!isCancelled) setMatchingResources(res);
      })
      .catch((err) => {
        // Fail closed: surface the error, never inject unscoped fallback rows.
        if (!isCancelled) {
          setMatchingResources([]);
          setResourceError(err.message ?? 'Failed to search school resource library.');
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingResources(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [isAiModalOpen, selectedObjectiveCode, schoolId]);

  useEffect(() => {
    let cancelled = false;
    setCurriculumContext(null); setCurriculumError(null); setSelectedObjectiveCode('');
    if (groundedDraft) { setTitle(''); setInstructions(''); }
    setGroundedDraft(null); setIsAiApproved(false); setMatchingResources([]);
    if (!schoolId || !prefillClassId || !prefillSubjectId) return;
    teachingCurriculumService.getTeachingCurriculum(schoolId, prefillClassId, prefillSubjectId)
      .then((context) => {
        if (cancelled) return;
        setCurriculumContext(context);
        const linkedId = searchParams.get('objectiveId');
        const selected = context.objectives.find((o) => o.id === linkedId) ?? context.objectives[0];
        setSelectedObjectiveCode(selected?.code ?? '');
      }).catch((error) => { if (!cancelled) setCurriculumError(error.message ?? 'Could not load the class curriculum.'); });
    return () => { cancelled = true; };
  }, [schoolId, prefillClassId, prefillSubjectId, user?.id]);
  const availableObjectives = curriculumContext?.objectives ?? [];

  const handleUseExistingResource = (res: AcademicResource) => {
    setTitle(res.title);
    setInstructions(res.contentText ?? res.previewText);
    setSubmissionType(res.type === 'worksheet' ? 'worksheet' : 'homework');
    setGroundedDraft(null); // Pure school resource, not an unapproved AI draft
    setIsAiModalOpen(false);
  };

  const handleGenerateAiDraft = async (adaptedResource?: AcademicResource) => {
    const generationKey = contextKeyRef.current;
    try {
      setIsGeneratingAi(true);
      setErrorMessage(null);
      if (!schoolId || !myTeacherId) {
        throw new Error('Sign in / resolve identity to generate drafts for your school.');
      }
      if (!hasTeachingContext) {
        throw new Error('Select a class and subject to continue — open Create Assignment from your timetable or lesson context.');
      }

      const selectedObjective = curriculumContext?.objectives.find((o) => o.code === selectedObjectiveCode);
      if (!curriculumContext || !selectedObjective) throw new Error('Choose a learning goal for this class and subject first.');
      if (!allocPairs.some((p) => p.classId === prefillClassId && p.subjectId === prefillSubjectId)) throw new Error('Choose one of your allocated class and subject pairs.');
      const draft = await teachingAiService.generateAssignmentDraft({
        objectiveCode: selectedObjectiveCode,
        subjectName: curriculumContext.subjectName,
        stageNumber: curriculumContext.stageNumber,
        curriculumObjective: objectiveGrounding(selectedObjective, curriculumContext),
        adaptedResource,
        lessonContext: {
          schoolId,
          teacherId: myTeacherId,
          classId: prefillClassId,
          className: allocPairs.find((p) => p.classId === prefillClassId)?.className || classDisplayName || 'Selected class',
          streamId: prefillStreamId || undefined,
          streamName: streamDisplayName || undefined,
          subjectId: prefillSubjectId,
          subjectName: allocPairs.find((p) => p.subjectId === prefillSubjectId)?.subjectName || subjectDisplayName || 'Selected subject',
          teacherName: fullName || 'Teacher',
          lessonId: prefillLessonId,
          topic: prefillTopic || undefined,
        },
        evidenceContext: {
          strugglingConcept: customEvidenceNotes,
          // No invented pupil count; teachers supply only their own notes.
          observations: [customEvidenceNotes],
        },
        preferredSubmissionType: submissionType,
        preferredEvidenceTrack: evidenceTrack,
      });

      if (contextKeyRef.current !== generationKey) return;
      setGroundedDraft(draft);
      setTitle(draft.title);
      setInstructions(draft.instructions);
      setSubmissionType(draft.submissionType === 'quiz' ? 'homework' : draft.submissionType);
      setEvidenceTrack(draft.evidenceTrack);
      setMaxScore(draft.maxScore);
      setIsAiApproved(false);
      setIsAiModalOpen(false);
    } catch (err: any) {
      if (contextKeyRef.current === generationKey) setErrorMessage(err.message ?? 'Failed to generate AI assignment draft.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage('Give the homework a title.');
      return;
    }
    if (!instructions.trim()) {
      setErrorMessage('Write what pupils should do.');
      return;
    }
    if (evidenceTrack === 'formal_graded' && (!maxScore || Number(maxScore) <= 0)) {
      setErrorMessage('Homework that counts towards marks needs a total mark above 0.');
      return;
    }
    if (groundedDraft && !isAiApproved) {
      setErrorMessage('Check the AI draft and tick the box to confirm before publishing.');
      return;
    }
    if (!schoolId) {
      setErrorMessage('Sign in to set homework for your school.');
      return;
    }
    if (!myTeacherId) {
      setErrorMessage('Your staff record could not be found for this school. Ask the school office.');
      return;
    }
    if (!hasTeachingContext || !allocPairs.some((p) => p.classId === prefillClassId && p.subjectId === prefillSubjectId) || classLoadError) {
      setErrorMessage('Choose the class and subject first.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const created = await assignmentService.createAssignment({
        schoolId,
        teacherId: myTeacherId,
        classId: prefillClassId,
        streamId: prefillStreamId || undefined,
        subjectId: prefillSubjectId,
        lessonId: prefillLessonId,
        title: title.trim(),
        instructions: instructions.trim(),
        assignedDate,
        dueDate,
        submissionType,
        evidenceTrack,
        maxScore: evidenceTrack === 'formal_graded' ? Number(maxScore) : null,
        isAiDrafted: groundedDraft ? true : false,
        requiresHumanApproval: groundedDraft ? true : false,
        approvalState: isAiApproved ? 'approved' : 'unreviewed',
        aiDraftApprovedBy: isAiApproved ? myTeacherId : undefined,
        aiDraftApprovedAt: isAiApproved ? new Date().toISOString() : undefined,
        curriculumObjectiveCode: groundedDraft?.grounding?.curriculumObjective?.code || (curriculumContext?.objectives.find((o) => o.id === searchParams.get('objectiveId'))?.code) || undefined,
        curriculumObjectiveTitle: groundedDraft?.grounding?.curriculumObjective?.title,
        resourceIdUsed: worksheet?.id ?? groundedDraft?.resourceIdUsed,
      });

      navigate(`/teaching/assignments/${created.id}`);
    } catch (err: any) {
      setErrorMessage(err.message ?? 'The homework could not be saved. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Fail-closed tenant gate: never fall back to a demo school when unauthenticated.
  if (!schoolId) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto px-4 py-6">
        <Card>
          <CardContent>
            <p className="text-sm font-bold text-slate-800">Sign in to set homework</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto px-4 py-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/teaching/assignments" className="hover:text-slate-800">
          Homework
        </Link>
        <span>&bull;</span>
        <span className="text-slate-800 font-medium">New homework</span>
      </div>

      {/* Fail-closed identity gate: writes disabled until the teacher id resolves. */}
      {isResolvingIdentity && (
        <div className="p-3 bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded-lg">
          Loading your classes...
        </div>
      )}
      {!isResolvingIdentity && !myTeacherId && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
          <span className="font-bold">Your staff record could not be found for this school.</span>{' '}
          Ask the school office to check your sign-in.
        </div>
      )}
      <div className="p-3 bg-slate-50 border border-slate-200 text-slate-700 text-xs rounded-lg space-y-2">
        <span className="font-bold block">
          Class and subject
        </span>
        <div className="grid gap-2 sm:grid-cols-2">
          <select
            className="w-full text-sm border border-slate-200 rounded-lg p-2 bg-white"
            value={prefillClassId}
            onChange={(e) => {
                setPrefillClassId(e.target.value);
                setPrefillSubjectId('');
                clearCrossContext();
              }}
            aria-label="Class"
          >
            <option value="">— Choose class —</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            className="w-full text-sm border border-slate-200 rounded-lg p-2 bg-white"
            value={prefillSubjectId}
            onChange={(e) => {
                setPrefillSubjectId(e.target.value);
                clearCrossContext();
              }}
            aria-label="Subject"
          >
            <option value="">— Choose subject —</option>
            {subjectOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          {classStreams.length > 0 && (
            <select
              className="w-full text-sm border border-slate-200 rounded-lg p-2 bg-white sm:col-span-2"
              value={prefillStreamId}
              onChange={(e) => setPrefillStreamId(e.target.value)}
              aria-label="Stream"
            >
              {streamChoice.wholeClass && <option value="">Whole class</option>}
              {streamChoice.streams.map((st) => (
                <option key={st.id} value={st.id}>{st.name}</option>
              ))}
            </select>
          )}
        </div>
        {classLoadError && (
          <p className="text-rose-700">
            Could not load your classes: {classLoadError}
          </p>
        )}
        <p className="text-[11px] text-slate-500">
          {usingSchoolWide
            ? 'Showing every class and subject in the school.'
            : 'Only the classes and subjects you teach are shown.'}
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-xl font-bold text-slate-900">
                New homework
              </CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                On paper, or as an online quiz for Year {ONLINE_QUIZ_FROM_YEAR} and up.
              </p>
            </div>
            {doneHow === 'paper' && <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-1.5 border-primary/20 text-primary bg-surface-tint hover:bg-surface-tint/80 font-medium"
            >
              <Sparkles className="w-4 h-4 text-primary" />
              Help draft homework
            </Button>}
          </div>
        </CardHeader>

        <CardContent>
          {/* Grounding Audit Banner (Shown when AI draft is populated) */}
          {groundedDraft && (
            <div className="mb-6 p-4 bg-amber-50/80 border border-amber-200 rounded-xl space-y-3">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Drafted with AI. Check it before publishing.</span>
              </div>
              <p className="text-xs text-amber-800">
                Review the questions and instructions for your class before publishing.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="p-2 bg-white/90 rounded border border-amber-200/60 flex items-start gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800">Learning goal:</span>
                    <p className="text-slate-600">{groundedDraft.grounding.curriculumObjective.code}</p>
                  </div>
                </div>

                <div className="p-2 bg-white/90 rounded border border-amber-200/60 flex items-start gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800">Library Material:</span>
                    <p className="text-slate-600 truncate">{groundedDraft.grounding.matchedResources[0]?.title || 'No matching school resource'}</p>
                  </div>
                </div>

                <div className="p-2 bg-white/90 rounded border border-amber-200/60 flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800">Class Evidence:</span>
                    <p className="text-slate-600">{customEvidenceNotes || 'No class notes provided'}</p>
                  </div>
                </div>
              </div>

              {/* Explicit Human-in-the-loop Acceptance Checkbox */}
              <label className="flex items-center gap-2 pt-2 border-t border-amber-200 cursor-pointer select-none text-xs font-medium text-amber-950">
                <input
                  type="checkbox"
                  checked={isAiApproved}
                  onChange={(e) => setIsAiApproved(e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary border-amber-300"
                />
                <span>I have checked this homework and it is right for my class.</span>
              </label>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                {errorMessage}
              </div>
            )}

            {/* How pupils do it */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">How will pupils do it?</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button type="button" onClick={() => setDoneHow('paper')} aria-pressed={doneHow === 'paper'}
                  className={`p-3 rounded-lg border text-left transition-all ${doneHow === 'paper' ? 'border-primary bg-surface-tint/50 ring-1 ring-primary' : 'border-slate-200 hover:border-slate-300'}`}>
                  <p className="text-sm font-bold text-ink">On paper</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">A printed worksheet or their exercise book.</p>
                </button>
                <button type="button" onClick={() => onlineAllowed && setDoneHow('online')} aria-pressed={doneHow === 'online'} disabled={!onlineAllowed}
                  className={`p-3 rounded-lg border text-left transition-all ${doneHow === 'online' ? 'border-primary bg-surface-tint/50 ring-1 ring-primary' : 'border-slate-200 hover:border-slate-300'} disabled:opacity-50 disabled:cursor-not-allowed`}>
                  <p className="text-sm font-bold text-ink">Online quiz</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {onlineAllowed ? 'Pupils answer on a phone or computer. Marked automatically.' : `For Year ${ONLINE_QUIZ_FROM_YEAR} and up.`}
                  </p>
                </button>
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => { setTitle(e.target.value); setIsAiApproved(false); }}
                placeholder="e.g. Fractions practice"
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
              />
            </div>

            {doneHow === 'online' ? (
              <div className="space-y-4">
                <div className="max-w-xs">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hand in by</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50" />
                </div>
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                  <Link to="/teaching/assignments">
                    <Button type="button" variant="ghost" size="md">Cancel</Button>
                  </Link>
                  <Button type="button" variant="primary" size="md" onClick={goToOnlineQuiz} disabled={!hasValidTeachingContext}>
                    Next: write the questions
                  </Button>
                </div>
              </div>
            ) : (<>
            {/* A printable worksheet made with AI, attached to this homework */}
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              {worksheet ? (
                <p className="text-xs text-slate-700">Worksheet: <span className="font-semibold">{worksheet.title}</span>. Print it from Worksheets.</p>
              ) : (
                <p className="text-xs text-slate-600">Want a printable sheet? Make one with AI, then come back here.</p>
              )}
              <Link to={worksheetLink()}>
                <Button type="button" variant="outline" size="sm">{worksheet ? 'Make another worksheet' : 'Make a worksheet with AI'}</Button>
              </Link>
            </div>

            {/* Counts towards marks, or practice */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Does it count towards marks?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setEvidenceTrack('diagnostic_evidence')}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    evidenceTrack === 'diagnostic_evidence'
                      ? 'border-primary bg-surface-tint/50 ring-1 ring-primary'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-bold text-primary">No, it is practice</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Most homework. Shows you how pupils are doing without changing their term marks.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setEvidenceTrack('formal_graded')}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    evidenceTrack === 'formal_graded'
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-bold text-indigo-900">Yes, it counts</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    A marked test or project that goes into term marks.
                  </p>
                </button>
              </div>
            </div>

            {/* Max Score (Conditional on Formal Graded) */}
            {evidenceTrack === 'formal_graded' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total marks
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value ? Number(e.target.value) : '')}
                  required
                  className="w-32 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            )}

            {/* Submission Type & Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Type
                </label>
                <select
                  value={submissionType}
                  onChange={(e) => setSubmissionType(e.target.value as SubmissionType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                >
                  <option value="homework">Homework</option>
                  <option value="classwork">Classwork</option>
                  <option value="worksheet">Worksheet</option>
                  <option value="project">Project</option>
                  <option value="practical">Practical</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Set on
                </label>
                <input
                  type="date"
                  value={assignedDate}
                  onChange={(e) => setAssignedDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hand in by
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                />
              </div>
            </div>

            {/* Instructions */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  What pupils should do
                </label>
                {groundedDraft && (
                  <span className="text-[11px] text-primary font-medium">
                    Review the draft before publishing
                  </span>
                )}
              </div>
              <textarea
                rows={8}
                value={instructions}
                onChange={(e) => { setInstructions(e.target.value); setIsAiApproved(false); }}
                placeholder="For example: Exercise 4B, questions 1 to 10, page 32."
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 resize-y"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <Link to="/teaching/assignments">
                <Button type="button" variant="ghost" size="md">
                  Cancel
                </Button>
              </Link>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmitting || isResolvingIdentity || !myTeacherId || !hasValidTeachingContext || (Boolean(groundedDraft) && !isAiApproved)}
                className={`text-white ${
                  groundedDraft && !isAiApproved
                    ? 'bg-slate-400 cursor-not-allowed'
                    : ''
                }`}
              >
                {isSubmitting ? 'Publishing...' : 'Publish homework'}
              </Button>
            </div>
            </>)}
          </form>
        </CardContent>
      </Card>

      {/* AI Grounding Modal Drawer */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-accent" />
                <h3 className="text-base font-bold">Draft homework</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-semibold text-slate-800">Your class and subject</p>
                <p className="text-slate-600 mt-0.5">
                  Class: <span className="font-medium text-slate-900">{allocPairs.find((p) => p.classId === prefillClassId)?.className || classDisplayName || 'Selected class'}{prefillStreamId && streamDisplayName ? ` ${streamDisplayName}` : ''}</span> &bull; Subject: <span className="font-medium text-slate-900">{allocPairs.find((p) => p.subjectId === prefillSubjectId)?.subjectName || subjectDisplayName || 'Selected subject'}</span> &bull; Teacher: <span className="font-medium text-slate-900">{fullName || 'Teacher'}</span>
                </p>
              </div>

              {/* Layer 1 Objective Picker */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  What should pupils learn?
                </label>
                <select
                  value={selectedObjectiveCode}
                  onChange={(e) => { setSelectedObjectiveCode(e.target.value); if (groundedDraft) { setTitle(''); setInstructions(''); } setGroundedDraft(null); setIsAiApproved(false); }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                >
                  <option value="">Choose a learning goal</option>
                  {availableObjectives.map((obj) => (
                    <option key={obj.code} value={obj.code}>
                      {obj.code} — {obj.title}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {curriculumError || (curriculumContext?.objectives.some((o) => !o.isAuthoritative) ? 'Includes demonstration goals. Ask the school office to load its approved curriculum.' : 'Goals from the school’s selected curriculum.')}
                </p>
              </div>

              {/* Layer 3 Evidence Notes */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Anything pupils need extra help with? (optional)
                </label>
                <textarea
                  rows={2}
                  value={customEvidenceNotes}
                  onChange={(e) => setCustomEvidenceNotes(e.target.value)}
                  placeholder="e.g. 4 students struggled with converting mixed numbers into improper fractions..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Add only your own classroom notes. Do not include pupil names or personal information.
                </p>
              </div>

              {/* Layer 4 Search-Before-Generate: Live School Resources */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-slate-700">
                    Reusable school resources
                  </label>
                  {matchingResources.length > 0 && (
                    <span className="text-[10px] font-bold text-primary bg-surface-tint px-2 py-0.5 rounded border border-primary/20">
                      {matchingResources.length} Matched Materials
                    </span>
                  )}
                </div>

                {isLoadingResources ? (
                  <p className="text-[11px] text-slate-400 italic p-2.5 bg-slate-50 rounded border border-slate-200">
                    Searching library for approved {selectedObjectiveCode} materials...
                  </p>
                ) : resourceError ? (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-[11px] font-semibold">
                    {resourceError}
                  </div>
                ) : matchingResources.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {matchingResources.map((res) => (
                      <div
                        key={res.id}
                        className="p-2.5 bg-white rounded-lg border border-border shadow-sm space-y-1.5 hover:border-primary/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-xs truncate">{res.title}</p>
                            <p className="text-[10px] text-slate-500 truncate">{res.curriculumObjective}</p>
                          </div>
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                            {res.type}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed bg-slate-50/70 p-1.5 rounded">
                          {res.previewText}
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleUseExistingResource(res)}
                            className="text-[10px] h-6 px-2 text-slate-700 border-slate-300 hover:bg-slate-50"
                          >
                            Use As-Is
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isGeneratingAi || isResolvingIdentity || !myTeacherId || !hasTeachingContext || !selectedObjectiveCode || !curriculumContext || Boolean(resourceError)}
                            onClick={() => handleGenerateAiDraft(res)}
                            className="text-[10px] h-6 px-2 border-primary/20 text-primary bg-surface-tint hover:bg-surface-tint/80 flex items-center gap-1 font-semibold"
                          >
                            <Sparkles className="w-3 h-3 text-primary" />
                            Adapt with AI
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-2.5 bg-surface-tint/60 border border-primary/20 rounded-lg flex items-center gap-2 text-primary">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-[11px]">
                      No school resource matches <strong>{selectedObjectiveCode || 'the selected learning goal'}</strong>. You can draft new work after choosing a goal.
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {matchingResources.length > 0 ? 'Or generate a new draft:' : 'Review the draft before sharing it'}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsAiModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isGeneratingAi || isResolvingIdentity || !myTeacherId || !hasTeachingContext || !selectedObjectiveCode || !curriculumContext || Boolean(resourceError)}
                  onClick={() => handleGenerateAiDraft()}
                  className="flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  {isGeneratingAi ? 'Preparing draft...' : 'Draft homework'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
