import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../lib/authContext';
import { resolveMyStudentId } from './learningCockpitService';
import { StudentQuizPanel } from './StudentQuizPanel';
import { LoadingState } from '../../components/ui/LoadingState';

/** A pupil's quiz: /student/quiz/:quizId */
export const StudentQuizPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const [searchParams] = useSearchParams();
  const attemptId = searchParams.get('attemptId') || undefined;
  const { schoolId, user } = useAuth();
  const [studentId, setStudentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setError('Sign in to do this quiz.');
      return;
    }
    resolveMyStudentId(user.id)
      .then(setStudentId)
      .catch((e) => {
        console.error(e);
        setError('Your pupil record was not found. Ask your class teacher.');
      });
  }, [user?.id]);

  // Still finding the pupil: show loading, not "Unavailable".
  if (!schoolId || !quizId || (!studentId && !error)) {
    return <LoadingState label="Loading quiz..." />;
  }
  if (error || !studentId) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Homework" title="Online quiz" />
        <p className="text-sm text-rose-700">{error ?? 'Unavailable'}</p>
        <Link to="/student/today" className="text-sm font-semibold text-primary hover:underline">
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="Homework"
        title="Online quiz"
        description="Answer every question, then press Hand in. You see your mark straight away."
      />
      <StudentQuizPanel
        schoolId={schoolId}
        studentId={studentId}
        quizId={quizId}
        attemptId={attemptId}
      />
      <Link
        to="/student/today"
        className="text-sm font-semibold text-primary hover:underline"
      >
        Back to home
      </Link>
    </div>
  );
};
