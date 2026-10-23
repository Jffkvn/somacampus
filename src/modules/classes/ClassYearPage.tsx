import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { classesService, type ClassDetailData } from './classesService';
import { CreateStreamModal } from './classModals';
import { StreamPanel } from './StreamPage';
import { useAuth } from '../../lib/authContext';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';

/** /classes/:classId — a year's streams; a year without streams shows its teachers and pupils straight away. */
export const ClassYearPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const { role } = useAuth();
  const canManage = role === 'admin' || role === 'principal';
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addingStream, setAddingStream] = useState(false);

  const load = useCallback(async () => {
    if (!classId) return;
    try {
      setError(null);
      setDetail(await classesService.getClassDetails(classId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This class could not be loaded.');
    }
  }, [classId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div role="alert" className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }
  if (!detail || !classId) return <LoadingState label="Loading class…" />;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Link to="/classes" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-primary">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Classes
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{detail.name}</h1>
          <p className="text-sm text-slate-500">
            {detail.roster.length} pupil{detail.roster.length === 1 ? '' : 's'}
            {detail.streams.length > 0 && ` · ${detail.streams.length} stream${detail.streams.length === 1 ? '' : 's'}`}
          </p>
        </div>
        {canManage && (
          <Button variant="secondary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setAddingStream(true)}>
            Add stream
          </Button>
        )}
      </div>

      {detail.streams.length === 0 ? (
        <StreamPanel detail={detail} streamId={null} onChanged={load} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {detail.streams.map((s) => (
            <Link
              key={s.id}
              to={`/classes/${classId}/streams/${s.id}`}
              className="group block p-5 rounded-2xl border border-slate-200/80 bg-white hover:border-primary/50 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{detail.name} {s.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {s.enrolledCount} pupil{s.enrolledCount === 1 ? '' : 's'}{s.defaultRoom ? ` · ${s.defaultRoom}` : ''}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
              <p className="mt-4 text-sm">
                <span className="text-slate-500">Class teacher: </span>
                <span className="font-semibold text-slate-800">{s.classTeacher?.teacherName ?? 'No class teacher yet'}</span>
              </p>
            </Link>
          ))}
        </div>
      )}

      {addingStream && (
        <CreateStreamModal
          classId={detail.id}
          className={detail.name}
          onClose={() => setAddingStream(false)}
          onCreated={async () => {
            setAddingStream(false);
            await load();
          }}
        />
      )}
    </div>
  );
};
