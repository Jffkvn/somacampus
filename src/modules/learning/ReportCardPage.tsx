/**
 * P2C-1 report card page — generated from the live academic record only.
 * Teacher comment is explicit human input (never AI-written grades).
 */
import React, { useEffect, useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { LoadingState } from '../../components/ui/LoadingState';
import { AlertCircle, Printer, Stamp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { issuedReportService } from './issuedReportService';
import { gradingService } from './gradingService';
import { reportCardService, currentAcademicWindow } from './reportCardService';
import { resolveStudentId } from './learningCockpitService';
import type { TermReportCard } from './reportCardDomain';
import { draftReportComment } from '../../lib/aiGateway';
import { ReportPackDocument } from './ReportPackDocument';

export interface ReportCardPageProps {
  schoolId: string;
  schoolName: string;
  studentIdOrEmail: string;
  /** Who is commenting: teacher writes; parent views read-only. */
  canComment?: boolean;
}

const EVIDENCE_LABEL: Record<string, string> = {
  strong: 'Enough marks',
  thin: 'Only a few marks so far',
  none: 'No marks yet',
};

const EVIDENCE_PILL: Record<string, 'success' | 'pending' | 'neutral'> = {
  strong: 'success',
  thin: 'pending',
  none: 'neutral',
};

export const ReportCardPage: React.FC<ReportCardPageProps> = ({
  schoolId,
  schoolName,
  studentIdOrEmail,
  canComment = false,
}) => {
  const navigate = useNavigate();
  const [card, setCard] = useState<TermReportCard | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isIssuing, setIsIssuing] = useState(false);
  const [issuedId, setIssuedId] = useState<string | null>(null);
  /** Identity the current `card` was built for — issue must match this. */
  const [loadedFor, setLoadedFor] = useState<{ who: string; schoolName: string } | null>(null);
  const loadSeq = React.useRef(0);

  const issueReport = async () => {
    // Bind issuance to the successfully loaded report identity only.
    if (!card || !loadedFor) return;
    if (loadedFor.who !== studentIdOrEmail) {
      setError('Report identity changed — reload before issuing.');
      return;
    }
    if (!schoolName || schoolName === 'School') {
      setError('School name has not loaded — cannot issue an official report.');
      return;
    }
    setIsIssuing(true);
    setError(null);
    try {
      // Never invent marks or pass an email into a UUID RPC.
      const missing = card.subjects.filter((s) => s.averagePct == null);
      const scored = card.subjects.filter((s) => s.averagePct != null);
      if (scored.length === 0) {
        throw new Error(
          'Cannot issue: no scored subjects yet. Record marks first — issuance never freezes empty evidence.',
        );
      }
      if (missing.length > 0) {
        throw new Error(
          `Cannot issue: missing averages for ${missing.map((m) => m.subjectName).join(', ')}. Complete those marks first.`,
        );
      }
      const studentId = await resolveStudentId(studentIdOrEmail);
      const scales = await gradingService.listScales(schoolId);
      const scale = scales.find((s) => s.isDefault) ?? scales[0];
      if (!scale) {
        throw new Error('Create a grading scale before issuing a report (Assessment & Reporting → Grading).');
      }
      const marks = card.subjects.map((s) => ({
        subjectCode: s.subjectName.slice(0, 12),
        subjectName: s.subjectName,
        score: s.averagePct as number,
        maxScore: 100,
      }));
      const issued = await issuedReportService.issue({
        schoolId,
        studentId,
        scale,
        report: {
          schoolName: card.schoolName,
          learnerName: card.learnerName,
          admissionNumber: card.admissionNumber,
          termLabel: card.termLabel,
          marks,
          teacherComment: comment || card.teacherComment,
          attendance: card.attendance,
        },
      });
      setIssuedId(issued.id);
    } catch (err: any) {
      setError(err?.message ?? 'Could not issue report');
    } finally {
      setIsIssuing(false);
    }
  };

  const load = async () => {
    const seq = ++loadSeq.current;
    // Clear previous pupil immediately — never leave A's marks for B.
    setCard(null);
    setIssuedId(null);
    setLoadedFor(null);
    setComment('');
    if (!schoolName || schoolName === 'School') {
      setIsLoading(true);
      setError(null);
      return;
    }
    try {
      setIsLoading(true);
      setError(null);
      const w = await currentAcademicWindow(schoolId);
      const built = await reportCardService.buildForStudent({
        studentIdOrEmail,
        schoolId,
        schoolName,
        termLabel: w.termLabel,
        fromIso: w.fromIso,
        toIso: w.toIso,
        teacherComment: comment || null,
      });
      if (seq !== loadSeq.current) return; // stale response for another pupil
      setCard(built);
      setLoadedFor({ who: studentIdOrEmail, schoolName });
    } catch (err: any) {
      if (seq !== loadSeq.current) return;
      console.error('Report card failed:', err);
      const raw = String(err?.message ?? '');
      setError(
        /PGRST|permission/i.test(raw)
          ? 'We could not build this report right now. Please try again later.'
          : raw || 'Could not build the report card.',
      );
    } finally {
      if (seq === loadSeq.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, studentIdOrEmail, schoolName]);

  if (isLoading) {
    return <LoadingState label="Building report card from the academic record..." />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 print:space-y-4" id="report-card">
      <PageHeader
        eyebrow="Reporting"
        title="Report card"
        description="Built from the marks teachers have entered this term. Issue it to give families a copy that will not change."
      />

      {issuedId && (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardContent className="py-3 text-sm text-emerald-900">
            <p className="font-semibold">Report issued. This copy will not change.</p>
            <button
              type="button"
              className="underline"
              onClick={() => navigate(`/reports/issued/${issuedId}`)}
            >
              Open issued report
            </button>
          </CardContent>
        </Card>
      )}
      {!issuedId && card && canComment && (
        <p className="text-xs text-slate-500">
          <strong>Draft</strong>: this updates as marks are entered. Issue it when it is ready for the family.
        </p>
      )}
      {error && (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardContent className="py-3 text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      {card && (
        <ReportPackDocument
          report={card}
          schoolCode={card.schoolName.slice(0, 3).toUpperCase() || 'SCH'}
        />
      )}
      {card && (
        <>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  {card.learnerName}
                  {card.admissionNumber ? ` · ${card.admissionNumber}` : ''}
                </CardTitle>
                <CardDescription>
                  {card.schoolName} · {card.termLabel}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => window.print()}
                className="print:hidden"
              >
                Print / PDF
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {card.subjects.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Not enough scored work yet for this window — the report stays empty rather than inventing marks.
                </p>
              ) : (
                card.subjects.map((s) => (
                  <div key={s.subjectName} className="rounded-xl border border-slate-100 p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{s.subjectName}</p>
                        <p className="text-xs text-slate-500">
                          {s.averagePct != null ? `Average ${s.averagePct}%${s.grade ? ` · Grade ${s.grade}` : ''}` : 'Average —'}
                        </p>
                      </div>
                      <StatusPill
                        status={EVIDENCE_PILL[s.evidenceLevel] ?? 'neutral'}
                        label={EVIDENCE_LABEL[s.evidenceLevel] ?? s.evidenceLevel}
                      />
                    </div>

                    {s.objectives.length > 0 && (
                      <ul className="text-xs text-slate-600 mb-2 space-y-0.5">
                        {s.objectives.map((o) => (
                          <li key={o.objectiveCode ?? o.objectiveTitle}>
                            {o.objectiveTitle ?? o.objectiveCode}
                            {o.pct != null ? ` — ${o.pct}%` : ' —'}
                          </li>
                        ))}
                      </ul>
                    )}

                    {s.assessments.length > 0 && (
                      <ul className="text-xs text-slate-500 mb-2 space-y-0.5">
                        {s.assessments.slice(0, 6).map((a, i) => (
                          <li key={`${a.title}-${i}`}>
                            {a.title}
                            {a.score != null ? ` · ${a.score}${a.maxScore != null ? `/${a.maxScore}` : ''}` : ''}
                            {a.feedback ? ` — ${a.feedback}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}

                    {s.strengths.length > 0 && (
                      <p className="text-xs text-emerald-800">
                        <span className="font-semibold">Strengths:</span> {s.strengths.join(', ')}
                      </p>
                    )}
                    {s.nextSteps.length > 0 && (
                      <p className="text-xs text-amber-800">
                        <span className="font-semibold">Needs development:</span> {s.nextSteps.join(', ')}
                      </p>
                    )}
                  </div>
                ))
              )}

              <div>
                <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1">Teacher comment</p>
                {canComment ? (
                  <>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="The class teacher's comment for the family."
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                    />
                    <div className="flex gap-2 mt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const subj = (card?.subjects ?? []) as any[];
                            const evidence = subj.flatMap((s: any) =>
                              (s.assessments ?? []).map((a: any) => ({
                                kind: 'learning_result',
                                id: String(a.title ?? ''),
                                label: `${s.subjectName ?? 'Subject'}: ${a.title ?? ''}`,
                              })),
                            );
                            const res = await draftReportComment({
                              learnerName: String(card?.learnerName ?? 'Learner'),
                              evidence,
                              tone: 'formal_cambridge',
                            });
                            setComment(res.comment);
                          } catch {
                            /* fail closed — teacher writes manually */
                          }
                        }}
                      >
                        Suggest a comment (AI)
                      </Button>
                      <Button type="button" size="sm" onClick={() => void load()}>
                        Update the report
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={isIssuing}
                        onClick={() => void issueReport()}
                      >
                        <Stamp className="w-4 h-4 mr-1" />
                        {isIssuing ? 'Issuing…' : 'Issue this report'}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-700">{card.teacherComment ?? '—'}</p>
                )}
                {card.teacherComment && canComment && (
                  <p className="text-sm text-slate-700 mt-2">{card.teacherComment}</p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
