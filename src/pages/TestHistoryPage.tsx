import React, { useMemo, useState } from 'react';
import { History, Play, Search, Trash2 } from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { formatDateTime, formatDurationSeconds } from '../lib/format';
import type { TestAttempt } from '../types/examify';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export const TestHistoryPage: React.FC = () => {
  const {
    subjects,
    tests,
    attempts,
    startTestSession,
    deleteAttempt,
    navigateTo,
  } = useExamify();

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'accuracy_high' | 'accuracy_low'>('recent');
  const [confirmDelete, setConfirmDelete] = useState<TestAttempt | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = attempts.filter((a) => {
      if (subjectFilter && a.subjectId !== subjectFilter) return false;
      if (
        q &&
        !a.testTitle.toLowerCase().includes(q) &&
        !a.subjectName.toLowerCase().includes(q) &&
        !a.paperName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'accuracy_high') return b.accuracyPercent - a.accuracyPercent;
      if (sortBy === 'accuracy_low') return a.accuracyPercent - b.accuracyPercent;
      return b.completedAt.localeCompare(a.completedAt);
    });
  }, [attempts, search, subjectFilter, sortBy]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteAttempt(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Test History
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Review past test scores, accuracy percentages, and study durations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('create-test')}
          className="px-4 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          New Test
        </button>
      </div>

      {attempts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by test or subject..."
              aria-label="Search test history"
              className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter test history by subject"
            className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'recent' | 'accuracy_high' | 'accuracy_low')
            }
            aria-label="Sort test history"
            className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="accuracy_high">Sort: Highest Accuracy</option>
            <option value="accuracy_low">Sort: Lowest Accuracy</option>
          </select>
        </div>
      )}

      {attempts.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed tests yet"
          description="Once you finish a timed mock test or PYQ practice set, your full score breakdown and accuracy history will appear here."
          actionLabel="Create Your First Test"
          onAction={() => navigateTo('create-test')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching history records"
          description="No test attempts match your current search or subject filter."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch('');
            setSubjectFilter('');
          }}
        />
      ) : (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-3 px-4">Test / Paper</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Correct</th>
                  <th className="py-3 px-4 text-right">Wrong</th>
                  <th className="py-3 px-4 text-right">Skipped</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((attempt) => {
                  const testExists = tests.some((t) => t.id === attempt.testId);
                  return (
                    <tr
                      key={attempt.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {attempt.paperName || attempt.testTitle}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {attempt.paperName && attempt.testTitle !== attempt.paperName
                            ? `${attempt.testTitle} · `
                            : ''}
                          {formatDateTime(attempt.completedAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {attempt.subjectName}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {attempt.score}/{attempt.totalMarks}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                        {attempt.correctCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        {attempt.wrongCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {attempt.skippedCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F2744] dark:text-blue-400">
                        {attempt.accuracyPercent}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDurationSeconds(attempt.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {testExists && (
                            <button
                              type="button"
                              onClick={() => void startTestSession(attempt.testId)}
                              aria-label={`Retake ${attempt.testTitle}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Play className="w-3 h-3" />
                              Retake
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(attempt)}
                            aria-label={`Delete attempt ${attempt.testTitle}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete test attempt?"
        description={`Remove this attempt record for "${confirmDelete?.testTitle ?? ''}" from Test History?`}
        confirmLabel="Delete Record"
        loading={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
