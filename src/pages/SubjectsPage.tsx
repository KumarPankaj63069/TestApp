import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { BLUEPRINT_LIMITS, type Subject } from '../types/examify';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const SUBJECT_COLORS = [
  { label: 'Navy', value: '#0F2744' },
  { label: 'Royal Blue', value: '#2563EB' },
  { label: 'Teal', value: '#0D9488' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#D97706' },
  { label: 'Crimson', value: '#DC2626' },
];

export const SubjectsPage: React.FC = () => {
  const {
    subjects,
    questions,
    addSubject,
    updateSubject,
    deleteSubject,
    navigateTo,
  } = useExamify();

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'questions'>('newest');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Subject | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0].value);
  const [targetQuestions, setTargetQuestions] = useState('100');
  const [formError, setFormError] = useState('');

  const openCreateModal = () => {
    setEditingSubject(null);
    setName('');
    setCode('');
    setDescription('');
    setColor(SUBJECT_COLORS[0].value);
    setTargetQuestions('100');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (subject: Subject) => {
    setEditingSubject(subject);
    setName(subject.name);
    setCode(subject.code);
    setDescription(subject.description);
    setColor(subject.color || SUBJECT_COLORS[0].value);
    setTargetQuestions(String(subject.targetQuestions));
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedTarget = Number(targetQuestions);

    if (!trimmedName) {
      setFormError('Please enter a subject name.');
      return;
    }
    if (trimmedName.length > BLUEPRINT_LIMITS.SUBJECT_NAME_MAX) {
      setFormError(`Subject name must be under ${BLUEPRINT_LIMITS.SUBJECT_NAME_MAX} characters.`);
      return;
    }
    if (
      !Number.isFinite(parsedTarget) ||
      parsedTarget < BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN ||
      parsedTarget > BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX
    ) {
      setFormError(
        `Target questions must be between ${BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN} and ${BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX}.`
      );
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      if (editingSubject) {
        await updateSubject(editingSubject.id, {
          name: trimmedName,
          code: code.trim(),
          description: description.trim(),
          color,
          targetQuestions: Math.round(parsedTarget),
        });
      } else {
        await addSubject({
          name: trimmedName,
          code: code.trim(),
          description: description.trim(),
          color,
          targetQuestions: Math.round(parsedTarget),
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save subject.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await deleteSubject(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'questions') {
        const countA = questions.filter((item) => item.subjectId === a.id).length;
        const countB = questions.filter((item) => item.subjectId === b.id).length;
        return countB - countA;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [subjects, questions, search, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            My Subjects
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Organize your syllabus subjects and track question goals across each topic.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Subject
        </button>
      </div>

      {/* Filter Bar */}
      {subjects.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subjects by name or code..."
              aria-label="Search subjects"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'questions')}
            aria-label="Sort subjects"
            className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="questions">Sort: Most Questions</option>
          </select>
        </div>
      )}

      {/* Subjects Grid / Empty State */}
      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects created yet"
          description="Start by adding the subjects in your exam syllabus (for example: Physics, Polity, Data Structures, or Organic Chemistry)."
          actionLabel="Add Your First Subject"
          onAction={openCreateModal}
        />
      ) : filteredSubjects.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching subjects"
          description={`No subjects matched "${search}". Try clearing your search filter.`}
          actionLabel="Clear Search"
          onAction={() => setSearch('')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSubjects.map((subject) => {
            const subQuestions = questions.filter((q) => q.subjectId === subject.id);
            const pyqCount = subQuestions.filter((q) => q.sourceType === 'pyq').length;
            const wrongCount = subQuestions.filter(
              (q) => q.wrongCount > 0 && !q.resolved
            ).length;
            const progressPct = Math.min(
              100,
              Math.round((subQuestions.length / Math.max(1, subject.targetQuestions)) * 100)
            );

            return (
              <article
                key={subject.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: subject.color || '#0F2744' }}
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {subject.name}
                        </h3>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {subject.code && <span>{subject.code}</span>}
                        {subject.code && <span aria-hidden="true">·</span>}
                        <span className="font-mono tabular-nums">
                          {subQuestions.length} questions
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{pyqCount} PYQs</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(subject)}
                        aria-label={`Edit ${subject.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(subject)}
                        aria-label={`Delete ${subject.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {subject.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                      {subject.description}
                    </p>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                      <span>Target Progress</span>
                      <span className="font-mono tabular-nums">
                        {subQuestions.length}/{subject.targetQuestions} ({progressPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: subject.color || '#0F2744',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {wrongCount > 0 ? `${wrongCount} wrong to review` : 'No unresolved errors'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        navigateTo('practice', {
                          subjectId: subject.id,
                          openCreateModal: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Add Qs
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('practice', { subjectId: subject.id })}
                      className="px-3 py-1.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      Practice
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Subject Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3
                id="subject-modal-title"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingSubject ? 'Edit Subject' : 'Add Subject'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close subject dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="subject-name"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Subject Name *
                  </label>
                  <input
                    id="subject-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.SUBJECT_NAME_MAX}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Indian Polity"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="subject-code"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Code
                  </label>
                  <input
                    id="subject-code"
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.SUBJECT_CODE_MAX}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g., POL-101"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="subject-target"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Target Question Goal *
                </label>
                <input
                  id="subject-target"
                  type="number"
                  required
                  min={BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN}
                  max={BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX}
                  value={targetQuestions}
                  onChange={(e) => setTargetQuestions(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Accent Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {SUBJECT_COLORS.map((swatch) => (
                    <button
                      key={swatch.value}
                      type="button"
                      onClick={() => setColor(swatch.value)}
                      aria-label={`Select ${swatch.label} color`}
                      aria-pressed={color === swatch.value}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                        color === swatch.value
                          ? 'border-[#0F2744] dark:border-blue-400 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: swatch.value }}
                      />
                      {swatch.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="subject-desc"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Syllabus Notes
                </label>
                <textarea
                  id="subject-desc"
                  rows={3}
                  maxLength={BLUEPRINT_LIMITS.SUBJECT_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key chapters, textbooks, or PYQ focus areas..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {submitting
                    ? 'Saving...'
                    : editingSubject
                    ? 'Save Changes'
                    : 'Create Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete subject?"
        description={`Are you sure you want to delete "${confirmDelete?.name ?? ''}"? Existing questions linked to this subject will remain in your question bank.`}
        confirmLabel="Delete Subject"
        loading={submitting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
