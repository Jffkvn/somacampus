import React, { useEffect, useMemo, useState } from 'react';
import { MathText } from '../../components/ui/MathText';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { LoadingState } from '../../components/ui/LoadingState';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { quizService, type LearningQuiz } from './quizService';
import {
  type QuizAnswers,
  type QuizQuestion,
  type MCQOption,
  type MatchingPair,
  scoreQuiz,
} from './quizDomain';
import {
  ListChecks,
  Plus,
  Edit3,
  Archive,
  Search,
  CheckCircle2,
  Clock,
  Award,
  AlertCircle,
  RefreshCw,
  PlayCircle,
  Users,
  X,
} from 'lucide-react';

interface SubmissionRow {
  attemptId: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  attemptNo: number;
  state: string;
  score: number | null;
  maxScore: number | null;
  percentage: number | null;
  gradeLabel: string | null;
  submittedAt: string | null;
}

/**
 * Online quizzes: shown as the "Online quizzes" tab of Homework (embedded), where teachers
 * try a quiz, see results, publish and archive.
 */
export const TeacherQuizzesPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const { schoolId, role } = useAuth();
  const isLeadership = role === 'admin' || role === 'principal';

  const [quizzes, setQuizzes] = useState<LearningQuiz[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published' | 'archived'>('all');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Interactive Practice Modal state
  const [practiceQuiz, setPracticeQuiz] = useState<{
    quiz: LearningQuiz;
    items: Array<{ question: QuizQuestion; marks: number }>;
  } | null>(null);
  const [practiceAnswers, setPracticeAnswers] = useState<QuizAnswers>({});

  // Submissions Roster Modal state
  const [submissionsQuiz, setSubmissionsQuiz] = useState<LearningQuiz | null>(null);
  const [submissionsList, setSubmissionsList] = useState<SubmissionRow[]>([]);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);

  const loadQuizzes = async () => {
    if (!schoolId) return;
    try {
      setIsLoading(true);
      setError(null);
      let employeeId: string | null = null;
      if (!isLeadership) {
        employeeId = await resolveMyEmployeeId(schoolId);
        if (!employeeId) throw new Error('No staff record is linked to your sign-in. Ask the school office.');
      }
      const data = await quizService.listTeacherQuizzes(schoolId, employeeId);
      setQuizzes(data);
    } catch (err: any) {
      console.error('Failed to load quizzes:', err);
      setError(err?.message ?? 'Could not load quizzes. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadQuizzes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, role]);

  const handleOpenPractice = async (quizId: string) => {
    try {
      setActionInProgress(quizId);
      const details = await quizService.getStaffQuizDetails(quizId);
      if (!details) {
        alert('Could not load quiz questions for practice.');
        return;
      }
      setPracticeQuiz(details);
      setPracticeAnswers({});
    } catch (err: any) {
      alert(`Could not start practice preview: ${err?.message ?? 'Unknown error'}`);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleOpenSubmissions = async (quiz: LearningQuiz) => {
    try {
      setSubmissionsQuiz(quiz);
      setIsLoadingSubmissions(true);
      const list = await quizService.listQuizSubmissions(quiz.id);
      setSubmissionsList(list);
    } catch (err: any) {
      alert(`Could not load submissions: ${err?.message ?? 'Unknown error'}`);
      setSubmissionsQuiz(null);
    } finally {
      setIsLoadingSubmissions(false);
    }
  };

  const handlePublish = async (quizId: string) => {
    try {
      setActionInProgress(quizId);
      await quizService.publishQuiz(quizId);
      await loadQuizzes();
    } catch (err: any) {
      alert(`Could not publish quiz: ${err?.message ?? 'Unknown error'}`);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleArchive = async (quizId: string) => {
    if (!window.confirm('Archive this quiz? Pupils can no longer do it. Their results are kept.')) {
      return;
    }
    try {
      setActionInProgress(quizId);
      await quizService.archiveQuiz(quizId);
      await loadQuizzes();
    } catch (err: any) {
      alert(`Could not archive quiz: ${err?.message ?? 'Unknown error'}`);
    } finally {
      setActionInProgress(null);
    }
  };

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      const matchesSearch =
        q.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (q.contextLabel && q.contextLabel.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'published'
            ? q.isPublished && q.status !== 'archived'
            : statusFilter === 'draft'
              ? !q.isPublished && q.status !== 'archived'
              : q.status === 'archived';
      return matchesSearch && matchesStatus;
    });
  }, [quizzes, searchQuery, statusFilter]);

  if (isLoading) {
    return <LoadingState label="Loading quizzes…" />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <PageHeader
            eyebrow="Homework"
            title="Online quizzes"
            description="Pupils from Year 3 answer on a phone or computer, and the quiz is marked automatically."
          />
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/teaching/assignments/new?how=online')}
          >
            New online quiz
          </Button>
        </div>
      )}

      {error && (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardContent className="py-3 text-sm text-rose-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={loadQuizzes}>
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Filter and search toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
            placeholder="Search by title, class or subject"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          {(['all', 'published', 'draft', 'archived'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                statusFilter === s
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filteredQuizzes.length === 0 ? (
        quizzes.length === 0 ? (
          <EmptyState
            title="No online quizzes yet"
            description="Set one from New homework and choose Online quiz. Pupils from Year 3 answer on a phone or computer."
            actionLabel="New online quiz"
            onAction={() => navigate('/teaching/assignments/new?how=online')}
          />
        ) : (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-500">
              No quizzes match your search.
            </CardContent>
          </Card>
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredQuizzes.map((quiz) => {
            return (
              <Card
                key={quiz.id}
                className="flex flex-col justify-between hover:border-slate-300 transition-colors shadow-sm"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {quiz.contextLabel || 'General'}
                    </span>
                    <StatusPill
                      status={
                        quiz.status === 'archived'
                          ? 'neutral'
                          : quiz.isPublished
                            ? 'success'
                            : 'pending'
                      }
                      label={
                        quiz.status === 'archived'
                          ? 'Archived'
                          : quiz.isPublished
                            ? 'Published'
                            : 'Draft'
                      }
                    />
                  </div>
                  <CardTitle className="text-base text-slate-900 line-clamp-1">{quiz.title}</CardTitle>
                  {quiz.instructions && (
                    <CardDescription className="text-xs line-clamp-2 mt-1">
                      {quiz.instructions}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="pt-0 space-y-4">
                  {/* Metadata counters */}
                  <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-xl text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <ListChecks className="w-3.5 h-3.5 text-slate-400" />
                      <span>{quiz.questionCount ?? 0} {quiz.questionCount === 1 ? 'question' : 'questions'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-slate-400" />
                      <span>{quiz.totalMarks ?? 0} {quiz.totalMarks === 1 ? 'mark' : 'marks'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {quiz.dueDate
                          ? `Hand in by ${new Date(`${quiz.dueDate}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                          : 'No hand-in date'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{quiz.submissionCount ?? 0} done</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => navigate(`/teaching/quizzes/${quiz.id}/edit`)}
                    >
                      {quiz.isPublished ? 'Open' : 'Edit draft'}
                    </Button>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Try the quiz yourself. Nothing is recorded."
                        leftIcon={<PlayCircle className="w-3.5 h-3.5" />}
                        disabled={actionInProgress === quiz.id}
                        onClick={() => handleOpenPractice(quiz.id)}
                      >
                        Try it
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="See pupils' results"
                        leftIcon={<Users className="w-3.5 h-3.5" />}
                        onClick={() => handleOpenSubmissions(quiz)}
                      >
                        Results
                      </Button>

                      {!quiz.isPublished && quiz.status !== 'archived' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={actionInProgress === quiz.id}
                          onClick={() => handlePublish(quiz.id)}
                        >
                          {actionInProgress === quiz.id ? 'Publishing…' : 'Publish'}
                        </Button>
                      )}

                      {quiz.status !== 'archived' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-slate-400 hover:text-rose-600"
                          title="Archive quiz"
                          disabled={actionInProgress === quiz.id}
                          onClick={() => handleArchive(quiz.id)}
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Interactive Practice Preview Modal */}
      {practiceQuiz && (() => {
        const quizItems = practiceQuiz.items.map((it) => ({
          questionId: it.question.id,
          marks: it.marks,
        }));
        const quizQuestions = practiceQuiz.items.map((it) => it.question);
        const liveScore = scoreQuiz(quizQuestions, quizItems, practiceAnswers);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                      Trying it yourself. Nothing is recorded.
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{practiceQuiz.quiz.title}</h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPracticeQuiz(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Live scoring bar */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-medium">Your score:</span>
                  <span className="ml-1.5 text-sm font-bold text-slate-900">
                    {liveScore.score} / {liveScore.maxScore} marks
                  </span>
                  <span className="ml-2 text-xs font-semibold text-primary">
                    ({Math.round((liveScore.score / (liveScore.maxScore || 1)) * 100)}%)
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPracticeAnswers({})}
                >
                  Reset Answers
                </Button>
              </div>

              {/* Question list for practice */}
              <div className="space-y-4 pt-2">
                {practiceQuiz.items.map((it, idx) => {
                  const q = it.question;
                  const itemResult = liveScore.breakdown[q.id];
                  const ans = practiceAnswers[q.id] ?? {};

                  return (
                    <div
                      key={q.id}
                      className="p-4 border rounded-xl bg-white space-y-2.5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                           Question {idx + 1}: <MathText text={q.prompt} />
                        </span>
                        {itemResult && (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              itemResult.points === itemResult.maxPoints
                                ? 'bg-emerald-100 text-emerald-800'
                                : itemResult.points > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {itemResult.points}/{itemResult.maxPoints}
                          </span>
                        )}
                      </div>

                      {/* MCQ in Practice */}
                      {q.questionType === 'mcq' && (
                        <div className="space-y-1.5 pl-2">
                          {((q.options as MCQOption[]) || []).map((opt) => (
                            <label
                              key={opt.id}
                              className={`flex items-center gap-2.5 p-2 rounded-lg text-xs cursor-pointer border transition-colors ${
                                ans.optionId === opt.id || ans.option_id === opt.id
                                  ? 'border-primary bg-surface-tint font-semibold text-primary'
                                  : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`practice_q_${q.id}`}
                                checked={ans.optionId === opt.id || ans.option_id === opt.id}
                                onChange={() =>
                                  setPracticeAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: {
                                      optionId: opt.id,
                                      option_id: opt.id,
                                    },
                                  }))
                                }
                                className="text-primary focus:ring-primary"
                              />
                              <span><MathText text={opt.text} /></span>
                            </label>
                          ))}
                        </div>
                      )}

                      {/* True / False in Practice */}
                      {q.questionType === 'true_false' && (
                        <div className="flex items-center gap-4 pl-2 text-xs text-slate-700">
                          {[true, false].map((val) => (
                            <label
                              key={String(val)}
                              className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                                ans.value === val
                                  ? 'border-primary bg-surface-tint font-semibold text-primary'
                                  : 'border-slate-100 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`practice_tf_${q.id}`}
                                checked={ans.value === val}
                                onChange={() =>
                                  setPracticeAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: {
                                      value: val,
                                    },
                                  }))
                                }
                              />
                              <span>{val ? 'True' : 'False'}</span>
                            </label>
                          ))}
                        </div>
                      )}

                      {/* Matching in Practice */}
                      {q.questionType === 'matching' && (() => {
                        const pairs = (q.answerKey?.correct_pairs as MatchingPair[]) || [];
                        const leftItems = pairs.map((p) => p.left).filter(Boolean);
                        const rightItems = pairs.map((p) => p.right).filter(Boolean);

                        return (
                          <div className="space-y-2 pl-2">
                            {leftItems.map((left) => {
                              const cur =
                                (ans.pairs ?? []).find((x) => x.left === left)?.right ?? '';

                              return (
                                <div
                                  key={left}
                                  className="flex items-center gap-2 text-xs text-slate-700"
                                >
                                  <span className="w-1/2 p-2 bg-slate-50 rounded-lg border border-slate-100 font-medium">
                                    {left}
                                  </span>
                                  <span className="text-slate-400">→</span>
                                  <select
                                    className="w-1/2 p-2 border border-slate-200 rounded-lg bg-white"
                                    value={cur}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const updatedPairs = [
                                        ...(ans.pairs ?? []).filter((x) => x.left !== left),
                                      ];
                                      if (val) updatedPairs.push({ left, right: val });
                                      setPracticeAnswers((prev) => ({
                                        ...prev,
                                        [q.id]: {
                                          pairs: updatedPairs,
                                        },
                                      }));
                                    }}
                                  >
                                    <option value="">-- Choose match --</option>
                                    {rightItems.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Short Answer in Practice */}
                      {q.questionType === 'short_answer' && (
                        <div className="space-y-1.5 pl-2">
                          <input
                            type="text"
                            className="w-full text-xs border border-slate-200 rounded-lg p-2"
                            placeholder="Type practice answer here…"
                            value={ans.text ?? ''}
                            onChange={(e) =>
                              setPracticeAnswers((prev) => ({
                                ...prev,
                                [q.id]: {
                                  text: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t flex justify-end">
                <Button type="button" onClick={() => setPracticeQuiz(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Submissions Roster Modal */}
      {submissionsQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Results: {submissionsQuiz.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official pupil attempts and deterministic scores recorded in the gradebook.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSubmissionsQuiz(null)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {isLoadingSubmissions ? (
                <LoadingState label="Loading results…" />
              ) : submissionsList.length === 0 ? (
                <EmptyState
                  title="No results yet"
                  description="No pupil in this class has finished the quiz yet."
                />
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Pupil</th>
                        <th className="py-2.5 px-3">Admission #</th>
                        <th className="py-2.5 px-3">Attempt</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Score</th>
                        <th className="py-2.5 px-3">Submitted At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {submissionsList.map((row) => (
                        <tr key={row.attemptId} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {row.studentName}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {row.admissionNumber}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            #{row.attemptNo}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                row.state === 'scored'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : row.state === 'submitted'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {row.state}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {row.score != null && row.maxScore != null ? (
                              <span>
                                {row.score}/{row.maxScore}
                                {row.percentage != null && (
                                  <span className="text-slate-500 font-normal ml-1">
                                    ({Math.round(row.percentage)}%)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">Pending</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">
                            {row.submittedAt
                              ? new Date(row.submittedAt).toLocaleString(undefined, {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t bg-slate-50 flex justify-end">
              <Button type="button" onClick={() => setSubmissionsQuiz(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
