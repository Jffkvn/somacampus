import React from 'react';
import { Link } from 'react-router-dom';
import { UserCheck } from 'lucide-react';
import { streamPath } from '../classes/StreamPage';

interface ClassTeacherBadgeProps {
  classes: Array<{ classId: string; streamId: string | null; label: string }>;
  /** Icon only (staff list); the stream shows on hover or tap. */
  compact?: boolean;
}

/** Marks a class teacher. Shown only when the person is one; nothing is shown otherwise. */
export const ClassTeacherBadge: React.FC<ClassTeacherBadgeProps> = ({ classes, compact = false }) => {
  if (classes.length === 0) return null;
  const text = `Class teacher, ${classes.map((c) => c.label).join(', ')}`;
  if (compact) {
    return (
      <span
        title={text}
        aria-label={text}
        role="img"
        className="inline-grid place-items-center w-6 h-6 rounded-full bg-surface-tint text-primary shrink-0"
      >
        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-tint text-primary text-xs font-semibold">
      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Class teacher ·</span>
      {classes.map((c, i) => (
        <React.Fragment key={`${c.classId}:${c.streamId ?? ''}`}>
          {i > 0 && ', '}
          <Link to={streamPath(c.classId, c.streamId)} className="hover:underline">{c.label}</Link>
        </React.Fragment>
      ))}
    </span>
  );
};
