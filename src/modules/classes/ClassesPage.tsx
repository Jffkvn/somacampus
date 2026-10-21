import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronRight, Plus, UserCheck } from 'lucide-react';
import { classesService, type ClassSummary } from './classesService';
import { CreateClassModal } from './classModals';
import { useAuth } from '../../lib/authContext';
import { orderSchoolYears } from '../../lib/schoolYears';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { LoadingState } from '../../components/ui/LoadingState';

const PILOT_SCHOOL_ID = '22222222-2222-2222-2222-222222222222';

/** Classes: the school's years in order. Open a year to see its streams, then a stream for its teachers and pupils. */
export const ClassesPage: React.FC = () => {
  const { schoolId, role } = useAuth();
  const effectiveSchoolId = schoolId ?? PILOT_SCHOOL_ID;
  const canManage = role === 'admin' || role === 'principal';
  const navigate = useNavigate();

  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await classesService.listClassesWithStreams(effectiveSchoolId);
      setClasses(orderSchoolYears(data));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Classes could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [effectiveSchoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="Academics"
        title="Classes"
        description="Open a year to see its streams, class teachers, pupils and who teaches each subject."
        actions={
          canManage ? (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setShowCreateClassModal(true)}>
              New class
            </Button>
          ) : undefined
        }
      />

      {loadError && (
        <div role="alert" className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading ? (
        <LoadingState label="Loading classes…" />
      ) : classes.length === 0 && !loadError ? (
        <p className="text-sm text-slate-500 py-8 text-center">No classes yet.{canManage ? ' Add the first one with New class.' : ''}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <Link
              key={cls.id}
              to={`/classes/${cls.id}`}
              className="group block p-5 rounded-2xl border border-slate-200/80 bg-white hover:border-primary/50 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{cls.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cls.enrolledCount} pupil{cls.enrolledCount === 1 ? '' : 's'}
                    {cls.streams.length > 0 && ` · ${cls.streams.length} stream${cls.streams.length === 1 ? '' : 's'}`}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
              <ul className="mt-4 space-y-1.5 text-sm">
                {cls.streams.length > 0 ? (
                  cls.streams.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">{s.name}</span>
                      <span className="truncate text-slate-500">{s.classTeacher?.teacherName ?? 'No class teacher yet'}</span>
                    </li>
                  ))
                ) : (
                  <li className="flex items-center gap-2 text-slate-500">
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                    <span className="truncate">{cls.classTeacher?.teacherName ?? 'No class teacher yet'}</span>
                  </li>
                )}
              </ul>
            </Link>
          ))}
        </div>
      )}

      {showCreateClassModal && (
        <CreateClassModal
          schoolId={effectiveSchoolId}
          onClose={() => setShowCreateClassModal(false)}
          onCreated={(newId) => {
            setShowCreateClassModal(false);
            navigate(`/classes/${newId}`);
          }}
        />
      )}
    </div>
  );
};
