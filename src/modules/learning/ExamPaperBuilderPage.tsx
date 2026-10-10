/**
 * P3-D paper production UI (teacher).
 * Past paper → structure · teacher brief → BACKEND AI DRAFT · edit/approve · print.
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { AlertCircle, FileText, Sparkles, Printer, CheckCircle2 } from 'lucide-react';
import { paperService } from './paperService';
import { parsePastPaperStructure, type PaperDraft, type PaperStructure } from './paperDraftDomain';

const inputClass =
  'w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50';
const labelClass = 'block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1';

export interface ExamPaperBuilderPageProps {
  schoolId: string;
  subjectId?: string | null;
  classId?: string | null;
  createdBy?: string | null;
}

export const ExamPaperBuilderPage: React.FC<ExamPaperBuilderPageProps> = ({
  schoolId,
  subjectId,
  classId,
  createdBy,
}) => {
  const navigate = useNavigate();
  const [pastPaperText, setPastPaperText] = useState('');
  const [title, setTitle] = useState('End of Term Examination');
  const [termLabel, setTermLabel] = useState('Term 2, 2026');
  const [topics, setTopics] = useState('fractions, measurement, geometry');
  const [instructions, setInstructions] = useState('Answer ALL questions. Show your working.');
  const [structure, setStructure] = useState<PaperStructure | null>(null);
  const [draft, setDraft] = useState<PaperDraft | null>(null);
  const [paperId, setPaperId] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const ingestPastPaper = () => {
    try {
      setError(null);
      setStructure(parsePastPaperStructure(pastPaperText));
    } catch (err: any) {
      setError(err?.message ?? 'Could not read past paper');
    }
  };

  const generate = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const brief = {
        title,
        termLabel,
        topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
        instructions,
      };
      const st = structure ?? parsePastPaperStructure(pastPaperText || '1. Calculate. [2 marks]');
      const { paper, draft: d } = await paperService.createWithAiDraft({
        schoolId,
        templateId: null,
        structure: st,
        brief,
        subjectId: subjectId ?? null,
        classId: classId ?? null,
        createdBy: createdBy ?? null,
      });
      setPaperId(paper.id);
      setDraft(d);
    } catch (err: any) {
      // H5: always persist a draft so Approve is never blocked.
      try {
        const brief = {
          title,
          termLabel,
          topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
          instructions,
        };
        const st = structure ?? parsePastPaperStructure(pastPaperText || '1. Calculate. [2 marks]');
        const saved = await paperService.createManualDraft({
          schoolId,
          structure: st,
          brief,
          subjectId: null,
          classId: null,
        });
        setPaperId(saved.paper.id);
        setDraft(saved.draft);
      } catch (e2: any) {
        setError(err?.message ?? e2?.message ?? 'Could not draft paper');
      }
    } finally {
      setIsBusy(false);
    }
  };

  /** P2-07: never trap the teacher if AI is down — always a manual path. */
  const createWithoutAi = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const brief = {
        title,
        termLabel,
        topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
        instructions,
      };
      const st = structure ?? parsePastPaperStructure(pastPaperText || '1. Calculate. [2 marks]');
      const saved = await paperService.createManualDraft({
        schoolId,
        structure: st,
        brief,
        subjectId: subjectId ?? null,
        classId: classId ?? null,
      });
      setPaperId(saved.paper.id);
      setDraft(saved.draft);
      setApproved(false);
    } catch (err: any) {
      setError(err?.message ?? 'Could not create manual paper');
    } finally {
      setIsBusy(false);
    }
  };

  const approve = async () => {
    if (!paperId || !draft) return;
    setIsBusy(true);
    try {
      await paperService.approve(paperId, draft);
      setDraft({ ...draft, header: { ...draft.header, isDraft: false, origin: 'approved' } });
      setApproved(true);
    } catch (err: any) {
      setError(err?.message ?? 'Could not approve paper');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300" id="exam-paper">
      <PageHeader
        eyebrow="Formal assessment"
        title="Exam paper builder"
        description="Past-paper structure + your topics → backend AI draft → you approve → print. Sitting stays at the school."
      />

      {error && (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardContent className="py-3 text-sm text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            <span className="inline-flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" /> 1 · Past paper & brief
            </span>
          </CardTitle>
          <CardDescription>Paste last year’s paper (or section list). You set topics — AI drafts.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className={labelClass}>Past paper text</label>
          <textarea
            className={inputClass}
            rows={5}
            value={pastPaperText}
            onChange={(e) => setPastPaperText(e.target.value)}
            placeholder={'Section A: Short questions\n1. Calculate 7 × 8. [2 marks]\n…'}
          />
          <Button type="button" size="sm" variant="outline" onClick={ingestPastPaper}>
            Read structure
          </Button>
          {structure && (
            <p className="text-xs text-slate-500">
              Sections: {structure.sections.map((s) => `${s.code}×${s.n}`).join(' · ')}
              {structure.timeMinutes ? ` · ${structure.timeMinutes} min` : ''}
              {structure.totalMarks ? ` · ${structure.totalMarks} marks` : ''}
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className={labelClass}>Title</label>
              <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Term</label>
              <input className={inputClass} value={termLabel} onChange={(e) => setTermLabel(e.target.value)} />
            </div>
          </div>
          <label className={labelClass}>Topics (comma separated — teacher owned)</label>
          <input className={inputClass} value={topics} onChange={(e) => setTopics(e.target.value)} />
          <label className={labelClass}>Instructions</label>
          <input className={inputClass} value={instructions} onChange={(e) => setInstructions(e.target.value)} />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => void generate()}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              {isBusy ? 'Drafting…' : 'Generate draft (backend AI)'}
            </Button>
            <Button
              type="button"
              disabled={isBusy}
              variant="outline"
              onClick={() => void createWithoutAi()}
            >
              Create without AI
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            AI is optional. If generation fails or is unavailable, use Create without AI — you can still edit and approve the paper.
          </p>
        </CardContent>
      </Card>

      {draft && (
        <Card>
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" /> 2 · Review & approve
              </span>
            </CardTitle>
            <CardDescription>
              {draft.header.isDraft
                ? 'DRAFT — edit questions before print. AI never marks grades.'
                : 'APPROVED — printable school paper.'}
            </CardDescription>
            <div className="flex items-center gap-2">
              <StatusPill
                status={draft.header.isDraft ? 'pending' : 'success'}
                label={draft.header.isDraft ? 'ai draft' : 'approved'}
              />
              {approved && (
                <>
                  <Button size="sm" variant="outline" leftIcon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
                    Print
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/assessments/exams?paperId=${paperId}`)}
                  >
                    Create sitting & mark entry
                  </Button>
                </>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 print:text-black">
            <div className="border-b border-slate-200 pb-3">
              <p className="text-lg font-bold text-slate-900">{draft.header.title}</p>
              <p className="text-sm text-slate-500">
                {draft.header.termLabel}
                {draft.header.timeMinutes ? ` · Time: ${draft.header.timeMinutes / 60}h` : ''}
                {` · Total: ${draft.header.totalMarks} marks`}
              </p>
              <p className="text-sm text-slate-600 mt-1">{draft.header.instructions}</p>
            </div>
            {draft.sections.map((sec) => (
              <div key={sec.code}>
                <p className="font-bold text-slate-900 mb-1">
                  Section {sec.code}: {sec.title}
                </p>
                <ol className="list-decimal ml-5 space-y-2 text-sm text-slate-800">
                  {sec.questions.map((q) => (
                    <li key={q.n}>
                      <textarea
                        className="w-full px-2 py-1.5 text-sm rounded-lg border border-slate-200 bg-white"
                        rows={2}
                        value={q.text}
                        onChange={(e) => {
                          const text = e.target.value;
                          setDraft({
                            ...draft,
                            sections: draft.sections.map((s) =>
                              s.code !== sec.code
                                ? s
                                : {
                                    ...s,
                                    questions: s.questions.map((item) =>
                                      item.n === q.n ? { ...item, text } : item,
                                    ),
                                  },
                            ),
                          });
                        }}
                      />
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="number"
                          min={1}
                          className="w-16 px-2 py-1 text-xs border border-slate-200 rounded-lg"
                          value={q.marks}
                          onChange={(e) => {
                            const marks = Math.max(1, Number(e.target.value) || 1);
                            setDraft({
                              ...draft,
                              sections: draft.sections.map((s) =>
                                s.code !== sec.code
                                  ? s
                                  : {
                                      ...s,
                                      questions: s.questions.map((item) =>
                                        item.n === q.n ? { ...item, marks } : item,
                                      ),
                                    },
                              ),
                            });
                          }}
                        />
                        <span className="text-xs text-slate-400">marks</span>
                        <button
                          type="button"
                          className="text-[11px] font-semibold text-rose-600 hover:underline print:hidden"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              sections: draft.sections.map((s) =>
                                s.code !== sec.code
                                  ? s
                                  : { ...s, questions: s.questions.filter((item) => item.n !== q.n) },
                              ),
                            })
                          }
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="text-[11px] font-semibold text-primary hover:underline print:hidden"
                          onClick={async () => {
                            try {
                              const { regenerateExamQuestion } = await import('../../lib/aiGateway');
                              const res = await regenerateExamQuestion({
                                n: q.n,
                                questionText: q.text,
                                topic: q.topic,
                                marks: q.marks,
                              });
                              setDraft({
                                ...draft,
                                sections: draft.sections.map((s) =>
                                  s.code !== sec.code
                                    ? s
                                    : {
                                        ...s,
                                        questions: s.questions.map((item) =>
                                          item.n === q.n ? { ...item, text: res.question.text } : item,
                                        ),
                                      },
                                ),
                              });
                            } catch {
                              /* fail closed — teacher edits by hand */
                            }
                          }}
                        >
                          Redo this question
                        </button>
                      </div>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-primary hover:underline print:hidden"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          sections: draft.sections.map((s) =>
                            s.code !== sec.code
                              ? s
                              : {
                                  ...s,
                                  questions: [
                                    ...s.questions,
                                    {
                                      n: (s.questions[s.questions.length - 1]?.n ?? 0) + 1,
                                      text: 'New question — edit me.',
                                      marks: 1,
                                      topic: s.questions[0]?.topic ?? 'topic',
                                    },
                                  ],
                                },
                          ),
                        })
                      }
                    >
                      + Add question
                    </button>
                  </li>
                </ol>
              </div>
            ))}
            {draft.header.isDraft && paperId && (
              <Button
                type="button"
                variant="primary"
                disabled={isBusy}
                onClick={() => void approve()}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Approve exam paper
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
