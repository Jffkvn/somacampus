import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FileText, FileDown, Printer, Sparkles, Save, RotateCcw, Upload } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { useSchoolIdentity } from '@/lib/useSchoolIdentity';
import { resolveMyEmployeeId } from '../auth/identity';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { classYearNumber, teachingCurriculumService, type TeachingChoice } from '../curriculum/teachingCurriculumService';
import { resourceLibraryService, type AcademicResource, type ResourceRemovalRequest } from './resourceLibraryService';
import { ResourceRemovalControls } from './ResourceRemovalControls';
import { WorksheetBuilder } from './WorksheetBuilder';
import { downloadWorksheetPdf } from './worksheetPdf';
import { worksheetService, WORKSHEET_QUESTION_KINDS, type WorksheetQuestionKind } from './worksheetService';
import { teachingFileService, WORKSHEET_FILE_ACCEPT } from './teachingFileService';
import { WorksheetDraftSchema, printWorksheet, questionsMissingPictures, restoreWorksheet, worksheetPrintHtml, type WorksheetDraft } from './worksheetDomain';
import type { LearningObjective } from '@/types/domain';

const isKindergarten = (level: string) => /^(kindergarten|kg|nursery|reception|early years)\b/i.test(level.trim());
const levels = ['Kindergarten', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6'];
const KIND_LABELS: Record<WorksheetQuestionKind, string> = {
  short: 'Short answer', choices: 'Circle the answer', fill: 'Fill in the blank', truefalse: 'True or false',
  match: 'Match', label: 'Label the diagram', draw: 'Draw',
};
const field = 'mt-1 w-full p-2 rounded-lg border border-line bg-surface';
const step = 'text-xs font-bold uppercase tracking-wider text-primary';
const isWorksheet = (r: AcademicResource) => r.tags.includes('topic-worksheet') || r.tags.includes('uploaded-worksheet');
export const WorksheetsPage: React.FC = () => {
  const { schoolId, fullName, role, user } = useAuth();
  const school = useSchoolIdentity();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // Opened from New homework → On paper: the class and subject come with it, and the saved
  // worksheet can go straight back to the homework.
  const forHomework = params.get('for') === 'homework';
  const [savedResourceId, setSavedResourceId] = useState<string | null>(null);
  const [classLabel, setClassLabel] = useState('');
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [choices, setChoices] = useState<TeachingChoice[]>([]);
  const [choiceKey, setChoiceKey] = useState('');
  const [level, setLevel] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState(params.get('topic') ?? '');
  const [difficulty, setDifficulty] = useState<'simple' | 'standard' | 'challenge'>('standard');
  const [questionCount, setQuestionCount] = useState(5);
  const [figureCount, setFigureCount] = useState(0);
  const [kinds, setKinds] = useState<WorksheetQuestionKind[]>(['short', 'choices']);
  const [note, setNote] = useState('');
  const [sheetTitle, setSheetTitle] = useState('');
  const [answerGuide, setAnswerGuide] = useState(true);
  const [objectives, setObjectives] = useState<LearningObjective[]>([]);
  const [objectiveId, setObjectiveId] = useState('');
  const [pictureUrls, setPictureUrls] = useState<Record<string, string>>({});
  const [draftNotice, setDraftNotice] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadRights, setUploadRights] = useState(false);
  const [draft, setDraft] = useState<WorksheetDraft | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [savedKey, setSavedKey] = useState('');
  const [resources, setResources] = useState<AcademicResource[]>([]);
  const [removals, setRemovals] = useState<Record<string, ResourceRemovalRequest>>({});
  const [error, setError] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const canPrepare = ['teacher', 'admin', 'principal', 'director'].includes(role);
  const operationRef = useRef(0);
  const requestKey = `${schoolId}:${user?.id ?? ''}:${role}:${choiceKey}:${level}:${subject}:${topic}:${difficulty}:${questionCount}:${figureCount}:${kinds.join(',')}:${note}:${objectiveId}:${answerGuide}:${sheetTitle}`;
  const currentKey = useRef(requestKey); currentKey.current = requestKey;
  const leadership = ['admin', 'principal', 'director'].includes(role);
  useEffect(() => {
    let cancelled = false;
    operationRef.current += 1;
    setTeacherId(null); setChoices([]); setResources([]); setSetupError(null); setDraft(null); setReviewed(false);
    setChoiceKey(''); setLevel(''); setSubject(''); setMessage(''); setError(null); setBusy(false);
    if (!schoolId || !canPrepare) return;
    (async () => {
      const id = await resolveMyEmployeeId(schoolId);
      if (!id) throw new Error('Your staff account is not linked to this school. Ask the school office to check it.');
      if (cancelled) return;
      setTeacherId(id);
      const [assignments, saved, pending] = await Promise.all([
        teachingCurriculumService.getTeachingChoices(schoolId, id, leadership),
        resourceLibraryService.getResources(schoolId, { type: 'worksheet' }),
        resourceLibraryService.getPendingRemovals(schoolId),
      ]);
      if (cancelled) return;
      setChoices(assignments); setResources(saved.filter(isWorksheet)); setRemovals(pending);
      const linked = assignments.find((c) => c.classId === params.get('classId') && c.subjectId === params.get('subjectId')) ?? assignments[0];
      if (linked) {
        const year = classYearNumber(linked.stageLevel);
        setLevel(year ? `Year ${year}` : isKindergarten(linked.stageLevel) ? 'Kindergarten' : ''); setSubject(linked.subjectName);
        if (!year && !isKindergarten(linked.stageLevel)) setSetupError('The teaching level for your class is not configured as Kindergarten or Year 1–6. Ask the school office to check it.');
        setChoiceKey(`${linked.classId}:${linked.subjectId}`);
      }
    })().catch((e) => { if (!cancelled) setSetupError(e.message ?? 'Could not load your worksheet workspace.'); });
    return () => { cancelled = true; };
  }, [schoolId, leadership, user?.id, canPrepare]);
  const validLength = Number.isInteger(questionCount) && questionCount >= 1 && questionCount <= 20;
  const validFigures = Number.isInteger(figureCount) && figureCount >= 0 && figureCount <= questionCount;
  const kindergarten = level === 'Kindergarten';
  const missingPictures = draft ? questionsMissingPictures(draft) : [];
  const reviewable = Boolean(draft && WorksheetDraftSchema.safeParse(draft).success && missingPictures.length === 0);
  const selected = choices.find((c) => `${c.classId}:${c.subjectId}` === choiceKey);
  useEffect(() => {
    let cancelled = false;
    setObjectives([]); setObjectiveId('');
    if (!schoolId || !selected || kindergarten) return;
    teachingCurriculumService.getTeachingCurriculum(schoolId, selected.classId, selected.subjectId)
      .then((c) => { if (!cancelled) setObjectives(c.objectives); })
      .catch(() => { /* The learning goal is optional; the form says when none are available. */ });
    return () => { cancelled = true; };
  }, [schoolId, selected?.classId, selected?.subjectId, kindergarten]);
  const imagePaths = (draft?.questions ?? []).map((q) => q.image?.path).filter((p): p is string => Boolean(p));
  const missingUrlKey = imagePaths.filter((p) => !pictureUrls[p]).join('|');
  useEffect(() => {
    if (!missingUrlKey) return;
    let cancelled = false;
    teachingFileService.pictureUrls(missingUrlKey.split('|'))
      .then((urls) => { if (!cancelled) setPictureUrls((prev) => ({ ...prev, ...urls })); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'The pictures could not be loaded.'); });
    return () => { cancelled = true; };
  }, [missingUrlKey]);
  const KIND_FOR: Record<string, WorksheetQuestionKind> = { lines: 'short', box: 'short', trace: 'short', choices: 'choices', truefalse: 'truefalse', match: 'match', label: 'label', draw: 'draw' };
  // Replaces one question with a fresh AI question of the same kind. Other questions and edits stay.
  const redoQuestion = async (index: number) => {
    if (!draft || !schoolId || !teacherId || !selected || kindergarten) throw new Error('Choose one of your Year 1–6 classes first.');
    const old = draft.questions[index];
    const hasFigure = Boolean(old.picture || old.diagram || old.image || old.imageNeeded);
    const result = await worksheetService.generate({ schoolId, teacherId, level, subject: subject.trim() || 'General learning', topic: topic.trim() || draft.title,
      difficulty, questionCount: 1, figureCount: hasFigure ? 1 : 0, questionKinds: [KIND_FOR[old.answer ?? 'lines']],
      classId: selected.classId, subjectId: selected.subjectId,
      note: `Write one better, different question to replace: "${old.prompt.slice(0, 160)}". Do not give the answer away in the question or its options.` });
    const fresh = result.questions[0];
    if (!fresh) throw new Error('No new question came back. Please try again.');
    edit({ ...draft, questions: draft.questions.map((q, at) => at === index ? fresh : q),
      ...(draft.teacherNotes !== undefined && result.teacherNotes ? { teacherNotes: `${draft.teacherNotes}\nNew question ${index + 1}: ${result.teacherNotes}`.slice(0, 1600) } : {}) });
  };
  const print = () => {
    if (!draft) return;
    try { printWorksheet(draft, level, printHeader, pictureUrls); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the worksheet content before printing.'); }
  };
  const [savingPdf, setSavingPdf] = useState(false);
  const savePdf = async () => {
    if (!draft || savingPdf) return;
    setSavingPdf(true); setError(null); setMessage('');
    try { if (await downloadWorksheetPdf(draft, level, printHeader, pictureUrls)) setMessage('PDF saved.'); }
    catch (e) { setError(e instanceof Error ? e.message.replace('before printing', 'before saving the PDF') : 'The PDF could not be created. You can still print and choose “Save as PDF” there.'); }
    finally { setSavingPdf(false); }
  };
  const uploadPicture = (file: File) => teachingFileService.uploadPicture(schoolId ?? '', file);
  const addWorksheetFile = async () => {
    if (!schoolId || !uploadFile) return;
    const operation = ++operationRef.current;
    setBusy(true); setError(null); setMessage('');
    try {
      const resource = await teachingFileService.addWorksheetFile({ schoolId, authorName: fullName || 'Teacher', title: uploadTitle || topic,
        level: level || 'Kindergarten', subject: subject.trim() || 'General learning', file: uploadFile, rightsConfirmed: uploadRights });
      if (operationRef.current !== operation) return;
      setResources((rows) => [resource, ...rows]); setUploadFile(null); setUploadTitle(''); setUploadRights(false); setMessage('Worksheet added to your school library. Open it there to print.');
    } catch (e) { if (operationRef.current === operation) setError(e instanceof Error ? e.message : 'The worksheet could not be added.'); }
    finally { if (operationRef.current === operation) setBusy(false); }
  };
  const openFile = async (resource: AcademicResource) => {
    try { await teachingFileService.openWorksheetFile(resource.fileUrl ?? ''); }
    catch (e) { setError(e instanceof Error ? e.message : 'The worksheet could not be opened.'); }
  };
  const reloadSaved = async () => {
    if (!schoolId) return;
    try {
      const [saved, pending] = await Promise.all([
        resourceLibraryService.getResources(schoolId, { type: 'worksheet' }),
        resourceLibraryService.getPendingRemovals(schoolId),
      ]);
      setResources(saved.filter(isWorksheet)); setRemovals(pending);
    } catch (e) { setError(e instanceof Error ? e.message : 'Saved worksheets could not be reloaded.'); }
  };
  const invalidate = () => { setDraft(null); setReviewed(false); setError(null); setMessage(''); setDraftNotice(''); };
  // Nothing is saved until the teacher saves; starting over just clears the draft.
  const startOver = () => { operationRef.current += 1; invalidate(); setSavedKey(''); setBusy(false); };
  const printHeader = {
    schoolName: school.status === 'verified' && school.schoolId === schoolId ? school.name ?? '' : '',
    className: selected?.className ?? classLabel.trim(),
  };
  const edit = (next: WorksheetDraft) => { setDraft(next); setReviewed(false); setMessage(''); };
  const validClass = level === 'Kindergarten' || (selected && `Year ${classYearNumber(selected.stageLevel)}` === level);
  const generate = async () => {
    if (!schoolId || !teacherId || !selected || kindergarten || !validClass) { setError('Choose one of your Year 1–6 classes first.'); return; }
    if (!kinds.length) { setError('Choose at least one kind of question.'); return; }
    const key = currentKey.current;
    const operation = ++operationRef.current;
    setBusy(true); setError(null); setMessage(''); setDraft(null); setReviewed(false);
    try {
      const objective = objectives.find((o) => o.id === objectiveId);
      const result = await worksheetService.generate({ schoolId, teacherId, level, subject: subject.trim() || 'General learning', topic: topic.trim(), difficulty, questionCount,
        classId: selected?.classId, subjectId: selected?.subjectId, figureCount, questionKinds: kinds, note: note.trim() || undefined,
        title: sheetTitle.trim() || undefined, objective: objective ? `${objective.code} ${objective.title}`.trim() : undefined });
      const { teacherNotes, ...withoutNotes } = result;
      if (operationRef.current === operation && currentKey.current === key) {
        setDraft(answerGuide ? { ...withoutNotes, teacherNotes: teacherNotes ?? '' } : withoutNotes);
        // A draft that differs from the request is shown with a note, not thrown away.
        const figures = result.questions.filter((q) => q.picture || q.diagram || q.imageNeeded).length;
        const notes = [
          result.questions.length !== questionCount ? `You asked for ${questionCount} questions; this draft has ${result.questions.length}. Use “Add a question” or “Remove” below.` : '',
          figures !== figureCount ? `You asked for ${figureCount} with a picture or diagram; this draft has ${figures}. Click Edit on a question to add or remove one.` : '',
        ].filter(Boolean);
        setDraftNotice(notes.join(' '));
      }
    } catch (e) { if (operationRef.current === operation && currentKey.current === key) setError(e instanceof Error ? e.message : 'Could not prepare the worksheet.'); }
    finally { if (operationRef.current === operation) setBusy(false); }
  };
  // The same page the Print button sends to the printer. Until the school name
  // and class are known the preview says so in their place; printing still needs both.
  let previewHtml = '';
  if (draft && WorksheetDraftSchema.safeParse(draft).success) {
    try {
      previewHtml = worksheetPrintHtml(draft, level, { schoolName: printHeader.schoolName || 'School name loading', className: printHeader.className || 'not chosen yet' }, { images: pictureUrls, preview: true });
    } catch { previewHtml = ''; }
  }
  // One saved copy per reviewed version: saving again needs a change first.
  const draftKey = draft ? JSON.stringify([draft, level, subject.trim(), topic.trim()]) : '';
  const alreadySaved = Boolean(draft) && savedKey === draftKey;
  const save = async () => {
    if (!schoolId || !teacherId || !canPrepare || !draft || alreadySaved) return;
    const operation = ++operationRef.current;
    setBusy(true); setError(null); setMessage('');
    try {
      const resource = await worksheetService.save(schoolId, fullName || 'Teacher', { level, subject: subject.trim() || 'General learning', topic: topic.trim() }, draft, reviewed);
      if (operationRef.current !== operation) return;
      setResources((rows) => [resource, ...rows]); setSavedKey(draftKey); setMessage('Saved to your school resource library.');
      setSavedResourceId(resource.id);
    } catch (e) { if (operationRef.current === operation) setError(e instanceof Error ? e.message : 'Could not save the worksheet.'); }
    finally { if (operationRef.current === operation) setBusy(false); }
  };
  const reuse = (resource: AcademicResource) => {
    try {
      const saved = restoreWorksheet(resource.contentText ?? '');
      setLevel(saved.context.level); setSubject(saved.context.subject); setTopic(saved.context.topic); setQuestionCount(saved.draft.questions.length);
      // Reopen for the teacher's own class of that year and subject when there is exactly one.
      const year = saved.context.level.match(/^Year (\d)$/)?.[1];
      const matches = choices.filter((c) => year && classYearNumber(c.stageLevel) === Number(year) && c.subjectName === saved.context.subject);
      setChoiceKey(matches.length === 1 ? `${matches[0].classId}:${matches[0].subjectId}` : ''); setDraft(saved.draft); setReviewed(false); setError(null);
      // Reopened as saved: it can be printed, and saved again only after a change.
      setSavedKey(JSON.stringify([saved.draft, saved.context.level, saved.context.subject.trim(), saved.context.topic.trim()]));
      setMessage('Review this saved worksheet before printing. Change it to save a new copy.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open this worksheet.'); }
  };
  if (!schoolId) return <Card><CardContent>Sign in to create worksheets for your school.</CardContent></Card>;
  if (!canPrepare) return <Card><CardContent>Worksheets are prepared by school teaching staff.</CardContent></Card>;
  const manualDraft = (): WorksheetDraft => ({ title: (sheetTitle.trim() || topic.trim()).slice(0, 120), teacherNotes: '', instructions: 'Answer all the questions.',
    questions: Array.from({ length: questionCount }, () => ({ prompt: '', answerLines: 2 })) });
  const levelReady = Boolean(level) && (kindergarten || Boolean(selected && validClass));
  return <div className="space-y-6 max-w-4xl mx-auto">
    <PageHeader eyebrow="Teaching" title="Worksheets" description="Fill in the form and the worksheet is prepared for you. Check it, then print or save it." />
    {setupError && <p role="alert" className="p-3 rounded-lg bg-warning-tint text-warning-text border border-warning-border">{setupError}</p>}

    <Card><CardContent className="py-5 space-y-4">
      <p className={step}>1 · Who it is for</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm font-medium">Teaching level<select aria-label="Teaching level" className={field} value={level} disabled={busy} onChange={(e) => { invalidate(); setLevel(e.target.value); setChoiceKey(''); setSubject(''); }}><option value="">Choose a level</option>{levels.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className="text-sm font-medium">Class and subject<select aria-label="Class and subject" className={field} value={choiceKey} disabled={busy} onChange={(e) => { invalidate(); setChoiceKey(e.target.value); const c = choices.find((c) => `${c.classId}:${c.subjectId}` === e.target.value); if (c) setSubject(c.subjectName); }}><option value="">{kindergarten ? 'Kindergarten class (optional)' : 'Choose your teaching class'}</option>{choices.filter((c) => { const year = classYearNumber(c.stageLevel); return kindergarten ? isKindergarten(c.stageLevel) : `Year ${year}` === level; }).map((c) => <option key={`${c.classId}:${c.subjectId}`} value={`${c.classId}:${c.subjectId}`}>{c.className} · {c.subjectName}</option>)}</select></label>
      </div>
      {!kindergarten && level && <label className="block text-sm font-medium sm:w-1/2">Difficulty<select aria-label="Difficulty" className={field} value={difficulty} disabled={busy} onChange={(e) => { invalidate(); setDifficulty(e.target.value as typeof difficulty); }}><option value="simple">Easier</option><option value="standard">Standard</option><option value="challenge">Harder</option></select></label>}
    </CardContent></Card>

    {kindergarten ? <Card><CardContent className="py-5 space-y-4">
      <p className={step}>2 · Kindergarten worksheets</p>
      <p className="text-sm text-text-muted">Add a worksheet you already have, such as a PDF or a photo, to the school library and print it from there. Or write a simple one yourself.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm font-medium">Title<input aria-label="Uploaded worksheet title" maxLength={120} className={field} value={uploadTitle} disabled={busy} onChange={(e) => setUploadTitle(e.target.value)} placeholder="For example, Counting to 5" /></label>
        <label className="text-sm font-medium">File (PDF or photo)<input aria-label="Worksheet file" type="file" accept={WORKSHEET_FILE_ACCEPT} className={field} disabled={busy} onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" aria-label="I may share this worksheet" checked={uploadRights} disabled={busy} onChange={(e) => setUploadRights(e.target.checked)} />
        <span>I made this worksheet myself, or I have written permission to share it here.
          <span className="block text-text-muted">Sheets downloaded from Twinkl or other paid websites cannot be stored or shared here under their licence. Print those straight from the website.</span></span></label>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy || !uploadFile || !uploadTitle.trim() || !uploadRights} onClick={addWorksheetFile}><Upload className="w-4 h-4 mr-2" />Add to library</Button>
        <Button variant="outline" disabled={busy} onClick={() => { invalidate(); setTopic(uploadTitle || topic || 'Kindergarten worksheet'); setDraft(manualDraft()); }}>Write my own instead</Button>
      </div>
    </CardContent></Card> : level && <>
      <Card><CardContent className="py-5 space-y-4">
        <p className={step}>2 · What it covers</p>
        <label className="block text-sm font-medium">Topic<input aria-label="Topic" className={field} maxLength={200} value={topic} disabled={busy} onChange={(e) => { invalidate(); setTopic(e.target.value); }} placeholder="For example, parts of a flowering plant" /></label>
        {objectives.length > 0
          ? <label className="block text-sm font-medium">Learning goal (optional)<select aria-label="Learning goal" className={field} value={objectiveId} disabled={busy} onChange={(e) => { invalidate(); setObjectiveId(e.target.value); }}><option value="">Any (just the topic)</option>{objectives.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.title}</option>)}</select></label>
          : selected && <p className="text-sm text-text-muted">No learning goals are loaded for this class and subject yet, so the worksheet follows your topic.</p>}
      </CardContent></Card>

      <Card><CardContent className="py-5 space-y-4">
        <p className={step}>3 · The questions</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm font-medium">How many questions<input aria-label="Number of questions" type="number" min={1} max={20} className={field} value={questionCount} disabled={busy} onChange={(e) => { invalidate(); setQuestionCount(Number(e.target.value)); }} /></label>
          <label className="text-sm font-medium">How many with a picture or diagram<input aria-label="Questions with a picture" type="number" min={0} max={questionCount} className={field} value={figureCount} disabled={busy} onChange={(e) => { invalidate(); setFigureCount(Number(e.target.value)); }} /></label>
        </div>
        <fieldset><legend className="text-sm font-medium">Kinds of question</legend><div className="flex flex-wrap gap-2 mt-2">
          {WORKSHEET_QUESTION_KINDS.map((k) => { const on = kinds.includes(k); return <button key={k} type="button" aria-pressed={on} disabled={busy}
            onClick={() => { invalidate(); setKinds((prev) => on ? prev.filter((x) => x !== k) : [...prev, k]); }}
            className={`px-3 py-2 rounded-full border text-sm min-h-11 ${on ? 'bg-surface-tint border-primary text-primary font-semibold' : 'bg-surface border-line text-ink'}`}>{KIND_LABELS[k]}</button>; })}
        </div></fieldset>
        <label className="block text-sm font-medium">Anything else (optional)<input aria-label="Anything else" maxLength={300} className={field} value={note} disabled={busy} onChange={(e) => { invalidate(); setNote(e.target.value); }} placeholder="For example, use local plants pupils know, like maize and beans" /></label>
        {figureCount > 0 && <p className="text-sm text-text-muted">Maths diagrams are drawn for you. For other pictures you add your own, for example a photo of the textbook diagram.</p>}
      </CardContent></Card>

      <Card><CardContent className="py-5 space-y-4">
        <p className={step}>4 · On the sheet</p>
        <div className="rounded-lg bg-surface-tint p-3 text-sm space-y-1">
          <p><span className="font-semibold">School:</span> {printHeader.schoolName || 'Loading…'}</p>
          <p><span className="font-semibold">Class:</span> {selected?.className ?? 'Choose a class above'}</p>
          <p><span className="font-semibold">Pupil fills in:</span> Name and date</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm font-medium">Title<input aria-label="Title on the sheet" maxLength={120} className={field} value={sheetTitle} disabled={busy} onChange={(e) => { invalidate(); setSheetTitle(e.target.value); }} placeholder={topic || 'Uses the topic'} /></label>
          <label className="text-sm font-medium">Answer guide for me<select aria-label="Answer guide" className={field} value={answerGuide ? 'yes' : 'no'} disabled={busy} onChange={(e) => { invalidate(); setAnswerGuide(e.target.value === 'yes'); }}><option value="yes">Yes, kept off the pupil copy</option><option value="no">No</option></select></label>
        </div>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="outline" disabled={busy || !teacherId || !levelReady || !topic.trim() || !validLength} onClick={() => { invalidate(); setDraft(manualDraft()); }}>Write my own instead</Button>
          <Button onClick={generate} disabled={busy || !teacherId || !levelReady || !topic.trim() || !validLength || !validFigures || !kinds.length}><Sparkles className="w-4 h-4 mr-2" />{busy && !draft ? 'Preparing worksheet…' : 'Prepare worksheet'}</Button>
        </div>
        {busy && !draft && <p role="status" className="text-sm text-text-muted text-right">This usually takes 10–30 seconds.</p>}
      </CardContent></Card>
    </>}

    {error && <p role="alert" className="p-3 rounded-lg bg-critical-tint text-critical-text border border-critical-border">{error}</p>}
    {message && <p role="status" className="p-3 rounded-lg bg-surface-tint text-primary">{message}</p>}
    {forHomework && savedResourceId && alreadySaved && (() => {
      const c = choices.find((x) => `${x.classId}:${x.subjectId}` === choiceKey);
      return c ? (
        <Button type="button" onClick={() => navigate(`/teaching/assignments/new?classId=${encodeURIComponent(c.classId)}&subjectId=${encodeURIComponent(c.subjectId)}&resourceId=${encodeURIComponent(savedResourceId)}`)}>
          Use this worksheet as homework
        </Button>
      ) : null;
    })()}
    {draft && <Card><CardContent className="py-5 space-y-4">
      <h2 className="font-semibold text-lg flex gap-2 items-center"><FileText className="w-5 h-5 text-primary" />Check your worksheet</h2>
      <p className="text-sm text-text-muted">This is the sheet as it will print. Click any question to change it, or use the buttons under it. Any change needs a fresh check.</p>
      {draftNotice && <p role="status" className="p-3 rounded-lg bg-warning-tint text-warning-text text-sm">{draftNotice}</p>}
      <WorksheetBuilder draft={draft} level={level} header={printHeader} images={pictureUrls} disabled={busy} canRedo={Boolean(selected) && !kindergarten}
        onChange={edit} onRedo={redoQuestion} onUploadPicture={uploadPicture} />
      {draft.teacherNotes !== undefined && <label className="block text-sm font-medium">Answer guide (kept off the pupil copy)<textarea aria-label="Teacher notes" rows={3} maxLength={1600} className={field} value={draft.teacherNotes} disabled={busy} onChange={(e) => edit({ ...draft, teacherNotes: e.target.value })} /></label>}
      <details className="rounded-lg border border-line p-3">
        <summary className="cursor-pointer font-semibold text-sm min-h-11 flex items-center">See the whole page as it prints</summary>
        {previewHtml
          ? <iframe title="Worksheet preview" sandbox="" srcDoc={previewHtml} className="mt-2 w-full h-[640px] rounded-lg border border-line bg-white" />
          : <p className="mt-2 text-sm text-text-muted">Finish every question to see the whole page.</p>}
      </details>
      {missingPictures.length > 0 && <p role="status" className="p-3 rounded-lg bg-warning-tint text-warning-text text-sm">Add your picture for question {missingPictures.join(', ')}: click Edit under it and upload a picture, or change it to no picture.</p>}
      {!selected && <label className="block text-sm font-medium">Class name (printed on the worksheet)<input aria-label="Class name" maxLength={60} placeholder="For example, KG 2 Red" className={field} value={classLabel} disabled={busy} onChange={(e) => setClassLabel(e.target.value)} /></label>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label="I have reviewed this worksheet" checked={reviewed} disabled={busy || !reviewable} onChange={(e) => setReviewed(e.target.checked)} />I have checked and approved this worksheet for my pupils.</label>
      {!reviewable && missingPictures.length === 0 && <p className="text-sm text-text-muted">Fill in the title, instructions and every question before approving this worksheet.</p>}
      <div className="flex flex-wrap gap-3"><Button variant="secondary" disabled={!reviewed || busy} onClick={print}><Printer className="w-4 h-4 mr-2" />Print worksheet</Button><Button variant="secondary" disabled={!reviewed || busy || savingPdf} isLoading={savingPdf} onClick={() => void savePdf()}><FileDown className="w-4 h-4 mr-2" />Download PDF</Button><Button disabled={!reviewed || busy || alreadySaved} onClick={save}><Save className="w-4 h-4 mr-2" />{alreadySaved ? 'Saved' : 'Save to resource library'}</Button><Button variant="ghost" disabled={busy} onClick={startOver}><RotateCcw className="w-4 h-4 mr-2" />Start over</Button></div>
    </CardContent></Card>}

    <Card><CardContent className="py-5 space-y-3"><h2 className="font-semibold">Saved worksheets</h2>{!resources.length ? <p className="text-sm text-text-muted">Worksheets you save or upload appear here for your school to reuse.</p> : resources.map((resource) => <div key={resource.id} className="flex justify-between gap-3 items-center border-t border-line pt-3"><div><p className="font-medium">{resource.title}</p><p className="text-xs text-text-muted">{resource.stageLevel} · {resource.subject} · {resource.author}{resource.fileUrl ? ' · Uploaded file' : ''}</p></div><div className="flex flex-wrap items-start justify-end gap-2">{resource.fileUrl ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void openFile(resource)}>Open to print</Button> : <Button variant="ghost" size="sm" disabled={busy} onClick={() => reuse(resource)}>Open and reuse</Button>}<ResourceRemovalControls resourceId={resource.id} title={resource.title} leadership={role === 'admin' || role === 'principal'} pending={removals[resource.id]} disabled={busy} onChanged={reloadSaved} /></div></div>)}</CardContent></Card>
  </div>;
};
