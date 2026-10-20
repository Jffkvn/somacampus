import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Printer, RotateCcw, Users, AlertCircle, MessageCircle } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { supabase } from '../../lib/supabase';
import { resolveMyEmployeeId } from '../auth/identity';
import { familyAccountService, type ClassSignInStatus, type FamilySlip } from './familyAccountService';
import { familySlipText, printFamilySlips, whatsAppLink } from './familySlips';

/**
 * Sign-ins for pupils (Year 3 and up) and their parents, made by the class teacher for their
 * class or by the school office. Slips are printed (or sent by hand on WhatsApp); parents
 * photograph them.
 */
export const FamilySignInsPage: React.FC = () => {
  const { schoolId, role } = useAuth();
  const school = useSchoolIdentity();
  const leadership = role === 'admin' || role === 'principal';
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState<ClassSignInStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slips, setSlips] = useState<FamilySlip[] | null>(null);
  const [skipped, setSkipped] = useState<Array<{ name: string; reason: string }>>([]);
  const [printBlocked, setPrintBlocked] = useState(false);
  const address = window.location.origin;
  const schoolName = school.name ?? 'Your school';

  // Classes this person may manage: their own as class teacher, or every class for the office.
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError(null);
      try {
        if (!schoolId) throw new Error('Sign in again to manage sign-ins.');
        let rows: Array<{ id: string; name: string }> = [];
        if (leadership) {
          const { data, error: e } = await supabase.from('classes').select('id, name').eq('school_id', schoolId).is('archived_at', null).order('name');
          if (e) throw new Error(e.message);
          rows = (data ?? []) as Array<{ id: string; name: string }>;
        } else {
          const me = await resolveMyEmployeeId(schoolId);
          if (!me) throw new Error('Your staff record could not be found for this school.');
          const today = new Date().toISOString().slice(0, 10);
          const { data, error: e } = await supabase.from('class_teachers').select('class_id, classes(id, name)')
            .eq('teacher_id', me).eq('school_id', schoolId).or(`effective_to.is.null,effective_to.gte.${today}`);
          if (e) throw new Error(e.message);
          rows = ((data ?? []) as any[]).map((r) => (Array.isArray(r.classes) ? r.classes[0] : r.classes)).filter(Boolean);
        }
        if (!active) return;
        setClasses(rows);
        setClassId((current) => current || rows[0]?.id || '');
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Classes could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [schoolId, leadership]);

  const loadStatus = useCallback(async () => {
    if (!classId) { setStatus(null); return; }
    setError(null);
    try { setStatus(await familyAccountService.classStatus(classId)); }
    catch (e) { setStatus(null); setError(e instanceof Error ? e.message : 'The class list could not be loaded.'); }
  }, [classId]);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); await loadStatus(); }
    catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Please try again.'); }
    finally { setBusy(false); }
  };

  const createAll = () => run(async () => {
    const r = await familyAccountService.createClassSignIns(classId, true);
    setSlips(r.slips); setSkipped(r.skipped); setPrintBlocked(false);
  });
  const resetPupil = (studentId: string, name: string) => {
    if (!window.confirm(`Give ${name} a new password? The old one stops working.`)) return;
    void run(async () => {
      const r = await familyAccountService.resetPupil(studentId);
      setSlips([{ studentId: r.studentId, pupilName: r.pupilName, className: status?.className ?? '', pupil: { username: r.username, password: r.password }, parents: [] }]);
      setSkipped([]); setPrintBlocked(false);
    });
  };
  const resetParent = (personId: string, name: string, pupil: { studentId: string; name: string }) => {
    if (!window.confirm(`Give ${name} a new password? The old one stops working.`)) return;
    void run(async () => {
      const r = await familyAccountService.resetParent(personId);
      setSlips([{ studentId: pupil.studentId, pupilName: pupil.name, className: status?.className ?? '', pupil: null, parents: [r] }]);
      setSkipped([]); setPrintBlocked(false);
    });
  };

  const missing = status ? status.pupils.reduce((n, p) => n + (status.pupilsCanSignIn && !p.hasSignIn ? 1 : 0)
    + p.parents.filter((g) => !g.hasSignIn && g.username).length, 0) : 0;

  if (loading) return <LoadingState label="Loading classes…" />;

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        eyebrow="Students"
        title="Pupil and parent sign-ins"
        description="Pupils from Year 3 sign in to do online quizzes. Parents see homework, marks, notes and fees for their own children. Print the slips; parents take a photo of theirs."
      />

      {classes.length === 0 ? (
        <Card><CardContent className="py-8 text-sm text-text-muted">{leadership ? 'No classes have been added yet.' : 'You are not the class teacher of a class. Ask the school office.'}</CardContent></Card>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">Class
            <select aria-label="Class" className="block mt-1 min-w-48 border border-line-field rounded-lg p-2 bg-white" value={classId} onChange={(e) => { setClassId(e.target.value); setSlips(null); }}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          {status && (
            <Button type="button" onClick={() => void createAll()} isLoading={busy} disabled={missing === 0} leftIcon={<KeyRound className="w-4 h-4" />}>
              {missing === 0 ? 'Everyone has a sign-in' : `Create ${missing} sign-in${missing === 1 ? '' : 's'}`}
            </Button>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-critical-text flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</p>}

      {status && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4 text-primary" />{status.className}</CardTitle>
            {!status.pupilsCanSignIn && <p className="text-sm text-text-muted">Pupils below Year 3 do not sign in. Their parents can.</p>}
          </CardHeader>
          <CardContent>
            {status.pupils.length === 0 ? <p className="text-sm text-text-muted">No pupils in this class yet.</p> : (
              <ul className="divide-y divide-line">
                {status.pupils.map((p) => (
                  <li key={p.studentId} className="py-3 grid gap-2 sm:grid-cols-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{p.name}</p>
                      <p className="text-xs text-text-muted">
                        {!status.pupilsCanSignIn ? 'No pupil sign-in (below Year 3)' : p.hasSignIn ? `Signs in as ${p.username ?? p.admissionNumber}` : 'No sign-in yet'}
                      </p>
                      {status.pupilsCanSignIn && p.hasSignIn && (
                        <button type="button" disabled={busy} onClick={() => resetPupil(p.studentId, p.name)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                          <RotateCcw className="w-3 h-3" /> New password
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {p.parents.length === 0 && <p className="text-xs text-text-muted">No parent on the pupil's record.</p>}
                      {p.parents.map((g) => (
                        <div key={g.personId} className="text-xs">
                          <span className="font-semibold text-ink">{g.name}</span>{g.relationship ? ` (${g.relationship})` : ''}
                          <span className="text-text-muted"> · {g.hasSignIn ? `signs in as ${g.username ?? 'their email'}` : g.username ? 'no sign-in yet' : 'no phone or email on record'}</span>
                          {g.hasSignIn && (
                            <button type="button" disabled={busy} onClick={() => resetParent(g.personId, g.name, { studentId: p.studentId, name: p.name })} className="ml-2 inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                              <RotateCcw className="w-3 h-3" /> New password
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Modal isOpen={slips !== null} onClose={() => setSlips(null)} title="Sign-in slips" maxWidth="max-w-2xl">
        {slips && (
          <div className="space-y-4 text-sm">
            {slips.length === 0 ? <p>No new sign-ins were made.</p> : (
              <p className="text-ink">These passwords are shown only once. Print the slips now, or send each family theirs on WhatsApp.</p>
            )}
            {skipped.length > 0 && (
              <div className="p-3 rounded-lg bg-warning-tint text-warning-text text-xs space-y-1">
                <p className="font-semibold">Not done:</p>
                {skipped.map((s, i) => <p key={i}>{s.name}: {s.reason}</p>)}
              </div>
            )}
            <ul className="space-y-2 max-h-[50vh] overflow-y-auto">
              {slips.map((s) => (
                <li key={s.studentId + (s.parents[0]?.personId ?? '')} className="rounded-xl border-2 border-dashed border-primary/40 p-3">
                  <p className="font-semibold text-ink">{s.pupilName} <span className="font-normal text-text-muted">{s.className}</span></p>
                  {s.pupil && <p className="text-xs">Username <b>{s.pupil.username}</b> · Password <b className="font-mono">{s.pupil.password}</b></p>}
                  {s.parents.map((g) => {
                    const link = g.phone ? whatsAppLink(g.phone, familySlipText(s, schoolName, address)) : null;
                    return (
                      <p key={g.personId} className="text-xs mt-1">
                        Parent {g.name}: username <b>{g.username}</b> · password <b className="font-mono">{g.password}</b>
                        {link && <a href={link} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold text-primary hover:underline"><MessageCircle className="w-3 h-3" />Send on WhatsApp</a>}
                      </p>
                    );
                  })}
                </li>
              ))}
            </ul>
            {printBlocked && <p className="text-xs text-critical-text">The browser blocked the print window. Allow pop-ups for this site and try again.</p>}
            <div className="flex justify-end gap-2">
              {slips.length > 0 && <Button type="button" variant="outline" onClick={() => setPrintBlocked(!printFamilySlips(slips, schoolName, address))} leftIcon={<Printer className="w-4 h-4" />}>Print slips</Button>}
              <Button type="button" onClick={() => setSlips(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
