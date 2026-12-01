import React, { useMemo } from 'react';
import { BarChart3, Info } from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { formatDurationSeconds } from '../lib/format';
import { EmptyState } from '../components/ui/EmptyState';

export const AnalyticsPage: React.FC = () => {
  const { subjects, questions, attempts, navigateTo } = useExamify();

  const chronologicalAttempts = useMemo(
    () => [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt)),
    [attempts]
  );

  const summary = useMemo(() => {
    const totalAttempts = attempts.length;
    const totalQuestions = attempts.reduce((s, a) => s + a.totalQuestions, 0);
    const totalCorrect = attempts.reduce((s, a) => s + a.correctCount, 0);
    const overallAccuracy =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const bestAccuracy =
      totalAttempts > 0
        ? Math.max(...attempts.map((a) => a.accuracyPercent))
        : 0;
    const totalSeconds = attempts.reduce((s, a) => s + a.durationSeconds, 0);
    return {
      totalAttempts,
      totalQuestions,
      overallAccuracy,
      bestAccuracy,
      totalSeconds,
    };
  }, [attempts]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; attempts: number; totalQ: number; correctQ: number; bankCount: number }
    >();

    subjects.forEach((s) => {
      map.set(s.id, {
        name: s.name,
        attempts: 0,
        totalQ: 0,
        correctQ: 0,
        bankCount: questions.filter((q) => q.subjectId === s.id).length,
      });
    });

    attempts.forEach((a) => {
      const key = a.subjectId || `name_${a.subjectName}`;
      const existing = map.get(key) ?? {
        name: a.subjectName || 'Mixed Subjects',
        attempts: 0,
        totalQ: 0,
        correctQ: 0,
        bankCount: 0,
      };
      existing.attempts += 1;
      existing.totalQ += a.totalQuestions;
      existing.correctQ += a.correctCount;
      map.set(key, existing);
    });

    return Array.from(map.values()).map((entry) => ({
      ...entry,
      accuracy: entry.totalQ > 0 ? Math.round((entry.correctQ / entry.totalQ) * 100) : 0,
    }));
  }, [subjects, questions, attempts]);

  const bankComposition = useMemo(() => {
    return {
      pyq: questions.filter((q) => q.sourceType === 'pyq').length,
      mock: questions.filter((q) => q.sourceType === 'mock').length,
      custom: questions.filter((q) => q.sourceType === 'custom').length,
      easy: questions.filter((q) => q.difficulty === 'easy').length,
      medium: questions.filter((q) => q.difficulty === 'medium').length,
      hard: questions.filter((q) => q.difficulty === 'hard').length,
    };
  }, [questions]);

  // SVG Trend chart points
  const chartPoints = useMemo(() => {
    if (chronologicalAttempts.length === 0) return [];
    const width = 640;
    const height = 200;
    const padX = 32;
    const padY = 20;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    return chronologicalAttempts.map((a, idx) => {
      const x =
        chronologicalAttempts.length === 1
          ? padX + innerW / 2
          : padX + (idx / (chronologicalAttempts.length - 1)) * innerW;
      const y = padY + innerH - (a.accuracyPercent / 100) * innerH;
      return { x, y, accuracy: a.accuracyPercent, label: a.testTitle };
    });
  }, [chronologicalAttempts]);

  const polylinePoints = chartPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Performance Analytics
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Track accuracy trends, subject mastery, and question bank balance using your real attempt history.
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Weighted Accuracy
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#0F2744] dark:text-blue-400 tabular-nums">
            {summary.overallAccuracy}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Best Test Score
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {summary.bestAccuracy}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Questions Attempted
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.totalQuestions}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Test Time
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatDurationSeconds(summary.totalSeconds)}
          </div>
        </div>
      </div>

      {attempts.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No performance analytics yet"
          description="Complete at least one mock test or PYQ session to unlock accuracy trends and subject-wise analytics."
          actionLabel="Create a Test"
          onAction={() => navigateTo('create-test')}
          secondaryLabel="Practice Questions"
          onSecondaryAction={() => navigateTo('practice')}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Accuracy Trend Chart */}
          <section className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Accuracy Trend
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {chronologicalAttempts.length} attempt{chronologicalAttempts.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 200"
                className="w-full min-w-[420px] h-52 text-[#0F2744] dark:text-blue-400"
                role="img"
                aria-label="Accuracy percentage across test attempts"
              >
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = 20 + (160 - (val / 100) * 160);
                  return (
                    <g key={val}>
                      <line
                        x1={32}
                        y1={y}
                        x2={608}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity={0.12}
                        strokeDasharray="4 4"
                      />
                      <text
                        x={4}
                        y={y + 4}
                        fill="currentColor"
                        fillOpacity={0.55}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}
                {chartPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}
                {chartPoints.map((pt, idx) => (
                  <g key={idx}>
                    <circle cx={pt.x} cy={pt.y} r="5" fill="currentColor" />
                    <text
                      x={pt.x}
                      y={Math.max(14, pt.y - 10)}
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.accuracy}%
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </section>

          {/* Question Bank Composition */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-5">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Question Bank Mix
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">PYQ Questions</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.pyq}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Mock Questions</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.mock}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Custom Questions</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.custom}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Easy</span>
                <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.easy}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Medium</span>
                <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.medium}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Hard</span>
                <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                  {bankComposition.hard}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Subject-wise Breakdown */}
      {subjectBreakdown.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Subject-wise Breakdown
          </h3>
          <div className="space-y-4">
            {subjectBreakdown.map((item, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {item.name}
                  </span>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {item.attempts} test{item.attempts === 1 ? '' : 's'} · {item.totalQ} Qs practiced · {item.accuracy}% accuracy
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F2744] dark:bg-blue-500 transition-all duration-300"
                    style={{ width: `${item.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Phase 2 Analytics Roadmap */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#0F2744] dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-sm text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Phase 2 Analytics (Coming Soon):
          </span>{' '}
          Topic-level retention heatmaps and spaced-repetition readiness scores will unlock in the next phase as your question history grows.
        </div>
      </div>
    </div>
  );
};
