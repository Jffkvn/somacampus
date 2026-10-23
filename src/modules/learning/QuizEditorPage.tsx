import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { canSetOnlineQuiz, ONLINE_QUIZ_FROM_YEAR } from '../teaching/onlineHomework';
import { useUnsavedChangesGuard } from '../../lib/useUnsavedChangesGuard';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';
import { resolveMyEmployeeId } from '../auth/identity';
import {
  createDefaultQuestion,
  validateQuizDraft,
  scoreQuiz,
  type QuizQuestionType,
  type QuizQuestionDraft,
  type QuizQuestion,
  type QuizAnswers,
  type MCQOption,
  type MatchingPair,
} from './quizDomain';
import { quizService } from './quizService';
import { MathText } from '../../components/ui/MathText';
import { quizAiService, QUIZ_QUESTION_COUNTS } from './quizAiService';
import { teachingCurriculumService } from '../curriculum/teachingCurriculumService';
import {
  ArrowLeft,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Eye,
  Save,
  Sparkles,
  RefreshCw,
  Copy,
} from 'lucide-react';

interface ClassOption {
  id: string;
  name: string;
  stage_level?: string | null;
}

interface SubjectOption {
  id: string;
  name: string;
}

interface StreamOption {
  id: string;
  name: string;
}

interface OfferingOption {
  id: string;
  title: string;
}

interface AllocPair {
  classId: string;
  /** Null when the class has no streams (the whole class is taught). */
  streamId: string | null;
  subjectId: string;
  className: string;
  subjectName: string;
  stageLevel?: string | null;
}

function isoToLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localDateTimeInputToIso(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export const QuizEditorPage: React.FC = () => {
  const navigate = useNavigate();
  const { quizId } = useParams<{ quizId: string }>();
  const { schoolId, role } = useAuth();
  const isLeadership = role === 'admin' || role === 'principal';
  const [searchParams] = useSearchParams();
  const { features } = useSchoolIdentity();

  const isEditing = Boolean(quizId);

  // Form State
  // A new quiz started from Homework arrives with its class, subject, hand-in date and title.
  const [title, setTitle] = useState(quizId ? '' : searchParams.get('title') ?? '');
  const [dueDate, setDueDate] = useState(quizId ? '' : searchParams.get('due') ?? '');
  const [dueTime, setDueTime] = useState(quizId ? '' : '06:30');
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  // When pupils see the right answers and explanations (owner default: straight after they finish).
  const [revealAnswers, setRevealAnswers] = useState<'after_finish' | 'after_due'>('after_finish');
  // Drafted with AI (or copied from another class): a teacher must tick that they checked it.
  const [aiDrafted, setAiDrafted] = useState(false);
  const [aiChecked, setAiChecked] = useState(false);
  // "Make it with AI": the scope the teacher chooses, like worksheets.
  const [aiTopic, setAiTopic] = useState('');
  const [aiObjectiveId, setAiObjectiveId] = useState('');
  const [aiDifficulty, setAiDifficulty] = useState<'simple' | 'standard' | 'challenge'>('standard');
  const [aiCount, setAiCount] = useState<number>(10);
  const [aiTrueFalse, setAiTrueFalse] = useState<'none' | 'some'>('none');
  const [aiNote, setAiNote] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [goals, setGoals] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [reusable, setReusable] = useState<Array<{ quizId: string; title: string; className: string; madeBy: string | null; questionCount: number }>>([]);
  const [instructions, setInstructions] = useState('');
  const [contextType, setContextType] = useState<'class' | 'online'>('class');
  const [classId, setClassId] = useState(quizId ? '' : searchParams.get('classId') ?? '');
  const [subjectId, setSubjectId] = useState(quizId ? '' : searchParams.get('subjectId') ?? '');
  const [streamId, setStreamId] = useState(quizId ? '' : searchParams.get('streamId') ?? '');
  const [onlineOfferingId, setOnlineOfferingId] = useState('');
  const [passMark, setPassMark] = useState<number | ''>('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | ''>('');
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [allowRetakes, setAllowRetakes] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [releaseResultsAt, setReleaseResultsAt] = useState<string>('');
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([]);
  const [isPublished, setIsPublished] = useState(false);
  const [hasScoredAttempts, setHasScoredAttempts] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Reference options & scoping
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [streams, setStreams] = useState<StreamOption[]>([]);
  const [offerings, setOfferings] = useState<OfferingOption[]>([]);
  const [allocations, setAllocations] = useState<AllocPair[]>([]);

  // UI state
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<QuizAnswers>({});
  const [showPreviewKeys, setShowPreviewKeys] = useState(false);

  const markNavigationClean = useUnsavedChangesGuard(isDirty, 'You have unsaved quiz changes. Discard and leave?');

  // Load reference data & teacher allocations
  useEffect(() => {
    async function loadData() {
      if (!schoolId) return;
      try {
        setIsLoading(true);
        setError(null);

        // Load online offerings
        const offRes = await supabase
          .from('online_offerings')
          .select('id, title')
          .eq('school_id', schoolId)
          .order('title');
        setOfferings((offRes.data ?? []) as OfferingOption[]);

        // Scope classes & subjects based on role
        if (isLeadership) {
          const [clsRes, subRes] = await Promise.all([
            supabase.from('classes').select('id, name, stage_level').eq('school_id', schoolId).is('archived_at', null).order('name'),
            supabase.from('subjects').select('id, name').eq('school_id', schoolId).order('name'),
          ]);
          setClasses((clsRes.data ?? []) as ClassOption[]);
          setSubjects((subRes.data ?? []) as SubjectOption[]);
        } else {
          // Teacher role: scope strictly to approved allocations
          try {
            const empId = await resolveMyEmployeeId(schoolId);
            if (!empId) {
              setError('Your staff record could not be found for this school. Ask the school office.');
              return;
            }
            const today = new Date().toISOString().slice(0, 10);
            const { data: allocRows, error: allocErr } = await supabase
              .from('teaching_allocations')
              .select('class_id, stream_id, subject_id, classes(id, name, stage_level), subjects(id, name)')
              .eq('school_id', schoolId)
              .eq('teacher_id', empId)
              .eq('status', 'approved')
              .or(`effective_from.is.null,effective_from.lte.${today}`)
              .or(`effective_to.is.null,effective_to.gte.${today}`);

            if (allocErr) throw new Error(allocErr.message);

            const pairs: AllocPair[] = [];
            for (const row of (allocRows ?? []) as any[]) {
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

            if (pairs.length === 0) {
              setError('You have no classes assigned yet. Ask the school office to assign your classes and subjects.');
              return;
            }

            setAllocations(pairs);
            const uniqueClasses = Array.from(
              new Map(pairs.map((p) => [p.classId, { id: p.classId, name: p.className, stage_level: p.stageLevel }])).values(),
            ).sort((a, b) => a.name.localeCompare(b.name));

            setClasses(uniqueClasses);
          } catch (scopeErr: any) {
            console.error('Teacher allocation scoping error:', scopeErr);
            setError(scopeErr?.message ?? 'Could not load your assigned classes and subjects. Please check with your school administrator.');
            return;
          }
        }

        // If editing existing quiz, load quiz details
        if (quizId) {
          const loaded = await quizService.getStaffQuizDetails(quizId);
          if (!loaded) {
            setError('This quiz was not found, or it is not one of yours.');
            return;
          }
          const q = loaded.quiz;
          setTitle(q.title);
          setInstructions(q.instructions ?? '');
          if (q.onlineOfferingId) {
            setContextType('online');
            setOnlineOfferingId(q.onlineOfferingId);
          } else {
            setContextType('class');
            setClassId(q.classId ?? '');
            setSubjectId(q.subjectId ?? '');
            setStreamId(q.streamId ?? '');
          }
          setPassMark(q.passMark ?? '');
          setTimeLimitMinutes(q.timeLimitSeconds ? Math.round(q.timeLimitSeconds / 60) : '');
          setMaxAttempts(q.maxAttempts || 1);
          setAllowRetakes(q.allowRetakes !== false);
          setShuffleQuestions(Boolean(q.shuffleQuestions));
          setShuffleOptions(Boolean(q.shuffleOptions));
          setReleaseResultsAt(isoToLocalDateTimeInput(q.releaseResultsAt));
          setDueDate(q.dueDate ?? '');
          setDueTime(q.dueTime ?? '');
          setRevealAnswers(q.revealAnswers);
          setAiDrafted(q.aiDrafted);
          setAiChecked(Boolean(q.aiCheckedAt));
          setIsPublished(Boolean(q.isPublished));

          // Check if ANY attempt exists (draft or scored) to freeze questions
          const { count, error: countErr } = await supabase
            .from('learning_quiz_attempts')
            .select('id', { count: 'exact', head: true })
            .eq('quiz_id', quizId);
          if (countErr) {
            throw new Error(`Failed to verify attempt status for this quiz: ${countErr.message}`);
          }
          setHasScoredAttempts((count ?? 0) > 0);

          // Map items to question drafts
          const mappedQuestions: QuizQuestionDraft[] = loaded.items.map((item) => ({
            id: item.question.id,
            questionType: item.question.questionType,
            prompt: item.question.prompt,
            options: item.question.options,
            answerKey: item.question.answerKey,
            marks: item.marks,
          }));
          setQuestions(mappedQuestions);
        } else {
          setQuestions([createDefaultQuestion('mcq')]);
        }
      } catch (err: any) {
        console.error('Quiz editor load failed:', err);
        setError(err?.message ?? 'Could not load quiz setup.');
      } finally {
        setIsLoading(false);
      }
    }

    void loadData();
  }, [schoolId, quizId, isLeadership]);

  // Load streams when classId changes with race condition protection
  useEffect(() => {
    let active = true;
    if (!classId || !schoolId) {
      setStreams([]);
      return;
    }
    supabase
      .from('streams')
      .select('id, name')
      .eq('class_id', classId)
      .order('name')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('Failed to load streams:', error);
          setStreams([]);
          setError(`The groups for this class could not be loaded: ${error.message}`);
        } else {
          setStreams((data ?? []) as StreamOption[]);
        }
      });

    return () => {
      active = false;
    };
  }, [classId, schoolId]);


  // Teachers only see the streams they teach this subject in; "Whole class" only when they teach every stream.
  const streamChoice = useMemo(() => {
    if (isLeadership) return { streams, wholeClass: true };
    const mine = allocations.filter((a) => a.classId === classId && a.subjectId === subjectId);
    if (mine.some((a) => a.streamId === null)) return { streams, wholeClass: true };
    const taught = new Set(mine.map((a) => a.streamId));
    const visible = streams.filter((st) => taught.has(st.id));
    return { streams: visible, wholeClass: streams.length > 0 && visible.length === streams.length };
  }, [isLeadership, allocations, classId, subjectId, streams]);

  // A teacher who teaches only some streams must choose one.
  useEffect(() => {
    if (quizId || streamChoice.wholeClass || !subjectId) return;
    if (!streamChoice.streams.some((st) => st.id === streamId)) {
      setStreamId(streamChoice.streams[0]?.id ?? '');
    }
  }, [quizId, streamChoice, subjectId, streamId]);

  // Scoped subjects for selected class
  const availableSubjects = useMemo(() => {
    if (isLeadership || allocations.length === 0) {
      return subjects;
    }
    if (!classId) return [];
    // One line per stream, so the same subject can appear more than once: list it once.
    const unique = new Map(
      allocations.filter((a) => a.classId === classId).map((a) => [a.subjectId, { id: a.subjectId, name: a.subjectName }]),
    );
    return Array.from(unique.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [isLeadership, allocations, subjects, classId]);

  const addQuestion = (type: QuizQuestionType) => {
    setQuestions((prev) => [...prev, createDefaultQuestion(type)]);
    setIsDirty(true);
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) {
      alert('A quiz needs at least one question.');
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const moveQuestion = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
    setIsDirty(true);
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestionDraft>) => {
    setQuestions((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
    setAiChecked(false);
    setIsDirty(true);
  };

  // Learning goals and ready-made quizzes for the chosen class and subject.
  useEffect(() => {
    let active = true;
    setGoals([]);
    setReusable([]);
    if (!schoolId || !classId || !subjectId || contextType !== 'class') return;
    teachingCurriculumService.getTeachingCurriculum(schoolId, classId, subjectId)
      .then((c) => { if (active) setGoals(c.objectives.map((o) => ({ id: o.id, code: o.code, title: o.title }))); })
      .catch(() => { /* The goal is optional; the topic is enough. */ });
    if (!isEditing) {
      quizService.listReusableQuizzes(classId, subjectId)
        .then((r) => { if (active) setReusable(r); })
        .catch(() => { /* Reuse is a shortcut; making a new quiz still works. */ });
    }
    return () => { active = false; };
  }, [schoolId, classId, subjectId, contextType, isEditing]);

  const hasWrittenQuestions = questions.some((q) => q.prompt.trim());

  const makeWithAi = async () => {
    if (!schoolId) return;
    if (!classId || !subjectId) { setAiError('Choose the class and subject first.'); return; }
    if (classTooYoung) { setAiError(`Online quizzes are for Year ${ONLINE_QUIZ_FROM_YEAR} and up.`); return; }
    if (!aiTopic.trim()) { setAiError('Write the topic first, for example "adding fractions".'); return; }
    if (hasWrittenQuestions && !window.confirm('Replace the questions you have with new ones?')) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const made = await quizAiService.generate({
        schoolId, classId, subjectId, topic: aiTopic, objectiveId: aiObjectiveId || null,
        difficulty: aiDifficulty, questionCount: aiCount, trueFalse: aiTrueFalse, note: aiNote,
      });
      setQuestions(made.questions);
      if (!title.trim()) setTitle(made.title);
      setAiDrafted(true);
      setShuffleOptions(true);
      setAiChecked(false);
      setIsDirty(true);
      if (made.questions.length !== aiCount) {
        setAiError(`You asked for ${aiCount} questions; ${made.questions.length} came back usable. Add or swap questions below.`);
      }
    } catch (e: any) {
      setAiError(e?.message ?? 'The questions could not be made. Please try again.');
    } finally {
      setAiBusy(false);
    }
  };

  const swapQuestion = async (index: number) => {
    if (!schoolId || !classId || !subjectId) return;
    setSwapping(index);
    setAiError(null);
    try {
      const made = await quizAiService.generate({
        schoolId, classId, subjectId, topic: aiTopic.trim() || title || 'this topic', objectiveId: aiObjectiveId || null,
        difficulty: aiDifficulty, questionCount: 1, trueFalse: questions[index].questionType === 'true_false' ? 'some' : 'none',
        note: aiNote, avoid: questions.map((q) => q.prompt).filter(Boolean).slice(0, 25),
      });
      setQuestions((prev) => prev.map((q, i) => (i === index ? { ...made.questions[0], marks: q.marks } : q)));
      setAiDrafted(true);
      setAiChecked(false);
      setIsDirty(true);
    } catch (e: any) {
      setAiError(e?.message ?? 'A new question could not be made. Please try again.');
    } finally {
      setSwapping(null);
    }
  };

  const copyReadyMade = async (sourceId: string) => {
    if (hasWrittenQuestions && !window.confirm('Replace the questions you have with this quiz?')) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const copy = await quizService.getReusableQuizQuestions(sourceId, classId, subjectId);
      setQuestions(copy.questions);
      setTitle(copy.title);
      setShuffleOptions(true);
      if (copy.instructions) setInstructions(copy.instructions);
      // Another teacher checked it for their class; this teacher checks it for theirs.
      setAiDrafted(true);
      setAiChecked(false);
      setIsDirty(true);
    } catch (e: any) {
      setAiError(e?.message ?? 'This quiz could not be copied.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleCancel = () => {
    navigate('/teaching/assignments?tab=online');
  };

  const selectedClass = classes.find((c) => c.id === classId);
  const classTooYoung = contextType === 'class' && Boolean(selectedClass) && !canSetOnlineQuiz({ name: selectedClass?.name, stageLevel: selectedClass?.stage_level });
  const showOnlineCourses = features.teachesOnline || contextType === 'online';

  const handleSave = async (publishImmediate = false) => {
    if (!schoolId) return;
    setError(null);
    setSuccessMsg(null);

    const timeLimitSeconds = timeLimitMinutes ? Number(timeLimitMinutes) * 60 : null;

    const effectiveMode = publishImmediate || isPublished ? 'publish' : 'draft';
    const validation = validateQuizDraft(
      {
        title,
        questions,
        classId: contextType === 'class' ? classId : null,
        subjectId: contextType === 'class' ? subjectId : null,
        onlineOfferingId: contextType === 'online' ? onlineOfferingId : null,
        passMark: passMark !== '' ? Number(passMark) : null,
        timeLimitMinutes: timeLimitMinutes !== '' ? Number(timeLimitMinutes) : null,
        requireContext: true,
      },
      effectiveMode,
    );

    if (validation) {
      setError(validation);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (classTooYoung) {
      setError(`Online quizzes are for Year ${ONLINE_QUIZ_FROM_YEAR} and up. Set homework on paper for ${selectedClass?.name}.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (publishImmediate && aiDrafted && !aiChecked) {
      setError('Tick "I have checked every question" at the bottom before publishing.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const settings = { dueDate: dueDate || null, dueTime: dueTime || null, revealAnswers, aiDrafted, aiChecked: aiDrafted ? aiChecked : null };

    try {
      setIsSaving(true);
      const isoRelease = releaseResultsAt ? localDateTimeInputToIso(releaseResultsAt) : null;

      if (publishImmediate) {
        // Save and record the teacher's check first: the database refuses to publish an
        // AI-drafted quiz that has not been checked.
        const draftId = await quizService.saveQuizDraft({
          id: quizId,
          schoolId,
          title,
          instructions: instructions.trim() || null,
          classId: contextType === 'class' ? classId : null,
          subjectId: contextType === 'class' ? subjectId : null,
          streamId: contextType === 'class' && streamId ? streamId : null,
          onlineOfferingId: contextType === 'online' ? onlineOfferingId : null,
          passMark: passMark !== '' ? Number(passMark) : null,
          maxAttempts: Number(maxAttempts) || 1,
          timeLimitSeconds,
          shuffleQuestions,
          shuffleOptions,
          allowRetakes,
          releaseResultsAt: isoRelease,
          isPublished,
          questions,
        });
        await quizService.setHomeworkSettings(draftId, settings);
        // Publish the quiz exactly as saved (saving again would add the new questions twice).
        if (!isPublished) await quizService.publishQuiz(draftId);
        const savedId = draftId;
        setIsPublished(true);
        setSuccessMsg('Published. Pupils in this class can now do the quiz.');
        markNavigationClean();
        setIsDirty(false);
        if (!quizId) {
          navigate(`/teaching/quizzes/${savedId}/edit`, { replace: true });
        }
      } else {
        const savedId = await quizService.saveQuizDraft({
          id: quizId,
          schoolId,
          title,
          instructions: instructions.trim() || null,
          classId: contextType === 'class' ? classId : null,
          subjectId: contextType === 'class' ? subjectId : null,
          streamId: contextType === 'class' && streamId ? streamId : null,
          onlineOfferingId: contextType === 'online' ? onlineOfferingId : null,
          passMark: passMark !== '' ? Number(passMark) : null,
          maxAttempts: Number(maxAttempts) || 1,
          timeLimitSeconds,
          shuffleQuestions,
          shuffleOptions,
          allowRetakes,
          releaseResultsAt: isoRelease,
          isPublished,
          questions,
        });
        await quizService.setHomeworkSettings(savedId, settings);
        setSuccessMsg(isPublished ? 'Changes saved.' : 'Draft saved. Pupils cannot see it until you publish.');
        markNavigationClean();
        setIsDirty(false);
        if (!quizId) {
          navigate(`/teaching/quizzes/${savedId}/edit`, { replace: true });
        }
      }
    } catch (err: any) {
      console.error('Quiz save failed:', err);
      setError(err?.message ?? 'Could not save quiz.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <LoadingState label="Loading…" />;
  }

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-16 animate-in fade-in duration-300">
      {/* Top back navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleCancel}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to homework
        </button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Eye className="w-4 h-4" />}
            onClick={() => setShowPreviewModal(true)}
          >
            Preview
          </Button>
          {!isPublished && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Save className="w-4 h-4" />}
              disabled={isSaving}
              onClick={() => handleSave(false)}
            >
              {isSaving ? 'Saving…' : 'Save draft'}
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isSaving}
            onClick={() => handleSave(true)}
          >
            {isPublished ? 'Save changes' : 'Publish'}
          </Button>
        </div>
      </div>

      <PageHeader
        eyebrow="Homework"
        title={isEditing ? 'Online quiz' : 'New online quiz'}
        description="Pupils answer on a phone or computer, and the quiz is marked automatically."
      />

      {error && (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardContent className="py-3 text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      {successMsg && (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardContent className="py-3 text-sm text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </CardContent>
        </Card>
      )}

      {hasScoredAttempts && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <span className="font-semibold">Pupils have already started this quiz.</span>{' '}
            The questions and answers can no longer change, so every pupil is marked the same way.
            To change them, make a new quiz.
          </div>
        </div>
      )}

      {/* Basic Setup Card */}
      <Card>
        <CardHeader>
          <CardTitle>About the quiz</CardTitle>
          <CardDescription>Who it is for and when to hand it in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
              placeholder="e.g. Fractions quiz"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Instructions for pupils
            </label>
            <textarea
              className="w-full text-sm border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
              rows={2}
              placeholder="e.g. Read each question carefully. You may use paper for working out."
              value={instructions}
              onChange={(e) => {
                setInstructions(e.target.value);
                setIsDirty(true);
              }}
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Class and subject
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Only the classes and subjects you teach are shown. Online quizzes are for Year {ONLINE_QUIZ_FROM_YEAR} and up.
            </p>
            {showOnlineCourses && <div className="flex gap-2 mb-3">
              <button
                type="button"
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  contextType === 'class'
                    ? 'border-primary bg-surface-tint text-primary font-bold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                onClick={() => setContextType('class')}
              >
                School class
              </button>
              <button
                type="button"
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  contextType === 'online'
                    ? 'border-primary bg-surface-tint text-primary font-bold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                onClick={() => setContextType('online')}
              >
                Online course
              </button>
            </div>}

            {contextType === 'class' ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Class <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white"
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      setSubjectId('');
                      setStreamId('');
                      setIsDirty(true);
                    }}
                  >
                    <option value="">Choose a class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Subject <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white"
                    value={subjectId}
                    disabled={!classId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setIsDirty(true);
                    }}
                  >
                    <option value="">
                      {!classId ? 'Choose a class first' : 'Choose a subject'}
                    </option>
                    {availableSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Stream
                  </label>
                  <select
                    className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white"
                    value={streamId}
                    disabled={!classId || streamChoice.streams.length === 0}
                    onChange={(e) => {
                      setStreamId(e.target.value);
                      setIsDirty(true);
                    }}
                  >
                    {streamChoice.wholeClass && <option value="">Whole class</option>}
                    {streamChoice.streams.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Online course <span className="text-rose-500">*</span>
                </label>
                <select
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white"
                  value={onlineOfferingId}
                  onChange={(e) => {
                    setOnlineOfferingId(e.target.value);
                    setIsDirty(true);
                  }}
                >
                  <option value="">Choose an online course</option>
                  {offerings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {classTooYoung && (
              <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Online quizzes are for Year {ONLINE_QUIZ_FROM_YEAR} and up. For {selectedClass?.name}, set homework on paper instead.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="quiz-due-date" className="block text-xs font-bold text-slate-700 uppercase mb-1">Hand in by</label>
            <div className="flex gap-2">
              <input
                id="quiz-due-date"
                type="date"
                className="flex-1 min-w-0 text-sm border border-slate-200 rounded-xl px-3 py-2"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setIsDirty(true);
                }}
              />
              <input
                type="time"
                aria-label="Hand-in time"
                className="w-32 text-sm border border-slate-200 rounded-xl px-3 py-2"
                value={dueTime}
                disabled={!dueDate}
                onChange={(e) => {
                  setDueTime(e.target.value);
                  setIsDirty(true);
                }}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Show pupils the answers</label>
            <select
              className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white"
              value={revealAnswers}
              onChange={(e) => {
                setRevealAnswers(e.target.value as 'after_finish' | 'after_due');
                setIsDirty(true);
              }}
            >
              <option value="after_finish">Straight after they finish</option>
              <option value="after_due">After the hand-in date</option>
            </select>
          </div>
          </div>
        </CardContent>
      </Card>

      {/* Make it with AI, or reuse a checked quiz from the school */}
      {!hasScoredAttempts && contextType === 'class' && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> Make the questions with AI</CardTitle>
            <CardDescription>Say what to cover. You check every question before pupils see it.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {reusable.length > 0 && (
              <div className="p-3 rounded-xl bg-surface-tint/50 border border-primary/20 space-y-2">
                <p className="text-xs font-bold text-slate-800">Ready-made by teachers in your school (same subject and year)</p>
                <ul className="space-y-1.5">
                  {reusable.slice(0, 5).map((r) => (
                    <li key={r.quizId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="min-w-0">
                        <span className="font-semibold text-slate-900">{r.title}</span>
                        <span className="text-xs text-slate-500"> · {r.className} · {r.questionCount} {r.questionCount === 1 ? 'question' : 'questions'}{r.madeBy ? ` · ${r.madeBy}` : ''}</span>
                      </span>
                      <Button type="button" size="sm" variant="outline" leftIcon={<Copy className="w-3.5 h-3.5" />} disabled={aiBusy} onClick={() => void copyReadyMade(r.quizId)}>
                        Use this quiz
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-600">
                Topic <span className="text-rose-500">*</span>
                <input type="text" maxLength={200} className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2" placeholder="e.g. adding fractions"
                  value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Learning goal (optional)
                <select className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white" value={aiObjectiveId} onChange={(e) => setAiObjectiveId(e.target.value)}>
                  <option value="">Any (just the topic)</option>
                  {goals.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.title}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Difficulty
                <select className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white" value={aiDifficulty} onChange={(e) => setAiDifficulty(e.target.value as typeof aiDifficulty)}>
                  <option value="simple">Easier</option>
                  <option value="standard">Standard</option>
                  <option value="challenge">Harder</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                How many questions
                <select className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white" value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))}>
                  {QUIZ_QUESTION_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Kind of questions
                <select className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white" value={aiTrueFalse} onChange={(e) => setAiTrueFalse(e.target.value as 'none' | 'some')}>
                  <option value="none">Multiple choice</option>
                  <option value="some">Multiple choice and some true or false</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Anything else (optional)
                <input type="text" maxLength={300} className="mt-1 w-full text-sm border border-slate-200 rounded-xl px-3 py-2" placeholder="e.g. use Ugandan shillings for money"
                  value={aiNote} onChange={(e) => setAiNote(e.target.value)} />
              </label>
            </div>
            {aiError && <p className="text-xs text-rose-700 flex items-start gap-1.5"><AlertCircle className="w-4 h-4 shrink-0" />{aiError}</p>}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-[11px] text-slate-500">Takes about half a minute. Four choices each; the wrong ones are mistakes pupils really make.</p>
              <Button type="button" variant="primary" leftIcon={<Sparkles className="w-4 h-4" />} disabled={aiBusy || !classId || !subjectId} onClick={() => void makeWithAi()}>
                {aiBusy ? 'Making the questions…' : hasWrittenQuestions ? 'Make new questions' : 'Make the questions'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* More options: sensible defaults, so most teachers never open this */}
      <Card>
        <CardHeader>
          <button
            type="button"
            onClick={() => setShowMoreOptions((v) => !v)}
            aria-expanded={showMoreOptions}
            className="flex items-center justify-between w-full text-left"
          >
            <span>
              <CardTitle>More options</CardTitle>
              <CardDescription>
                Pass mark, time limit, tries and question order. Most quizzes do not need these.
              </CardDescription>
            </span>
            {showMoreOptions ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>
        </CardHeader>
        {showMoreOptions && <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Pass mark (out of {totalMarks})
              </label>
              <input
                type="number"
                min="0"
                max={totalMarks || 100}
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2"
                placeholder="e.g. 8"
                value={passMark}
                onChange={(e) => {
                  setPassMark(e.target.value ? Number(e.target.value) : '');
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Time limit (minutes)
              </label>
              <input
                type="number"
                min="1"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2"
                placeholder="No limit"
                value={timeLimitMinutes}
                onChange={(e) => {
                  setTimeLimitMinutes(e.target.value ? Number(e.target.value) : '');
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tries allowed
              </label>
              <input
                type="number"
                min="1"
                max="10"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2"
                value={maxAttempts}
                onChange={(e) => {
                  setMaxAttempts(Number(e.target.value) || 1);
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Show results from
              </label>
              <input
                type="datetime-local"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2"
                value={releaseResultsAt}
                onChange={(e) => {
                  setReleaseResultsAt(e.target.value);
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={allowRetakes}
                onChange={(e) => setAllowRetakes(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary"
              />
              Let pupils try again
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary"
              />
              Mix up the question order
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary"
              />
              Mix up the answer choices
            </label>
          </div>
        </CardContent>}
      </Card>

      {/* Questions Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Questions ({questions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Total: <span className="font-bold text-slate-800">{totalMarks} {totalMarks === 1 ? 'mark' : 'marks'}</span>
            </p>
          </div>
        </div>

        {questions.map((q, idx) => (
          <Card key={idx} aria-label={`Question ${idx + 1}`} className="relative border-2 border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="py-3 bg-surface-tint border-b border-slate-200 flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-primary text-white text-lg font-extrabold flex items-center justify-center" aria-hidden="true">
                  {idx + 1}
                </span>
                <span className="flex flex-col">
                  <span className="text-base font-extrabold text-ink">Question {idx + 1} of {questions.length}</span>
                  <span className="text-xs font-semibold text-slate-600">
                    {q.questionType === 'mcq'
                      ? 'Choose one answer'
                      : q.questionType === 'true_false'
                        ? 'True or false'
                        : q.questionType === 'matching'
                          ? 'Match the pairs'
                          : 'Short answer'}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <label className="text-xs text-slate-500 font-medium">Marks:</label>
                  <input
                    type="number"
                    min="1"
                    disabled={hasScoredAttempts}
                    value={q.marks}
                    onChange={(e) => updateQuestion(idx, { marks: Number(e.target.value) || 1 })}
                    className="w-16 px-2 py-1 text-xs border border-slate-200 rounded-lg text-center bg-white"
                  />
                </div>
                {aiDrafted && !hasScoredAttempts && (q.questionType === 'mcq' || q.questionType === 'true_false') && (
                  <Button type="button" size="sm" variant="ghost" leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${swapping === idx ? 'animate-spin' : ''}`} />}
                    disabled={swapping !== null || aiBusy} onClick={() => void swapQuestion(idx)} title="Replace with a new question on the same topic">
                    {swapping === idx ? 'Swapping…' : 'Swap'}
                  </Button>
                )}
                <div className="flex items-center gap-0.5 border-l border-slate-200 pl-2">
                  <button
                    type="button"
                    disabled={idx === 0 || hasScoredAttempts}
                    onClick={() => moveQuestion(idx, 'up')}
                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    title="Move up"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === questions.length - 1 || hasScoredAttempts}
                    onClick={() => moveQuestion(idx, 'down')}
                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    title="Move down"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={hasScoredAttempts}
                    onClick={() => removeQuestion(idx)}
                    className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 ml-1"
                    title="Delete question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              <div>
                <label htmlFor={`question_prompt_${idx}`} className="block text-sm font-bold text-slate-600 mb-1">
                  The question pupils see <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id={`question_prompt_${idx}`}
                  className="w-full text-lg font-bold text-ink border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                  rows={2}
                  disabled={hasScoredAttempts}
                  placeholder="Enter the question or problem statement…"
                  value={q.prompt}
                  onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                />
              </div>

              {/* MCQ Options */}
              {q.questionType === 'mcq' && (
                <div className="space-y-2">
                  <p className="block text-sm font-bold text-slate-600">
                    Answers · tick the correct one
                  </p>
                  {((q.options as MCQOption[]) || []).map((opt, optIdx) => {
                    const isCorrect = q.answerKey.correct_option_id === opt.id;
                    const letter = String.fromCharCode(65 + optIdx);
                    return (
                    <div key={opt.id} className={`flex items-center gap-3 px-3 py-2 rounded-xl border-2 ${isCorrect ? 'border-emerald-700 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
                      <span aria-hidden="true" className={`w-9 h-9 shrink-0 rounded-lg grid place-items-center font-extrabold ${isCorrect ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-ink'}`}>
                        {letter}
                      </span>
                      <input
                        type="radio"
                        name={`correct_mcq_${idx}`}
                        disabled={hasScoredAttempts}
                        checked={q.answerKey.correct_option_id === opt.id}
                        onChange={() =>
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, correct_option_id: opt.id },
                          })
                        }
                        className="w-5 h-5 text-primary focus:ring-primary cursor-pointer order-last"
                        aria-label={`${letter} is the correct answer`}
                        title="Mark as correct answer"
                      />
                      <input
                        type="text"
                        disabled={hasScoredAttempts}
                        aria-label={`Answer ${letter}`}
                        className={`flex-1 min-w-0 text-base border-0 bg-transparent px-1 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40 rounded-lg ${isCorrect ? 'font-bold' : ''}`}
                        placeholder={`Answer ${letter}`}
                        value={opt.text}
                        onChange={(e) => {
                          const newOpts = [...(q.options as MCQOption[])];
                          newOpts[optIdx] = { ...newOpts[optIdx], text: e.target.value };
                          updateQuestion(idx, { options: newOpts });
                        }}
                      />
                      {((q.options as MCQOption[]) || []).length > 2 && !hasScoredAttempts && (
                        <button
                          type="button"
                          onClick={() => {
                            const newOpts = ((q.options as MCQOption[]) || []).filter(
                              (_, oIdx) => oIdx !== optIdx,
                            );
                            updateQuestion(idx, { options: newOpts });
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isCorrect && <span className="text-sm font-extrabold text-emerald-800 shrink-0">Correct answer</span>}
                    </div>
                    );
                  })}
                  {!hasScoredAttempts && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        const newId = `opt_${Date.now()}`;
                        const newOpts = [
                          ...((q.options as MCQOption[]) || []),
                          { id: newId, text: '' },
                        ];
                        updateQuestion(idx, { options: newOpts });
                      }}
                    >
                      Add a choice
                    </Button>
                  )}
                </div>
              )}

              {/* True / False */}
              {q.questionType === 'true_false' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-2">
                    The right answer:
                  </label>
                  <div className="flex gap-4">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="radio"
                        name={`tf_${idx}`}
                        disabled={hasScoredAttempts}
                        checked={q.answerKey.correct === true}
                        onChange={() =>
                          updateQuestion(idx, { answerKey: { ...q.answerKey, correct: true } })
                        }
                        className="w-4 h-4 text-primary focus:ring-primary"
                      />
                      True
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="radio"
                        name={`tf_${idx}`}
                        disabled={hasScoredAttempts}
                        checked={q.answerKey.correct === false}
                        onChange={() =>
                          updateQuestion(idx, { answerKey: { ...q.answerKey, correct: false } })
                        }
                        className="w-4 h-4 text-primary focus:ring-primary"
                      />
                      False
                    </label>
                  </div>
                </div>
              )}

              {(q.questionType === 'mcq' || q.questionType === 'true_false') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Why (pupils see this after they finish)</label>
                  <textarea
                    className="w-full text-sm border border-slate-200 rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                    rows={2}
                    maxLength={300}
                    disabled={hasScoredAttempts}
                    placeholder="e.g. Change 1/2 to 2/4 first, then add: 2/4 + 1/4 = 3/4."
                    value={typeof q.answerKey.explanation === 'string' ? q.answerKey.explanation : ''}
                    onChange={(e) => updateQuestion(idx, { answerKey: { ...q.answerKey, explanation: e.target.value } })}
                  />
                </div>
              )}

              {/* Matching */}
              {q.questionType === 'matching' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Pairs to match (left goes with right):
                  </label>
                  {((q.answerKey.correct_pairs as MatchingPair[]) || []).map((pair, pIdx) => (
                    <div key={pIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={hasScoredAttempts}
                        className="flex-1 text-sm border border-slate-200 rounded-xl px-3 py-1.5"
                        placeholder="Left item (e.g. Herbivore)"
                        value={pair.left}
                        onChange={(e) => {
                          const newPairs = [...(q.answerKey.correct_pairs as MatchingPair[])];
                          newPairs[pIdx] = { ...newPairs[pIdx], left: e.target.value };
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, correct_pairs: newPairs },
                          });
                        }}
                      />
                      <span className="text-slate-400 font-bold">↔</span>
                      <input
                        type="text"
                        disabled={hasScoredAttempts}
                        className="flex-1 text-sm border border-slate-200 rounded-xl px-3 py-1.5"
                        placeholder="Right item (e.g. Eats plants only)"
                        value={pair.right}
                        onChange={(e) => {
                          const newPairs = [...(q.answerKey.correct_pairs as MatchingPair[])];
                          newPairs[pIdx] = { ...newPairs[pIdx], right: e.target.value };
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, correct_pairs: newPairs },
                          });
                        }}
                      />
                      {((q.answerKey.correct_pairs as MatchingPair[]) || []).length > 2 &&
                        !hasScoredAttempts && (
                          <button
                            type="button"
                            onClick={() => {
                              const newPairs = (
                                q.answerKey.correct_pairs as MatchingPair[]
                              ).filter((_, oIdx) => oIdx !== pIdx);
                              updateQuestion(idx, {
                                answerKey: { ...q.answerKey, correct_pairs: newPairs },
                              });
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  ))}
                  {!hasScoredAttempts && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        const newPairs = [
                          ...((q.answerKey.correct_pairs as MatchingPair[]) || []),
                          { left: '', right: '' },
                        ];
                        updateQuestion(idx, {
                          answerKey: { ...q.answerKey, correct_pairs: newPairs },
                        });
                      }}
                    >
                      Add Pair
                    </Button>
                  )}
                </div>
              )}

              {/* Short Answer */}
              {q.questionType === 'short_answer' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Accepted answers (one per box):
                  </label>
                  {((q.answerKey.accepted as string[]) || []).map((ans, aIdx) => (
                    <div key={aIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={hasScoredAttempts}
                        className="flex-1 text-sm border border-slate-200 rounded-xl px-3 py-1.5"
                        placeholder="e.g. 56 or fifty-six"
                        value={ans}
                        onChange={(e) => {
                          const newAns = [...(q.answerKey.accepted as string[])];
                          newAns[aIdx] = e.target.value;
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, accepted: newAns },
                          });
                        }}
                      />
                      {((q.answerKey.accepted as string[]) || []).length > 1 && !hasScoredAttempts && (
                        <button
                          type="button"
                          onClick={() => {
                            const newAns = (q.answerKey.accepted as string[]).filter(
                              (_, oIdx) => oIdx !== aIdx,
                            );
                            updateQuestion(idx, {
                              answerKey: { ...q.answerKey, accepted: newAns },
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1">
                    {!hasScoredAttempts && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => {
                          const newAns = [...((q.answerKey.accepted as string[]) || []), ''];
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, accepted: newAns },
                          });
                        }}
                      >
                        Add Alternate Answer
                      </Button>
                    )}
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={hasScoredAttempts}
                        checked={Boolean(q.answerKey.case_sensitive)}
                        onChange={(e) =>
                          updateQuestion(idx, {
                            answerKey: { ...q.answerKey, case_sensitive: e.target.checked },
                          })
                        }
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      Case sensitive
                    </label>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {/* Add question toolbar */}
        {!hasScoredAttempts && (
          <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 border border-dashed border-slate-300 rounded-2xl justify-center">
            <span className="text-xs font-bold text-slate-500 mr-2 uppercase tracking-wide">
              Add a question:
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => addQuestion('mcq')}
            >
              Multiple Choice
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => addQuestion('true_false')}
            >
              True / False
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => addQuestion('matching')}
            >
              Matching Pairs
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => addQuestion('short_answer')}
            >
              Short Answer
            </Button>
          </div>
        )}
      </div>

      {aiDrafted && !hasScoredAttempts && (
        <label className="flex items-start gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-950 cursor-pointer">
          <input type="checkbox" className="mt-0.5 w-4 h-4" checked={aiChecked} onChange={(e) => { setAiChecked(e.target.checked); setIsDirty(true); }} />
          <span>I have checked every question, the right answers and the explanations. They are right for my class.</span>
        </label>
      )}

      {/* Bottom action bar */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={handleCancel}
          className="text-sm font-semibold text-slate-600 hover:underline cursor-pointer"
        >
          Cancel
        </button>
        <div className="flex items-center gap-2">
          {!isPublished && (
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => handleSave(false)}
            >
              Save draft
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={isSaving}
            onClick={() => handleSave(true)}
          >
            {isPublished ? 'Save changes' : 'Publish'}
          </Button>
        </div>
      </div>

      {/* Interactive Practice Preview Modal */}
      {showPreviewModal && (() => {
        const quizItems = questions.map((q, idx) => ({
          questionId: q.id || `temp_q_${idx}`,
          marks: Number(q.marks) || 1,
        }));
        const quizQuestions: QuizQuestion[] = questions.map((q, idx) => ({
          id: q.id || `temp_q_${idx}`,
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options,
          answerKey: q.answerKey,
          defaultMarks: Number(q.marks) || 1,
        }));
        const liveScore = scoreQuiz(quizQuestions, quizItems, previewAnswers);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                      Teacher Practice Mode — No grades recorded
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{title || 'Untitled Quiz'}</h3>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowPreviewModal(false)}
                >
                  Close
                </Button>
              </div>

              {/* Live scoring bar */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-medium">Practice Score:</span>
                  <span className="ml-1.5 text-sm font-bold text-slate-900">
                    {liveScore.score} / {liveScore.maxScore} marks
                  </span>
                  <span className="ml-2 text-xs font-semibold text-primary">
                    ({Math.round((liveScore.score / (liveScore.maxScore || 1)) * 100)}%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowPreviewKeys((v) => !v)}
                  >
                    {showPreviewKeys ? 'Hide answers' : 'Show answers'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setPreviewAnswers({})}
                  >
                    Reset Answers
                  </Button>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                {instructions || 'Read each question and answer according to the directions.'}
              </p>

              <div className="space-y-4 py-2">
                {questions.map((q, idx) => {
                  const qid = q.id || `temp_q_${idx}`;
                  const ans = previewAnswers[qid] ?? {};
                  const itemResult = liveScore.breakdown[qid];

                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl border space-y-2.5 transition-colors ${
                        itemResult?.correct
                          ? 'border-emerald-200 bg-emerald-50/20'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {idx + 1}. {q.prompt ? <MathText text={q.prompt} /> : 'Untitled prompt'}
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            ({q.marks} {q.marks === 1 ? 'mark' : 'marks'})
                          </span>
                        </p>
                        {itemResult && (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              itemResult.correct
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {itemResult.points}/{itemResult.maxPoints}
                          </span>
                        )}
                      </div>

                      {/* MCQ in Practice */}
                      {q.questionType === 'mcq' && (
                        <div className="space-y-1.5 pl-2">
                          {((q.options as MCQOption[]) || []).map((opt) => (
                            <label
                              key={opt.id}
                              className="text-xs text-slate-700 flex items-center gap-2 cursor-pointer p-1 rounded hover:bg-slate-50"
                            >
                              <input
                                type="radio"
                                name={`preview_${qid}`}
                                checked={ans.optionId === opt.id || ans.option_id === opt.id}
                                onChange={() =>
                                  setPreviewAnswers((prev) => ({
                                    ...prev,
                                    [qid]: { optionId: opt.id, option_id: opt.id },
                                  }))
                                }
                              />
                              <span>{opt.text ? <MathText text={opt.text} /> : 'Empty option'}</span>
                              {showPreviewKeys && opt.id === q.answerKey.correct_option_id && (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                                  Key
                                </span>
                              )}
                            </label>
                          ))}
                        </div>
                      )}

                      {/* True / False in Practice */}
                      {q.questionType === 'true_false' && (
                        <div className="flex items-center gap-4 pl-2 text-xs text-slate-700">
                          {[true, false].map((val) => (
                            <label
                              key={String(val)}
                              className="flex items-center gap-1.5 cursor-pointer"
                            >
                              <input
                                type="radio"
                                name={`preview_${qid}`}
                                checked={ans.value === val}
                                onChange={() =>
                                  setPreviewAnswers((prev) => ({
                                    ...prev,
                                    [qid]: { value: val },
                                  }))
                                }
                              />
                              <span>{val ? 'True' : 'False'}</span>
                              {showPreviewKeys && q.answerKey.correct === val && (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                                  Key
                                </span>
                              )}
                            </label>
                          ))}
                        </div>
                      )}

                      {/* Matching in Practice */}
                      {q.questionType === 'matching' && (() => {
                        const pairs = (q.answerKey.correct_pairs as MatchingPair[]) || [];
                        const leftItems = pairs.map((p) => p.left).filter(Boolean);
                        const rightItems = pairs.map((p) => p.right).filter(Boolean);

                        return (
                          <div className="space-y-2 pl-2">
                            {leftItems.map((leftTerm, lIdx) => {
                              const cur =
                                (ans.pairs ?? []).find((x) => x.left === leftTerm)?.right ?? '';
                              return (
                                <div
                                  key={lIdx}
                                  className="flex items-center gap-2 text-xs text-slate-700"
                                >
                                  <span className="w-1/3 font-semibold truncate">{leftTerm}</span>
                                  <select
                                    className="flex-1 text-xs border border-slate-200 rounded-lg p-1.5 bg-white"
                                    value={cur}
                                    onChange={(e) => {
                                      const r = e.target.value;
                                      const pList = [
                                        ...(ans.pairs ?? []).filter((x) => x.left !== leftTerm),
                                      ];
                                      if (r) pList.push({ left: leftTerm, right: r });
                                      setPreviewAnswers((prev) => ({
                                        ...prev,
                                        [qid]: { pairs: pList },
                                      }));
                                    }}
                                  >
                                    <option value="">— Select match —</option>
                                    {rightItems.map((rOpt, rIdx) => (
                                      <option key={rIdx} value={rOpt}>
                                        {rOpt}
                                      </option>
                                    ))}
                                  </select>
                                  {showPreviewKeys && (
                                    <span className="text-[10px] text-emerald-700 font-semibold truncate">
                                      Key: {pairs.find((p) => p.left === leftTerm)?.right}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Short Answer in Practice */}
                      {q.questionType === 'short_answer' && (
                        <div className="space-y-1.5 pl-2">
                          <input
                            type="text"
                            className="w-full text-xs border border-slate-200 rounded-lg p-2"
                            placeholder="Type test answer…"
                            value={ans.text ?? ''}
                            onChange={(e) =>
                              setPreviewAnswers((prev) => ({
                                ...prev,
                                [qid]: { text: e.target.value },
                              }))
                            }
                          />
                          {showPreviewKeys && (
                            <p className="text-[10px] text-emerald-700 font-medium">
                              Accepted answers:{' '}
                              {((q.answerKey.accepted as string[]) || []).filter(Boolean).join(', ')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t flex justify-end">
                <Button type="button" onClick={() => setShowPreviewModal(false)}>
                  Done Practice Preview
                </Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
