import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { resolveMyEmployeeId } from '../auth/identity';
import { observationService } from '../teaching/observationService';
import type { ObservationType } from '../../types/domain';

const KINDS: Array<{ value: ObservationType; label: string }> = [
  { value: 'learning_progress', label: 'How they are getting on' },
  { value: 'strength', label: 'Something they did well' },
  { value: 'support_need', label: 'Needs extra help' },
  { value: 'misconception', label: 'A misunderstanding to fix' },
  { value: 'participation', label: 'Taking part in class' },
  { value: 'behaviour', label: 'Behaviour' },
];
const field = 'block mt-1 w-full p-2 border border-line-field rounded-lg bg-surface font-normal';

/** A short note about a pupil's progress or ability in a subject, written by their teacher. */
export const PupilNoteModal: React.FC<{
  isOpen: boolean; onClose: () => void; onSaved: () => void;
  schoolId: string; studentId: string; studentName: string;
}> = ({ isOpen, onClose, onSaved, schoolId, studentId, studentName }) => {
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [enrolment, setEnrolment] = useState<{ classId: string; streamId: string | null; className: string } | null>(null);
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string }>>([]);
  const [subjectId, setSubjectId] = useState('');
  const [kind, setKind] = useState<ObservationType>('learning_progress');
  const [text, setText] = useState('');
  const [share, setShare] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadError(null); setSaveError(null); setText(''); setSubjectId(''); setKind('learning_progress'); setShare(false);
    (async () => {
      const [me, enrol, subs] = await Promise.all([
        resolveMyEmployeeId(schoolId),
        supabase.from('student_enrolments').select('class_id, stream_id, classes(name)').eq('student_id', studentId).eq('school_id', schoolId)
          .eq('status', 'active').order('start_date', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('subjects').select('id, name').eq('school_id', schoolId).order('name'),
      ]);
      if (cancelled) return;
      if (!me) throw new Error('Your staff record could not be found. Ask the school office to check your account.');
      if (enrol.error) throw new Error(`The pupil's class could not be loaded: ${enrol.error.message}`);
      if (!enrol.data) throw new Error('This pupil has no current class, so a note cannot be added.');
      if (subs.error) throw new Error(`Subjects could not be loaded: ${subs.error.message}`);
      const cls = Array.isArray(enrol.data.classes) ? enrol.data.classes[0] : enrol.data.classes;
      setTeacherId(me);
      setEnrolment({ classId: enrol.data.class_id, streamId: enrol.data.stream_id, className: (cls as { name?: string } | null)?.name ?? 'Current class' });
      setSubjects(subs.data ?? []);
    })().catch((err) => { if (!cancelled) setLoadError(err instanceof Error ? err.message : 'The note form could not be loaded.'); });
    return () => { cancelled = true; };
  }, [isOpen, schoolId, studentId]);

  const save = async () => {
    if (!teacherId || !enrolment || !text.trim() || saving) return;
    setSaving(true); setSaveError(null);
    try {
      await observationService.createObservation({ schoolId, studentId, teacherId, classId: enrolment.classId, streamId: enrolment.streamId,
        subjectId: subjectId || null, observationType: kind, observationText: text.trim(), visibility: share ? 'parent_visible' : 'academic_team' });
      onSaved(); onClose();
    } catch (err) { setSaveError(err instanceof Error ? err.message : 'The note could not be saved.'); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!saving) onClose(); }} title={`Add a note about ${studentName}`} maxWidth="max-w-lg">
      <div className="p-5 space-y-4 text-sm">
        {loadError ? <p role="alert" className="text-critical-text">{loadError}</p> : <>
          {enrolment && <p className="text-text-muted">Class: {enrolment.className}</p>}
          <label className="block font-medium">Subject
            <select aria-label="Subject" className={field} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={saving}>
              <option value="">General (no subject)</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></label>
          <label className="block font-medium">What is the note about?
            <select aria-label="Kind of note" className={field} value={kind} onChange={(e) => setKind(e.target.value as ObservationType)} disabled={saving}>
              {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select></label>
          <label className="block font-medium">Note
            <textarea aria-label="Note" rows={4} maxLength={2000} className={field} value={text} onChange={(e) => setText(e.target.value)} disabled={saving}
              placeholder="For example: Adds two-digit numbers confidently; still mixes up 'more than' and 'less than'." />
          </label>
          <label className="flex items-start gap-2"><input type="checkbox" aria-label="Share with parents" className="mt-1" checked={share} onChange={(e) => setShare(e.target.checked)} disabled={saving} />
            <span>Share with parents<span className="block text-text-muted">If unticked, only school staff can see it.</span></span></label>
          {saveError && <p role="alert" className="text-critical-text">{saveError}</p>}
        </>}
        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} isLoading={saving} disabled={!teacherId || !enrolment || !text.trim()}>Save note</Button>
        </div>
      </div>
    </Modal>
  );
};
