import React, { useEffect, useState } from 'react';
import { Download, Moon, Save, Sun, Trash2 } from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { BLUEPRINT_LIMITS } from '../types/examify';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export const SettingsPage: React.FC = () => {
  const {
    theme,
    setThemeMode,
    preferences,
    updatePreferences,
    exportWorkspaceJson,
    clearAllWorkspaceData,
  } = useExamify();

  const [defaultQuestionCount, setDefaultQuestionCount] = useState(
    String(preferences.defaultQuestionCount)
  );
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState(
    String(preferences.defaultDurationMinutes)
  );
  const [showTimerDuringPractice, setShowTimerDuringPractice] = useState(
    preferences.showTimerDuringPractice
  );
  const [autoAddWrongQuestions, setAutoAddWrongQuestions] = useState(
    preferences.autoAddWrongQuestions
  );
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    setDefaultQuestionCount(String(preferences.defaultQuestionCount));
    setDefaultDurationMinutes(String(preferences.defaultDurationMinutes));
    setShowTimerDuringPractice(preferences.showTimerDuringPractice);
    setAutoAddWrongQuestions(preferences.autoAddWrongQuestions);
  }, [preferences]);

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const qCount = Number(defaultQuestionCount);
    const dur = Number(defaultDurationMinutes);

    if (
      !Number.isFinite(qCount) ||
      qCount < BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MIN ||
      qCount > BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MAX
    ) {
      setFormError(
        `Default question count must be between ${BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MIN} and ${BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MAX}.`
      );
      return;
    }
    if (
      !Number.isFinite(dur) ||
      dur < BLUEPRINT_LIMITS.DEFAULT_DURATION_MIN ||
      dur > BLUEPRINT_LIMITS.DEFAULT_DURATION_MAX
    ) {
      setFormError(
        `Default duration must be between ${BLUEPRINT_LIMITS.DEFAULT_DURATION_MIN} and ${BLUEPRINT_LIMITS.DEFAULT_DURATION_MAX} minutes.`
      );
      return;
    }

    setSaving(true);
    try {
      await updatePreferences({
        defaultQuestionCount: Math.round(qCount),
        defaultDurationMinutes: Math.round(dur),
        showTimerDuringPractice,
        autoAddWrongQuestions,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearData = async () => {
    setClearing(true);
    try {
      await clearAllWorkspaceData();
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Customize theme appearance, default test behavior, and workspace backups.
        </p>
      </div>

      {/* Theme Appearance */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Appearance
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void setThemeMode('light')}
            aria-pressed={theme === 'light'}
            className={`p-4 rounded-xl border text-left flex items-center gap-3 transition-colors ${
              theme === 'light'
                ? 'border-[#0F2744] bg-blue-50/60 text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Sun className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <div className="text-sm font-semibold">Light Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Crisp white cards with navy accents
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void setThemeMode('dark')}
            aria-pressed={theme === 'dark'}
            className={`p-4 rounded-xl border text-left flex items-center gap-3 transition-colors ${
              theme === 'dark'
                ? 'border-blue-500 bg-blue-950/40 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Moon className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">Dark Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Deep slate navy surfaces for low-light study
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Practice & Test Defaults */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6">
        <form onSubmit={(e) => void handleSaveDefaults(e)} className="space-y-5">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Test &amp; Practice Defaults
          </h3>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="pref-q-count"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Default Question Count (5–100)
              </label>
              <input
                id="pref-q-count"
                type="number"
                required
                min={BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MIN}
                max={BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MAX}
                value={defaultQuestionCount}
                onChange={(e) => setDefaultQuestionCount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="pref-duration"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Default Duration (minutes, 5–240)
              </label>
              <input
                id="pref-duration"
                type="number"
                required
                min={BLUEPRINT_LIMITS.DEFAULT_DURATION_MIN}
                max={BLUEPRINT_LIMITS.DEFAULT_DURATION_MAX}
                value={defaultDurationMinutes}
                onChange={(e) => setDefaultDurationMinutes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={showTimerDuringPractice}
                onChange={(e) => setShowTimerDuringPractice(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0F2744] focus:ring-blue-600"
              />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Show elapsed timer during untimed PYQ practice
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Keeps an active clock visible while working through PYQ practice sets.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAddWrongQuestions}
                onChange={(e) => setAutoAddWrongQuestions(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0F2744] focus:ring-blue-600"
              />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Automatically add missed questions to Wrong Questions
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Tracks every incorrect answer from practice mode and tests for targeted review.
                </div>
              </div>
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* Data Management */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Data Management
        </h3>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-2">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Export Workspace Backup
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Download your subjects, question bank, PDFs, tests, and history as a JSON file.
            </div>
          </div>
          <button
            type="button"
            onClick={exportWorkspaceJson}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-red-700 dark:text-red-400">
              Clear All Workspace Data
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Permanently delete all subjects, uploaded PDF records, questions, tests, and history.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            Clear Workspace
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all workspace data?"
        description="This will permanently delete all your subjects, indexed PDFs, questions, tests, and test history. This action cannot be undone."
        confirmLabel="Yes, Clear Everything"
        loading={clearing}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => void handleClearData()}
      />
    </div>
  );
};
