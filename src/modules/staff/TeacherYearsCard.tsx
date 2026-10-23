import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { staffService } from './staffService';
import { SubjectYearGrid, setToTicks, tickKey, ticksToSet } from './SubjectYearGrid';
import type { UserRole } from '../../config/permissions';
import type { StaffDossier, TeachingYear } from '../../types/domain';

interface TeacherYearsCardProps {
  dossier: StaffDossier;
  canManage: boolean;
  role?: UserRole;
  onSaved: () => void;
}

/** Profile: what this teacher can teach, each subject ticked year by year. */
export const TeacherYearsCard: React.FC<TeacherYearsCardProps> = ({ dossier, canManage, role, onSaved }) => {
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string }>>([]);
  const [years, setYears] = useState<TeachingYear[]>([]);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [subs, yrs, ticks] = await Promise.all([
        staffService.getSchoolSubjects(dossier.schoolId),
        staffService.getTeachingYears(dossier.schoolId),
        staffService.getSubjectYears(dossier.id),
      ]);
      setSubjects(subs.map((s) => ({ id: s.id, name: s.name })));
      setYears(yrs);
      setSaved(ticksToSet(ticks));
    } catch {
      setLoadError('Subjects and years could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [dossier.id, dossier.schoolId]);

  // Years the teacher is assigned to teach now cannot be unticked here.
  const taught = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const map = new Map<string, string>();
    for (const a of dossier.activeAllocations) {
      if (a.status !== 'approved' || (a.effectiveTo && a.effectiveTo < today)) continue;
      const key = tickKey(a.subjectId, a.classId);
      const where = [a.className, a.streamName].filter(Boolean).join(' ');
      map.set(key, map.has(key) ? `${map.get(key)}, ${where}` : where);
    }
    return map;
  }, [dossier.activeAllocations]);

  const editing = draft !== null;
  const changed = editing && (draft.size !== saved.size || Array.from(draft).some((k) => !saved.has(k)));

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      await staffService.setSubjectYears(dossier.id, setToTicks(draft), role);
      setSaved(draft);
      setDraft(null);
      onSaved();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The subjects and years could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <span>Can teach</span>
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            The subjects {dossier.personal.firstName} can teach, ticked year by year. Classes and streams are given on the class page.
          </p>
        </div>
        {canManage && !editing && !loading && !loadError && dossier.employment.status !== 'terminated' && (
          <Button type="button" variant="outline" size="sm" onClick={() => setDraft(new Set(saved))}>
            Change
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="text-sm text-slate-500 py-4">Loading subjects and years…</p>
        ) : loadError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-rose-700">{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
          </div>
        ) : (
          <>
            <SubjectYearGrid
              subjects={subjects}
              years={years}
              ticks={draft ?? saved}
              taught={taught}
              editable={editing}
              onChange={setDraft}
              teacherName={dossier.personal.fullName}
            />
            {editing && taught.size > 0 && (
              <p className="text-xs text-slate-500">
                A lock means {dossier.personal.firstName} teaches that year now. Give that class another teacher before removing it.
              </p>
            )}
            {saveError && <p role="alert" className="text-sm font-medium text-rose-700">{saveError}</p>}
            {editing && (
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => { setDraft(null); setSaveError(null); }}>
                  Cancel
                </Button>
                <Button type="button" variant="primary" size="sm" disabled={saving || !changed} onClick={() => void save()}>
                  {saving ? 'Saving…' : 'Save'}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
