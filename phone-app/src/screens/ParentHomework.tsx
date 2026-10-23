import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, ChevronRight, FileText } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { isDueAssignment, splitQuizzes, useChildOverview, useChildren, useLearnerQuizzes, useSelectedChild } from '../family';
import { ChildSwitcher, ErrorNote, LoadingCards, PageTitle, Panel, dayLabel, firstName } from '../ui';
import { Owl } from '../Owl';

const statusText: Record<string, string> = { pending: 'Not handed in', missing: 'Missing', late: 'Handed in late', submitted: 'Handed in' };

export const ParentHomework: React.FC = () => {
  const { schoolId } = useAuth();
  const [params, setParams] = useSearchParams();
  const showMarked = params.get('show') === 'marked';
  const kids = useChildren(schoolId);
  const child = useSelectedChild(kids.data);
  const overview = useChildOverview(schoolId, child?.studentId ?? null);
  const quizzes = useLearnerQuizzes(schoolId, child?.studentId ?? null);
  const { toDo, done } = splitQuizzes(quizzes.data ?? []);
  const assignments = overview.data?.academic.assignments ?? [];
  const paperDue = assignments.filter((a) => isDueAssignment(a.submissionStatus));
  const withFeedback = assignments.filter((a) => a.teacherFeedback);
  const name = child ? firstName(child.name) : '';
  const loading = !!child && (!quizzes.data || !overview.data) && !quizzes.error && !overview.error;

  const setTab = (marked: boolean) => setParams(marked ? { show: 'marked' } : {}, { replace: true });

  return (
    <div className="space-y-5 phone-rise">
      <PageTitle>Homework</PageTitle>
      {kids.error && <ErrorNote>{kids.error}</ErrorNote>}
      {kids.data && <ChildSwitcher kids={kids.data} selectedId={child?.studentId ?? null} />}

      <div className="relative flex rounded-2xl bg-[#E3EBEA] p-1" role="tablist">
        {[
          { marked: false, label: `To do · ${toDo.length + paperDue.length}` },
          { marked: true, label: 'Marked' },
        ].map((t) => (
          <button
            key={t.label}
            role="tab"
            aria-selected={showMarked === t.marked}
            onClick={() => setTab(t.marked)}
            className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${showMarked === t.marked ? 'bg-white text-ink shadow-sm' : 'text-text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(quizzes.error || overview.error) && <ErrorNote>{quizzes.error || overview.error}</ErrorNote>}
      {loading && <LoadingCards />}

      {!loading && child && !showMarked && (
        <div className="space-y-3">
          {toDo.map((q) => (
            <Link key={q.quiz.id} to={`/parent/quiz/${child.studentId}/${q.quiz.id}`} className="phone-press block">
              <Panel className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[#F26B3A] text-white grid place-items-center shrink-0">
                  <BookOpen className="w-6 h-6" aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-ink truncate">{q.quiz.title}</span>
                  <span className="block text-sm text-text-muted">
                    {q.contextLabel}
                    {q.quiz.dueDate ? ` · due ${dayLabel(q.quiz.dueDate)}` : ''}
                  </span>
                  <span className="block text-sm font-bold text-primary mt-1">Start it with {name}</span>
                </span>
                <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
              </Panel>
            </Link>
          ))}
          {paperDue.map((a) => (
            <Panel key={a.assignmentId} className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-2xl bg-[#2E9D6A] text-white grid place-items-center shrink-0">
                <FileText className="w-6 h-6" aria-hidden="true" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-ink truncate">{a.title}</span>
                <span className="block text-sm text-text-muted">
                  {a.subjectName} · on paper{a.dueDate ? ` · due ${dayLabel(a.dueDate)}` : ''}
                </span>
              </span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${a.submissionStatus === 'missing' ? 'bg-critical-tint text-critical-text' : 'bg-warning-tint text-warning-text'}`}>
                {statusText[a.submissionStatus] ?? a.submissionStatus}
              </span>
            </Panel>
          ))}
          {toDo.length === 0 && paperDue.length === 0 && (
            <Panel className="text-center py-7">
              <Owl size={84} mood="happy" className="mx-auto" />
              <p className="font-bold text-ink mt-2">All done!</p>
              <p className="text-sm text-text-muted">Nothing is due for {name} right now.</p>
            </Panel>
          )}
        </div>
      )}

      {!loading && child && showMarked && (
        <div className="space-y-3">
          {done.map((q) => {
            const score = q.attempt?.score;
            const max = q.attempt?.maxScore;
            const pct = score != null && max ? score / max : null;
            return (
              <Link key={q.quiz.id} to={`/parent/quiz/${child.studentId}/${q.quiz.id}`} className="phone-press block">
                <Panel className="flex items-center gap-3">
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-ink truncate">{q.quiz.title}</span>
                    <span className="block text-sm text-text-muted">{q.contextLabel}</span>
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                      pct == null ? 'bg-[#E3EBEA] text-text-muted' : pct >= 0.8 ? 'bg-success-tint text-success-text' : pct >= 0.5 ? 'bg-warning-tint text-warning-text' : 'bg-critical-tint text-critical-text'
                    }`}
                  >
                    {score != null && max ? `${score} / ${max}` : 'Marked'}
                  </span>
                </Panel>
              </Link>
            );
          })}
          {withFeedback.map((a) => (
            <Panel key={a.assignmentId}>
              <p className="font-bold text-ink">{a.title}</p>
              <p className="text-sm text-text-muted">{a.subjectName}</p>
              <p className="text-sm text-ink mt-2 leading-relaxed">“{a.teacherFeedback}”</p>
            </Panel>
          ))}
          {done.length === 0 && withFeedback.length === 0 && (
            <Panel className="text-center py-7">
              <p className="font-bold text-ink">No marks yet</p>
              <p className="text-sm text-text-muted">Marked quizzes and teachers' comments show here.</p>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
};
