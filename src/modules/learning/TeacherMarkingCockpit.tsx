import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Inbox, ClipboardCheck, ArrowRight } from 'lucide-react';
import type { TeacherLearningCockpit, MarkingQueueItem, WorkFollowUp } from './learningCockpitDomain';

const contextLabel = (work: { className?: string | null; subjectName?: string | null; workKind?: string | null }) =>
  [work.className, work.subjectName, work.workKind ? work.workKind.charAt(0).toUpperCase() + work.workKind.slice(1) : null].filter(Boolean).join(' · ');
const dateLabel = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Teacher tasks describe recorded work; optional uploads do not measure classroom learning. */
export const TeacherMarkingCockpitPanels = ({ cockpit }: { cockpit: TeacherLearningCockpit }) => {
  const followUps = cockpit.followUps ?? [];
  const groups = new Map<string, MarkingQueueItem[]>();
  for (const item of cockpit.markingQueue) {
    const key = item.assignmentId ?? item.learningActivityId ?? item.submissionId;
    const group = groups.get(key) ?? [];
    group.push(item); groups.set(key, group);
  }
  const followUpGroups = new Map<string, WorkFollowUp[]>();
  for (const item of followUps) {
    const group = followUpGroups.get(item.assignmentId) ?? [];
    group.push(item); followUpGroups.set(item.assignmentId, group);
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle><span className="inline-flex items-center gap-2 text-xl font-extrabold text-ink"><Inbox className="w-5 h-5 text-primary" aria-hidden="true" /> Work to mark <span className="text-base font-semibold text-slate-600">({cockpit.markingQueue.length})</span></span></CardTitle>
            <CardDescription>Handed in and waiting for you.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {groups.size === 0 ? <p className="text-sm text-slate-500">No received work is waiting to be marked.</p> : (
            <ul className="divide-y divide-slate-100">
              {[...groups.entries()].map(([key, items]) => {
                const first = items[0];
                return <li key={key} className="py-4">
                  <p className="text-xs font-semibold text-primary mb-1">{contextLabel(first)}</p>
                  <p className="font-semibold text-slate-900">{first.title}</p>
                  <p className="text-sm text-slate-500 mt-1">{items.length} pupil{items.length === 1 ? '' : 's'} to mark</p>
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {items.map(item => <li key={item.submissionId} className="flex flex-wrap justify-between gap-x-3">
                      <span>{item.studentName ?? 'Pupil name unavailable'}</span>
                      <span className="text-slate-500">{item.receivedVia === 'paper' ? 'Paper work received' : item.receivedVia === 'recorded' ? 'Receipt recorded' : 'Work uploaded'}{item.late ? ' · received late' : ''}{item.submittedAt ? ` · ${dateLabel(item.submittedAt)}` : ''}</span>
                    </li>)}
                  </ul>
                  {first.assignmentId && <Link to={`/teaching/assignments/${first.assignmentId}`} className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold text-primary hover:underline">Mark this work <ArrowRight className="w-4 h-4" /></Link>}
                </li>;
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle><span className="inline-flex items-center gap-2 text-xl font-extrabold text-ink"><ClipboardCheck className="w-5 h-5 text-primary" aria-hidden="true" /> Work to follow up <span className="text-base font-semibold text-slate-600">({followUps.length})</span></span></CardTitle>
            <CardDescription>Not handed in yet. Check with the pupil.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {followUps.length === 0 ? <p className="text-sm text-slate-500">No work currently needs a follow-up.</p> : (
            <ul className="divide-y divide-slate-100">
              {[...followUpGroups.entries()].map(([assignmentId, items]) => {
                const first = items[0];
                const pupilRow = (item: WorkFollowUp) => <li key={item.studentId} className="flex flex-wrap justify-between gap-x-3 py-1 text-sm"><span className="text-slate-800">{item.studentName ?? 'Pupil name unavailable'}</span><span className="text-slate-500">{item.reason}</span></li>;
                return <li key={assignmentId} className="py-4">
                  <p className="text-xs font-semibold text-primary mb-1">{contextLabel(first)}{first.dueDate ? ` · Due ${dateLabel(first.dueDate)}` : ''}</p>
                  <p className="font-semibold text-slate-900">{first.title}</p>
                  <p className="text-sm text-slate-500 mt-1">{items.length} pupil{items.length === 1 ? '' : 's'} to check</p>
                  <ul className="mt-2">{items.slice(0, 5).map(pupilRow)}</ul>
                  {items.length > 5 && <details className="mt-2 text-sm"><summary className="cursor-pointer min-h-11 flex items-center text-primary font-semibold">Show {items.length - 5} more pupils</summary><ul>{items.slice(5).map(pupilRow)}</ul></details>}
                  <Link to={`/teaching/assignments/${assignmentId}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline">Check or update receipt <ArrowRight className="w-4 h-4" /></Link>
                </li>;
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
