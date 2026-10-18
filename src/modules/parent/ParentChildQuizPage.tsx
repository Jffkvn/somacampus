import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../lib/authContext';
import { useUnsavedChangesGuard } from '../../lib/useUnsavedChangesGuard';
import { StudentQuizPanel } from '../learning/StudentQuizPanel';
import { parentService } from './parentService';

/**
 * "Start it with Amari": the child does the quiz on the parent's phone, signed in as the parent.
 * The attempt is recorded as the child's; the server checks the parent is linked to the child.
 */
export const ParentChildQuizPage: React.FC = () => {
  const { studentId = '', quizId = '' } = useParams<{ studentId: string; quizId: string }>();
  const { schoolId } = useAuth();
  const [childName, setChildName] = useState('');
  const [dirty, setDirty] = useState(false);
  useUnsavedChangesGuard(dirty, 'Leave the quiz? The answers so far are saved only if you pressed Save.');

  useEffect(() => {
    if (!schoolId) return;
    parentService.getParentChildren(schoolId)
      .then((rows) => setChildName(rows.find((c) => c.studentId === studentId)?.name.split(' ')[0] ?? ''))
      .catch(() => setChildName(''));
  }, [schoolId, studentId]);

  if (!schoolId) return null;
  return (
    <div className="space-y-6 max-w-3xl">
      <Link to="/parent/home" className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-muted hover:text-primary">
        <ArrowLeft className="w-4 h-4" /> Back to home
      </Link>
      <PageHeader eyebrow="Homework" title={childName ? `${childName}'s quiz` : 'Online quiz'}
        description={childName ? `Hand the phone to ${childName}. The answers are saved as ${childName}'s.` : undefined} />
      <StudentQuizPanel schoolId={schoolId} studentId={studentId} quizId={quizId} forChild onDirtyChange={setDirty} />
    </div>
  );
};
