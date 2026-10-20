import React from 'react';
import { Link } from 'react-router-dom';
import { PlayCircle, Star } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { splitQuizzes, useLearnerQuizzes, useMyPupil, type LearnerQuiz } from '../family';
import { ErrorNote, LoadingCards, PageTitle, Panel, Section, dayLabel } from '../ui';
import { Owl } from '../Owl';
import { PopupsCard } from '../PopupsCard';

const CARD_COLOURS = ['#F26B3A', '#2E9D6A', '#0F6B6B', '#3E7CB1'];

/** Stars for a mark: 3 for 90% and above, 2 for 70%, otherwise 1. */
export function starsFor(score: number | null | undefined, max: number | null | undefined): number {
  if (score == null || !max) return 0;
  const p = score / max;
  return p >= 0.9 ? 3 : p >= 0.7 ? 2 : 1;
}

const Stars: React.FC<{ count: number }> = ({ count }) => (
  <span className="flex gap-0.5 text-[#E0A400]" aria-label={`${count} of 3 stars`}>
    {[0, 1, 2].map((i) => (
      <Star key={i} className="w-5 h-5" fill={i < count ? 'currentColor' : 'none'} style={{ opacity: i < count ? 1 : 0.3 }} aria-hidden="true" />
    ))}
  </span>
);

function usePupilQuizzes() {
  const { schoolId, user } = useAuth();
  const me = useMyPupil(user?.id ?? null);
  const quizzes = useLearnerQuizzes(schoolId, me.data?.studentId ?? null);
  return { me, quizzes, ...splitQuizzes(quizzes.data ?? []) };
}

/** The pupil's home: the owl says what is due, then big cards a Year 3 child can tap. */
export const PupilHome: React.FC = () => {
  const { me, quizzes, toDo, done } = usePupilQuizzes();
  const error = me.error || quizzes.error;
  const loading = !error && (!me.data || !quizzes.data);
  const stars = done.reduce((sum, q) => sum + starsFor(q.attempt?.score, q.attempt?.maxScore), 0);

  return (
    <div className="space-y-5 phone-rise">
      <div className="flex items-end gap-1.5 pt-1">
        <div className="phone-bob shrink-0">
          <Owl size={100} mood={toDo.length === 0 && !loading ? 'happy' : 'normal'} />
        </div>
        <p className="mb-8 flex-1 rounded-[20px] rounded-bl-md bg-white px-4 py-3 text-[17px] font-bold leading-snug text-ink shadow-[0_10px_30px_rgba(20,50,59,.08)]">
          Hi{me.data?.firstName ? ` ${me.data.firstName}` : ''}!{' '}
          {loading ? 'Let me look…' : toDo.length === 0 ? 'You did all your quizzes. Well done!' : `You have ${toDo.length} ${toDo.length === 1 ? 'quiz' : 'quizzes'} to do.`}
        </p>
      </div>
      {!loading && stars > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF3CC] px-3.5 py-2 text-sm font-bold text-[#9A5B00]">
          <Star className="w-4 h-4" fill="currentColor" aria-hidden="true" /> {stars} stars so far
        </span>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      {loading && <LoadingCards count={2} />}
      <PopupsCard />

      {toDo.length > 0 && (
        <Section title="Due soon">
          <div className="space-y-3">
            {toDo.map((q, i) => (
              <QuizCard key={q.quiz.id} q={q} colour={CARD_COLOURS[i % CARD_COLOURS.length]} />
            ))}
          </div>
        </Section>
      )}

      {done.length > 0 && (
        <Section title="My last marks" action={<Link to="/student/marks" className="text-sm font-bold text-primary">See all</Link>}>
          <div className="grid grid-cols-2 gap-3">
            {done.slice(0, 2).map((q, i) => (
              <div key={q.quiz.id} className="rounded-[22px] p-3.5" style={{ background: i ? '#DDF3EC' : '#FFF3CC' }}>
                <Stars count={starsFor(q.attempt?.score, q.attempt?.maxScore)} />
                <p className="mt-2 text-xl font-extrabold text-ink">{q.attempt?.score != null && q.attempt?.maxScore ? `${q.attempt.score}/${q.attempt.maxScore}` : 'Marked'}</p>
                <p className="text-[13px] font-semibold text-text-muted truncate">{q.quiz.title}</p>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
};

const QuizCard: React.FC<{ q: LearnerQuiz; colour: string }> = ({ q, colour }) => (
  <Link to={`/student/quiz/${q.quiz.id}`} className="phone-press block rounded-[24px] p-4 text-white relative overflow-hidden" style={{ background: colour }}>
    <p className="text-[13px] font-bold text-white/90">
      {q.contextLabel} · {q.questionCount} {q.questionCount === 1 ? 'question' : 'questions'}
    </p>
    <p className="mt-1 text-2xl font-extrabold leading-tight">{q.quiz.title}</p>
    <div className="mt-3 flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-white/90">{q.quiz.dueDate ? `Hand in by ${dayLabel(q.quiz.dueDate)}` : 'Any time'}</span>
      <span className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-[15px] font-extrabold" style={{ color: colour }}>
        <PlayCircle className="w-5 h-5" aria-hidden="true" /> {q.attempt?.state === 'draft' ? 'Carry on' : 'Start'}
      </span>
    </div>
  </Link>
);

/** All the pupil's marks, with stars. */
export const PupilMarks: React.FC = () => {
  const { me, quizzes, done } = usePupilQuizzes();
  const error = me.error || quizzes.error;
  const loading = !error && (!me.data || !quizzes.data);
  return (
    <div className="space-y-5 phone-rise">
      <PageTitle>My marks</PageTitle>
      {error && <ErrorNote>{error}</ErrorNote>}
      {loading && <LoadingCards />}
      {!loading && done.length === 0 && !error && (
        <Panel className="text-center py-7">
          <Owl size={84} className="mx-auto" />
          <p className="font-bold text-ink mt-2">No marks yet</p>
          <p className="text-sm text-text-muted">Finish a quiz and your mark shows here.</p>
        </Panel>
      )}
      <div className="space-y-3">
        {done.map((q) => (
          <Link key={q.quiz.id} to={`/student/quiz/${q.quiz.id}`} className="phone-press block">
            <Panel className="flex items-center gap-3">
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-ink truncate">{q.quiz.title}</span>
                <span className="block text-sm text-text-muted">
                  {q.contextLabel}
                  {q.attempt?.score != null && q.attempt?.maxScore ? ` · ${q.attempt.score} out of ${q.attempt.maxScore}` : ''}
                </span>
              </span>
              <Stars count={starsFor(q.attempt?.score, q.attempt?.maxScore)} />
            </Panel>
          </Link>
        ))}
      </div>
    </div>
  );
};
