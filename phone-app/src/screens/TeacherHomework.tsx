import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { resolveMyEmployeeId } from '@/modules/auth/identity';
import { assignmentService } from '@/modules/teaching/assignmentService';
import { quizService } from '@/modules/learning/quizService';
import { handInLabel } from '@/modules/learning/quizSummary';
import { quizTab } from '@/modules/learning/TeacherQuizzesPage';
import type { Assignment } from '@/types/domain';
import { ErrorNote, LoadingCards, PageTitle, Panel, Ring, Section, dayLabel } from '../ui';

type Quiz = Awaited<ReturnType<typeof quizService.listTeacherQuizzes>>[number];

interface Card { id: string; title: string; who: string; due: string | null; done: number; expected: number; to: string }

const ringColour = (pct: number) => (pct >= 80 ? 'var(--green)' : pct >= 40 ? 'var(--sun)' : 'var(--coral)');

const HomeworkCard: React.FC<{ card: Card }> = ({ card }) => {
  const pct = card.expected > 0 ? Math.round((100 * card.done) / card.expected) : 0;
  return (
    <Link to={card.to} className="phone-press block">
      <Panel className="flex items-center gap-3.5">
        <Ring percent={pct} size={56} stroke={6} color={ringColour(pct)} track="#E3EBEA">
          <span className="text-[11px] font-extrabold leading-none">{card.done}/{card.expected}</span>
        </Ring>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-ink truncate">{card.title}</span>
          <span className="block text-sm text-text-muted truncate">{card.who}{card.due ? ` · hand in ${card.due}` : ''}</span>
        </span>
        <ChevronRight className="w-5 h-5 text-text-muted shrink-0" aria-hidden="true" />
      </Panel>
    </Link>
  );
};

export const TeacherHomework: React.FC = () => {
  const { schoolId } = useAuth();
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [paper, setPaper] = useState<Assignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!schoolId) return;
    let active = true;
    (async () => {
      try {
        const me = await resolveMyEmployeeId(schoolId);
        if (!me) throw new Error('No staff record is linked to your sign-in. Ask the school office.');
        const [q, a] = await Promise.all([quizService.listTeacherQuizzes(schoolId, me), assignmentService.getAssignments(schoolId)]);
        if (!active) return;
        setQuizzes(q);
        setPaper(a.filter((x) => x.teacherId === me && x.status !== 'draft'));
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Homework could not be loaded.');
      }
    })();
    return () => { active = false; };
  }, [schoolId]);

  if (error) return <div className="space-y-4"><PageTitle>Homework</PageTitle><ErrorNote>{error}</ErrorNote></div>;
  if (!quizzes || !paper) return <LoadingCards count={4} />;

  const open = quizzes.filter((q) => quizTab(q) === 'open').map<Card>((q) => ({
    id: q.id, title: q.title, who: q.contextLabel || 'No class yet', due: handInLabel(q.dueDate, q.dueTime ?? null),
    done: q.submissionCount ?? 0, expected: q.expectedCount ?? 0, to: `/teaching/quizzes/${q.id}/results`,
  }));
  const finished = quizzes.filter((q) => quizTab(q) === 'finished').slice(0, 5).map<Card>((q) => ({
    id: q.id, title: q.title, who: q.contextLabel || '', due: null, done: q.submissionCount ?? 0, expected: q.expectedCount ?? 0, to: `/teaching/quizzes/${q.id}/results`,
  }));
  const handIn = paper.slice(0, 10).map<Card>((a) => ({
    id: a.id, title: a.title, who: [a.className, a.streamName, a.subjectName].filter(Boolean).join(' · '), due: a.dueDate ? dayLabel(a.dueDate) : null,
    done: (a as Assignment & { submittedCount?: number }).submittedCount ?? 0, expected: (a as Assignment & { expectedCount?: number }).expectedCount ?? 0,
    to: `/teaching/assignments/${a.id}`,
  }));

  return (
    <div className="space-y-6 phone-rise">
      <PageTitle right={<Link to="/teaching/assignments/new" aria-label="Set homework" className="phone-press w-11 h-11 rounded-full bg-primary text-white grid place-items-center"><Plus className="w-5 h-5" aria-hidden="true" /></Link>}>Homework</PageTitle>

      <Section title="Online quizzes open now">
        {open.length === 0 ? <Panel><p className="text-text-muted">No quizzes open right now.</p></Panel> : open.map((c) => <HomeworkCard key={c.id} card={c} />)}
      </Section>

      <Section title="Homework to hand in">
        {handIn.length === 0 ? <Panel><p className="text-text-muted">No homework set yet.</p></Panel> : handIn.map((c) => <HomeworkCard key={c.id} card={c} />)}
      </Section>

      {finished.length > 0 && (
        <Section title="Recently finished">
          {finished.map((c) => <HomeworkCard key={c.id} card={c} />)}
        </Section>
      )}

      <p className="text-sm text-text-muted text-center">Making quizzes works here too, but is easier on a computer.</p>
    </div>
  );
};
