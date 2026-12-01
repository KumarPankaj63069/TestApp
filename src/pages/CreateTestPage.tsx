import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  Flag,
  Play,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import {
  BLUEPRINT_LIMITS,
  type DifficultyLevel,
  type Question,
  type TestAttempt,
  type TestMode,
  type TestSession,
} from '../types/examify';
import { formatDateShort, formatDurationSeconds, formatTimerClock } from '../lib/format';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const CreateTestPage: React.FC = () => {
  const {
    subjects,
    papers,
    questions,
    tests,
    preferences,
    activeTestId,
    setActiveTestId,
    createTest,
    startPaperTest,
    startTestSession,
    submitTestAttempt,
    deleteTest,
    navigateTo,
  } = useExamify();

  const [builderMode, setBuilderMode] = useState<'paper' | 'custom'>('paper');

  // Step-by-step Subject -> Paper Test Selection state
  const [paperStepSubjectId, setPaperStepSubjectId] = useState('');
  const [selectedPaperId, setSelectedPaperId] = useState('');
  const [paperDuration, setPaperDuration] = useState('60');
  const [paperStepError, setPaperStepError] = useState('');

  // Custom pool builder state
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [mode, setMode] = useState<TestMode>('timed_test');
  const [difficulty, setDifficulty] = useState<'all' | DifficultyLevel>('all');
  const [questionCount, setQuestionCount] = useState(String(preferences.defaultQuestionCount));
  const [durationMinutes, setDurationMinutes] = useState(
    String(preferences.defaultDurationMinutes)
  );
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteTest, setConfirmDeleteTest] = useState<TestSession | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Runner state
  const activeTest = useMemo(
    () => tests.find((t) => t.id === activeTestId) ?? null,
    [tests, activeTestId]
  );
  const runnerQuestions = useMemo(() => {
    if (!activeTest) return [];
    return activeTest.questionIds
      .map((id) => questions.find((q) => q.id === id))
      .filter((q): q is Question => Boolean(q));
  }, [activeTest, questions]);

  const [runnerIdx, setRunnerIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [completedResult, setCompletedResult] = useState<{
    attempt: TestAttempt;
    answers: Record<string, number | null>;
    questions: Question[];
  } | null>(null);

  // Subject-wise Paper Filtering
  const papersForSelectedSubject = useMemo(() => {
    if (!paperStepSubjectId) return [];
    return papers.filter((p) => p.subjectId === paperStepSubjectId);
  }, [papers, paperStepSubjectId]);

  const selectedPaper = useMemo(
    () => papersForSelectedSubject.find((p) => p.id === selectedPaperId) ?? null,
    [papersForSelectedSubject, selectedPaperId]
  );

  const selectedPaperQuestions = useMemo(() => {
    if (!selectedPaper) return [];
    return questions
      .filter((q) => q.paperId === selectedPaper.id)
      .sort((a, b) => a.questionNumber - b.questionNumber);
  }, [selectedPaper, questions]);

  useEffect(() => {
    if (selectedPaper) {
      setPaperDuration(String(Math.max(10, selectedPaperQuestions.length || selectedPaper.totalQuestions)));
    }
  }, [selectedPaper?.id, selectedPaperQuestions.length]);

  useEffect(() => {
    if (!activeTest) return;
    setRunnerIdx(0);
    setAnswers({});
    setFlagged({});
    setSecondsElapsed(0);
    setCompletedResult(null);
  }, [activeTest?.id]);

  useEffect(() => {
    if (!activeTest || completedResult) return;
    const totalLimitSeconds = activeTest.durationMinutes * 60;
    const interval = window.setInterval(() => {
      setSecondsElapsed((prev) => {
        const next = prev + 1;
        if (
          (activeTest.mode === 'timed_test' || activeTest.mode === 'paper_test') &&
          next >= totalLimitSeconds
        ) {
          window.clearInterval(interval);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTest, completedResult]);

  const matchingPool = useMemo(() => {
    return questions.filter((q) => {
      if (subjectId && q.subjectId !== subjectId) return false;
      if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
      if (mode === 'pyq_practice' && q.sourceType !== 'pyq') return false;
      if (mode === 'wrong_review' && (q.wrongCount <= 0 || q.resolved)) return false;
      return true;
    });
  }, [questions, subjectId, difficulty, mode]);

  const handleStartSelectedPaperTest = async () => {
    setPaperStepError('');
    if (!paperStepSubjectId) {
      setPaperStepError('Step 1: Please select a subject.');
      return;
    }
    if (!selectedPaper) {
      setPaperStepError('Step 3: Please select a PDF paper from this subject.');
      return;
    }
    if (selectedPaperQuestions.length === 0) {
      setPaperStepError('This paper has 0 saved questions.');
      return;
    }
    const parsedDur = Number(paperDuration);
    if (
      !Number.isFinite(parsedDur) ||
      parsedDur < BLUEPRINT_LIMITS.DURATION_MIN ||
      parsedDur > BLUEPRINT_LIMITS.DURATION_MAX
    ) {
      setPaperStepError(
        `Duration must be between ${BLUEPRINT_LIMITS.DURATION_MIN} and ${BLUEPRINT_LIMITS.DURATION_MAX} minutes.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await startPaperTest(selectedPaper.id, Math.round(parsedDur));
    } catch (err) {
      setPaperStepError(err instanceof Error ? err.message : 'Unable to start test.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAndStart = async (e: React.FormEvent, startImmediately: boolean) => {
    e.preventDefault();
    setFormError('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Please enter a test title.');
      return;
    }
    if (trimmedTitle.length > BLUEPRINT_LIMITS.TEST_TITLE_MAX) {
      setFormError(`Title must be under ${BLUEPRINT_LIMITS.TEST_TITLE_MAX} characters.`);
      return;
    }
    if (matchingPool.length === 0) {
      setFormError('No questions match your selected filters. Add questions or adjust filters.');
      return;
    }

    const desiredCount = Math.min(
      matchingPool.length,
      Math.max(1, Number(questionCount) || 1),
      BLUEPRINT_LIMITS.TEST_QUESTIONS_MAX
    );
    const parsedDuration = Number(durationMinutes);
    if (
      !Number.isFinite(parsedDuration) ||
      parsedDuration < BLUEPRINT_LIMITS.DURATION_MIN ||
      parsedDuration > BLUEPRINT_LIMITS.DURATION_MAX
    ) {
      setFormError(
        `Duration must be between ${BLUEPRINT_LIMITS.DURATION_MIN} and ${BLUEPRINT_LIMITS.DURATION_MAX} minutes.`
      );
      return;
    }

    const chosenIds = matchingPool.slice(0, desiredCount).map((q) => q.id);
    const matchedSubject = subjects.find((s) => s.id === subjectId);

    setSubmitting(true);
    try {
      const created = await createTest({
        paperId: '',
        paperName: '',
        title: trimmedTitle,
        subjectId: matchedSubject?.id ?? '',
        subjectName: matchedSubject?.name ?? 'Mixed Subjects',
        questionIds: chosenIds,
        durationMinutes: Math.round(parsedDuration),
        mode,
      });
      setTitle('');
      if (startImmediately) {
        await startTestSession(created.id);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create test.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishTest = async () => {
    if (!activeTest) return;
    setSubmitting(true);
    try {
      const attempt = await submitTestAttempt({
        testId: activeTest.id,
        answers,
        durationSeconds: secondsElapsed,
      });
      setCompletedResult({
        attempt,
        answers: { ...answers },
        questions: [...runnerQuestions],
      });
      setConfirmSubmitOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteTest = async () => {
    if (!confirmDeleteTest) return;
    setSubmitting(true);
    try {
      await deleteTest(confirmDeleteTest.id);
      setConfirmDeleteTest(null);
    } finally {
      setSubmitting(false);
    }
  };

  // Result Page
  if (completedResult) {
    const { attempt, answers: finalAnswers, questions: reviewedQuestions } = completedResult;
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F2744] dark:text-white">
                Test Result
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
                <span>
                  Subject: <strong className="text-slate-900 dark:text-slate-100">{attempt.subjectName}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Paper: <strong className="text-slate-900 dark:text-slate-100">{attempt.paperName || attempt.testTitle}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Time Taken: {formatDurationSeconds(attempt.durationSeconds)}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {attempt.wrongCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigateTo('wrong-questions')}
                  className="px-4 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-sm font-medium hover:bg-amber-100 dark:hover:bg-amber-950/60"
                >
                  Review Wrong Questions ({attempt.wrongCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateTo('history')}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Test History
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedResult(null);
                  setActiveTestId(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold"
              >
                Back to Create Test
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Questions</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {attempt.totalQuestions}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Score / Marks</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#0F2744] dark:text-blue-400 tabular-nums">
                {attempt.score}/{attempt.totalMarks}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Accuracy</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#0F2744] dark:text-blue-400 tabular-nums">
                {attempt.accuracyPercent}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Correct</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {attempt.correctCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Incorrect</div>
              <div className="mt-1 font-mono text-xl font-bold text-red-700 dark:text-red-400 tabular-nums">
                {attempt.wrongCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Unattempted</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                {attempt.skippedCount}
              </div>
            </div>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Question-wise Answer Review
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reviewedQuestions.map((q, idx) => {
              const chosen = finalAnswers[q.id];
              const isSkipped = chosen === undefined || chosen === null;
              const validCorrectIndex =
                q.correctIndex >= 0 && q.correctIndex <= 3
                  ? (q.correctIndex as 0 | 1 | 2 | 3)
                  : null;
              const hasAnswer = validCorrectIndex !== null;
              const isCorrect = hasAnswer && chosen === validCorrectIndex;
              const chosenLetter =
                chosen !== undefined && chosen !== null && chosen >= 0 && chosen <= 3
                  ? OPTION_LETTERS[chosen as 0 | 1 | 2 | 3]
                  : '';
              const displayNum = q.questionNumber > 0 ? q.questionNumber : idx + 1;

              return (
                <div key={q.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Question {displayNum} · {q.subjectName}
                    </span>
                    {!hasAnswer ? (
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        Answer Key Not Available in Source
                      </span>
                    ) : isSkipped ? (
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Unattempted
                      </span>
                    ) : isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Correct (Selected {chosenLetter})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
                        <XCircle className="w-3.5 h-3.5" />
                        Incorrect (Selected {chosenLetter})
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {q.prompt}
                  </p>
                  {validCorrectIndex !== null && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Correct Answer: {OPTION_LETTERS[validCorrectIndex]}. {q.options[validCorrectIndex]}
                    </p>
                  )}
                  {q.explanation && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Explanation: {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // Active Test Runner View
  if (activeTest && runnerQuestions.length > 0) {
    const currentQ = runnerQuestions[runnerIdx] ?? runnerQuestions[0];
    const remainingSeconds = Math.max(0, activeTest.durationMinutes * 60 - secondsElapsed);
    const answeredCount = runnerQuestions.filter(
      (q) => answers[q.id] !== undefined && answers[q.id] !== null
    ).length;
    const isCountdown = activeTest.mode === 'timed_test' || activeTest.mode === 'paper_test';

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {activeTest.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeTest.subjectName} ·{' '}
              <span className="font-mono tabular-nums">
                {answeredCount}/{runnerQuestions.length} attempted
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            {(isCountdown || preferences.showTimerDuringPractice) && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                <Clock className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
                {isCountdown
                  ? formatTimerClock(remainingSeconds)
                  : formatTimerClock(secondsElapsed)}
              </div>
            )}
            <button
              type="button"
              onClick={() => setActiveTestId(null)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Exit
            </button>
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold"
            >
              Submit Test
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
                Question {currentQ.questionNumber > 0 ? currentQ.questionNumber : runnerIdx + 1} of{' '}
                {runnerQuestions.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setFlagged((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  flagged[currentQ.id]
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[currentQ.id] ? 'Marked for Review' : 'Mark for Review'}
              </button>
            </div>

            <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
              {currentQ.prompt}
            </p>

            <div className="space-y-3" role="radiogroup" aria-label="Test answer options">
              {currentQ.options.map((opt, idx) => {
                const isSelected = answers[currentQ.id] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }))
                    }
                    role="radio"
                    aria-checked={isSelected}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                      isSelected
                        ? 'border-[#0F2744] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-400 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#0F2744] dark:bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-sm sm:text-base pt-0.5">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setAnswers((prev) => ({ ...prev, [currentQ.id]: null }))
                }
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Clear Response
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={runnerIdx === 0}
                  onClick={() => setRunnerIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={runnerIdx >= runnerQuestions.length - 1}
                  onClick={() =>
                    setRunnerIdx((i) => Math.min(runnerQuestions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Question Palette */}
          <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Question Navigation
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {answeredCount}/{runnerQuestions.length}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2 max-h-80 overflow-y-auto pr-1">
              {runnerQuestions.map((q, idx) => {
                const isCurrent = idx === runnerIdx;
                const isAnswered = answers[q.id] !== undefined && answers[q.id] !== null;
                const isFlag = Boolean(flagged[q.id]);

                let cls =
                  'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-transparent';
                if (isFlag) {
                  cls =
                    'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-400';
                } else if (isAnswered) {
                  cls = 'bg-[#0F2744] dark:bg-blue-600 text-white border-transparent';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setRunnerIdx(idx)}
                    className={`h-9 rounded-lg font-mono text-xs font-semibold border transition-colors ${cls} ${
                      isCurrent ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900' : ''
                    }`}
                  >
                    {q.questionNumber > 0 ? q.questionNumber : idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <div>Navy / Blue: Attempted</div>
              <div>Amber: Marked for Review</div>
              <div>Gray: Unattempted</div>
            </div>
          </aside>
        </div>

        <ConfirmDialog
          open={confirmSubmitOpen}
          title="Submit test now?"
          description={`You have attempted ${answeredCount} of ${runnerQuestions.length} questions (${runnerQuestions.length - answeredCount} unattempted). Submit and calculate your result?`}
          confirmLabel="Submit Test"
          destructive={false}
          loading={submitting}
          onCancel={() => setConfirmSubmitOpen(false)}
          onConfirm={() => void handleFinishTest()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Create Test
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Start a complete test from an uploaded PDF paper, or build a custom pool test.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setBuilderMode('paper')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              builderMode === 'paper'
                ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            From PDF Paper ({papers.length})
          </button>
          <button
            type="button"
            onClick={() => setBuilderMode('custom')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              builderMode === 'custom'
                ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Custom Question Pool
          </button>
        </div>
      </div>

      {builderMode === 'paper' ? (
        /* Subject-Wise PDF Paper Selection (Steps 1-5) */
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-5">
          {papers.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No uploaded PDF papers available yet"
              description="Upload a PDF question paper first to extract all questions and start a paper-specific test."
              actionLabel="Upload PDF Paper"
              onAction={() => navigateTo('upload-pdf')}
            />
          ) : (
            <>
              {paperStepError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
                >
                  {paperStepError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="step1-subject"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Step 1: Select Subject *
                  </label>
                  <select
                    id="step1-subject"
                    value={paperStepSubjectId}
                    onChange={(e) => {
                      setPaperStepSubjectId(e.target.value);
                      setSelectedPaperId('');
                      setPaperStepError('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">-- Choose subject --</option>
                    {subjects.map((s) => {
                      const count = papers.filter((p) => p.subjectId === s.id).length;
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name} ({count} paper{count === 1 ? '' : 's'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="step2-paper"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Step 2: Select PDF Paper *
                  </label>
                  <select
                    id="step2-paper"
                    disabled={!paperStepSubjectId || papersForSelectedSubject.length === 0}
                    value={selectedPaperId}
                    onChange={(e) => {
                      setSelectedPaperId(e.target.value);
                      setPaperStepError('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
                  >
                    <option value="">
                      {!paperStepSubjectId
                        ? '-- Select a subject first --'
                        : papersForSelectedSubject.length === 0
                        ? '-- No PDF papers in this subject --'
                        : '-- Choose a PDF paper --'}
                    </option>
                    {papersForSelectedSubject.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.paperName} ({p.totalQuestions} Qs)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Paper Details Card */}
              {selectedPaper && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Step 3: Paper Details
                    </h3>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Exact paper lock: loads all {selectedPaperQuestions.length} questions from this PDF
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Paper Name</div>
                      <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {selectedPaper.paperName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Subject</div>
                      <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {selectedPaper.subjectName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Total Questions</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {selectedPaperQuestions.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Answer Key</div>
                      <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {selectedPaper.hasAnswerKey ? 'Available (A–D)' : 'Needs Review'}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="w-full sm:w-52">
                      <label
                        htmlFor="paper-duration"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Test Duration (minutes)
                      </label>
                      <input
                        id="paper-duration"
                        type="number"
                        min={BLUEPRINT_LIMITS.DURATION_MIN}
                        max={BLUEPRINT_LIMITS.DURATION_MAX}
                        value={paperDuration}
                        onChange={(e) => setPaperDuration(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submitting || selectedPaperQuestions.length === 0}
                      onClick={() => void handleStartSelectedPaperTest()}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                    >
                      <Play className="w-4 h-4" />
                      {submitting
                        ? 'Starting Test...'
                        : `Start Test (${selectedPaperQuestions.length} Questions)`}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        /* Custom Question Pool Builder */
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6">
          <form onSubmit={(e) => void handleCreateAndStart(e, true)} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="test-title"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Test Title *
                </label>
                <input
                  id="test-title"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.TEST_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Custom Mixed Practice Set"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="test-mode"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Test Mode
                </label>
                <select
                  id="test-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as TestMode)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="timed_test">Timed Mock Test</option>
                  <option value="pyq_practice">PYQ Practice Set</option>
                  <option value="wrong_review">Wrong Questions Review</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="test-subject"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Subject Scope
                </label>
                <select
                  id="test-subject"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="test-difficulty"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Difficulty
                </label>
                <select
                  id="test-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'all' | DifficultyLevel)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="all">All Difficulties</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="test-q-count"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Questions (max {matchingPool.length})
                </label>
                <input
                  id="test-q-count"
                  type="number"
                  min={1}
                  max={Math.max(1, matchingPool.length)}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="test-duration"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Duration (minutes)
                </label>
                <input
                  id="test-duration"
                  type="number"
                  min={BLUEPRINT_LIMITS.DURATION_MIN}
                  max={BLUEPRINT_LIMITS.DURATION_MAX}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Available matching questions:{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {matchingPool.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={submitting || matchingPool.length === 0}
                  onClick={(e) => void handleCreateAndStart(e, false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  Save for Later
                </button>
                <button
                  type="submit"
                  disabled={submitting || matchingPool.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  {submitting ? 'Creating...' : 'Create & Start Test'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Saved Tests List */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Saved Tests ({tests.length})
        </h3>

        {tests.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No tests configured yet"
            description="Select an uploaded PDF paper above or build a custom pool test to begin."
            actionLabel="Upload PDF Paper"
            onAction={() => navigateTo('upload-pdf')}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tests.map((test) => (
              <div
                key={test.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {test.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{test.subjectName}</span>
                    {test.paperName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{test.paperName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{test.questionIds.length} Qs</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{test.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{test.status.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateShort(test.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startTestSession(test.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {test.status === 'completed' ? 'Retake' : 'Start Test'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTest(test)}
                    aria-label={`Delete ${test.title}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmDeleteTest)}
        title="Delete test?"
        description={`Delete "${confirmDeleteTest?.title ?? ''}" from your saved tests? Past attempt records in Test History will remain preserved.`}
        confirmLabel="Delete Test"
        loading={submitting}
        onCancel={() => setConfirmDeleteTest(null)}
        onConfirm={() => void handleConfirmDeleteTest()}
      />
    </div>
  );
};
