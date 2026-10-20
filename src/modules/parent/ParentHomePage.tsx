/**
 * Parent Home Portal — SomaCampus Phase 8A Task 3.
 *
 * Read-only per-child overview for guardians: academic (visible lesson notes,
 * parent-visible observations, assignments w/ status), attendance, fee
 * statement, and activity participation. Multi-child households switch via
 * the child selector; only the selected child's projection is ever rendered
 * (no sibling leakage). Amounts appear ONLY inside the finance card; the
 * finance view is read-only (no Pay Now). No phone numbers anywhere.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { parentService, type ParentOnlineOverview } from './parentService';
import type { ParentChildSummary, ParentChildOverview } from '../../types/domain';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusPill, type StatusVariant } from '../../components/ui/StatusPill';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { Users, BookOpen, CalendarCheck, Wallet, Trophy, Wifi } from 'lucide-react';
import { explainFeedback } from '../communication/aiDraftService';
import { ChildQuizzesCard } from './ChildQuizzesCard';
import { ParentAiSummary } from '../online/OnlineAiPanels';
import { InstallCard } from '@phone/index';

function submissionPill(status: string): { status: StatusVariant; label: string } {
  switch (status) {
    case 'submitted':
      return { status: 'success', label: 'Submitted' };
    case 'late':
      return { status: 'warning', label: 'Late' };
    case 'missing':
      return { status: 'critical', label: 'Missing' };
    default:
      return { status: 'pending', label: status || 'Pending' };
  }
}

function clearancePill(status: string): { status: StatusVariant; label: string } {
  switch (status) {
    case 'cleared':
      return { status: 'success', label: 'Cleared' };
    case 'partial':
      return { status: 'warning', label: 'Partially paid' };
    case 'overdue':
      return { status: 'critical', label: 'Overdue' };
    default:
      return { status: 'pending', label: status || 'Pending' };
  }
}

function attendancePill(percentage: number): { status: StatusVariant; label: string } {
  const label = `${percentage}% attendance`;
  if (percentage >= 90) return { status: 'success', label };
  if (percentage >= 75) return { status: 'info', label };
  if (percentage >= 50) return { status: 'warning', label };
  return { status: 'critical', label };
}

function activityPill(status: string): { status: StatusVariant; label: string } {
  if (status === 'enrolled') return { status: 'success', label: 'Enrolled' };
  if (status === 'withdrawn') return { status: 'neutral', label: 'Withdrawn' };
  return { status: 'neutral', label: 'Membership paused' };
}

function participationPill(status: string): { status: StatusVariant; label: string } {
  switch (status) {
    case 'present':
      return { status: 'success', label: 'Present' };
    case 'late':
      return { status: 'warning', label: 'Late' };
    case 'absent':
      return { status: 'critical', label: 'Absent' };
    default:
      return { status: 'pending', label: status || 'Pending' };
  }
}

function formatSessionStart(start: string): string {
  const d = new Date(start);
  if (Number.isNaN(d.getTime())) return start;
  return d.toLocaleString('en-UG', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-UG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

/** Key nouns for Explain: hint words found in the text first, then capitalized tokens (max 3). */
function keyNounsFor(text: string, hints: string[]): string[] {
  const nouns: string[] = [];
  for (const h of hints) {
    const t = (h ?? '').trim();
    if (t && text.toLowerCase().includes(t.toLowerCase()) && !nouns.some((n) => n.toLowerCase() === t.toLowerCase())) {
      nouns.push(t);
    }
  }
  for (const tok of text.split(/[^A-Za-z]+/)) {
    if (nouns.length >= 3) break;
    if (tok.length >= 4 && /^[A-Z]/.test(tok) && !nouns.some((n) => n.toLowerCase() === tok.toLowerCase())) {
      nouns.push(tok);
    }
  }
  return nouns.slice(0, 3);
}

/**
 * "Explain simply" — read-only rephrase of parent-visible feedback via the
 * pure explainFeedback() composer. Creates nothing, writes nothing; the
 * simplified version renders inline with a Hide toggle.
 */
