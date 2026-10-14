import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { assignmentService } from './assignmentService';
import { observationService } from './observationService';
import {
  teachingAiService,
  type GroundedObservationDraft,
  type GroundedInterventionDraft,
} from './teachingAiService';
import { learningIntelligenceService } from '../intelligence/learningIntelligenceService';
import type {
  Assignment,
  StudentSubmission,
  ParticipationStatus,
  SubmissionStatus,
  ObservationType,
  WorkType,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { RubricMarkingPanel } from '../learning/RubricMarkingPanel';
import { gradebookService, type LearningRubric } from '../learning/gradebookService';
import { submissionService, type LearningSubmission } from '../learning/submissionService';
import { LoadingState } from '../../components/ui/LoadingState';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  X,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';

/** The uploaded-work journey uses the same assignment and human result domain. */
const AssignmentUploadedWork: React.FC<{
  assignment: Assignment;
  roster: StudentSubmission[];
  reviewerEmployeeId: string | null;
  writesBlocked: boolean;
  onReviewed: (studentId: string, score: number | null, feedback: string) => void;
}> = ({ assignment, roster, reviewerEmployeeId, writesBlocked, onReviewed }) => {
  const { user, role, schoolId } = useAuth();
  const [uploads, setUploads] = useState<LearningSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<LearningSubmission | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [loadedPhotos, setLoadedPhotos] = useState<Set<string>>(new Set());
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const alive = useRef(true);
  const selectionSequence = useRef(0);
  const savingRef = useRef(false);
  const scope = `${schoolId}:${assignment.id}:${user?.id}:${role}:${reviewerEmployeeId ?? ''}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const names = useMemo(() => new Map(roster.map(row => [row.studentId, row.studentName])), [roster]);
  const latest = useMemo(() => {
    const byPupil = new Map<string, LearningSubmission>();
    for (const item of uploads) {
      const previous = byPupil.get(item.studentId);
      if (!previous || item.attempt > previous.attempt ||
        (item.attempt === previous.attempt && (item.submittedAt ?? '') > (previous.submittedAt ?? ''))) byPupil.set(item.studentId, item);
    }
    return [...byPupil.values()];
  }, [uploads]);

  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    ++selectionSequence.current;
    setUploads([]); setSelected(null); setError(null); setSuccess(null); setLoading(true);
    if (!schoolId || assignment.schoolId !== schoolId || !['teacher', 'principal', 'admin'].includes(role)) {
      setError('This assignment could not be verified for your school and staff role.'); setLoading(false);
      return () => { cancelled = true; alive.current = false; };
    }
    submissionService.listForAssignment(assignment.id, schoolId)
      .then(rows => {
        if (cancelled) return;
        if (rows.some(row => row.schoolId !== schoolId || row.assignmentId !== assignment.id)) throw new Error('The uploaded work does not match this assignment and school.');
        setUploads(rows);
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Uploaded work could not be loaded.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; alive.current = false; ++selectionSequence.current; };
  }, [assignment.id, assignment.schoolId, schoolId, user?.id, role, reload]);

  const open = useCallback(async (work: LearningSubmission) => {
    if (savingRef.current) return;
    const sequence = ++selectionSequence.current;
    const expectedScope = currentScope.current;
    setSelected(work); setUrls({}); setLoadedPhotos(new Set()); setFileError(null); setLoadingFiles(true);
    setScore(''); setFeedback(''); setSaveError(null); setSuccess(null);
    try {
      const values = await Promise.all(work.attachments.map(async attachment =>
        [attachment.id, await submissionService.getAttachmentUrl(work, attachment)] as const));
      if (alive.current && sequence === selectionSequence.current && expectedScope === currentScope.current) setUrls(Object.fromEntries(values));
    } catch (err) {
      if (alive.current && sequence === selectionSequence.current && expectedScope === currentScope.current) {
        setFileError(err instanceof Error ? err.message : 'The uploaded files could not be opened.');
      }
    } finally {
      if (alive.current && sequence === selectionSequence.current && expectedScope === currentScope.current) setLoadingFiles(false);
    }
  }, []);

  const formal = assignment.evidenceTrack === 'formal_graded';
  const reviewable = selected && ['submitted', 'late', 'resubmitted', 'revision_requested'].includes(selected.state);
  const photosPending = selected?.attachments.some(file => file.kind === 'photo' && !loadedPhotos.has(file.id)) ?? false;
  const blocked = writesBlocked || !reviewerEmployeeId || loadingFiles || Boolean(fileError) || photosPending || saving || !selected || !names.get(selected.studentId);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (blocked || !selected || !reviewable || savingRef.current) return;
    const enteredScore = formal && score.trim() ? Number(score) : null;
    if (formal && (enteredScore === null || !Number.isFinite(enteredScore) || enteredScore < 0 || !Number.isFinite(Number(assignment.maxScore)) || Number(assignment.maxScore) <= 0 || enteredScore > Number(assignment.maxScore))) {
      setSaveError(`Enter a score between 0 and ${assignment.maxScore ?? 'the assignment maximum'}.`); return;
    }
    const work = selected;
    const expectedScope = currentScope.current;
    const sequence = selectionSequence.current;
    savingRef.current = true; setSaving(true); setSaveError(null); setSuccess(null);
    try {
      await submissionService.recordHumanReview({ schoolId: assignment.schoolId, assignmentId: assignment.id,
        studentId: work.studentId, submissionId: work.id, score: enteredScore, feedback: feedback.trim() });
      if (!alive.current || expectedScope !== currentScope.current || sequence !== selectionSequence.current) return;
      setUploads(previous => previous.map(item => item.id === work.id ? { ...item, state: 'reviewed' } : item));
      setSelected(previous => previous?.id === work.id ? { ...previous, state: 'reviewed' } : previous);
      onReviewed(work.studentId, enteredScore, feedback.trim());
      setSuccess('Uploaded work review saved.');
    } catch (err) {
      if (alive.current && expectedScope === currentScope.current && sequence === selectionSequence.current) setSaveError(err instanceof Error ? err.message : 'The review could not be saved.');
    } finally {
      savingRef.current = false;
      if (alive.current && expectedScope === currentScope.current) setSaving(false);
    }
  };

  return <Card>
    <CardHeader><CardTitle>Uploaded work</CardTitle><p className="text-sm text-slate-500">Open each pupil’s latest attempt, then record your review. Earlier attempts stay in the history.</p></CardHeader>
    <CardContent className="space-y-4">
      {loading ? <LoadingState label="Loading uploaded work…" /> : error ? <div role="alert" className="text-sm text-critical-text space-y-2"><p>{error}</p><Button variant="outline" onClick={() => setReload(value => value + 1)}>Retry uploaded work</Button></div> : latest.length === 0 ? <p className="text-sm text-slate-500">No uploaded work has been received for this assignment.</p> :
        <ul className="divide-y divide-line">{latest.map(work => <li key={work.id} className="py-3 flex flex-wrap justify-between items-center gap-3">
          <div><p className="font-semibold text-ink">{names.get(work.studentId) ?? 'Pupil name unavailable'}</p><p className="text-sm text-text-muted">Attempt {work.attempt} · {work.state === 'reviewed' ? 'Reviewed' : work.state === 'revision_requested' ? 'Revision requested' : 'Uploaded work'}{work.late ? ' · received late' : ''}</p></div>
          <Button variant="outline" disabled={saving} onClick={() => void open(work)} aria-label={`Open uploaded work for ${names.get(work.studentId) ?? 'pupil name unavailable'}`}>Open uploaded work</Button>
        </li>)}</ul>}
      {selected && <section aria-label="Selected uploaded work" className="rounded-xl border border-line p-4 space-y-4">
        <h3 className="font-semibold text-ink">{names.get(selected.studentId) ?? 'Pupil name unavailable'} · Attempt {selected.attempt}</h3>
        {selected.textBody && <p className="text-sm whitespace-pre-wrap text-ink">{selected.textBody}</p>}
        {loadingFiles && <LoadingState label="Opening private files…" />}
        {fileError && <div role="alert" className="text-sm text-critical-text space-y-2"><p>{fileError}</p><Button variant="outline" onClick={() => void open(selected)}>Retry files</Button></div>}
        <div className="space-y-3">{[...selected.attachments].sort((a, b) => a.sortOrder - b.sortOrder).map((file, index) => urls[file.id] && (file.kind === 'photo' ?
          <img key={`${selected.id}:${file.id}:${selectionSequence.current}`} src={urls[file.id]} alt={`${names.get(selected.studentId) ?? 'Pupil'} — uploaded photo ${index + 1}`} className="max-h-[32rem] max-w-full rounded-lg border border-line object-contain" onLoad={() => setLoadedPhotos(previous => new Set([...previous, file.id]))} onError={() => setFileError('This photo could not be loaded. Please retry before reviewing the work.')} /> :
          <a key={file.id} href={urls[file.id]} target="_blank" rel="noopener noreferrer" className="block min-h-11 text-primary underline">Open {file.kind} file {index + 1}</a>))}</div>
        {!selected.textBody && selected.attachments.length === 0 && <p className="text-sm text-warning-text">This attempt contains no text or files. Check with the pupil before recording a review.</p>}
        {reviewable && <form onSubmit={save} className="space-y-3">
          {formal && <label className="block text-sm font-semibold">Score for uploaded work<input type="number" min="0" max={assignment.maxScore ?? undefined} step="any" value={score} onChange={event => setScore(event.target.value)} className="block mt-1 w-28 px-3 py-2 border border-line-field rounded-lg" /></label>}
          <label className="block text-sm font-semibold">Feedback for uploaded work<textarea value={feedback} onChange={event => setFeedback(event.target.value)} className="block mt-1 w-full px-3 py-2 border border-line-field rounded-lg" rows={3} /></label>
          {!formal && <p className="text-sm text-text-muted">Record feedback for this homework. It does not receive a formal score.</p>}
          {saveError && <p role="alert" className="text-sm text-critical-text">{saveError}</p>}
          <Button type="submit" disabled={blocked} isLoading={saving}>Save uploaded work review</Button>
        </form>}
        {selected.state === 'reviewed' && <p className="text-sm text-success-text">This latest attempt is reviewed.</p>}
        {success && <p role="status" className="text-sm text-success-text">{success}</p>}
      </section>}
    </CardContent>
  </Card>;
};

export const AssignmentReviewPage: React.FC = () => {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const { schoolId, role, user } = useAuth();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick observation state
  const [activeObsStudent, setActiveObsStudent] = useState<StudentSubmission | null>(null);
  const [obsType, setObsType] = useState<ObservationType>('learning_progress');
  const [obsText, setObsText] = useState('');
  const [isSavingObs, setIsSavingObs] = useState(false);
  const [obsSuccessMsg, setObsSuccessMsg] = useState<string | null>(null);

  // AI Evidence Extraction & Next-Step Intervention state
  const [aiExtractSubmission, setAiExtractSubmission] = useState<StudentSubmission | null>(null);
  const [isExtractingAi, setIsExtractingAi] = useState(false);
  const [extractedObsDraft, setExtractedObsDraft] = useState<GroundedObservationDraft | null>(null);
  const [aiDraftObsType, setAiDraftObsType] = useState<ObservationType>('misconception');
  const [aiDraftObsText, setAiDraftObsText] = useState('');
  const [aiDraftFollowup, setAiDraftFollowup] = useState('');
  const [isApprovingObs, setIsApprovingObs] = useState(false);
  const [obsApprovedSuccess, setObsApprovedSuccess] = useState(false);

  // Intervention suggestion state
  const [isSuggestingIntervention, setIsSuggestingIntervention] = useState(false);
  const [interventionDraft, setInterventionDraft] = useState<GroundedInterventionDraft | null>(null);
  const [isAcceptingIntervention, setIsAcceptingIntervention] = useState(false);
  const [interventionSuccessMsg, setInterventionSuccessMsg] = useState<string | null>(null);
  // Phase C provenance: id of the teacher-approved observation grounding the
  // intervention accept path (linked as observation-type evidence).
  const [approvedObsId, setApprovedObsId] = useState<string | null>(null);

  // Authenticated teacher identity — resolved per school, never a demo constant.
  // Review, observation and intervention writes stay disabled until it resolves.
  const [myTeacherId, setMyTeacherId] = useState<string | null>(null);
  const [isResolvingIdentity, setIsResolvingIdentity] = useState(false);

  // P0 rubric marking (human only; deterministic total).
  const [rubrics, setRubrics] = useState<LearningRubric[]>([]);
  const [selectedRubricId, setSelectedRubricId] = useState<string | null>(null);
  const [markTarget, setMarkTarget] = useState<StudentSubmission | null>(null);

  const loadData = async () => {
    if (!assignmentId) return;
    try {
      setIsLoading(true);
      setError(null);
      const res = await assignmentService.getAssignmentDetail(assignmentId);
      if (!res) {
        setError('Assignment not found');
      } else {
        setAssignment(res.assignment);
        setSubmissions(res.submissions);
      }
      if (schoolId) {
        try {
          setRubrics(await gradebookService.listRubrics(schoolId));
        } catch (e) {
          console.warn('Rubrics unavailable on this assignment review:', e);
        }
      }
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load assignment detail');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [assignmentId]);

  useEffect(() => {
    const scopeSchoolId = assignment?.schoolId ?? schoolId;
    if (!scopeSchoolId) {
      setMyTeacherId(null);
      return;
    }
    let cancelled = false;
    setIsResolvingIdentity(true);
    resolveMyEmployeeId(scopeSchoolId)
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
  }, [assignment?.schoolId, schoolId]);

  const writesBlocked = isResolvingIdentity || !myTeacherId || !schoolId || assignment?.schoolId !== schoolId || !['teacher', 'principal', 'admin'].includes(role);

  const handleUpdateParticipation = async (subId: string, partStatus: ParticipationStatus) => {
    if (!myTeacherId) return;
    try {
      const updated = await assignmentService.updateSubmission(subId, { participationStatus: partStatus });
      setSubmissions((prev) => prev.map((s) => (s.id === subId ? updated : s)));
    } catch (err: any) {
      alert(err.message ?? 'Failed to update participation');
    }
  };

  const handleUpdateSubmissionStatus = async (subId: string, subStatus: SubmissionStatus) => {
    if (!myTeacherId) return;
    try {
      const updated = await assignmentService.updateSubmission(subId, { submissionStatus: subStatus });
      setSubmissions((prev) => prev.map((s) => (s.id === subId ? updated : s)));
    } catch (err: any) {
      alert(err.message ?? 'Failed to update submission status');
    }
  };

  const handleSaveReview = async (sub: StudentSubmission) => {
    if (!myTeacherId) return;
    try {
      const updated = await assignmentService.reviewSubmission(sub.id, {
        reviewStatus: 'reviewed',
        feedback: sub.teacherFeedback ?? undefined,
        score: sub.score,
        teacherId: myTeacherId,
      });
      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)));
    } catch (err: any) {
      alert(err.message ?? 'Failed to save review');
    }
  };

  const handleCreateObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeObsStudent || !assignment || !obsText.trim()) return;
    if (!myTeacherId) return;

    try {
      setIsSavingObs(true);
      await observationService.createObservation({
        schoolId: assignment.schoolId,
        studentId: activeObsStudent.studentId,
        teacherId: myTeacherId,
        classId: assignment.classId,
        streamId: assignment.streamId,
        subjectId: assignment.subjectId,
        assignmentId: assignment.id,
        observationType: obsType,
        observationText: obsText.trim(),
      });
      setIsSavingObs(false);
      setObsSuccessMsg(`Observation saved for ${activeObsStudent.studentName}!`);
      setTimeout(() => {
        setObsSuccessMsg(null);
        setActiveObsStudent(null);
        setObsText('');
      }, 1500);
    } catch (err: any) {
      setIsSavingObs(false);
      alert(err.message ?? 'Failed to record observation');
    }
  };

  const handleOpenAiExtract = async (sub: StudentSubmission) => {
    if (!assignment || !myTeacherId) return;
    setAiExtractSubmission(sub);
    setIsExtractingAi(true);
    setObsApprovedSuccess(false);
    setApprovedObsId(null);
    setInterventionDraft(null);
    setInterventionSuccessMsg(null);

    try {
      const draft = await teachingAiService.extractObservationDraftFromWork({
        assignmentTitle: assignment.title,
        objectiveCode: assignment.curriculumObjectiveCode || '5Nn.01',
        objectiveDescription: assignment.curriculumObjectiveTitle || 'Cambridge Primary standard',
        workType: sub.workType || 'notebook',
        workSummary:
          sub.workSummary ||
          (sub.teacherFeedback ? `Work notes: ${sub.teacherFeedback}` : 'Student completed workbook exercises with step-by-step working.'),
        // Phase A2 tenant grounding: edge requires + validates each ID against caller's school.
        schoolId: assignment.schoolId,
        teacherId: myTeacherId,
        classId: assignment.classId ?? null,
        streamId: assignment.streamId ?? null,
        subjectId: assignment.subjectId,
        studentId: sub.studentId,
        resourceIds: assignment.resourceIdUsed ? [assignment.resourceIdUsed] : [],
      });

      setExtractedObsDraft(draft);
      setAiDraftObsType(draft.observationType);
      setAiDraftObsText(draft.observationText);
      setAiDraftFollowup(draft.suggestedFollowupFocus || '');
    } catch (err: any) {
      alert(err?.message ?? 'Failed to extract observation draft');
    } finally {
      setIsExtractingAi(false);
    }
  };

  const handleApproveObservation = async () => {
    if (!aiExtractSubmission || !assignment || !aiDraftObsText.trim()) return;
    if (!myTeacherId) return;

    try {
      setIsApprovingObs(true);
      const savedObs = await observationService.createObservation({
        schoolId: assignment.schoolId,
        studentId: aiExtractSubmission.studentId,
        teacherId: myTeacherId,
        classId: assignment.classId,
        streamId: assignment.streamId,
        subjectId: assignment.subjectId,
        assignmentId: assignment.id,
        observationType: aiDraftObsType,
        observationText: aiDraftObsText.trim(),
      });

      // Phase C provenance: capture the saved observation id so the
      // intervention accept path links [{observation: obsId}, {submission}].
      setApprovedObsId(savedObs.id);
      setObsApprovedSuccess(true);
    } catch (err: any) {
      alert(err?.message ?? 'Failed to record approved observation');
    } finally {
      setIsApprovingObs(false);
    }
  };

  const handleRequestInterventionSuggestion = async () => {
    if (!aiExtractSubmission || !assignment || !myTeacherId) return;
    try {
      setIsSuggestingIntervention(true);
      const draft = await teachingAiService.suggestInterventionFromEvidence({
        studentId: aiExtractSubmission.studentId,
        curriculumObjective: assignment.curriculumObjectiveCode || '5Nn.01',
        approvedObservationSnippets: [aiDraftObsText],
        // Phase A2 tenant grounding: edge requires + validates each ID against caller's school.
        schoolId: assignment.schoolId,
        teacherId: myTeacherId,
        classId: assignment.classId ?? null,
        streamId: assignment.streamId ?? null,
        subjectId: assignment.subjectId,
        resourceIds: assignment.resourceIdUsed ? [assignment.resourceIdUsed] : [],
      });
      setInterventionDraft(draft);
    } catch (err: any) {
      alert(err?.message ?? 'Failed to suggest intervention');
    } finally {
      setIsSuggestingIntervention(false);
    }
  };

  const handleAcceptIntervention = async () => {
    if (!aiExtractSubmission || !assignment || !interventionDraft || !myTeacherId) return;
    try {
      setIsAcceptingIntervention(true);
      const targetDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      // Phase C provenance: link the approved observation (when present) plus
      // the grounding submission. Created as draft, then explicitly activated
      // — never a direct status:'active' create.
      const evidence: Array<{ type: 'observation' | 'submission'; id: string }> = [];
      if (approvedObsId) {
        evidence.push({ type: 'observation', id: approvedObsId });
      }
      evidence.push({ type: 'submission', id: aiExtractSubmission.id });
      const { interventionId } = await learningIntelligenceService.createIntervention(
        {
          schoolId: assignment.schoolId,
          studentId: aiExtractSubmission.studentId,
          teacherId: myTeacherId,
          classId: assignment.classId!,
          streamId: assignment.streamId,
          subjectId: assignment.subjectId!,
          learningArea: interventionDraft.learningArea,
          topicName: interventionDraft.topicName,
          reason: interventionDraft.reason,
          strategyAction: interventionDraft.strategyAction,
          targetOutcome: interventionDraft.targetOutcome,
          targetDate,
          status: 'draft', // Explicit teacher approval gate below
        },
        evidence
      );
      await learningIntelligenceService.activateIntervention(interventionId, myTeacherId);
      setInterventionSuccessMsg('Intervention accepted & active! Grounded evidence will appear in your next Lesson Cockpit briefing.');
    } catch (err: any) {
      alert(err?.message ?? 'Failed to accept intervention');
    } finally {
      setIsAcceptingIntervention(false);
    }
  };

  if (isLoading) {
    return <LoadingState label="Loading assignment review..." />;
  }

  if (error || !assignment) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm mb-4">
          {error ?? 'Assignment not found'}
        </div>
        <Link to="/teaching/assignments" className="text-primary text-sm font-medium hover:underline">
          &larr; Back to Assignments
        </Link>
      </div>
    );
  }

  const isFormal = assignment.evidenceTrack === 'formal_graded';

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 py-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/teaching/assignments" className="hover:text-slate-800">
          Assignments
        </Link>
        <span>&bull;</span>
        <span className="text-slate-800 font-medium">{assignment.title}</span>
      </div>

      {/* Fail-closed identity gate: writes disabled until the teacher id resolves. */}
      {isResolvingIdentity && (
        <div className="p-3 bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded-lg">
          Resolving your teacher identity for this school...
        </div>
      )}
      {!isResolvingIdentity && !myTeacherId && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
          <span className="font-bold">Sign in / resolve identity to review work.</span>{' '}
          Your teacher identity could not be resolved for this school, so reviews, observations
          and interventions are disabled. No demo teacher is assumed.
        </div>
      )}

      {/* Header Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  isFormal ? 'bg-indigo-100 text-indigo-800' : 'bg-surface-tint text-primary border border-primary/20'
                }`}
              >
                {isFormal ? 'Formal Graded Assessment' : 'Diagnostic Learning Evidence'}
              </span>
              <span className="text-xs text-slate-400 font-medium uppercase">
                {assignment.submissionType}
              </span>
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              {assignment.title}
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              Class: <span className="font-semibold text-slate-700">{assignment.className} {assignment.streamName ? `• ${assignment.streamName}` : ''}</span> &bull;{' '}
              Subject: <span className="font-semibold text-slate-700">{assignment.subjectName ?? 'General'}</span> &bull;{' '}
              Due Date: <span className="font-semibold text-slate-700">{assignment.dueDate}</span>
              {isFormal && assignment.maxScore && (
                <span className="ml-2 font-semibold text-indigo-700">
                  (Max: {assignment.maxScore} pts)
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/teaching/assignments">
              <Button variant="outline" size="sm">
                &larr; All Assignments
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-0">
          <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-700 border border-slate-200">
            <span className="font-bold text-slate-900">Instructions: </span>
            {assignment.instructions}
          </div>

          {/* Metrics summary bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-center">
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
              <p className="text-xs text-slate-500 font-medium">Expected</p>
              <p className="text-lg font-bold text-slate-800">{assignment.expectedCount ?? 0}</p>
            </div>
            <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100">
              <p className="text-xs text-emerald-700 font-medium">Submitted</p>
              <p className="text-lg font-bold text-emerald-800">{assignment.submittedCount ?? 0}</p>
            </div>
            <div className="p-2.5 bg-red-50 rounded-lg border border-red-100">
              <p className="text-xs text-red-700 font-medium">Missing</p>
              <p className="text-lg font-bold text-red-800">{assignment.missingCount ?? 0}</p>
            </div>
            <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-100">
              <p className="text-xs text-amber-700 font-medium">Excused / Exempt</p>
              <p className="text-lg font-bold text-amber-800">{assignment.excusedCount ?? 0}</p>
            </div>
            <div className="p-2.5 bg-surface-tint/60 rounded-lg border border-primary/20">
              <p className="text-xs text-primary font-medium">Reviewed</p>
              <p className="text-lg font-bold text-primary">{assignment.reviewedCount ?? 0}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* P0/P2A-3 rubric marking — human taps levels; total is deterministic sum */}
      {markTarget && rubrics.length > 0 && schoolId && myTeacherId && (
        <>
          {rubrics.length > 1 && (
            <select
              className="mb-2 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              value={selectedRubricId ?? rubrics[0].id}
              onChange={(e) => setSelectedRubricId(e.target.value)}
              aria-label="Choose rubric"
            >
              {rubrics.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          )}
          <RubricMarkingPanel
            schoolId={schoolId}
            studentId={markTarget.studentId}
            markedBy={myTeacherId}
            rubric={rubrics.find((r) => r.id === (selectedRubricId ?? rubrics[0].id)) ?? rubrics[0]}
            assignmentId={assignmentId ?? null}
            onRecorded={() => setMarkTarget(null)}
          />
        </>
      )}

      {/* Roster Review Grid */}
      <AssignmentUploadedWork key={`${schoolId}:${assignment.id}:${user?.id}`} assignment={assignment} roster={submissions}
        reviewerEmployeeId={myTeacherId} writesBlocked={writesBlocked}
        onReviewed={(studentId, score, feedback) => setSubmissions(previous => previous.map(row => row.studentId === studentId
          ? { ...row, teacherReviewStatus: 'reviewed', score, teacherFeedback: feedback } : row))} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold text-slate-900">
            Class Submissions Roster ({submissions.length} Students)
          </CardTitle>
          <p className="text-xs text-slate-500">
            Review student work, mark submission state, record teacher feedback and authoritative scores.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-y border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-3">Participation</th>
                  <th className="py-3 px-3">Submission Status</th>
                  <th className="py-3 px-3">Work Reference</th>
                  {isFormal && <th className="py-3 px-3">Score</th>}
                  <th className="py-3 px-3">Teacher Feedback</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => {
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Student Info */}
                      <td className="py-3 px-4">
                        <Link
                          to={`/students/${sub.studentId}`}
                          className="font-semibold text-slate-900 hover:text-primary underline-offset-2 hover:underline"
                        >
                          {sub.studentName ?? 'Student'}
                        </Link>
                        <p className="text-[10px] text-slate-400 mt-0.5">{sub.admissionNumber}</p>
                      </td>

                      {/* Participation Status */}
                      <td className="py-3 px-3">
                        <select
                          value={sub.participationStatus}
                          disabled={writesBlocked}
                          onChange={(e) =>
                            handleUpdateParticipation(sub.id, e.target.value as ParticipationStatus)
                          }
                          className="px-2 py-1 border border-slate-200 rounded text-xs bg-white focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/50"
                        >
                          <option value="expected">Expected</option>
                          <option value="excused">Excused</option>
                          <option value="not_required">Not Required</option>
                        </select>
                      </td>

                      {/* Submission Status */}
                      <td className="py-3 px-3">
                        <select
                          value={sub.submissionStatus}
                          disabled={writesBlocked}
                          onChange={(e) =>
                            handleUpdateSubmissionStatus(sub.id, e.target.value as SubmissionStatus)
                          }
                          className="px-2 py-1 border border-slate-200 rounded text-xs bg-white focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/50 font-medium"
                        >
                          <option value="pending">Pending</option>
                          <option value="submitted">Submitted</option>
                          <option value="late">Late</option>
                          <option value="missing">Missing</option>
                        </select>
                      </td>

                      {/* Work Reference */}
                      <td className="py-3 px-3 max-w-xs space-y-1">
                        <select
                          value={sub.workType || 'notebook'}
                          onChange={(e) => {
                            const val = e.target.value as WorkType;
                            setSubmissions((prev) =>
                              prev.map((s) => (s.id === sub.id ? { ...s, workType: val } : s))
                            );
                          }}
                          className="w-full px-1.5 py-0.5 border border-slate-200 rounded text-[11px] bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/50"
                        >
                          <option value="notebook">Physical Notebook</option>
                          <option value="written">Written Sheet</option>
                          <option value="photo_reference">Photo Reference</option>
                          <option value="file_reference">File / Document</option>
                        </select>
                        <input
                          type="text"
                          value={sub.workSummary ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSubmissions((prev) =>
                              prev.map((s) => (s.id === sub.id ? { ...s, workSummary: val } : s))
                            );
                          }}
                          placeholder="e.g. Workbook Page 42, fraction diagrams"
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/50"
                        />
                      </td>

                      {/* Score (Formal Graded Only) */}
                      {isFormal && (
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max={assignment.maxScore ?? 100}
                              value={sub.score ?? ''}
                              onChange={(e) => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                setSubmissions((prev) =>
                                  prev.map((s) => (s.id === sub.id ? { ...s, score: val } : s))
                                );
                              }}
                              className="w-14 px-2 py-1 border border-slate-200 rounded text-xs text-center font-bold focus:outline-none focus:ring-1 focus:ring-indigo-600"
                            />
                            <span className="text-slate-400 text-[10px]">
                              /{assignment.maxScore ?? 100}
                            </span>
                          </div>
                        </td>
                      )}

                      {/* Teacher Feedback */}
                      <td className="py-3 px-3 max-w-xs">
                        <input
                          type="text"
                          value={sub.teacherFeedback ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSubmissions((prev) =>
                              prev.map((s) => (s.id === sub.id ? { ...s, teacherFeedback: val } : s))
                            );
                          }}
                          placeholder="Feedback comment..."
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/50"
                        />
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleSaveReview(sub)}
                            disabled={writesBlocked}
                            className="text-[11px] h-7 px-2"
                          >
                            Save
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setMarkTarget(sub)}
                            disabled={writesBlocked || rubrics.length === 0}
                            className="text-[11px] h-7 px-2"
                            title={rubrics.length === 0 ? 'No rubric configured for this school' : 'Mark with rubric'}
                          >
                            Rubric
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setActiveObsStudent(sub);
                              setObsText('');
                            }}
                            disabled={writesBlocked}
                            className="text-[11px] h-7 px-2 text-slate-700 hover:bg-slate-100"
                          >
                            + Obs
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenAiExtract(sub)}
                            disabled={writesBlocked}
                            className="text-[11px] h-7 px-2 border-primary/20 text-primary bg-surface-tint hover:bg-surface-tint/80 flex items-center gap-1 font-semibold"
                          >
                            <Sparkles className="w-3 h-3 text-primary shrink-0" />
                            AI Evidence
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Manual Quick Observation Modal Drawer */}
      {activeObsStudent && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200 animate-in fade-in zoom-in-95">
            <div>
              <p className="text-xs font-semibold text-primary uppercase tracking-wider">
                Capture Classroom Evidence
              </p>
              <h3 className="text-lg font-bold text-slate-900">
                Teacher Observation: {activeObsStudent.studentName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record qualitative diagnostic evidence directly into the student&apos;s academic record.
              </p>
            </div>

            {obsSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg font-medium">
                {obsSuccessMsg}
              </div>
            )}

            <form onSubmit={handleCreateObservation} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observation Category
                </label>
                <select
                  value={obsType}
                  onChange={(e) => setObsType(e.target.value as ObservationType)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                >
                  <option value="learning_progress">Learning Progress / General</option>
                  <option value="misconception">Misconception / Obstacle</option>
                  <option value="strength">Notable Strength / Insight</option>
                  <option value="support_need">Support Need / Intervention</option>
                  <option value="participation">Classroom Participation</option>
                  <option value="behaviour">Learning Behaviour</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observation Text
                </label>
                <textarea
                  rows={3}
                  value={obsText}
                  onChange={(e) => setObsText(e.target.value)}
                  placeholder="e.g. Demonstrated strong spatial reasoning when resolving fraction pieces..."
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveObsStudent(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSavingObs || writesBlocked}
                >
                  {isSavingObs ? 'Saving...' : 'Save Observation'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Evidence Extraction & Next-Step Intervention Modal */}
      {aiExtractSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-accent shrink-0" />
                <div>
                  <h3 className="text-base font-bold">AI Evidence Extraction & Next Steps</h3>
                  <p className="text-[11px] text-slate-300">
                    Student: {aiExtractSubmission.studentName} ({aiExtractSubmission.admissionNumber})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiExtractSubmission(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto text-xs flex-1">
              {/* Mandatory Inviolable Governance Banner */}
              <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-lg flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-purple-700 shrink-0" />
                <span className="text-[11px] font-semibold text-purple-900">
                  Strictly Qualitative Evidence &bull; No AI Grading, Marks, or Diagnostic Labels
                </span>
              </div>

              {/* Context Summary */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-slate-700">
                <p>
                  <strong>Curriculum Objective:</strong>{' '}
                  <span className="font-mono text-primary font-bold">
                    {assignment.curriculumObjectiveCode || '5Nn.01'}
                  </span>{' '}
                  — {assignment.curriculumObjectiveTitle || 'Cambridge Primary Standard'}
                </p>
                <p>
                  <strong>Student Work Reference:</strong>{' '}
                  <span className="text-slate-900 font-medium">
                    {aiExtractSubmission.workType} &bull; {aiExtractSubmission.workSummary || 'Workbook exercises completed'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Based on teacher-entered work summary (text only — no photo or vision analysis).
                </p>
              </div>

              {/* Extraction State */}
              {isExtractingAi ? (
                <div className="p-8 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-slate-600 font-medium">
                    Extracting qualitative observations from the teacher-entered work summary...
                  </p>
                </div>
              ) : extractedObsDraft ? (
                <div className="space-y-3">
                  {/* Observation Draft Form */}
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-amber-900 font-bold">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Qualitative Observation Draft (Teacher Controlled)</span>
                      </div>
                      <span className="text-[10px] uppercase font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                        Requires Approval
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Observation Classification
                      </label>
                      <select
                        value={aiDraftObsType}
                        onChange={(e) => setAiDraftObsType(e.target.value as ObservationType)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
                      >
                        <option value="misconception">Misconception / Conceptual Friction</option>
                        <option value="learning_progress">Learning Progress / Mastery</option>
                        <option value="strength">Notable Mathematical Insight</option>
                        <option value="support_need">Scaffolding / Support Need</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Observation Text (Edit freely before approving)
                      </label>
                      <textarea
                        rows={3}
                        value={aiDraftObsText}
                        onChange={(e) => setAiDraftObsText(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 font-normal leading-relaxed"
                      />
                    </div>

                    {aiDraftFollowup && (
                      <div className="p-2 bg-white/80 border border-amber-200/80 rounded-lg flex items-start gap-2 text-slate-700">
                        <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="text-slate-900">Suggested Retrieval Focus:</strong>
                          <p className="text-[11px] text-slate-600">{aiDraftFollowup}</p>
                        </div>
                      </div>
                    )}

                    {obsApprovedSuccess ? (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-2 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Observation approved & recorded in student&apos;s longitudinal profile!</span>
                      </div>
                    ) : (
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isApprovingObs || !aiDraftObsText.trim() || writesBlocked}
                          onClick={handleApproveObservation}
                        >
                          {isApprovingObs ? 'Recording...' : 'Approve & Record Evidence'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* AI Next-Step Intervention Loop (Appears when misconception or friction identified) */}
                  {(aiDraftObsType === 'misconception' || aiDraftObsType === 'support_need' || obsApprovedSuccess) && (
                    <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-indigo-950 font-bold">
                          <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span>AI-Suggested Targeted Next Step</span>
                        </div>
                        {!interventionDraft && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isSuggestingIntervention || writesBlocked}
                            onClick={handleRequestInterventionSuggestion}
                            className="text-[11px] h-7 px-2.5 border-indigo-300 text-indigo-800 bg-white hover:bg-indigo-50"
                          >
                            <Sparkles className="w-3 h-3 text-indigo-600 mr-1" />
                            {isSuggestingIntervention ? 'Analyzing...' : 'Suggest Next Step'}
                          </Button>
                        )}
                      </div>

                      {interventionSuccessMsg && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-2 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{interventionSuccessMsg}</span>
                        </div>
                      )}

                      {interventionDraft && !interventionSuccessMsg && (
                        <div className="p-3 bg-white rounded-lg border border-indigo-200 space-y-2.5">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400">Strategy Action</span>
                            <textarea
                              rows={2}
                              value={interventionDraft.strategyAction}
                              onChange={(e) =>
                                setInterventionDraft({ ...interventionDraft, strategyAction: e.target.value })
                              }
                              className="w-full mt-0.5 px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-600"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400">Target Outcome</span>
                            <input
                              type="text"
                              value={interventionDraft.targetOutcome}
                              onChange={(e) =>
                                setInterventionDraft({ ...interventionDraft, targetOutcome: e.target.value })
                              }
                              className="w-full mt-0.5 px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-600"
                            />
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] text-slate-500 italic">
                              Status: Draft &bull; 14-day duration
                            </span>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isAcceptingIntervention || writesBlocked}
                              onClick={handleAcceptIntervention}
                              className="bg-indigo-700 hover:bg-indigo-800 text-white font-medium"
                            >
                              {isAcceptingIntervention ? 'Accepting...' : 'Accept Intervention'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAiExtractSubmission(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
