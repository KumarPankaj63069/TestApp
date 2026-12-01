import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Play, RotateCcw, Search, XCircle } from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { EmptyState } from '../components/ui/EmptyState';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const WrongQuestionsPage: React.FC = () => {
  const {
    subjects,
    questions,
    markWrongQuestionResolved,
    createTest,
    startTestSession,
    navigateTo,
  } = useExamify();

  const [statusFilter, setStatusFilter] = useState<'unresolved' | 'resolved' | 'all'>(
    'unresolved'
  );
  const [subjectFilter, setSubjectFilter] = useState('');
  const [search, setSearch] = useState('');
  const [inlineChoices, setInlineChoices] = useState<Record<string, number | null>>({});
  const [inlineChecked, setInlineChecked] = useState<Record<string, boolean>>({});
  const [creatingReview, setCreatingReview] = useState(false);

  const wrongQuestionsAll = useMemo(
    () => questions.filter((q) => q.wrongCount > 0),
    [questions]
  );

  const unresolvedQuestions = useMemo(
    () => wrongQuestionsAll.filter((q) => !q.resolved),
    [wrongQuestionsAll]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wrongQuestionsAll.filter((item) => {
      if (statusFilter === 'unresolved' && item.resolved) return false;
      if (statusFilter === 'resolved' && !item.resolved) return false;
      if (subjectFilter && item.subjectId !== subjectFilter) return false;
      if (
        q &&
        !item.prompt.toLowerCase().includes(q) &&
        !item.subjectName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [wrongQuestionsAll, statusFilter, subjectFilter, search]);

  const handleStartReviewTest = async () => {
    const pool = unresolvedQuestions.filter(
      (q) => q.correctIndex >= 0 && (!subjectFilter || q.subjectId === subjectFilter)
    );
    if (pool.length === 0) return;
    setCreatingReview(true);
    try {
      const test = await createTest({
        title: `Wrong Questions Review (${pool.length} Qs)`,
        subjectId: subjectFilter,
        subjectName:
          subjects.find((s) => s.id === subjectFilter)?.name ?? 'Mixed Subjects',
        paperId: '',
        paperName: '',
        questionIds: pool.slice(0, 100).map((q) => q.id),
        durationMinutes: Math.max(5, pool.length * 2),
        mode: 'wrong_review',
      });
      await startTestSession(test.id);
    } finally {
      setCreatingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Wrong Questions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Revisit mistakes from practice sessions and mock tests until each concept is mastered.
          </p>
        </div>

        {unresolvedQuestions.length > 0 && (
          <button
            type="button"
            disabled={creatingReview}
            onClick={() => void handleStartReviewTest()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            {creatingReview
              ? 'Preparing Review...'
              : `Practice ${unresolvedQuestions.length} Wrong Question${
                  unresolvedQuestions.length === 1 ? '' : 's'
                }`}
          </button>
        )}
      </div>

      {/* Filters */}
      {wrongQuestionsAll.length > 0 && (
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
            {[
              { id: 'unresolved' as const, label: `Needs Review (${unresolvedQuestions.length})` },
              {
                id: 'resolved' as const,
                label: `Resolved (${wrongQuestionsAll.length - unresolvedQuestions.length})`,
              },
              { id: 'all' as const, label: `All (${wrongQuestionsAll.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search wrong questions..."
              aria-label="Search wrong questions"
              className="w-full pl-10 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter wrong questions by subject"
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* List / Empty State */}
      {wrongQuestionsAll.length === 0 ? (
        <EmptyState
          icon={AlertCircle}
          title="No wrong questions logged yet"
          description="Whenever you answer a question incorrectly in Practice Questions or a Timed Test, it automatically appears here for focused revision."
          actionLabel="Go to Practice Questions"
          onAction={() => navigateTo('practice')}
          secondaryLabel="Create a Test"
          onSecondaryAction={() => navigateTo('create-test')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No questions in this view"
          description="You have cleared every wrong question matching these filters."
          actionLabel="View All Mistakes"
          onAction={() => {
            setStatusFilter('all');
            setSubjectFilter('');
            setSearch('');
          }}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((q) => {
            const chosen = inlineChoices[q.id] ?? null;
            const checked = Boolean(inlineChecked[q.id]);
            const isCorrect = chosen === q.correctIndex;

            return (
              <article
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {q.subjectName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-amber-700 dark:text-amber-400">
                      Missed {q.wrongCount} time{q.wrongCount === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.resolved ? 'Resolved' : 'Needs Review'}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void markWrongQuestionResolved(q.id, !q.resolved)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      q.resolved
                        ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {q.resolved ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reopen Review
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Resolved
                      </>
                    )}
                  </button>
                </div>

                <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100">
                  {q.prompt}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, idx) => {
                    const selected = chosen === idx;
                    const right = idx === q.correctIndex;
                    let cls =
                      'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400';
                    if (checked) {
                      if (right) {
                        cls =
                          'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100';
                      } else if (selected) {
                        cls =
                          'border-red-600 bg-red-50/70 dark:bg-red-950/40 text-red-900 dark:text-red-100';
                      }
                    } else if (selected) {
                      cls =
                        'border-[#0F2744] dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-slate-900 dark:text-white';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={checked}
                        onClick={() =>
                          setInlineChoices((prev) => ({ ...prev, [q.id]: idx }))
                        }
                        className={`text-left px-3.5 py-2.5 rounded-lg border text-sm flex items-start gap-2.5 transition-colors ${cls}`}
                      >
                        <span className="font-mono text-xs font-semibold pt-0.5">
                          {OPTION_LETTERS[idx]}.
                        </span>
                        <span className="flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {checked ? (
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          Correct! {q.explanation ? q.explanation : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400">
                          <XCircle className="w-4 h-4" />
                          {q.correctIndex >= 0
                            ? `Correct answer is ${OPTION_LETTERS[q.correctIndex as 0 | 1 | 2 | 3]}. `
                            : 'Answer key pending review. '}
                          {q.explanation ? q.explanation : ''}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Select an option to re-attempt this question
                    </span>
                  )}

                  {checked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setInlineChoices((p) => ({ ...p, [q.id]: null }));
                        setInlineChecked((p) => ({ ...p, [q.id]: false }));
                      }}
                      className="text-xs font-medium text-[#0F2744] dark:text-blue-400 hover:underline"
                    >
                      Reset Attempt
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={chosen === null}
                      onClick={() =>
                        setInlineChecked((prev) => ({ ...prev, [q.id]: true }))
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-40"
                    >
                      Check Answer
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