const ExplainToggle: React.FC<{ text: string; nouns: string[] }> = ({ text, nouns }) => {
  const [explained, setExplained] = useState<string | null>(null);
  if (explained !== null) {
    return (
      <div className="mt-2 rounded-lg bg-surface-tint/60 border border-line px-3 py-2">
        <p className="text-[11px] font-bold text-primary uppercase mb-1">Simplified explanation (read-only)</p>
        <p className="text-slate-700">{explained}</p>
        <button
          type="button"
          onClick={() => setExplained(null)}
          className="mt-1 text-xs font-bold text-primary underline"
        >
          Hide
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setExplained(explainFeedback(text, nouns).text)}
      className="mt-1 text-xs font-bold text-primary underline"
    >
      Explain simply
    </button>
  );
};

export const ParentHomePage: React.FC = () => {
  const { schoolId, user } = useAuth();
  const schoolIdentity = useSchoolIdentity(schoolId);
  const [children, setChildren] = useState<ParentChildSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [overview, setOverview] = useState<ParentChildOverview | null>(null);
  const [online, setOnline] = useState<ParentOnlineOverview | null>(null);
  const [loadingChildren, setLoadingChildren] = useState(true);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const identityKey = `${schoolId ?? ''}:${user?.id ?? ''}`;
  const identityRef = useRef(identityKey); identityRef.current = identityKey;
  const selectionRef = useRef(selectedId); selectionRef.current = selectedId;
  const childrenSequence = useRef(0);
  const overviewSequence = useRef(0);
  const [childrenIdentity, setChildrenIdentity] = useState<string | null>(null);
  const [overviewIdentity, setOverviewIdentity] = useState<string | null>(null);

  const loadChildren = useCallback(async () => {
    const request = ++childrenSequence.current;
    overviewSequence.current += 1;
    setChildren([]); setSelectedId(null); setOverview(null); setOnline(null);
    setOverviewIdentity(null); setError(null); setLoadingOverview(false);
    setChildrenIdentity(null); setLoadingChildren(true);
    const current = () => childrenSequence.current === request && identityRef.current === identityKey;
    if (!schoolId) {
      setChildrenIdentity(identityKey); setLoadingChildren(false);
      return;
    }
    try {
      const rows = await parentService.getParentChildren(schoolId);
      if (!current()) return;
      setChildren(rows); setChildrenIdentity(identityKey);
      setSelectedId(rows[0]?.studentId ?? null);
    } catch (err) {
      if (!current()) return;
      console.error('Failed to load linked children', err);
      setError('Could not load your children. Please try again.');
      setChildren([]); setChildrenIdentity(identityKey);
    } finally {
      if (current()) setLoadingChildren(false);
    }
  }, [schoolId, identityKey]);

  const loadOverview = useCallback(async () => {
    const request = ++overviewSequence.current;
    setOverview(null); setOnline(null); setOverviewIdentity(null);
    if (!schoolId || !selectedId || childrenIdentity !== identityKey || !children.some((child) => child.studentId === selectedId)) {
      setLoadingOverview(false);
      return;
    }
    const requestedStudent = selectedId;
    const current = () => overviewSequence.current === request
      && identityRef.current === identityKey && selectionRef.current === requestedStudent;
    try {
      setLoadingOverview(true); setError(null);
      // Preserve the existing optional-online isolation; all main sections must
      // succeed. Neither completion can replace another selected child's data.
      const [mainResult, onlineResult] = await Promise.allSettled([
        parentService.getChildOverview(schoolId, requestedStudent),
        parentService.getChildOnlineOverview(schoolId, requestedStudent),
      ]);
      if (!current()) return;
      if (mainResult.status === 'rejected') throw mainResult.reason;
      if (mainResult.value && mainResult.value.child.studentId !== requestedStudent) throw new Error('Child overview identity did not match the selected pupil.');
      setOverview(mainResult.value); setOverviewIdentity(identityKey);
      if (onlineResult.status === 'fulfilled') {
        if (onlineResult.value && onlineResult.value.studentId !== requestedStudent) throw new Error('Online overview identity did not match the selected pupil.');
        setOnline(onlineResult.value);
      } else {
        console.error('Failed to load child online overview', onlineResult.reason);
        setOnline(null);
      }
    } catch (err) {
      if (!current()) return;
      console.error('Failed to load child overview', err);
      setError('Could not load this child’s overview. Please try again.');
      setOverview(null); setOnline(null); setOverviewIdentity(null);
    } finally {
      if (current()) setLoadingOverview(false);
    }
  }, [schoolId, selectedId, identityKey, childrenIdentity, children]);

  useEffect(() => {
    loadChildren();
    return () => { childrenSequence.current += 1; overviewSequence.current += 1; };
  }, [loadChildren]);
  useEffect(() => {
    loadOverview();
    return () => { overviewSequence.current += 1; };
  }, [loadOverview]);

  // Online learning shows only for schools that teach online, or when a child already has some.
  const hasOnline = !!online && (online.upcomingSessions.length > 0 || online.participation.length > 0
    || online.charges.length > 0 || online.feedback.length > 0);
  const showOnline = schoolIdentity.features?.teachesOnline === true || hasOnline;

  if (loadingChildren || childrenIdentity !== identityKey) {
    return <LoadingState label="Loading your children — this can take a moment on first sign-in..." />;
  }

  if (error && children.length === 0 && !overview) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={Users}
          title="Something went wrong"
          description={error}
          actionLabel="Retry"
          onAction={loadChildren}
        />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={
            schoolIdentity.status === 'verified' && schoolIdentity.name
              ? schoolIdentity.name
              : 'Family Portal'
          }
          title="Home & Overview"
        />
        <EmptyState
          icon={Users}
          title="No linked children"
          description="No children are currently linked to your account at this school. Please contact the school office to link your family."
        />
      </div>
    );
  }

  const selected = children.find((c) => c.studentId === selectedId) ?? children[0];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow={
          schoolIdentity.status === 'verified' && schoolIdentity.name
            ? schoolIdentity.name
            : 'Family Portal'
        }
        title="Home & Overview"
        description={`Learning progress, attendance, ${showOnline ? 'online learning, ' : ''}fees and activities for your ${children.length > 1 ? 'children' : 'child'}.`}
      />

      <InstallCard />

      {user?.app_metadata?.given_password === true && (
        <p className="rounded-xl border border-line bg-surface-tint/50 p-3 text-sm text-ink">
          You are using the password the school gave you. You can choose your own in{' '}
          <Link to="/account/password" className="font-semibold text-primary hover:underline">Change my password</Link>.
        </p>
      )}

      {children.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select child">
          {children.map((c) => (
            <button
              key={c.studentId}
              role="tab"
              aria-selected={c.studentId === selected.studentId}
              onClick={() => { if (c.studentId === selectedId) return; overviewSequence.current += 1; setOverview(null); setOnline(null); setOverviewIdentity(null); setError(null); setLoadingOverview(true); setSelectedId(c.studentId); }}
              className={`px-4 py-2 text-sm font-semibold rounded-full border transition-colors ${
                c.studentId === selected.studentId
                  ? 'bg-primary text-white border-primary shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && loadingOverview === false ? (
        // Single honest failure state: one card, one retry. Never stack an
        // error banner on top of the empty state.
        <EmptyState
          icon={Users}
          title="Something went wrong"
          description={error}
          actionLabel="Try again"
          onAction={loadOverview}
        />
      ) : loadingOverview ? (
        <LoadingState label={`Loading ${selected.name}’s overview...`} />
      ) : !overview || overviewIdentity !== identityKey || overview.child.studentId !== selectedId ? (
        <EmptyState
          icon={Users}
          title="No overview available"
          description={`${selected.name}’s overview could not be loaded right now. Please try again later.`}
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface-tint border border-line flex items-center justify-center shrink-0">
                <span className="text-lg font-bold text-primary">{overview.child.name.charAt(0).toUpperCase()}</span>
              </div>
              <div>
                <p className="text-base font-bold text-slate-900">{overview.child.name}</p>
                <p className="text-xs text-slate-400">{overview.child.admission} • {overview.child.class}</p>
              </div>
            </CardContent>
          </Card>

          {schoolId && <ChildQuizzesCard schoolId={schoolId} studentId={overview.child.studentId} childName={overview.child.name} />}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  <span className="inline-flex items-center gap-2"><BookOpen className="w-4 h-4 text-primary" /> Learning</span>
                </CardTitle>
                <CardDescription>Notes from teachers about your child, and assignments.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Notes from teachers</p>
                {overview.academic.observations.length === 0 ? (
                  <p className="text-sm text-slate-400">No observations shared yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {overview.academic.observations.map((o) => (
                      <li key={o.id} className="text-sm bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
                        <p className="font-semibold text-slate-800">{o.subjectName} <span className="font-normal text-slate-400">• {o.teacherName} • {o.date}</span></p>
                        <p className="text-slate-600 mt-0.5">{o.text}</p>
                        <ExplainToggle text={o.text} nouns={keyNounsFor(o.text, [o.subjectName, o.teacherName])} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Assignments</p>
                {overview.academic.assignments.length === 0 ? (
                  <p className="text-sm text-slate-400">No assignments yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {overview.academic.assignments.map((a) => {
                      const pill = submissionPill(a.submissionStatus);
                      return (
                        <li key={a.assignmentId} className="flex items-center justify-between gap-4 py-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-800 truncate">{a.title}</p>
                            <p className="text-xs text-slate-400">{a.subjectName}{a.dueDate ? ` • Due ${a.dueDate}` : ''}</p>
                            {a.teacherFeedback && <p className="text-xs text-slate-500 mt-0.5">Feedback: {a.teacherFeedback}</p>}
                            {a.teacherFeedback && (
                              <ExplainToggle text={a.teacherFeedback} nouns={keyNounsFor(a.teacherFeedback, [a.title, a.subjectName])} />
                            )}
                          </div>
                          <StatusPill status={pill.status} label={pill.label} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  <span className="inline-flex items-center gap-2"><CalendarCheck className="w-4 h-4 text-primary" /> Attendance</span>
                </CardTitle>
                <CardDescription>Daily attendance record for this term.</CardDescription>
              </div>
              <StatusPill status={attendancePill(overview.attendance.percentage).status} label={attendancePill(overview.attendance.percentage).label} />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-4 text-sm">
                <span className="text-slate-600"><strong className="text-slate-900">{overview.attendance.present}</strong> present</span>
                <span className="text-slate-600"><strong className="text-slate-900">{overview.attendance.absent}</strong> absent</span>
                <span className="text-slate-600"><strong className="text-slate-900">{overview.attendance.late}</strong> late</span>
                <span className="text-slate-600"><strong className="text-slate-900">{overview.attendance.excused}</strong> excused</span>
              </div>
              {overview.attendance.recentRecords.length === 0 ? (
                <p className="text-sm text-slate-400">No attendance records yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {overview.attendance.recentRecords.map((r, i) => (
                    <li key={`${r.date}-${i}`} className="flex items-center justify-between gap-4 py-2">
                      <p className="text-sm text-slate-700">{r.date}{r.remarks ? <span className="text-slate-400"> • {r.remarks}</span> : null}</p>
                      <StatusPill
                        status={r.status === 'present' ? 'success' : r.status === 'late' || r.status === 'excused' ? 'warning' : 'critical'}
                        label={r.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {showOnline && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>
                    <span className="inline-flex items-center gap-2"><Wifi className="w-4 h-4 text-primary" /> Online Learning</span>
                  </CardTitle>
                  <CardDescription>Upcoming online sessions, participation and teacher feedback.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                {!online ||
                (online.upcomingSessions.length === 0 &&
                  online.participation.length === 0 &&
                  online.charges.length === 0 &&
                  online.feedback.length === 0) ? (
                  <p className="text-sm text-slate-400">No online learning yet</p>
                ) : (
                  <>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Upcoming sessions</p>
                      {online.upcomingSessions.length === 0 ? (
                        <p className="text-sm text-slate-400">No upcoming online sessions.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {online.upcomingSessions.map((s) => (
                            <li key={s.sessionId} className="flex items-center justify-between gap-4 py-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 truncate">{s.subject}</p>
                                <p className="text-xs text-slate-400">{s.teacherName} • {formatSessionStart(s.start)}</p>
                              </div>
                              <StatusPill status="info" label={s.status} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Participation history</p>
                      {online.participation.length === 0 ? (
                        <p className="text-sm text-slate-400">No participation history yet.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {online.participation.map((p) => {
                            const pill = participationPill(p.status);
                            return (
                              <li key={p.sessionId} className="flex items-center justify-between gap-4 py-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-800 truncate">{p.subject}</p>
                                  <p className="text-xs text-slate-400">{p.date}{p.teacherNote ? ` • ${p.teacherNote}` : ''}</p>
                                </div>
                                <StatusPill status={pill.status} label={pill.label} />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                    {online.charges.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Online charges (read-only)</p>
                        <ul className="divide-y divide-slate-100">
                          {online.charges.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-4 py-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 truncate">{c.description}</p>
                                <p className="text-xs text-slate-400">Due {c.dueDate}</p>
                              </div>
                              <p className="text-sm font-bold text-slate-900 shrink-0">{formatMoney(c.balance, c.currency)}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {online.feedback.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Teacher feedback</p>
                        <ul className="space-y-2">
                          {online.feedback.map((f, i) => (
                            <li key={`${f.sessionId}-${i}`} className="text-sm bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
                              <p className="font-semibold text-slate-800">{f.subject} <span className="font-normal text-slate-400">• {f.date}</span></p>
                              <p className="text-slate-600 mt-0.5">{f.text}</p>
                            </li>
                          ))}
                        </ul>
                        {/* Advisory AI (Phase 9I): read-only summary composed from the
                            already-parent-visible feedback above (approved evidence by
                            construction). No amounts, no internal notes, no actions. */}
                        <div className="mt-2">
                          <ParentAiSummary studentName={selected.name} feedback={online.feedback} />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  <span className="inline-flex items-center gap-2"><Wallet className="w-4 h-4 text-primary" /> Fee Statement</span>
                </CardTitle>
                <CardDescription>Read-only statement. For payment options, please visit the school office.</CardDescription>
              </div>
              {overview.finance && (() => {
                const pill = clearancePill(overview.finance.clearanceStatus);
                return <StatusPill status={pill.status} label={pill.label} />;
              })()}
            </CardHeader>
            <CardContent className="space-y-4">
              {!overview.finance ? (
                <p className="text-sm text-slate-400">No fee statement available yet.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-2 py-3">
                      <p className="text-xs text-slate-400">Assessed</p>
                      <p className="text-sm font-bold text-slate-900">{formatMoney(overview.finance.totalAssessed, 'UGX')}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-2 py-3">
                      <p className="text-xs text-slate-400">Paid</p>
                      <p className="text-sm font-bold text-emerald-700">{formatMoney(overview.finance.totalPaid, 'UGX')}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-2 py-3">
                      <p className="text-xs text-slate-400">Balance</p>
                      <p className="text-sm font-bold text-slate-900">{formatMoney(overview.finance.balance, 'UGX')}</p>
                    </div>
                  </div>
                  {overview.finance.charges.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Charges</p>
                      <ul className="divide-y divide-slate-100">
                        {overview.finance.charges.map((c) => (
                          <li key={c.id} className="flex items-center justify-between gap-4 py-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">{c.description}</p>
                              <p className="text-xs text-slate-400">Due {c.dueDate}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-bold text-slate-900">{formatMoney(c.amount, c.currency)}</p>
                              <p className={`text-xs font-semibold ${c.balance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                {c.balance > 0 ? `${formatMoney(c.balance, c.currency)} still to pay` : 'Paid'}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {overview.finance.payments.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Payments received</p>
                      <ul className="divide-y divide-slate-100">
                        {overview.finance.payments.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-4 py-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800">{formatMoney(p.amount, p.currency)}</p>
                              <p className="text-xs text-slate-400">{p.paymentDate}{p.receiptNumber ? ` • ${p.receiptNumber}` : ''}</p>
                            </div>
                            <StatusPill status="info" label={p.status.replace(/_/g, ' ')} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-3">
                    Note: after the school receives a payment, it can take up to 48 hours for it to appear here.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  <span className="inline-flex items-center gap-2"><Trophy className="w-4 h-4 text-primary" /> Activities</span>
                </CardTitle>
                <CardDescription>Your child’s club and activity memberships.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {overview.activities.length === 0 ? (
                <EmptyState
                  icon={Trophy}
                  title="No activities yet"
                  description={`${overview.child.name} is not enrolled in any clubs or activities this term.`}
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {overview.activities.map((a) => {
                    const pill = activityPill(a.membershipStatus);
                    return (
                      <li key={a.activityId} className="flex items-center justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800 truncate">{a.activityName}</p>
                          <p className="text-xs text-slate-500">{a.className}{a.streamName ? ` · ${a.streamName}` : ''}</p>
                        </div>
                        <StatusPill status={pill.status} label={pill.label} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
