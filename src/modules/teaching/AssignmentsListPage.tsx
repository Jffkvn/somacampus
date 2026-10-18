import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TeacherQuizzesPage } from '../learning/TeacherQuizzesPage';
import { useAuth } from '../../lib/authContext';
import { assignmentService } from './assignmentService';
import type { Assignment, EvidenceTrack } from '../../types/domain';

const TYPE_LABEL: Record<string, string> = {
  homework: 'Homework', classwork: 'Classwork', worksheet: 'Worksheet', quiz: 'Quiz', project: 'Project', practical: 'Practical',
};
const STATUS_LABEL: Record<string, string> = { published: 'Published', draft: 'Draft', closed: 'Closed', archived: 'Archived' };
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';

/** Homework: on paper, or online quizzes for Year 3 and up. One place for both. */
export const AssignmentsListPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: 'paper' | 'online' = searchParams.get('tab') === 'online' ? 'online' : 'paper';
  const setTab = (t: 'paper' | 'online') => setSearchParams(t === 'online' ? { tab: 'online' } : {}, { replace: true });
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trackFilter, setTrackFilter] = useState<'all' | EvidenceTrack>('all');

  useEffect(() => {
    if (!schoolId) {
      setIsLoading(false);
      return;
    }
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    assignmentService
      .getAssignments(schoolId)
      .then((data) => {
        if (isMounted) {
          setAssignments(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message ?? 'Homework could not be loaded.');
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [schoolId]);

  const filtered = assignments.filter((a) => {
    // Hide internal QA leftovers (TEST_*) from the working list unless published.
    if (a.status !== 'published' && /^TEST[_-]/i.test(a.title ?? '')) return false;
    if (trackFilter === 'all') return true;
    return a.evidenceTrack === trackFilter;
  });

  // Fail-closed tenant gate: never fall back to a demo school when unauthenticated.
  if (!schoolId) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto px-4 py-6">
        <Card>
          <CardContent>
            <p className="text-sm font-bold text-slate-800">Sign in to see homework</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Homework</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            On paper, or as an online quiz for Year 3 and up.
          </p>
        </div>
        <Link to={tab === 'online' ? '/teaching/assignments/new?how=online' : '/teaching/assignments/new'}>
          <Button variant="primary">
            + New homework
          </Button>
        </Link>
      </div>

      {/* On paper / Online quizzes */}
      <div className="flex items-center gap-2 border-b border-slate-200" role="tablist">
        {(['paper', 'online'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === t ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t === 'paper' ? 'On paper' : 'Online quizzes'}
          </button>
        ))}
      </div>

      {tab === 'online' ? <TeacherQuizzesPage embedded /> : (<>
      {/* Practice / counts towards marks */}
      <div className="flex items-center gap-2 pb-2">
        <button
          onClick={() => setTrackFilter('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            trackFilter === 'all'
              ? 'bg-primary text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          All ({assignments.length})
        </button>
        <button
          onClick={() => setTrackFilter('diagnostic_evidence')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            trackFilter === 'diagnostic_evidence'
              ? 'bg-primary text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Practice ({assignments.filter((a) => a.evidenceTrack === 'diagnostic_evidence').length})
        </button>
        <button
          onClick={() => setTrackFilter('formal_graded')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            trackFilter === 'formal_graded'
              ? 'bg-indigo-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Counts towards marks ({assignments.filter((a) => a.evidenceTrack === 'formal_graded').length})
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Loading state */}
      {isLoading ? (
        <LoadingState label="Loading homework..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No homework here yet"
          description={trackFilter === 'all' ? 'Set homework with New homework.' : 'Nothing matches this filter.'}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((a) => {
            const isFormal = a.evidenceTrack === 'formal_graded';
            return (
              <Card key={a.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isFormal
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-surface-tint text-primary border border-primary/20'
                        }`}
                      >
                        {isFormal ? 'Counts towards marks' : 'Practice'}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase font-medium">
                        {TYPE_LABEL[a.submissionType] ?? a.submissionType}
                      </span>
                    </div>
                    <CardTitle className="text-base font-semibold text-slate-900">
                      {a.title}
                    </CardTitle>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {a.className} {a.streamName ? `• ${a.streamName}` : ''} &bull;{' '}
                      {a.subjectName ?? 'General'}
                    </p>
                  </div>
                  <StatusPill
                    status={a.status === 'published' ? 'success' : 'neutral'}
                    label={STATUS_LABEL[a.status] ?? a.status}
                    size="sm"
                  />
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  <p className="text-xs text-slate-600 line-clamp-2">{a.instructions}</p>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <div>
                      <span>Hand in by {a.dueDate}</span>
                      {isFormal && a.maxScore && (
                        <span className="ml-2 font-semibold text-slate-700">
                          Out of {a.maxScore}
                        </span>
                      )}
                    </div>
                    <div className="font-medium text-slate-700">
                      {a.submittedCount ?? 0} of {a.expectedCount ?? 0} handed in
                      {(a.missingCount ?? 0) > 0 && (
                        <span className="text-red-600 ml-1">
                          &bull; {a.missingCount} missing
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link to={`/teaching/assignments/${a.id}`}>
                      <Button variant="outline" size="sm" className="w-full text-xs">
                        See pupils&apos; work &rarr;
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      </>)}
    </div>
  );
};
