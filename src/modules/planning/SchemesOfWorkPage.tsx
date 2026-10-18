import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Plus, Upload, X } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill, type StatusVariant } from '@/components/ui/StatusPill';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { academicPlanningService } from './academicPlanningService';
import { curriculumService } from '../curriculum/curriculumService';
import { teachingCurriculumService, type TeachingChoice } from '../curriculum/teachingCurriculumService';
import type { SchemeOfWork } from '@/types/domain';
import { PlanProgressLine } from './TermProgressPanel';
import { termPlanFileService, TERM_PLAN_FILE_TYPES, TERM_PLAN_FILE_MAX_BYTES } from './termPlanFileService';

const STATUS: Record<SchemeOfWork['status'], { variant: StatusVariant; label: string }> = {
  draft: { variant: 'pending', label: 'Draft · awaiting approval' },
  approved: { variant: 'success', label: 'Approved' },
  active: { variant: 'success', label: 'Approved' },
  archived: { variant: 'neutral', label: 'Archived' },
};
const pairKey = (classId: string, subjectId: string) => `${classId}:${subjectId}`;

/**
 * Term plans. A teacher drafts the plan for a class and subject they teach;
 * school leadership approves it or returns it with a note.
 */
export const SchemesOfWorkPage: React.FC = () => {
  const { schoolId, role, user } = useAuth();
  const navigate = useNavigate();
  const leadership = role === 'admin' || role === 'principal';
  const [schemes, setSchemes] = useState<SchemeOfWork[]>([]);
  const [choices, setChoices] = useState<TeachingChoice[]>([]);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPair, setNewPair] = useState('');
  const [newOverview, setNewOverview] = useState('');
  // Photos or a PDF of the handwritten plan, added with the plan (optional; can also be added later).
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [returning, setReturning] = useState<string | null>(null);
  const [returnNote, setReturnNote] = useState('');
  const [deciding, setDeciding] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setSchemes([]); setChoices([]); setTeacherId(null); setLoadError(null);
    if (!schoolId) { setLoadError('No school selected. Sign in again or contact the school office.'); setIsLoading(false); return; }
    setIsLoading(true);
    try {
      const me = await resolveMyEmployeeId(schoolId);
      const [rows, mine] = await Promise.all([
        academicPlanningService.getSchemesOfWork(schoolId),
        me || leadership ? teachingCurriculumService.getTeachingChoices(schoolId, me ?? '', leadership) : Promise.resolve([]),
      ]);
      setTeacherId(me); setChoices(mine); setSchemes(rows);
      setNewPair(mine[0] ? pairKey(mine[0].classId, mine[0].subjectId) : '');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Term plans could not be loaded.');
    } finally { setIsLoading(false); }
  }, [schoolId, leadership, user?.id]);

  useEffect(() => { void load(); }, [load]);

  const choiceByPair = useMemo(() => new Map(choices.map((c) => [pairKey(c.classId, c.subjectId), c])), [choices]);
  // Teachers see plans for what they teach or wrote; leadership sees the school, drafts first.
  const visible = useMemo(() => schemes
    .filter((s) => leadership || s.createdByEmployeeId === teacherId || choiceByPair.has(pairKey(s.classId, s.subjectId)))
    .sort((a, b) => Number(b.status === 'draft') - Number(a.status === 'draft')), [schemes, leadership, teacherId, choiceByPair]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const choice = choiceByPair.get(newPair);
    if (!schoolId || !newTitle.trim() || !choice) { setSubmitError('Give the plan a title and choose a class and subject.'); return; }
    if (!teacherId) { setSubmitError('Your staff record could not be found, so the plan cannot be saved under your name. Ask the school office to check your account.'); return; }
    setIsSubmitting(true); setSubmitError(null);
    try {
      const [term, curriculum] = await Promise.all([
        academicPlanningService.getCurrentTerm(schoolId),
        teachingCurriculumService.getTeachingCurriculum(schoolId, choice.classId, choice.subjectId),
      ]);
      const stage = (await curriculumService.getStages(curriculum.versionId)).find((s) => s.stageNumber === curriculum.stageNumber);
      if (!stage) throw new Error('The curriculum level for this class is not set up. Ask the school office to check it.');
      const created = await academicPlanningService.createSchemeOfWork({
        schoolId, academicYearId: term.academicYearId, termId: term.termId,
        classId: choice.classId, subjectId: choice.subjectId, stageId: stage.id,
        createdByEmployeeId: teacherId, title: newTitle.trim(), overviewText: newOverview.trim() || undefined,
      });
      setSchemes((prev) => [created, ...prev]);
      // The plan is saved; now its pages. A page that fails is named on the plan page to add again.
      const failed: string[] = [];
      for (const [index, file] of newFiles.entries()) {
        setUploadStatus(`Adding page ${index + 1} of ${newFiles.length}…`);
        try { await termPlanFileService.add(schoolId, created.id, file); }
        catch { failed.push(file.name); }
      }
      setIsCreateOpen(false); setNewTitle(''); setNewOverview(''); setNewFiles([]); setUploadStatus('');
      navigate(`/planning/schemes/${created.id}`, failed.length
        ? { state: { notice: `The plan was saved, but ${failed.length === 1 ? 'this page' : 'these pages'} could not be added: ${failed.join(', ')}. Add ${failed.length === 1 ? 'it' : 'them'} again below.` } }
        : undefined);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The plan could not be saved.');
    } finally { setIsSubmitting(false); setUploadStatus(''); }
  };

  const chooseFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = '';
    const bad = chosen.find((f) => !TERM_PLAN_FILE_TYPES.includes(f.type) || f.size <= 0 || f.size > TERM_PLAN_FILE_MAX_BYTES);
    if (bad) { setSubmitError(`"${bad.name}" cannot be added. Use photos (JPG, PNG or WebP) or a PDF, each up to 10 MB.`); return; }
    setSubmitError(null);
    setNewFiles((current) => [...current, ...chosen].slice(0, 12));
  };

  const decide = async (scheme: SchemeOfWork, decision: 'approve' | 'return') => {
    if (!leadership || deciding) return;
    if (decision === 'return' && !returnNote.trim()) { setDecisionError('Add a note so the teacher knows what to change.'); return; }
    setDeciding(scheme.id); setDecisionError(null);
    try {
      await academicPlanningService.decideSchemeOfWork(scheme.id, decision, decision === 'return' ? returnNote : undefined);
      setReturning(null); setReturnNote('');
      await load();
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'The decision could not be saved.');
    } finally { setDeciding(null); }
  };

  if (isLoading) return <LoadingState label="Loading term plans..." />;

  const canCreate = choices.length > 0 && Boolean(teacherId);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Term Planning"
        title="Schemes of Work"
        description={leadership
          ? 'Review each teacher’s plan for the term, then approve it or return it with a note.'
          : 'Write your plan for the term for each class and subject you teach. School leadership approves it.'}
        actions={canCreate ? <Button variant="primary" onClick={() => { setSubmitError(null); setIsCreateOpen(true); }} leftIcon={<Plus className="w-4 h-4" />}>New term plan</Button> : undefined}
      />

      {loadError && <div role="alert" className="rounded-xl border border-critical/20 bg-critical-tint p-4 text-sm text-critical-text">{loadError}<button className="ml-3 underline font-semibold" onClick={() => void load()}>Try again</button></div>}
      {!loadError && !canCreate && <p className="rounded-xl border border-line bg-surface p-4 text-sm text-text-muted">{teacherId ? 'No class or subject is assigned to you yet, so there is nothing to plan. Ask the school office to check your teaching assignments.' : 'A staff record is needed to write a term plan.'}</p>}
      {decisionError && <p role="alert" className="text-sm text-critical-text">{decisionError}</p>}

      {!loadError && visible.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-text-muted">No term plans yet.</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((scheme) => {
            const choice = choiceByPair.get(pairKey(scheme.classId, scheme.subjectId));
            const status = STATUS[scheme.status];
            return (
              <Card key={scheme.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                  <div>
                    {choice && <p className="text-xs font-semibold text-primary">{choice.className} · {choice.subjectName}</p>}
                    <CardTitle className="text-base font-bold text-ink mt-1">{scheme.title}</CardTitle>
                  </div>
                  <StatusPill status={status.variant} label={status.label} />
                </CardHeader>
                <CardContent className="space-y-3 pt-1">
                  {scheme.overviewText && <p className="text-sm text-text-muted line-clamp-3">{scheme.overviewText}</p>}
                  {scheme.status === 'draft' && scheme.reviewNote && <p className="rounded-lg bg-warning-tint border border-warning/20 p-3 text-sm text-warning-text">Returned by leadership: {scheme.reviewNote}</p>}
                  <PlanProgressLine schemeId={scheme.id} />
                  <Link to={`/planning/schemes/${scheme.id}`} className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-primary hover:underline">Open plan <ChevronRight className="w-4 h-4" /></Link>
                  {leadership && scheme.status === 'draft' && (returning === scheme.id ? (
                    <div className="space-y-2 border-t border-line pt-3">
                      <label className="block text-sm font-medium">What should the teacher change?
                        <textarea value={returnNote} onChange={(e) => setReturnNote(e.target.value)} rows={2} className="block mt-1 w-full border border-line-field rounded-lg p-2 text-sm" />
                      </label>
                      <div className="flex gap-2">
                        <Button variant="outline" isLoading={deciding === scheme.id} onClick={() => void decide(scheme, 'return')}>Return to teacher</Button>
                        <Button variant="ghost" onClick={() => { setReturning(null); setReturnNote(''); setDecisionError(null); }}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2 border-t border-line pt-3">
                      <Button variant="primary" isLoading={deciding === scheme.id} onClick={() => void decide(scheme, 'approve')}>Approve plan</Button>
                      <Button variant="outline" disabled={Boolean(deciding)} onClick={() => { setReturning(scheme.id); setReturnNote(''); setDecisionError(null); }}>Return with a note</Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {isCreateOpen && (
        <Modal isOpen onClose={() => { if (!isSubmitting) setIsCreateOpen(false); }} title="New term plan" maxWidth="max-w-lg">
          <form onSubmit={handleCreate} className="p-5 space-y-4 text-sm">
            <label className="block font-medium">Class and subject
              <select aria-label="Class and subject" value={newPair} onChange={(e) => setNewPair(e.target.value)} className="block mt-1 w-full border border-line-field rounded-lg p-2 bg-surface">
                {choices.map((c) => <option key={pairKey(c.classId, c.subjectId)} value={pairKey(c.classId, c.subjectId)}>{c.className} · {c.subjectName}</option>)}
              </select>
            </label>
            <label className="block font-medium">Plan title
              <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="For example, Year 3 Science, Term 1" className="block mt-1 w-full border border-line-field rounded-lg p-2" required />
            </label>
            <label className="block font-medium">What will pupils learn this term?
              <textarea value={newOverview} onChange={(e) => setNewOverview(e.target.value)} rows={4} placeholder="The main topics and what you want pupils to be able to do by the end of term." className="block mt-1 w-full border border-line-field rounded-lg p-2" />
            </label>
            <div className="space-y-2">
              <p className="font-medium">Your handwritten plan (optional)</p>
              <label className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg border border-line-field bg-surface cursor-pointer text-primary font-semibold hover:bg-surface-tint/40">
                <Upload className="w-4 h-4" /> Add photos or a PDF
                <input type="file" multiple accept={TERM_PLAN_FILE_TYPES.join(',')} onChange={chooseFiles} disabled={isSubmitting} className="sr-only" aria-label="Add photos or a PDF of the plan" />
              </label>
              {newFiles.length > 0 && (
                <ul className="space-y-1">
                  {newFiles.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-text-muted">
                      <span className="truncate">Page {i + 1} · {f.name}</span>
                      <button type="button" aria-label={`Remove ${f.name}`} disabled={isSubmitting} onClick={() => setNewFiles((c) => c.filter((_, j) => j !== i))} className="p-1 rounded hover:text-critical-text"><X className="w-4 h-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-text-muted">A photo of each page works best. You can also add them later. SomaCampus can then read the units from your photos, and school leadership approves the plan.</p>
            </div>
            {uploadStatus && <p role="status" className="text-text-muted">{uploadStatus}</p>}
            {submitError && <p role="alert" className="text-critical-text">{submitError}</p>}
            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <Button type="button" variant="ghost" onClick={() => { setIsCreateOpen(false); setNewFiles([]); }} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>Save draft</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
