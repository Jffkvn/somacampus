import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, FileText, Printer, Search } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/LoadingState';
import {
  teachingCurriculumService, classYearNumber,
  type CurriculumStageView, type CurriculumSubjectChoice, type TeachingChoice,
} from './teachingCurriculumService';
import { yearCoverageService, placementLabel, type YearCoverage } from '../planning/yearCoverageService';
import { OUTCOME_LABEL } from '../planning/termProgressService';

const field = 'block mt-1 rounded-lg border border-line p-2 bg-surface font-normal';

/**
 * The school's curriculum, laid out as in the official document so teachers and
 * leadership can check it line by line. Teachers see the subjects they teach (any
 * year); the principal and admin see every subject the school has linked.
 */
export const CurriculumExplorerPage: React.FC = () => {
  const { schoolId, role, user } = useAuth();
  const leadership = role === 'admin' || role === 'principal';
  const canView = role === 'teacher' || leadership;
  const [subjects, setSubjects] = useState<CurriculumSubjectChoice[]>([]);
  const [myClasses, setMyClasses] = useState<TeachingChoice[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [stage, setStage] = useState(1);
  const [classId, setClassId] = useState('');
  const [view, setView] = useState<CurriculumStageView | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [yearClasses, setYearClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [coverage, setCoverage] = useState<YearCoverage | null>(null);
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const [onlyUnplanned, setOnlyUnplanned] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSubjects([]); setMyClasses([]); setView(null); setError(null);
    if (!schoolId || !canView) return;
    setLoading(true);
    (async () => {
      const teacherId = (await resolveMyEmployeeId(schoolId)) ?? '';
      if (!leadership && !teacherId) throw new Error('Your staff record could not be found. Ask the school office to check your account.');
      const [subjectRows, classRows] = await Promise.all([
        teachingCurriculumService.getCurriculumSubjects(schoolId, teacherId, leadership),
        leadership ? Promise.resolve([] as TeachingChoice[]) : teachingCurriculumService.getTeachingChoices(schoolId, teacherId),
      ]);
      if (cancelled) return;
      const linkedClasses = classRows.filter((c) => subjectRows.some((s) => s.subjectId === c.subjectId) && classYearNumber(c.stageLevel));
      setSubjects(subjectRows); setMyClasses(linkedClasses);
      const first = linkedClasses[0];
      setSubjectId(first?.subjectId ?? subjectRows[0]?.subjectId ?? '');
      setStage(first ? classYearNumber(first.stageLevel) ?? 1 : 1);
      setClassId(first?.classId ?? '');
      if (!subjectRows.length) setError(leadership
        ? 'No subject is linked to the school curriculum yet.'
        : 'None of the subjects you teach is linked to the school curriculum yet. Ask the school office to check your classes and subjects.');
    })().catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the curriculum.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [schoolId, leadership, canView, user?.id, retry]);

  useEffect(() => {
    let cancelled = false;
    setView(null); setSearch('');
    if (!schoolId || !subjectId) return;
    setLoading(true); setError(null);
    teachingCurriculumService.getCurriculumStage(schoolId, subjectId, stage)
      .then((res) => { if (!cancelled) setView(res); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the learning goals.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [schoolId, subjectId, stage, retry]);

  // Leadership choose any class of the chosen year; a teacher's class comes from their own classes.
  useEffect(() => {
    let cancelled = false;
    setYearClasses([]);
    if (!schoolId || !leadership) return;
    yearCoverageService.getClassesForYear(schoolId, stage, classYearNumber)
      .then((rows) => { if (!cancelled) { setYearClasses(rows); setClassId((id) => (rows.some((r) => r.id === id) ? id : '')); } })
      .catch((e) => { if (!cancelled) setCoverageError(e instanceof Error ? e.message : 'Could not load the classes.'); });
    return () => { cancelled = true; };
  }, [schoolId, leadership, stage, retry]);

  const coverageClassId = leadership
    ? (yearClasses.some((c) => c.id === classId) ? classId : '')
    : (myClasses.find((c) => c.classId === classId && c.subjectId === subjectId && classYearNumber(c.stageLevel) === stage)?.classId ?? '');
  useEffect(() => {
    let cancelled = false;
    setCoverage(null); setCoverageError(null); setOnlyUnplanned(false);
    if (!schoolId || !coverageClassId || !subjectId) return;
    yearCoverageService.getYearCoverage(schoolId, coverageClassId, subjectId)
      .then((res) => { if (!cancelled) setCoverage(res); })
      .catch((e) => { if (!cancelled) setCoverageError(e instanceof Error ? e.message : 'Could not load the year plan.'); });
    return () => { cancelled = true; };
  }, [schoolId, coverageClassId, subjectId, retry]);

  const term = search.trim().toLowerCase();
  const groups = useMemo(() => (view?.groups ?? []).map((g) => ({
    ...g, subStrands: g.subStrands.map((ss) => ({ ...ss, goals: ss.goals.filter((o) => (!term || `${o.code} ${o.description}`.toLowerCase().includes(term))
      && (!onlyUnplanned || !coverage?.byObjective[o.id]?.length)) }))
      .filter((ss) => ss.goals.length),
  })).filter((g) => g.subStrands.length), [view, term, onlyUnplanned, coverage]);
  const allGoals = (view?.groups ?? []).flatMap((g) => g.subStrands.flatMap((ss) => ss.goals));
  const plannedCount = coverage ? allGoals.filter((o) => coverage.byObjective[o.id]?.length).length : 0;
  const taughtCount = coverage ? allGoals.filter((o) => coverage.taught[o.id]).length : 0;
  const coverageClassName = leadership ? yearClasses.find((c) => c.id === coverageClassId)?.name : myClasses.find((c) => c.classId === coverageClassId)?.className;
  const shown = groups.reduce((n, g) => n + g.subStrands.reduce((m, ss) => m + ss.goals.length, 0), 0);
  // Teaching links need a class, so they appear only for the teacher's own class and year.
  const myClass = myClasses.find((c) => c.classId === classId && c.subjectId === subjectId && classYearNumber(c.stageLevel) === stage);
  const subjectName = subjects.find((s) => s.subjectId === subjectId)?.subjectName ?? '';

  const openDocument = async () => {
    if (!view?.document) return;
    try { window.open(await teachingCurriculumService.openDocumentUrl(view.document.storagePath), '_blank', 'noopener'); }
    catch (e) { setError(e instanceof Error ? e.message : 'The official document could not be opened.'); }
  };

  if (!schoolId) return <Card><CardContent>Sign in to view your school's curriculum.</CardContent></Card>;
  if (!canView) return <Card><CardContent>The curriculum is available to teachers and school leadership.</CardContent></Card>;
  return <div className="space-y-6">
    <PageHeader eyebrow="Term Planning" title="Learning Goals"
      description={leadership ? 'The school curriculum for every subject and year, as in the official documents.' : 'The curriculum for the subjects you teach, as in the official documents.'} />

    {myClasses.length > 0 && <div className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="text-sm text-text-muted">My classes:</span>
      {myClasses.map((c) => {
        const active = c.classId === classId && c.subjectId === subjectId && classYearNumber(c.stageLevel) === stage;
        return <button key={`${c.classId}:${c.subjectId}`} type="button" aria-pressed={active}
          className={`px-3 py-2 rounded-full border text-sm min-h-11 ${active ? 'bg-primary text-white border-primary' : 'border-line bg-surface'}`}
          onClick={() => { setClassId(c.classId); setSubjectId(c.subjectId); setStage(classYearNumber(c.stageLevel) ?? 1); }}>
          {c.className} · {c.subjectName}</button>;
      })}
    </div>}

    <div className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-surface p-4 print:hidden">
      <label className="text-sm font-medium">Subject<select aria-label="Subject" value={subjectId} className={field} onChange={(e) => setSubjectId(e.target.value)}>
        {subjects.map((s) => <option key={s.subjectId} value={s.subjectId}>{s.subjectName}</option>)}
      </select></label>
      <label className="text-sm font-medium">Year<select aria-label="Year" value={stage} className={field} onChange={(e) => setStage(Number(e.target.value))}>
        {(view?.stageNumbers.length ? view.stageNumbers : [1, 2, 3, 4, 5, 6]).map((n) => <option key={n} value={n}>Year {n} (Stage {n})</option>)}
      </select></label>
      {leadership && <label className="text-sm font-medium">Class (for the year plan)<select aria-label="Class" value={coverageClassId} className={field} onChange={(e) => setClassId(e.target.value)}>
        <option value="">No class</option>
        {yearClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>}
      <label className="flex-1 min-w-48 text-sm font-medium">Find
        <span className="mt-1 flex gap-2 items-center rounded-lg border border-line p-2"><Search className="w-4 h-4 text-text-muted" />
          <input className="w-full bg-transparent outline-none font-normal" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="A word or code, e.g. fractions or 2Nf.05" aria-label="Find a learning goal" /></span></label>
    </div>

    {error && <div role="alert" className="rounded-xl border border-warning-border bg-warning-tint text-warning-text p-4 text-sm">{error}
      <button className="ml-3 underline font-semibold" onClick={() => setRetry((v) => v + 1)}>Try again</button></div>}
    {loading && <LoadingState label="Loading the curriculum..." />}

    {!loading && view && <>
      <Card><CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="font-semibold text-ink flex items-center gap-2">
            {view.isOfficial ? <BadgeCheck className="w-5 h-5 text-primary" aria-hidden /> : null}
            {view.source ?? `${view.frameworkName} · ${view.subjectName}`}
          </p>
          <p className="text-sm text-text-muted">
            {subjectName} · Year {view.stageNumber} (Stage {view.stageNumber}) · {view.total} learning goals
            {view.isOfficial ? ' · Official content' : ' · Includes demonstration content, not for official use'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {view.document && <Button variant="outline" onClick={() => void openDocument()} leftIcon={<FileText className="w-4 h-4" />}>Open the official document</Button>}
          <Button variant="outline" onClick={() => window.print()} leftIcon={<Printer className="w-4 h-4" />}>Print this list</Button>
        </div>
      </CardContent></Card>

      {coverageError && <p role="alert" className="text-sm text-critical-text">{coverageError}</p>}
      {coverage && <div className="rounded-xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3 print:border-0 print:p-0">
        <div>
          <p className="font-semibold text-ink">Year plan for {coverageClassName}: {plannedCount} of {allGoals.length} goals planned · {taughtCount} taught</p>
          <p className="text-sm text-text-muted">{coverage.planCount
            ? `From the goals linked in ${coverage.planCount} term plan${coverage.planCount === 1 ? '' : 's'} this school year. The teacher chooses the term and order.`
            : 'No term plans for this class and subject this school year yet.'}</p>
        </div>
        <label className="flex items-center gap-2 text-sm print:hidden"><input type="checkbox" checked={onlyUnplanned} onChange={(e) => setOnlyUnplanned(e.target.checked)} />
          Show only goals not planned yet ({allGoals.length - plannedCount})</label>
      </div>}

      {view.subjectName.toLowerCase().startsWith('math') && view.isOfficial && <p className="text-sm text-text-muted">
        Thinking and Working Mathematically (TWM.01 to TWM.08) applies in every year and is not repeated here. See the official document.</p>}
      {groups.some((g) => g.subStrands.some((ss) => ss.goals.some((o) => o.metadata?.recurring === true))) &&
        <p className="text-sm text-text-muted">* This goal also appears in other years.</p>}
      {term && <p className="text-sm text-text-muted">{shown} of {view.total} goals match “{search.trim()}”.</p>}

      {!groups.length ? <Card><CardContent className="py-8 text-center text-text-muted">
        {view.total ? 'No learning goals match your search.' : 'No learning goals have been loaded for this subject and year yet.'}</CardContent></Card>
        : groups.map((g) => <section key={g.code} className="space-y-3">
          <h2 className="text-lg font-bold text-ink border-b border-line pb-1">{g.name}</h2>
          {g.subStrands.map((ss) => <div key={`${g.code}-${ss.code}-${ss.name}`} className="rounded-xl border border-line bg-surface">
            {ss.name && <h3 className="px-4 pt-3 font-semibold text-ink">{ss.name}</h3>}
            <ul className="divide-y divide-line">
              {ss.goals.map((o) => <li key={o.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                <span className="font-mono text-sm font-bold text-primary shrink-0 sm:w-24">{o.metadata?.recurring === true ? '*' : ''}{o.code}</span>
                <span className="text-sm text-ink flex-1">{o.description}
                  {coverage && <span className="mt-1 flex flex-wrap gap-1">
                    {(coverage.byObjective[o.id] ?? []).length
                      ? coverage.byObjective[o.id].map((p) => <Link key={p.schemeId} to={`/planning/schemes/${p.schemeId}`} title={p.title}
                          className="text-xs px-2 py-0.5 rounded-full bg-surface-tint text-primary border border-primary/20">{placementLabel(p)}</Link>)
                      : <span className="text-xs px-2 py-0.5 rounded-full bg-warning-tint text-warning-text border border-warning-border">Not planned yet</span>}
                    {coverage.taught[o.id] && <span className="text-xs px-2 py-0.5 rounded-full bg-success-tint text-success-text border border-success-border">
                      {coverage.taught[o.id].date
                        ? `Taught ${new Date(`${coverage.taught[o.id].date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${OUTCOME_LABEL[coverage.taught[o.id].outcome!]}`
                        : 'Taught (unit marked done)'}</span>}
                  </span>}
                </span>
                {myClass && <span className="flex gap-3 text-sm shrink-0 print:hidden">
                  <Link className="font-semibold text-primary" to={`/teaching/worksheets?classId=${encodeURIComponent(myClass.classId)}&subjectId=${encodeURIComponent(subjectId)}&topic=${encodeURIComponent(o.title)}`}>Worksheet</Link>
                  <Link className="font-semibold text-primary" to={`/teaching/assignments/create?classId=${encodeURIComponent(myClass.classId)}&subjectId=${encodeURIComponent(subjectId)}&objectiveId=${encodeURIComponent(o.id)}&topic=${encodeURIComponent(o.title)}`}>Homework</Link>
                </span>}
              </li>)}
            </ul>
          </div>)}
        </section>)}
    </>}
  </div>;
};
