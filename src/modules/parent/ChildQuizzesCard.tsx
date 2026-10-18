import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks, PlayCircle, KeyRound, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { quizService } from '../learning/quizService';
import { splitPupilQuizzes } from '../learning/PupilHomePage';
import { familyAccountService } from '../students/familyAccountService';

type Item = Awaited<ReturnType<typeof quizService.listLearnerQuizzes>>[number];
const shortDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * A child's online quizzes on the parent's page: start one with the child on this phone
 * ("Start it with Amari"), see marks and answers, and reset the child's password at any time.
 */
export const ChildQuizzesCard: React.FC<{ schoolId: string; studentId: string; childName: string }> = ({ schoolId, studentId, childName }) => {
  const first = childName.split(' ')[0] || childName;
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState<{ username: string; password: string } | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setItems(null); setError(null);
    quizService.listLearnerQuizzes(schoolId, studentId)
      .then((rows) => { if (active) setItems(rows); })
      .catch(() => { if (active) setError('Quizzes could not be loaded. Please try again.'); });
    return () => { active = false; };
  }, [schoolId, studentId]);

  const resetPassword = async () => {
    if (!window.confirm(`Give ${first} a new password? The old one stops working.`)) return;
    setBusy(true); setResetError(null);
    try { const r = await familyAccountService.resetMyChild(studentId); setReset({ username: r.username, password: r.password }); }
    catch (e) { setResetError(e instanceof Error ? e.message : 'The password could not be changed.'); }
    finally { setBusy(false); }
  };

  const { toDo, done } = items ? splitPupilQuizzes(items) : { toDo: [], done: [] };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle><span className="inline-flex items-center gap-2"><ListChecks className="w-4 h-4 text-primary" /> Online quizzes</span></CardTitle>
          <CardDescription>Homework {first} does on a phone or computer. It is marked straight away.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-critical-text">{error}</p>}
        {!items && !error && <p className="text-sm text-text-muted">Loading quizzes…</p>}
        {items && toDo.length === 0 && done.length === 0 && <p className="text-sm text-text-muted">No online quizzes yet.</p>}
        {toDo.length > 0 && (
          <ul className="space-y-2">
            {toDo.map((i) => (
              <li key={i.quiz.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{i.quiz.title}</span>
                  <span className="block text-xs text-text-muted">{i.contextLabel.split(' • ').pop()}{i.quiz.dueDate ? ` · hand in by ${shortDay(i.quiz.dueDate)}` : ''}</span>
                </span>
                <Link to={`/parent/quiz/${studentId}/${i.quiz.id}`}>
                  <Button type="button" size="sm" leftIcon={<PlayCircle className="w-4 h-4" />}>{i.attempt?.state === 'draft' ? `Carry on with ${first}` : `Start it with ${first}`}</Button>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <ul className="divide-y divide-line">
            {done.map((i) => (
              <li key={i.quiz.id} className="py-2 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="min-w-0"><span className="font-semibold text-ink">{i.quiz.title}</span> <span className="text-text-muted">· {i.contextLabel.split(' • ').pop()}</span></span>
                <span className="flex items-center gap-3">
                  <span className="font-bold text-success-text">{i.attempt?.score != null ? `${i.attempt.score} / ${i.attempt.maxScore ?? i.totalMarks}` : 'Handed in'}</span>
                  <Link to={`/parent/quiz/${studentId}/${i.quiz.id}`} className="font-semibold text-primary hover:underline">See answers</Link>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-line pt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-text-muted">{first} forgot their password? Give them a new one here.</p>
          <Button type="button" variant="outline" size="sm" isLoading={busy} onClick={() => void resetPassword()} leftIcon={<KeyRound className="w-4 h-4" />}>New password for {first}</Button>
        </div>
        {resetError && <p className="text-xs text-critical-text flex items-center gap-1.5"><AlertCircle className="w-4 h-4" />{resetError}</p>}
      </CardContent>
      <Modal isOpen={reset !== null} onClose={() => setReset(null)} title={`${first}'s new password`} maxWidth="max-w-sm">
        {reset && (
          <div className="space-y-3 text-sm">
            <dl className="rounded-xl border-2 border-dashed border-primary/40 p-3 space-y-1">
              <div><dt className="text-xs text-text-muted">Username</dt><dd className="font-semibold text-ink">{reset.username}</dd></div>
              <div><dt className="text-xs text-text-muted">Password</dt><dd className="font-mono text-lg text-ink">{reset.password}</dd></div>
            </dl>
            <p className="text-xs text-text-muted">Write it down or take a photo. The old password no longer works.</p>
            <div className="flex justify-end"><Button type="button" onClick={() => setReset(null)}>Done</Button></div>
          </div>
        )}
      </Modal>
    </Card>
  );
};
