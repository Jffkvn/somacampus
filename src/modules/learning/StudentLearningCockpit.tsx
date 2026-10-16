import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill, type StatusVariant } from '../../components/ui/StatusPill';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  Camera,
  MessageSquareText,
  TrendingUp,
  ArrowRight,
} from 'lucide-react';
import type { CockpitWorkItem, StudentLearningCockpit } from './learningCockpitDomain';
import { StudentWorkSubmitModal } from './StudentWorkSubmitModal';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';

const STATE_PILL: Record<string, StatusVariant> = {
  reviewed: 'success',
  submitted: 'info',
  resubmitted: 'info',
  late: 'warning',
  revision_requested: 'pending',
  missing: 'critical',
  draft: 'neutral',
  assigned: 'pending',
};

function WorkRow({
  item,
  onSubmitWork,
}: {
  item: CockpitWorkItem;
  onSubmitWork?: (item: CockpitWorkItem) => void;
}) {
  const canHandIn =
    item.source === 'assignment' && !item.hasResult && item.bucket !== 'reviewed';
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800 truncate">{item.title}</p>
        <p className="text-xs text-slate-400">
          {item.activityType ? `${item.activityType} · ` : ''}
          {item.subject ? `${item.subject} · ` : ''}
          {item.dueDate ? `Due ${item.dueDate}` : item.assignedDate ? `Assigned ${item.assignedDate}` : 'No due date'}
          {typeof item.score === 'number' ? ` · ${item.score}${item.maxScore != null ? `/${item.maxScore}` : ''}` : ''}
        </p>
        {canHandIn && onSubmitWork && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={<Camera className="w-3.5 h-3.5" />}
            className="mt-2"
            onClick={() => onSubmitWork(item)}
          >
            {item.hasSubmission ? 'Resubmit photo' : 'Hand in photo'}
          </Button>
        )}
      </div>
      <StatusPill status={STATE_PILL[item.state] ?? 'neutral'} label={item.state.replace(/_/g, ' ')} />
    </li>
  );
}

/**
 * M6 Student Today learning cockpit panels.
 * Today · Learning · Due · Overdue · Feedback · Progress · Next
 * Progress ≠ completion (charter LOCKED #12).
 */
export const StudentLearningCockpitPanels: React.FC<{
  cockpit: StudentLearningCockpit;
  schoolId: string;
  studentId: string;
}> = ({ cockpit, schoolId, studentId }) => {
  const { progress, next } = cockpit;
  const [submitTarget, setSubmitTarget] = useState<CockpitWorkItem | null>(null);

  // Photo hand-in only where the school allows homework uploads; otherwise work goes in on paper.
  const school = useSchoolIdentity(schoolId);
  const uploadsAllowed = school.features?.homeworkUploads === true;
  const openSubmit = uploadsAllowed ? (item: CockpitWorkItem) => setSubmitTarget(item) : undefined;
  const assignmentIdFrom = (item: CockpitWorkItem) =>
    item.id.startsWith('assignment:') ? item.id.slice('assignment:'.length) : item.id;

  return (
    <div className="space-y-6">
      {/* Progress strip */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              <span className="inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" /> Progress
              </span>
            </CardTitle>
            <CardDescription>
              Reviewed work is progress. Submitted work is not finished until a teacher marks it.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total', value: progress.total },
              { label: 'Due', value: progress.due },
              { label: 'Overdue', value: progress.overdue },
              { label: 'Submitted', value: progress.submitted },
              { label: 'Reviewed', value: progress.reviewed },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">{k.label}</p>
                <p className="text-lg font-bold text-slate-900">{k.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {progress.completionPct}% of your work has teacher feedback ({progress.withFeedback} pieces).
          </p>
        </CardContent>
      </Card>

      {/* Next */}
      {next && (
        <Card className="border-primary/30 bg-surface-tint/40">
          <CardHeader>
            <div>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <ArrowRight className="w-4 h-4 text-primary" /> Next up
                </span>
              </CardTitle>
              <CardDescription>Start here first.</CardDescription>
            </div>
            <StatusPill status={STATE_PILL[next.state] ?? 'pending'} label={next.state.replace(/_/g, ' ')} />
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold text-slate-900">{next.title}</p>
            <p className="text-sm text-slate-500">
              {next.subject ? `${next.subject} · ` : ''}
              {next.dueDate ? `Due ${next.dueDate}` : next.assignedDate ? `Assigned ${next.assignedDate}` : 'No due date'}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Today */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-primary" /> Today
                </span>
              </CardTitle>
              <CardDescription>Work due or assigned today.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {cockpit.today.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing due today.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {cockpit.today.map((i) => (
                  <WorkRow key={i.id} item={i} onSubmitWork={openSubmit} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Due */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <BookOpenCheck className="w-4 h-4 text-primary" /> Due soon
                </span>
              </CardTitle>
              <CardDescription>Due in the next 7 days.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {cockpit.due.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing due soon.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {cockpit.due.map((i) => (
                  <WorkRow key={i.id} item={i} onSubmitWork={openSubmit} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Overdue */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" /> Overdue
                </span>
              </CardTitle>
              <CardDescription>Past the due date and not submitted.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {cockpit.overdue.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing overdue. Keep it up.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {cockpit.overdue.map((i) => (
                  <WorkRow key={i.id} item={i} onSubmitWork={openSubmit} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Feedback */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 text-primary" /> Feedback
                </span>
              </CardTitle>
              <CardDescription>Teacher marks and notes on your work.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {cockpit.feedback.length === 0 ? (
              <p className="text-sm text-slate-400">No teacher feedback yet.</p>
            ) : (
              <ul className="space-y-2">
                {cockpit.feedback.map((f) => (
                  <li key={f.workId} className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <p className="text-sm font-semibold text-slate-800">
                      {f.title}
                      {typeof f.score === 'number' && (
                        <span className="font-normal text-slate-500">
                          {' · '}
                          {f.score}
                          {f.maxScore != null ? `/${f.maxScore}` : ''} marks
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5">{f.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Full learning list */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> Learning
              </span>
            </CardTitle>
            <CardDescription>All your activities and assignments, soonest due first.</CardDescription>
          </div>
          <span className="text-xs text-slate-400">Progress ≠ completion</span>
        </CardHeader>
        <CardContent className="pt-0">
          {cockpit.learning.length === 0 ? (
            <p className="text-sm text-slate-400">No published learning work yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cockpit.learning.map((i) => (
                <WorkRow key={i.id} item={i} onSubmitWork={openSubmit} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {submitTarget && (
        <StudentWorkSubmitModal
          isOpen
          onClose={() => setSubmitTarget(null)}
          schoolId={schoolId}
          studentId={studentId}
          assignmentId={assignmentIdFrom(submitTarget)}
          assignmentTitle={submitTarget.title}
          isResubmit={submitTarget.hasSubmission}
          onSubmitted={() => {
            setSubmitTarget(null);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
};
