import React from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileUp,
  History,
  Target,
} from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { formatDateTime, formatDurationSeconds } from '../lib/format';
import { EmptyState } from '../components/ui/EmptyState';

export const DashboardPage: React.FC = () => {
  const {
    profile,
    subjects,
    questions,
    attempts,
    activities,
    isLoadingData,
    navigateTo,
  } = useExamify();

  const totalTestsAttempted = attempts.length;
  const totalQuestionsPracticed = attempts.reduce((sum, a) => sum + a.totalQuestions, 0);
  const averageAccuracy =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + a.accuracyPercent, 0) / attempts.length
        )
      : 0;
  const totalStudySeconds = attempts.reduce((sum, a) => sum + a.durationSeconds, 0);
  const unresolvedWrongCount = questions.filter((q) => q.wrongCount > 0 && !q.resolved).length;

  const recentAttempts = attempts.slice(0, 5);
  const recentActivities = activities.slice(0, 6);

  if (isLoadingData) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
        <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2744] dark:text-white tracking-tight text-balance">
            Welcome back, {profile.displayName || 'Student'}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {profile.targetExam
              ? `Preparing for ${profile.targetExam} · Daily study target ${profile.dailyGoalMinutes} minutes`
              : 'Organize your subjects, upload PYQ PDFs, build timed mock tests, and track your real exam progress.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('practice', { openCreateModal: true })}
            className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            Add Question
          </button>
          <button
            type="button"
            onClick={() => navigateTo('create-test')}
            className="px-4 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Create Test
          </button>
        </div>
      </section>

      {/* Primary KPI Row */}
      <section aria-label="Performance overview">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm font-medium">
              <span>Total Tests Attempted</span>
              <ClipboardCheck className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {totalTestsAttempted}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {totalTestsAttempted === 0
                ? 'No completed tests yet'
                : 'Completed timed & practice sessions'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm font-medium">
              <span>Questions Practiced</span>
              <CheckCircle2 className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {totalQuestionsPracticed}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {questions.length} saved in your question bank
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm font-medium">
              <span>Average Accuracy</span>
              <Target className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {attempts.length > 0 ? `${averageAccuracy}%` : '0%'}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {attempts.length > 0
                ? `Across ${attempts.length} recorded attempt${attempts.length === 1 ? '' : 's'}`
                : 'Complete a test to calculate accuracy'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm font-medium">
              <span>Total Study Time</span>
              <Clock className="w-4 h-4 text-[#0F2744] dark:text-blue-400" />
            </div>
            <div className="mt-3 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatDurationSeconds(totalStudySeconds)}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {totalStudySeconds === 0
                ? 'Tracked automatically during tests'
                : 'Logged across completed test sessions'}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Action Cards */}
      <section aria-label="Quick actions" className="space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => navigateTo('upload-pdf')}
            className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 hover:border-[#0F2744] dark:hover:border-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F2744] dark:text-blue-400 flex items-center justify-center">
              <FileUp className="w-5 h-5" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Upload PDF
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2744] dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Index PYQ papers and study PDFs by subject and exam year.
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('create-test')}
            className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 hover:border-[#0F2744] dark:hover:border-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F2744] dark:text-blue-400 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Create Test
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2744] dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Configure custom timed mock tests or PYQ practice sets.
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('wrong-questions')}
            className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 hover:border-[#0F2744] dark:hover:border-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Practice Wrong Questions
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F2744] dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {unresolvedWrongCount > 0
                ? `${unresolvedWrongCount} unresolved mistake${unresolvedWrongCount === 1 ? '' : 's'} queued for review.`
                : 'Review incorrect answers and turn weak spots into strengths.'}
            </p>
          </button>
        </div>
      </section>

      {/* Main Content Split: Recent Test History & Subject-wise Progress */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Recent Test History */}
        <section className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Recent Test History
            </h3>
            {attempts.length > 0 && (
              <button
                type="button"
                onClick={() => navigateTo('history')}
                className="text-sm font-medium text-[#0F2744] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                View all
              </button>
            )}
          </div>

          {recentAttempts.length === 0 ? (
            <EmptyState
              icon={History}
              title="No test attempts recorded yet"
              description="Create your first practice test from your question bank to see scores, accuracy, and timing history here."
              actionLabel="Create Your First Test"
              onAction={() => navigateTo('create-test')}
              secondaryLabel="Add Questions"
              onSecondaryAction={() => navigateTo('practice', { openCreateModal: true })}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Test</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3 text-right">Score</th>
                    <th className="py-2.5 px-3 text-right">Accuracy</th>
                    <th className="py-2.5 pl-3 text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {recentAttempts.map((attempt) => (
                    <tr
                      key={attempt.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        <div className="truncate max-w-[220px]">{attempt.testTitle}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(attempt.completedAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {attempt.subjectName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {attempt.correctCount}/{attempt.totalQuestions}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F2744] dark:text-blue-400">
                        {attempt.accuracyPercent}%
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDurationSeconds(attempt.durationSeconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Subject-wise Progress */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Subject-wise Progress
            </h3>
            {subjects.length > 0 && (
              <button
                type="button"
                onClick={() => navigateTo('subjects')}
                className="text-sm font-medium text-[#0F2744] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Manage
              </button>
            )}
          </div>

          {subjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No subjects added yet"
              description="Add your exam subjects and target question goals to track preparation progress."
              actionLabel="Add Subject"
              onAction={() => navigateTo('subjects')}
            />
          ) : (
            <div className="space-y-4">
              {subjects.slice(0, 5).map((subject) => {
                const subQuestions = questions.filter((q) => q.subjectId === subject.id);
                const pct = Math.min(
                  100,
                  Math.round((subQuestions.length / Math.max(1, subject.targetQuestions)) * 100)
                );
                return (
                  <div key={subject.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {subject.name}
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                        {subQuestions.length}/{subject.targetQuestions} Qs · {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: subject.color || '#0F2744',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Recent Activity
        </h3>

        {recentActivities.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="Your activity timeline is empty"
            description="As you add subjects, upload PDFs, add questions, and finish practice tests, your recent study actions will appear here."
            actionLabel="Explore Practice Questions"
            onAction={() => navigateTo('practice')}
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentActivities.map((act) => (
              <li
                key={act.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {act.title}
                  </p>
                  {act.detail && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {act.detail}
                    </p>
                  )}
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {formatDateTime(act.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
