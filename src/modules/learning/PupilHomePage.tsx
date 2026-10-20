import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, PlayCircle } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';
import { quizService } from './quizService';
import { InstallCard } from '@phone/index';

type Item = Awaited<ReturnType<typeof quizService.listLearnerQuizzes>>[number];

const dayText = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const todayIso = () => new Date().toISOString().slice(0, 10);

/** Splits a pupil's quizzes into "to do" (soonest first) and "finished" (newest first). */
export function splitPupilQuizzes(items: Item[]): { toDo: Item[]; done: Item[] } {
  const done = items.filter((i) => i.attempt?.state === 'scored');
  const toDo = items.filter((i) => i.attempt?.state !== 'scored' && i.quiz.status !== 'archived')
    .sort((a, b) => (a.quiz.dueDate ?? '9999').localeCompare(b.quiz.dueDate ?? '9999'));
  return { toDo, done };
}

/**
 * The pupil's home: what is due first, in big buttons and simple words a Year 3 child can read.
 */
export const PupilHomePage: React.FC = () => {
  const { schoolId, user } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!schoolId || !user?.id) throw new Error('Please sign in again.');
        const { data, error: e } = await supabase.from('students')
          .select('id, person:people!inner(first_name, auth_user_id)').eq('person.auth_user_id', user.id).maybeSingle();
        if (e || !data) throw new Error('Your pupil record was not found. Ask your class teacher.');
        const person = Array.isArray((data as any).person) ? (data as any).person[0] : (data as any).person;
        const list = await quizService.listLearnerQuizzes(schoolId, (data as any).id);
        if (!active) return;
        setFirstName(person?.first_name ?? '');
        setItems(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Your homework could not be loaded. Try again.');
      }
    })();
    return () => { active = false; };
  }, [schoolId, user?.id]);

  if (error) return <p role="alert" className="text-base text-critical-text">{error}</p>;
  if (!items) return <LoadingState label="Loading your homework…" />;
  const { toDo, done } = splitPupilQuizzes(items);
  const today = todayIso();

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-black text-ink">Hello{firstName ? `, ${firstName}` : ''}!</h1>
        <p className="text-lg text-text-muted mt-1">
          {toDo.length === 0 ? 'Nothing to do right now. Well done!' : `You have ${toDo.length} ${toDo.length === 1 ? 'quiz' : 'quizzes'} to do.`}
        </p>
      </div>
      <InstallCard />

      {toDo.length > 0 && (
        <section className="space-y-3" aria-label="Due soon">
          <h2 className="text-xl font-bold text-ink">Due soon</h2>
          {toDo.map((i) => {
            const late = Boolean(i.quiz.dueDate && i.quiz.dueDate < today);
            const started = i.attempt?.state === 'draft';
            return (
              <Link key={i.quiz.id} to={`/student/quiz/${i.quiz.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border-2 border-primary/30 bg-white p-4 hover:border-primary focus:outline-none focus:ring-4 focus:ring-primary/30">
                <span className="min-w-0">
                  <span className="block text-lg font-bold text-ink">{i.quiz.title}</span>
                  <span className="block text-sm text-text-muted">{i.contextLabel.split(' • ').pop()} · {i.questionCount} {i.questionCount === 1 ? 'question' : 'questions'}</span>
                  {i.quiz.dueDate && (
                    <span className={`mt-1 inline-flex items-center gap-1 text-sm font-semibold ${late ? 'text-critical-text' : 'text-warning-text'}`}>
                      <Clock className="w-4 h-4" /> {late ? `Late: it was due ${dayText(i.quiz.dueDate)}` : `Hand in by ${dayText(i.quiz.dueDate)}`}
                    </span>
                  )}
                </span>
                <span className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-primary text-white px-4 py-3 text-base font-bold">
                  <PlayCircle className="w-5 h-5" /> {started ? 'Carry on' : 'Start'}
                </span>
              </Link>
            );
          })}
        </section>
      )}

      {done.length > 0 && (
        <section className="space-y-3" aria-label="Finished">
          <h2 className="text-xl font-bold text-ink">Finished</h2>
          {done.map((i) => (
            <Link key={i.quiz.id} to={`/student/quiz/${i.quiz.id}`}
              className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 hover:border-primary/50">
              <span className="min-w-0">
                <span className="block text-base font-bold text-ink">{i.quiz.title}</span>
                <span className="block text-sm text-text-muted">{i.contextLabel.split(' • ').pop()}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="flex items-center gap-1 text-lg font-black text-success-text">
                  <CheckCircle2 className="w-5 h-5" />
                  {i.attempt?.score != null ? `${i.attempt.score} / ${i.attempt.maxScore ?? i.totalMarks}` : 'Handed in'}
                </span>
                <span className="block text-sm font-semibold text-primary">See answers</span>
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
};
