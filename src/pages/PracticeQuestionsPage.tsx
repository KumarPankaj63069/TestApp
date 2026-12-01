import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import {
  BLUEPRINT_LIMITS,
  type DifficultyLevel,
  type Question,
  type QuestionSourceType,
} from '../types/examify';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const PracticeQuestionsPage: React.FC = () => {
  const {
    subjects,
    questions,
    navHint,
    clearNavHint,
    addSubject,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    recordPracticeAnswer,
    navigateTo,
  } = useExamify();

  const [tab, setTab] = useState<'practice' | 'bank'>('practice');
  const [filterSubject, setFilterSubject] = useState<string>('');
  const [filterSource, setFilterSource] = useState<string>('');
  const [filterDifficulty, setFilterDifficulty] = useState<string>('');
  const [search, setSearch] = useState<string>('');

  // Practice player state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [checkedState, setCheckedState] = useState<{
    checked: boolean;
    isCorrect: boolean;
  } | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Question | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Question form state
  const [qSubjectId, setQSubjectId] = useState('');
  const [quickSubjectName, setQuickSubjectName] = useState('');
  const [creatingQuickSubject, setCreatingQuickSubject] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState<-1 | 0 | 1 | 2 | 3>(0);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [sourceType, setSourceType] = useState<QuestionSourceType>('pyq');
  const [examYear, setExamYear] = useState('');
  const [explanation, setExplanation] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!navHint) return;
    if (navHint.subjectId) {
      setFilterSubject(navHint.subjectId);
      setQSubjectId(navHint.subjectId);
    }
    if (navHint.openCreateModal) {
      setEditingQuestion(null);
      setQSubjectId(navHint.subjectId || subjects[0]?.id || '');
      setCreatingQuickSubject(subjects.length === 0);
      setQuickSubjectName('');
      setPrompt('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setCorrectIndex(0);
      setDifficulty('medium');
      setSourceType(navHint.sourceType || 'pyq');
      setExamYear(navHint.examYear || '');
      setExplanation('');
      setFormError('');
      setModalOpen(true);
    }
    clearNavHint();
  }, [navHint, clearNavHint, subjects]);

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (filterSubject && item.subjectId !== filterSubject) return false;
      if (filterSource && item.sourceType !== filterSource) return false;
      if (filterDifficulty && item.difficulty !== filterDifficulty) return false;
      if (
        q &&
        !item.prompt.toLowerCase().includes(q) &&
        !item.subjectName.toLowerCase().includes(q) &&
        !item.examYear.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, filterSubject, filterSource, filterDifficulty, search]);

  useEffect(() => {
    if (currentIndex >= filteredQuestions.length) {
      setCurrentIndex(0);
      setSelectedOption(null);
      setCheckedState(null);
    }
  }, [filteredQuestions.length, currentIndex]);

  const currentQuestion = filteredQuestions[currentIndex] ?? null;

  const openAddModal = () => {
    setEditingQuestion(null);
    setQSubjectId(filterSubject || subjects[0]?.id || '');
    setCreatingQuickSubject(subjects.length === 0);
    setQuickSubjectName('');
    setPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIndex(0);
    setDifficulty('medium');
    setSourceType('pyq');
    setExamYear('');
    setExplanation('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: Question) => {
    setEditingQuestion(item);
    setQSubjectId(item.subjectId);
    setCreatingQuickSubject(false);
    setQuickSubjectName('');
    setPrompt(item.prompt);
    setOptA(item.options[0]);
    setOptB(item.options[1]);
    setOptC(item.options[2]);
    setOptD(item.options[3]);
    setCorrectIndex(item.correctIndex);
    setDifficulty(item.difficulty);
    setSourceType(item.sourceType);
    setExamYear(item.examYear);
    setExplanation(item.explanation);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedPrompt = prompt.trim();
    const opts = [optA.trim(), optB.trim(), optC.trim(), optD.trim()] as [
      string,
      string,
      string,
      string,
    ];

    if (trimmedPrompt.length < BLUEPRINT_LIMITS.QUESTION_PROMPT_MIN) {
      setFormError('Question prompt must be at least 3 characters long.');
      return;
    }
    if (opts.some((o) => o.length === 0)) {
      setFormError('All four answer options (A, B, C, D) are required.');
      return;
    }

    let targetSubjectId = qSubjectId;
    let targetSubjectName = subjects.find((s) => s.id === qSubjectId)?.name ?? '';

    setSubmitting(true);
    try {
      if (creatingQuickSubject || !targetSubjectId) {
        const subName = quickSubjectName.trim();
        if (!subName) {
          setFormError('Please select a subject or enter a new subject name.');
          setSubmitting(false);
          return;
        }
        const created = await addSubject({
          name: subName,
          code: '',
          description: '',
          color: '#0F2744',
          targetQuestions: 100,
        });
        targetSubjectId = created.id;
        targetSubjectName = created.name;
      }

      if (editingQuestion) {
        await updateQuestion(editingQuestion.id, {
          paperId: editingQuestion.paperId,
          questionNumber: editingQuestion.questionNumber,
          subjectId: targetSubjectId,
          subjectName: targetSubjectName,
          prompt: trimmedPrompt,
          options: opts,
          correctIndex,
          answerConfidence: correctIndex >= 0 ? 'manual' : 'uncertain',
          needsReview: correctIndex < 0,
          explanation: explanation.trim(),
          difficulty,
          sourceType,
          examYear: examYear.trim(),
        });
      } else {
        await addQuestion({
          paperId: '',
          questionNumber: 0,
          subjectId: targetSubjectId,
          subjectName: targetSubjectName,
          prompt: trimmedPrompt,
          options: opts,
          correctIndex,
          answerConfidence: correctIndex >= 0 ? 'manual' : 'uncertain',
          needsReview: correctIndex < 0,
          explanation: explanation.trim(),
          difficulty,
          sourceType,
          examYear: examYear.trim(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckAnswer = async () => {
    if (!currentQuestion || selectedOption === null || currentQuestion.correctIndex < 0) return;
    const isCorrect = selectedOption === currentQuestion.correctIndex;
    setCheckedState({ checked: true, isCorrect });
    await recordPracticeAnswer(currentQuestion.id, isCorrect);
  };

  const goToQuestion = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= filteredQuestions.length) return;
    setCurrentIndex(nextIdx);
    setSelectedOption(null);
    setCheckedState(null);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await deleteQuestion(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Practice Questions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Practice PYQs and custom questions interactively, or manage your question bank.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('practice')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'practice'
                  ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Practice Mode
            </button>
            <button
              type="button"
              onClick={() => setTab('bank')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'bank'
                  ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              Question Bank ({questions.length})
            </button>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Question
          </button>
        </div>
      </div>

      {/* Filters */}
      {questions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentIndex(0);
              }}
              placeholder="Search prompt or year..."
              aria-label="Search questions"
              className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={filterSubject}
            onChange={(e) => {
              setFilterSubject(e.target.value);
              setCurrentIndex(0);
            }}
            aria-label="Filter by subject"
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
            value={filterSource}
            onChange={(e) => {
              setFilterSource(e.target.value);
              setCurrentIndex(0);
            }}
            aria-label="Filter by source type"
            className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Sources (PYQ / Mock / Custom)</option>
            <option value="pyq">PYQ Only</option>
            <option value="mock">Mock Only</option>
            <option value="custom">Custom Only</option>
          </select>

          <select
            value={filterDifficulty}
            onChange={(e) => {
              setFilterDifficulty(e.target.value);
              setCurrentIndex(0);
            }}
            aria-label="Filter by difficulty"
            className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B2E] text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
      )}

      {/* Main View */}
      {questions.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Your question bank is empty"
          description="Add PYQ or custom multiple-choice questions to start practicing and building timed mock tests."
          actionLabel="Add Your First Question"
          onAction={openAddModal}
          secondaryLabel="Manage Subjects"
          onSecondaryAction={() => navigateTo('subjects')}
        />
      ) : filteredQuestions.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching questions"
          description="Try clearing your active subject, source, difficulty, or text filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setFilterSubject('');
            setFilterSource('');
            setFilterDifficulty('');
            setSearch('');
          }}
        />
      ) : tab === 'practice' && currentQuestion ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-6">
          {/* Question Meta Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                Question {currentIndex + 1} of {filteredQuestions.length}
                {currentQuestion.questionNumber > 0 ? ` (Paper Q.${currentQuestion.questionNumber})` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.subjectName}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase font-medium">{currentQuestion.sourceType}</span>
              {currentQuestion.examYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{currentQuestion.examYear}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="capitalize">{currentQuestion.difficulty}</span>
              {currentQuestion.correctIndex < 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    Answer Key Pending Review
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditModal(currentQuestion)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            </div>
          </div>

          {/* Prompt */}
          <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {currentQuestion.prompt}
          </p>

          {/* Options */}
          <div className="space-y-3" role="radiogroup" aria-label="Answer options">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = idx === currentQuestion.correctIndex;
              const revealed = Boolean(checkedState?.checked);

              let optionStyle =
                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-[#0F2744] dark:hover:border-blue-500 text-slate-800 dark:text-slate-100';
              if (revealed) {
                if (isCorrectOption) {
                  optionStyle =
                    'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-emerald-100';
                } else if (isSelected && !isCorrectOption) {
                  optionStyle =
                    'border-red-600 bg-red-50/70 dark:bg-red-950/40 text-slate-900 dark:text-red-100';
                }
              } else if (isSelected) {
                optionStyle =
                  'border-[#0F2744] dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 text-slate-900 dark:text-white';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={revealed}
                  onClick={() => setSelectedOption(idx)}
                  aria-checked={isSelected}
                  role="radio"
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${optionStyle}`}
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
                  <span className="text-sm sm:text-base pt-0.5 flex-1">{opt}</span>
                  {revealed && isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 pt-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </span>
                  )}
                  {revealed && isSelected && !isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 shrink-0 pt-1">
                      <XCircle className="w-4 h-4" />
                      Incorrect
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback & Explanation */}
          {checkedState?.checked && currentQuestion.correctIndex >= 0 && (
            <div
              className={`rounded-xl border p-4 space-y-1.5 ${
                checkedState.isCorrect
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                {checkedState.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-300">
                      Correct answer ({OPTION_LETTERS[currentQuestion.correctIndex as 0 | 1 | 2 | 3]})
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-700 dark:text-red-400" />
                    <span className="text-red-800 dark:text-red-300">
                      Incorrect — correct option is {OPTION_LETTERS[currentQuestion.correctIndex as 0 | 1 | 2 | 3]}. Added to Wrong Questions for review.
                    </span>
                  </>
                )}
              </div>
              {currentQuestion.explanation && (
                <p className="text-sm text-slate-700 dark:text-slate-300 pt-1">
                  {currentQuestion.explanation}
                </p>
              )}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => goToQuestion(currentIndex - 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <button
                type="button"
                disabled={currentIndex >= filteredQuestions.length - 1}
                onClick={() => goToQuestion(currentIndex + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {currentQuestion.correctIndex < 0 ? (
                <button
                  type="button"
                  onClick={() => openEditModal(currentQuestion)}
                  className="px-4 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold"
                >
                  Set Answer Key to Check
                </button>
              ) : checkedState?.checked ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOption(null);
                    setCheckedState(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-4 h-4" />
                  Try Again
                </button>
              ) : (
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={() => void handleCheckAnswer()}
                  className="px-5 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  Check Answer
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        /* Question Bank List View */
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] divide-y divide-slate-100 dark:divide-slate-800">
          {filteredQuestions.map((item, idx) => (
            <div
              key={item.id}
              className="p-5 flex flex-col md:flex-row md:items-start md:justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    #{idx + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.subjectName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{item.sourceType}</span>
                  {item.examYear && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.examYear}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{item.difficulty}</span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {item.prompt}
                </p>
                {item.correctIndex >= 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Correct Answer: {OPTION_LETTERS[item.correctIndex as 0 | 1 | 2 | 3]}. {item.options[item.correctIndex as 0 | 1 | 2 | 3]}
                  </p>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Answer Key: Pending manual review (click Edit to assign)
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setSelectedOption(null);
                    setCheckedState(null);
                    setTab('practice');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  aria-label="Edit question"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(item)}
                  aria-label="Delete question"
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Add / Edit Question Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="question-modal-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3
                id="question-modal-title"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {editingQuestion ? 'Edit Question' : 'Add Practice / PYQ Question'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close question dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveQuestion(e)} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
                >
                  {formError}
                </div>
              )}

              {/* Subject selection or quick create */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="q-subject"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Subject *
                  </label>
                  {subjects.length > 0 && !editingQuestion && (
                    <button
                      type="button"
                      onClick={() => setCreatingQuickSubject((v) => !v)}
                      className="text-xs font-medium text-[#0F2744] dark:text-blue-400 hover:underline"
                    >
                      {creatingQuickSubject ? 'Choose existing subject' : '+ New subject'}
                    </button>
                  )}
                </div>

                {creatingQuickSubject || subjects.length === 0 ? (
                  <input
                    id="q-subject"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.SUBJECT_NAME_MAX}
                    value={quickSubjectName}
                    onChange={(e) => setQuickSubjectName(e.target.value)}
                    placeholder="Enter new subject name (e.g., Physics)"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                ) : (
                  <select
                    id="q-subject"
                    value={qSubjectId}
                    onChange={(e) => setQSubjectId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Prompt */}
              <div>
                <label
                  htmlFor="q-prompt"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Question Prompt *
                </label>
                <textarea
                  id="q-prompt"
                  rows={3}
                  required
                  maxLength={BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Write the full question stem..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* 4 Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Option A *', val: optA, set: setOptA, idx: 0 as const },
                  { label: 'Option B *', val: optB, set: setOptB, idx: 1 as const },
                  { label: 'Option C *', val: optC, set: setOptC, idx: 2 as const },
                  { label: 'Option D *', val: optD, set: setOptD, idx: 3 as const },
                ].map((opt) => (
                  <div key={opt.idx}>
                    <label
                      htmlFor={`q-opt-${opt.idx}`}
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {opt.label}
                    </label>
                    <input
                      id={`q-opt-${opt.idx}`}
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.OPTION_MAX}
                      value={opt.val}
                      onChange={(e) => opt.set(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                ))}
              </div>

              {/* Meta row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label
                    htmlFor="q-correct"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Correct Answer
                  </label>
                  <select
                    id="q-correct"
                    value={correctIndex}
                    onChange={(e) => setCorrectIndex(Number(e.target.value) as -1 | 0 | 1 | 2 | 3)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                    <option value={-1}>Pending Review</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="q-difficulty"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Difficulty
                  </label>
                  <select
                    id="q-difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="q-source"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Source Type
                  </label>
                  <select
                    id="q-source"
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as QuestionSourceType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="pyq">PYQ</option>
                    <option value="mock">Mock</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="q-year"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Exam Year
                  </label>
                  <input
                    id="q-year"
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.EXAM_YEAR_MAX}
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    placeholder="2024"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Explanation */}
              <div>
                <label
                  htmlFor="q-explanation"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Solution Explanation
                </label>
                <textarea
                  id="q-explanation"
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.EXPLANATION_MAX}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Optional step-by-step explanation shown after answering..."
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
                    : editingQuestion
                    ? 'Save Changes'
                    : 'Add Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete question?"
        description="Are you sure you want to permanently remove this question from your bank?"
        confirmLabel="Delete Question"
        loading={submitting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
