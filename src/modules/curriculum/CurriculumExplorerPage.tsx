import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Search } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardContent } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { teachingCurriculumService, type TeachingChoice, type TeachingCurriculum } from './teachingCurriculumService';

export const CurriculumExplorerPage: React.FC = () => {
  const { schoolId, role, user } = useAuth();
  const [choices, setChoices] = useState<TeachingChoice[]>([]);
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [context, setContext] = useState<TeachingCurriculum | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const leadership = ['admin', 'principal', 'director'].includes(role);
  const canPrepare = role === 'teacher' || leadership;
  useEffect(() => {
    let cancelled = false;
    setChoices([]); setContext(null); setClassId(''); setSubjectId(''); setError(null);
    if (!schoolId || !canPrepare) return;
    setLoading(true);
    (async () => {
      const teacherId = await resolveMyEmployeeId(schoolId);
      const rows = await teachingCurriculumService.getTeachingChoices(schoolId, teacherId ?? '', leadership);
      if (cancelled) return;
      setChoices(rows);
      setClassId(rows[0]?.classId ?? ''); setSubjectId(rows[0]?.subjectId ?? '');
      if (!rows.length) setError('No teaching assignments are linked to your account. Ask the school office to check your class and subject.');
    })().catch((e) => { if (!cancelled) setError(e.message ?? 'Could not load your teaching assignments.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [schoolId, leadership, retry, user?.id, canPrepare]);
  useEffect(() => {
    let cancelled = false;
    setContext(null); setSearch('');
    if (!schoolId || !canPrepare || !classId || !subjectId) return;
    setLoading(true); setError(null);
    teachingCurriculumService.getTeachingCurriculum(schoolId, classId, subjectId)
      .then((res) => { if (!cancelled) setContext(res); })
      .catch((e) => { if (!cancelled) setError(e.message ?? 'Could not load learning goals.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [schoolId, classId, subjectId, retry, user?.id, canPrepare]);
  const classes = useMemo(() => Array.from(new Map(choices.map((c) => [c.classId, c])).values()), [choices]);
  const subjects = choices.filter((c) => c.classId === classId);
  const goals = context?.objectives.filter((o) => `${o.title} ${o.description} ${o.code}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  if (!schoolId) return <Card><CardContent>Sign in to view your school's teaching curriculum.</CardContent></Card>;
  if (!canPrepare) return <Card><CardContent>Learning goals are available to school teaching staff.</CardContent></Card>;
  return <div className="space-y-6">
    <PageHeader eyebrow="Teaching" title="Learning Goals" description="Choose your class and subject to see what pupils should learn." />
    <div className="flex flex-wrap gap-4 rounded-xl border border-line bg-surface p-4">
      <label className="text-sm font-medium">Class<select aria-label="Class" value={classId} onChange={(e) => { const id = e.target.value; setClassId(id); setSubjectId(choices.find((c) => c.classId === id)?.subjectId ?? ''); }} className="block mt-1 rounded-lg border border-line p-2 bg-surface">
        <option value="">Choose a class</option>{classes.map((c) => <option key={c.classId} value={c.classId}>{c.className}</option>)}
      </select></label>
      <label className="text-sm font-medium">Subject<select aria-label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="block mt-1 rounded-lg border border-line p-2 bg-surface">
        <option value="">Choose a subject</option>{subjects.map((c) => <option key={c.subjectId} value={c.subjectId}>{c.subjectName}</option>)}
      </select></label>
      <Link className="ml-auto self-end text-primary font-semibold text-sm" to={`/teaching/worksheets?classId=${encodeURIComponent(classId)}&subjectId=${encodeURIComponent(subjectId)}`}><FileText className="inline w-4 h-4 mr-1" />Create worksheet</Link>
    </div>
    {loading && <LoadingState label="Loading your learning goals..." />}
    {error && <div role="alert" className="rounded-xl border border-warning-border bg-warning-tint text-warning-text p-4 text-sm">{error}<button className="ml-3 underline font-semibold" onClick={() => setRetry((v) => v + 1)}>Try again</button><p className="mt-2">You can still prepare a topic worksheet while the curriculum is being configured.</p></div>}
    {!loading && context && <>
      <p className="text-sm text-text-muted">{context.frameworkName} · {context.subjectName} · {classes.find((c) => c.classId === classId)?.className} · Edition {context.versionCode}</p>
      {context.objectives.some((o) => !o.isAuthoritative) && <p className="rounded-lg bg-warning-tint border border-warning-border p-3 text-sm text-warning-text">Some goals below are demonstration content. The school must review and load its approved curriculum before using them as official references.</p>}
      <label className="flex gap-2 items-center rounded-lg border border-line bg-surface p-3"><Search className="w-4 h-4 text-text-muted" /><input className="w-full bg-transparent outline-none text-sm" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a topic or learning goal" aria-label="Find a learning goal" /></label>
      {!goals.length ? <Card><CardContent className="py-8 text-center text-text-muted">{context.objectives.length ? 'No learning goals match your search.' : 'No learning goals have been loaded for this class and subject yet. Ask the school office to add its approved content.'}</CardContent></Card> : goals.map((goal) => <Card key={goal.id}><CardContent className="py-5 space-y-3">
        <div className="flex items-start gap-3"><BookOpen className="w-5 h-5 text-primary shrink-0" /><div><h2 className="font-semibold text-text">{goal.title}</h2><p className="text-sm text-text-muted mt-1">{goal.description}</p></div></div>
        <div className="flex flex-wrap gap-4 text-sm"><Link className="font-semibold text-primary" to={`/teaching/assignments/create?classId=${encodeURIComponent(classId)}&subjectId=${encodeURIComponent(subjectId)}&objectiveId=${encodeURIComponent(goal.id)}&topic=${encodeURIComponent(goal.title)}`}>Create homework</Link><Link className="font-semibold text-primary" to={`/teaching/worksheets?classId=${encodeURIComponent(classId)}&subjectId=${encodeURIComponent(subjectId)}&topic=${encodeURIComponent(goal.title)}`}>Create worksheet</Link></div>
        <details className="text-xs text-text-muted"><summary className="cursor-pointer">Curriculum reference</summary><p className="mt-2">Code: {goal.code} · {goal.isAuthoritative ? 'School curriculum content' : 'Demonstration content'}{goal.provenanceSource ? ` · Source: ${goal.provenanceSource}` : ''}</p></details>
      </CardContent></Card>)}
    </>}
  </div>;
};
