import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, UserCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { streamPath } from '../classes/StreamPage';
import type { StaffDossier } from '../../types/domain';

/** What this teacher looks after and teaches now; every class links to its stream page. */
export const TeacherThisYearCard: React.FC<{ dossier: StaffDossier }> = ({ dossier }) => {
  const today = new Date().toISOString().slice(0, 10);
  const live = dossier.activeAllocations.filter(
    (a) => a.status === 'approved' && (!a.effectiveFrom || a.effectiveFrom <= today) && (!a.effectiveTo || a.effectiveTo >= today),
  );
  const bySubject = new Map<string, { subject: string; places: Array<{ key: string; label: string; to: string }> }>();
  for (const a of live) {
    const row = bySubject.get(a.subjectId) ?? { subject: a.subjectName ?? 'Subject', places: [] };
    row.places.push({
      key: a.id,
      label: [a.className, a.streamName].filter(Boolean).join(' '),
      to: streamPath(a.classId, a.streamId ?? null),
    });
    bySubject.set(a.subjectId, row);
  }
  const subjects = Array.from(bySubject.values())
    .map((r) => ({ ...r, places: r.places.sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true })) }))
    .sort((a, b) => a.subject.localeCompare(b.subject));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
          <span>This year</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {dossier.classTeacherOf.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
            <span className="font-semibold text-slate-700">Class teacher of</span>
            {dossier.classTeacherOf.map((c) => (
              <Link key={`${c.classId}:${c.streamId ?? ''}`} to={streamPath(c.classId, c.streamId)} className="font-bold text-primary hover:underline">
                {c.label}
              </Link>
            ))}
          </p>
        )}
        {subjects.length === 0 ? (
          <p className="text-sm text-slate-500">
            No subjects to teach yet. The principal or the office chooses who teaches each subject on the class's page.
          </p>
        ) : (
          <ul className="space-y-2">
            {subjects.map((r) => (
              <li key={r.subject} className="text-sm">
                <span className="font-bold text-slate-900">{r.subject}:</span>{' '}
                {r.places.map((p, i) => (
                  <React.Fragment key={p.key}>
                    {i > 0 && ', '}
                    <Link to={p.to} className="text-primary font-semibold hover:underline">{p.label}</Link>
                  </React.Fragment>
                ))}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
