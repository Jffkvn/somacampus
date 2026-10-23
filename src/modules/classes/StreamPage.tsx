import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, BookOpen, Clock, UserCheck, Users } from 'lucide-react';
import {
  classesService,
  type ClassDetailData,
  type ClassTeacherOption,
  type EnrolledStudentRosterItem,
  type StreamSubjectTeaching,
} from './classesService';
import { TransferStreamModal } from './classModals';
import { useAuth } from '../../lib/authContext';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusPill, type StatusVariant } from '../../components/ui/StatusPill';

const PILOT_SCHOOL_ID = '22222222-2222-2222-2222-222222222222';

/** Where a stream's page lives; a class without streams uses its class page. */
export const streamPath = (classId: string, streamId: string | null) =>
  streamId ? `/classes/${classId}/streams/${streamId}` : `/classes/${classId}`;

const REGISTER: Record<EnrolledStudentRosterItem['todayAttendanceStatus'], { label: string; tone: StatusVariant }> = {
  present: { label: 'Present', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  excused: { label: 'Excused', tone: 'info' },
  absent: { label: 'Absent', tone: 'critical' },
  not_taken: { label: 'Not taken', tone: 'neutral' },
};

interface StreamPanelProps {
  detail: ClassDetailData;
  streamId: string | null;
  onChanged: () => Promise<void> | void;
}

/** A stream (or a class without streams): class teacher, subjects and their teachers, pupils. */
export const StreamPanel: React.FC<StreamPanelProps> = ({ detail, streamId, onChanged }) => {
  const { schoolId, role } = useAuth();
  const effectiveSchoolId = schoolId ?? detail.schoolId ?? PILOT_SCHOOL_ID;
  const canManage = role === 'admin' || role === 'principal';

  const stream = streamId ? detail.streams.find((s) => s.id === streamId) ?? null : null;
  const classTeacher = streamId ? stream?.classTeacher ?? null : detail.classTeacher;
  const pupils = useMemo(
    () => detail.roster.filter((r) => (streamId ? r.streamId === streamId : true)).sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [detail.roster, streamId],
  );
  const title = stream ? `${detail.name} ${stream.name}` : detail.name;
  const registerTaken = pupils.some((p) => p.todayAttendanceStatus !== 'not_taken');
  const presentToday = pupils.filter((p) => p.todayAttendanceStatus === 'present' || p.todayAttendanceStatus === 'late').length;
  const absentToday = pupils.filter((p) => p.todayAttendanceStatus === 'absent').length;

  const [subjects, setSubjects] = useState<StreamSubjectTeaching[] | null>(null);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [rowState, setRowState] = useState<Record<string, { busy?: boolean; error?: string; saved?: boolean }>>({});
  const [teacherOptions, setTeacherOptions] = useState<ClassTeacherOption[] | null>(null);
  const [choosingTeacher, setChoosingTeacher] = useState(false);
  const [chosenTeacher, setChosenTeacher] = useState('');
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [moving, setMoving] = useState<EnrolledStudentRosterItem | null>(null);

  const loadSubjects = useCallback(async () => {
    setSubjectsError(null);
    try {
      setSubjects(await classesService.getStreamTeaching(effectiveSchoolId, detail.id, streamId));
    } catch (err) {
      setSubjectsError(err instanceof Error ? err.message : 'Subjects and teachers could not be loaded.');
    }
  }, [effectiveSchoolId, detail.id, streamId]);

  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  const openTeacherChoice = async () => {
    setTeacherError(null);
    setChosenTeacher(classTeacher?.teacherId ?? '');
    setChoosingTeacher(true);
    if (!teacherOptions) {
      try {
        setTeacherOptions(await classesService.listClassTeacherOptions(effectiveSchoolId));
      } catch (err) {
        setTeacherError(err instanceof Error ? err.message : 'Teachers could not be loaded.');
      }
    }
  };

  const saveClassTeacher = async () => {
    if (!chosenTeacher) return;
    setSavingTeacher(true);
    setTeacherError(null);
    try {
      await classesService.assignClassTeacher(effectiveSchoolId, detail.id, streamId, chosenTeacher);
      setChoosingTeacher(false);
      setTeacherOptions(null);
      await onChanged();
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'The class teacher could not be saved.');
    } finally {
      setSavingTeacher(false);
    }
  };

  const chooseSubjectTeacher = async (subjectId: string, teacherId: string) => {
    setRowState((s) => ({ ...s, [subjectId]: { busy: true } }));
    try {
      await classesService.assignSubjectTeacher(detail.id, streamId, subjectId, teacherId || null);
      await loadSubjects();
      setRowState((s) => ({ ...s, [subjectId]: { saved: true } }));
    } catch (err) {
      setRowState((s) => ({ ...s, [subjectId]: { error: err instanceof Error ? err.message : 'Not saved. Try again.' } }));
    }
  };

  const registerLink = `/teaching/classes/${detail.id}/attendance${streamId ? `?stream=${streamId}` : ''}`;

  return (
    <div className="space-y-6">
      {/* Class teacher */}
      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-surface-tint text-primary grid place-items-center">
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Class teacher</p>
                {classTeacher ? (
                  <Link to={`/staff/${classTeacher.teacherId}`} className="text-base font-bold text-slate-900 hover:text-primary">
                    {classTeacher.teacherName}
                  </Link>
                ) : (
                  <p className="text-base font-bold text-slate-500">No class teacher yet</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={registerLink}>
                <Button variant="primary" size="sm" leftIcon={<Clock className="w-4 h-4" />}>Take morning register</Button>
              </Link>
              {canManage && !choosingTeacher && (
                <Button variant="secondary" size="sm" onClick={() => void openTeacherChoice()}>
                  {classTeacher ? 'Change class teacher' : 'Choose class teacher'}
                </Button>
              )}
            </div>
          </div>
          {choosingTeacher && (
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center pt-3 border-t border-slate-100">
              <label htmlFor="class-teacher" className="text-sm font-semibold text-slate-700 shrink-0">Class teacher of {title}</label>
              <select
                id="class-teacher"
                value={chosenTeacher}
                onChange={(e) => setChosenTeacher(e.target.value)}
                disabled={!teacherOptions}
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="">{teacherOptions ? 'Choose a teacher…' : 'Loading teachers…'}</option>
                {(teacherOptions ?? []).map((t) => {
                  const elsewhere = t.classTeacherOf && t.id !== classTeacher?.teacherId;
                  return (
                    <option key={t.id} value={t.id} disabled={Boolean(elsewhere)}>
                      {t.name}{elsewhere ? ` (class teacher of ${t.classTeacherOf!.label})` : ''}
                    </option>
                  );
                })}
              </select>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setChoosingTeacher(false)} disabled={savingTeacher}>Cancel</Button>
                <Button variant="primary" size="sm" onClick={() => void saveClassTeacher()} isLoading={savingTeacher} disabled={!chosenTeacher || chosenTeacher === classTeacher?.teacherId}>
                  Save
                </Button>
              </div>
            </div>
          )}
          {teacherError && <p role="alert" className="text-sm font-medium text-rose-700">{teacherError}</p>}
        </CardContent>
      </Card>

      {/* Subjects and their teachers */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Subjects and teachers</span>
          </CardTitle>
          {canManage && (
            <p className="text-xs text-slate-500 mt-0.5">
              Only teachers whose profile ticks the subject for {detail.name} can be chosen. Saved as soon as you choose.
            </p>
          )}
        </CardHeader>
        <CardContent>
          {subjectsError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-rose-700">{subjectsError}</p>
              <Button variant="secondary" size="sm" onClick={() => void loadSubjects()}>Try again</Button>
            </div>
          ) : !subjects ? (
            <p className="text-sm text-slate-500 py-2">Loading subjects…</p>
          ) : subjects.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">This school has no subjects yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {subjects.map((s) => {
                const state = rowState[s.subjectId] ?? {};
                return (
                  <li key={s.subjectId} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                    <span className="sm:w-56 shrink-0 font-semibold text-slate-900">{s.subjectName}</span>
                    {canManage ? (
                      <div className="flex-1 min-w-0 space-y-1">
                        {s.candidates.length === 0 && !s.teacher ? (
                          <p className="text-sm text-slate-500">
                            No teacher has {s.subjectName} for {detail.name} ticked on their profile.{' '}
                            <Link to="/staff" className="text-primary font-semibold hover:underline">Open staff</Link>
                          </p>
                        ) : (
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Teacher for ${s.subjectName}`}
                              value={s.teacher?.id ?? ''}
                              disabled={state.busy}
                              onChange={(e) => void chooseSubjectTeacher(s.subjectId, e.target.value)}
                              className="w-full sm:w-80 min-h-11 px-3 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                            >
                              <option value="">No teacher yet</option>
                              {s.teacher && !s.candidates.some((c) => c.id === s.teacher!.id) && (
                                <option value={s.teacher.id}>{s.teacher.name}</option>
                              )}
                              {s.candidates.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                            </select>
                            {state.busy && <span className="text-xs text-slate-500">Saving…</span>}
                            {state.saved && <span className="text-xs font-semibold text-emerald-700">Saved</span>}
                          </div>
                        )}
                        {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
                      </div>
                    ) : s.teacher ? (
                      <Link to={`/staff/${s.teacher.id}`} className="text-sm text-slate-700 hover:text-primary">{s.teacher.name}</Link>
                    ) : (
                      <span className="text-sm text-slate-500">No teacher yet</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Pupils */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Pupils ({pupils.length})</span>
          </CardTitle>
          {pupils.length > 0 && (
            registerTaken
              ? <p className="text-sm text-slate-600 mt-1">Morning register today: {presentToday} present{absentToday ? `, ${absentToday} absent` : ''}.</p>
              : <p className="text-sm font-semibold text-amber-800 mt-1">Morning register not taken today.</p>
          )}
        </CardHeader>
        <CardContent>
          {pupils.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">No pupils in {title} yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pupils.map((p) => (
                <li key={p.enrolmentId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/students/${p.studentId}`} className="font-semibold text-slate-900 hover:text-primary truncate block">{p.fullName}</Link>
                    <span className="text-xs text-slate-500">{p.admissionNumber}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.todayAttendanceStatus !== 'not_taken' && (
                      <StatusPill status={REGISTER[p.todayAttendanceStatus].tone} label={REGISTER[p.todayAttendanceStatus].label} />
                    )}
                    {canManage && detail.streams.length > 1 && (
                      <button type="button" onClick={() => setMoving(p)} aria-label={`Change stream for ${p.fullName}`} className="min-h-11 px-2 text-sm font-semibold text-primary hover:underline">
                        Change stream
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {moving && (
        <TransferStreamModal
          student={moving}
          currentClassId={detail.id}
          streams={detail.streams}
          onClose={() => setMoving(null)}
          onTransferred={async () => {
            setMoving(null);
            await onChanged();
          }}
        />
      )}
    </div>
  );
};

/** /classes/:classId/streams/:streamId */
export const StreamPage: React.FC = () => {
  const { classId, streamId } = useParams<{ classId: string; streamId: string }>();
  const [detail, setDetail] = useState<ClassDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  if (!detail || !classId) return <LoadingState label="Loading stream…" />;
  const stream = detail.streams.find((s) => s.id === streamId);
  if (!stream) {
    return <p className="text-sm text-slate-500">This stream is not part of {detail.name}. <Link to={`/classes/${classId}`} className="text-primary font-semibold">Back to {detail.name}</Link></p>;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <Link to={`/classes/${classId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-primary">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {detail.name}
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{detail.name} {stream.name}</h1>
        {stream.defaultRoom && <p className="text-sm text-slate-500">{stream.defaultRoom}</p>}
      </div>
      <StreamPanel detail={detail} streamId={stream.id} onChanged={load} />
    </div>
  );
};
