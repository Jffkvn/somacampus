/**
 * P2-03: create an exam sitting from a paper (or standalone) so mark entry
 * is reachable without hardcoding sitting IDs. School owns administration.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { AlertCircle, ClipboardList, Plus } from 'lucide-react';
import { examService } from './examService';
import type { ExamDelivery, ExamSitting } from './examDomain';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/authContext';

const inputClass =
  'w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50';

const SITTING_STATUS: Record<string, string> = {
  draft: 'No marks yet',
  marks_entered: 'Marks entered',
  finalised: 'Final',
};

export interface ExamSittingCreatePageProps {
  schoolId: string;
}

interface PaperOption {
  id: string;
  title: string;
  term_label: string | null;
  status: string;
}

interface ClassOption {
  id: string;
  name: string;
}

interface SubjectOption {
  id: string;
  name: string;
}

export const ExamSittingCreatePage: React.FC<ExamSittingCreatePageProps> = ({ schoolId }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const paperId = params.get('paperId');
  const { role } = useAuth();
  const isLeadership = role === 'admin' || role === 'principal';
  // Teachers set exams only for the classes and subjects they teach.
  const [myPairs, setMyPairs] = useState<Array<{ classId: string; subjectId: string }> | null>(null);

  const [papers, setPapers] = useState<PaperOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [sittings, setSittings] = useState<ExamSitting[]>([]);
  const classNameById = new Map(classes.map((c) => [c.id, c.name]));

  const [title, setTitle] = useState('End of Term Examination');
  const [termLabel, setTermLabel] = useState('Term 1, 2026');
  const [maxMarks, setMaxMarks] = useState(100);
  const [examDate, setExamDate] = useState('');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [delivery, setDelivery] = useState<ExamDelivery>('in_person_only');
  const [venueNote, setVenueNote] = useState('');
  const [selectedPaperId, setSelectedPaperId] = useState(paperId ?? '');

  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const load = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [pap, cls, sub, sit] = await Promise.all([
        supabase.from('exam_papers').select('id, title, term_label, status').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(20),
        supabase.from('classes').select('id, name').eq('school_id', schoolId).is('archived_at', null).order('name'),
        supabase.from('subjects').select('id, name').eq('school_id', schoolId).order('name'),
        examService.listSittings(schoolId),
      ]);
      if (pap.error) throw new Error(`papers: ${pap.error.message}`);
      if (cls.error) throw new Error(`classes: ${cls.error.message}`);
      if (sub.error) throw new Error(`subjects: ${sub.error.message}`);
      let pairs: Array<{ classId: string; subjectId: string }> | null = null;
      if (!isLeadership) {
        const mine = await supabase.rpc('my_teaching', { p_school_id: schoolId });
        if (mine.error) throw new Error(`your classes: ${mine.error.message}`);
        pairs = ((mine.data ?? []) as any[]).map((r) => ({ classId: String(r.class_id), subjectId: String(r.subject_id) }));
      }
      setMyPairs(pairs);
      setPapers((pap.data ?? []) as unknown as PaperOption[]);
      setClasses(((cls.data ?? []) as ClassOption[]).filter((c) => !pairs || pairs.some((p) => p.classId === c.id)));
      setSubjects((sub.data ?? []) as SubjectOption[]);
      setSittings(sit);

      if (paperId) {
        const match = (pap.data ?? []).find((p: any) => p.id === paperId) as any;
        if (match?.title) setTitle(match.title);
        if (match?.term_label) setTermLabel(match.term_label);
      }
    } catch (err: any) {
      setError(err?.message ?? 'Could not load exam setup');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, paperId, isLeadership]);

  const create = async () => {
    if (myPairs && (!classId || !subjectId)) {
      setError('Choose the class and subject this exam is for.');
      return;
    }
    setIsSaving(true);
    try {
      const sitting = await examService.createSitting({
        schoolId,
        subjectId: subjectId || null,
        classId: classId || null,
        termLabel,
        title,
        examDate: examDate || null,
        maxMarks,
        venueNote: venueNote || null,
        delivery,
      });
      navigate(`/assessments/exams/${sitting.id}`);
    } catch (err: any) {
      const message: string = err?.message ?? '';
      setError(/row-level security|permission/i.test(message)
        ? 'You can only set exams for the classes and subjects you teach.'
        : message || 'Could not create sitting');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="Marks"
        title="Exams"
        description="Set up each exam the school runs, then enter the marks here. Marks go straight onto report cards."
      />

      {error && (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardContent className="py-3 text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" /> Create sitting
          </CardTitle>
          <CardDescription>
            Link a draft paper if you have one. Candidates come from the class you pick.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Title</label>
              <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Term label</label>
              <input className={inputClass} value={termLabel} onChange={(e) => setTermLabel(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max marks</label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={maxMarks}
                onChange={(e) => setMaxMarks(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Exam date</label>
              <input type="date" className={inputClass} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Class (candidates)</label>
              <select className={inputClass} value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">{myPairs ? '— choose your class —' : '— optional —'}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
              <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">{myPairs ? '— choose your subject —' : '— optional —'}</option>
                {subjects
                  .filter((s) => !myPairs || myPairs.some((p) => p.classId === classId && p.subjectId === s.id))
                  .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Exam paper (optional)</label>
              <select
                className={inputClass}
                value={selectedPaperId}
                onChange={(e) => {
                  setSelectedPaperId(e.target.value);
                  const match = papers.find((p) => p.id === e.target.value);
                  if (match?.title) setTitle(match.title);
                  if (match?.term_label) setTermLabel(match.term_label);
                }}
              >
                <option value="">— none —</option>
                {papers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery (school-run)</label>
              <select
                className={inputClass}
                value={delivery}
                onChange={(e) => setDelivery(e.target.value as ExamDelivery)}
              >
                <option value="in_person_only">In person only</option>
                <option value="pdf_allowed">PDF / offline allowed</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Venue / note</label>
            <input
              className={inputClass}
              value={venueNote}
              onChange={(e) => setVenueNote(e.target.value)}
              placeholder="e.g. Main hall — school invigilates"
            />
          </div>
          <Button type="button" variant="primary" disabled={isSaving || !title.trim() || !termLabel.trim()} onClick={() => void create()}>
            {isSaving ? 'Creating…' : 'Create sitting & enter marks'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-primary" /> Exams this year
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-slate-500">Loading sittings…</p>}
          {!isLoading && sittings.length === 0 && (
            <p className="text-sm text-slate-600">
              No exams yet. Set one up above, then enter the marks.
            </p>
          )}
          {sittings.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {sittings.map((s) => (
                <li key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {s.title}
                      {s.classId && classNameById.get(s.classId) ? ` · ${classNameById.get(s.classId)}` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.termLabel} · max {s.maxMarks}
                      {s.examDate ? ` · ${s.examDate}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={s.status === 'finalised' ? 'success' : 'info'} label={SITTING_STATUS[s.status] ?? s.status} />
                    <Button size="sm" variant="outline" onClick={() => navigate(`/assessments/exams/${s.id}`)}>
                      Enter marks
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
