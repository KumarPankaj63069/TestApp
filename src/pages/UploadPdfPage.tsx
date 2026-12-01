import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileText,
  FileUp,
  Loader2,
  Play,
  Plus,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_SUBJECT_PRESETS,
  type ExtractedQuestionDraft,
  type Paper,
  type PdfDocument,
} from '../types/examify';
import { formatDateShort, formatFileSize } from '../lib/format';
import { createEntityId } from '../lib/storage';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface ExtractionPreviewState {
  subjectValue: string;
  customSubjectName: string;
  paperName: string;
  examYear: string;
  notes: string;
  file: File;
  numPages: number;
  isScanned: boolean;
  hasAnswerKey: boolean;
  expectedQuestionCount: number;
  warnings: string[];
  questions: ExtractedQuestionDraft[];
}

export const UploadPdfPage: React.FC = () => {
  const {
    subjects,
    papers,
    pdfs,
    addSubject,
    saveExtractedPaper,
    deletePaper,
    deletePdf,
    startPaperTest,
    pushToast,
  } = useExamify();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedSubjectOption, setSelectedSubjectOption] = useState<string>('');
  const [customSubjectName, setCustomSubjectName] = useState<string>('');
  const [paperName, setPaperName] = useState<string>('');
  const [examYear, setExamYear] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [formError, setFormError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractionStage, setExtractionStage] = useState('');
  const [savingPaper, setSavingPaper] = useState(false);

  const [preview, setPreview] = useState<ExtractionPreviewState | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [confirmDeletePaper, setConfirmDeletePaper] = useState<Paper | null>(null);
  const [confirmDeleteLegacyPdf, setConfirmDeleteLegacyPdf] = useState<PdfDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Merge user's existing subjects with default subject presets without duplicates
  const availableSubjectOptions = useMemo(() => {
    const existingNames = new Set(subjects.map((s) => s.name.toLowerCase()));
    const presetAdditions = DEFAULT_SUBJECT_PRESETS.filter(
      (preset) => !existingNames.has(preset.toLowerCase())
    ).map((preset) => ({ value: `preset:${preset}`, label: preset }));

    return {
      userSubjects: subjects.map((s) => ({ value: `id:${s.id}`, label: s.name })),
      presets: presetAdditions,
    };
  }, [subjects]);

  const resolvedSubjectLabel = useMemo(() => {
    if (!selectedSubjectOption) return '';
    if (selectedSubjectOption === '__custom__') return customSubjectName.trim();
    if (selectedSubjectOption.startsWith('id:')) {
      const id = selectedSubjectOption.slice(3);
      return subjects.find((s) => s.id === id)?.name ?? '';
    }
    if (selectedSubjectOption.startsWith('preset:')) {
      return selectedSubjectOption.slice(7);
    }
    return '';
  }, [selectedSubjectOption, customSubjectName, subjects]);

  const validateAndPickFile = (file: File | null) => {
    setFormError('');
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setFormError('Only PDF files (.pdf) are supported.');
      setSelectedFile(null);
      return;
    }
    if (file.size <= 0 || file.size > BLUEPRINT_LIMITS.PDF_MAX_BYTES) {
      setFormError('PDF file size must be between 1 byte and 50 MB.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!paperName.trim()) {
      setPaperName(file.name.replace(/\.pdf$/i, '').slice(0, BLUEPRINT_LIMITS.PAPER_NAME_MAX));
    }
  };

  const handleExtractSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!resolvedSubjectLabel) {
      setFormError('Please select a subject (or enter a custom subject name) before uploading.');
      return;
    }
    if (!paperName.trim()) {
      setFormError('Please enter a paper name.');
      return;
    }
    if (!selectedFile) {
      setFormError('Please choose a PDF question paper to upload.');
      return;
    }

    setExtracting(true);
    setExtractionStage('Uploading PDF to server...');
    try {
      const formData = new FormData();
      formData.append('pdf', selectedFile);
      formData.append('subjectName', resolvedSubjectLabel);
      formData.append('paperName', paperName.trim());

      const startResponse = await fetch('/api/extract-pdf/start', {
        method: 'POST',
        body: formData,
      });

      const startRaw = await startResponse.text();
      let startData: Record<string, unknown> = {};
      try {
        startData = startRaw ? (JSON.parse(startRaw) as Record<string, unknown>) : {};
      } catch {
        throw new Error(
          startResponse.status === 413
            ? 'This PDF file exceeds the upload body limit (try under 30 MB).'
            : `Server returned an unexpected response (${startResponse.status}).`
        );
      }

      if (!startResponse.ok || typeof startData.jobId !== 'string') {
        throw new Error(
          typeof startData?.error === 'string' && startData.error
            ? startData.error
            : 'Failed to start PDF extraction.'
        );
      }

      const jobId = startData.jobId;
      if (typeof startData.stage === 'string') {
        setExtractionStage(startData.stage);
      }

      // Poll until extraction finishes (up to 4 minutes for large scanned PDFs)
      let data: Record<string, unknown> | null = null;
      const deadline = Date.now() + 240_000;

      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const statusRes = await fetch(`/api/extract-pdf/status/${encodeURIComponent(jobId)}`);
        const statusRaw = await statusRes.text();
        let statusJson: Record<string, unknown> = {};
        try {
          statusJson = statusRaw ? (JSON.parse(statusRaw) as Record<string, unknown>) : {};
        } catch {
          continue;
        }

        if (!statusRes.ok) {
          throw new Error(
            typeof statusJson?.error === 'string'
              ? statusJson.error
              : 'Extraction status check failed.'
          );
        }

        if (typeof statusJson.stage === 'string' && statusJson.stage) {
          setExtractionStage(statusJson.stage);
        }

        if (statusJson.status === 'completed' && statusJson.result) {
          data = statusJson.result as Record<string, unknown>;
          break;
        }

        if (statusJson.status === 'failed') {
          throw new Error(
            typeof statusJson.error === 'string' && statusJson.error
              ? statusJson.error
              : 'Failed to extract questions from PDF.'
          );
        }
      }

      if (!data) {
        throw new Error('PDF extraction timed out. Please try again.');
      }

      const drafts: ExtractedQuestionDraft[] = Array.isArray(data.questions)
        ? data.questions.map((q: Omit<ExtractedQuestionDraft, 'tempId'>, idx: number) => ({
            tempId: createEntityId('draft'),
            questionNumber: Number(q.questionNumber) || idx + 1,
            questionText: String(q.questionText ?? ''),
            optionA: String(q.optionA ?? ''),
            optionB: String(q.optionB ?? ''),
            optionC: String(q.optionC ?? ''),
            optionD: String(q.optionD ?? ''),
            correctAnswer:
              q.correctAnswer === 'A' ||
              q.correctAnswer === 'B' ||
              q.correctAnswer === 'C' ||
              q.correctAnswer === 'D'
                ? q.correctAnswer
                : '',
            explanation: String(q.explanation ?? ''),
            answerConfidence: q.answerConfidence === 'high' ? 'high' : 'uncertain',
            needsReview: Boolean(q.needsReview),
            reviewReason: String(q.reviewReason ?? ''),
          }))
        : [];

      setPreview({
        subjectValue: selectedSubjectOption,
        customSubjectName: customSubjectName.trim(),
        paperName: paperName.trim(),
        examYear: examYear.trim(),
        notes: notes.trim(),
        file: selectedFile,
        numPages: Number(data.numPages) || 1,
        isScanned: Boolean(data.isScanned),
        hasAnswerKey: Boolean(data.hasAnswerKey),
        expectedQuestionCount: Number(data.expectedQuestionCount) || drafts.length,
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        questions: drafts,
      });
      setEditingDraftId(null);
      pushToast({
        type: drafts.length > 0 ? 'success' : 'info',
        title: `Extracted ${drafts.length} question${drafts.length === 1 ? '' : 's'}`,
        description: 'Review the complete paper below and click "Save Complete Paper".',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF extraction failed.';
      setFormError(msg);
      pushToast({ type: 'error', title: 'Extraction failed', description: msg });
    } finally {
      setExtracting(false);
      setExtractionStage('');
    }
  };

  const updateDraft = (tempId: string, patch: Partial<ExtractedQuestionDraft>) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) => {
          if (q.tempId !== tempId) return q;
          const next = { ...q, ...patch };
          const hasAllOpts = Boolean(
            next.optionA.trim() &&
              next.optionB.trim() &&
              next.optionC.trim() &&
              next.optionD.trim()
          );
          const hasAns = Boolean(next.correctAnswer);
          return {
            ...next,
            needsReview: !next.questionText.trim() || !hasAllOpts || !hasAns,
            answerConfidence: hasAns ? 'high' : 'uncertain',
          };
        }),
      };
    });
  };

  const deleteDraft = (tempId: string) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.tempId !== tempId),
      };
    });
  };

  const addMissingDraftQuestion = () => {
    setPreview((prev) => {
      if (!prev) return prev;
      const maxNum = prev.questions.reduce(
        (max, q) => Math.max(max, q.questionNumber),
        0
      );
      const newDraft: ExtractedQuestionDraft = {
        tempId: createEntityId('draft'),
        questionNumber: maxNum + 1,
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctAnswer: '',
        explanation: '',
        answerConfidence: 'uncertain',
        needsReview: true,
        reviewReason: 'Added manually',
      };
      setEditingDraftId(newDraft.tempId);
      return {
        ...prev,
        questions: [...prev.questions, newDraft],
      };
    });
  };

  const handleSaveCompletePaper = async () => {
    if (!preview) return;
    if (preview.questions.length === 0) {
      pushToast({
        type: 'error',
        title: 'Cannot save empty paper',
        description: 'Add at least one question before saving.',
      });
      return;
    }

    setSavingPaper(true);
    try {
      // Ensure target Subject exists in user's Subjects collection
      let targetSubjectId = '';
      let targetSubjectName = '';

      if (preview.subjectValue.startsWith('id:')) {
        const found = subjects.find((s) => s.id === preview.subjectValue.slice(3));
        if (found) {
          targetSubjectId = found.id;
          targetSubjectName = found.name;
        }
      } else {
        const desiredName = preview.subjectValue.startsWith('preset:')
          ? preview.subjectValue.slice(7)
          : preview.customSubjectName;
        const existingMatch = subjects.find(
          (s) => s.name.toLowerCase() === desiredName.toLowerCase()
        );
        if (existingMatch) {
          targetSubjectId = existingMatch.id;
          targetSubjectName = existingMatch.name;
        } else {
          const createdSub = await addSubject({
            name: desiredName,
            code: '',
            description: '',
            color: '#0F2744',
            targetQuestions: Math.max(50, preview.questions.length),
          });
          targetSubjectId = createdSub.id;
          targetSubjectName = createdSub.name;
        }
      }

      await saveExtractedPaper({
        subjectId: targetSubjectId,
        subjectName: targetSubjectName,
        paperName: preview.paperName,
        examYear: preview.examYear,
        notes: preview.notes,
        file: preview.file,
        fileName: preview.file.name,
        fileSizeBytes: preview.file.size,
        hasAnswerKey: preview.hasAnswerKey,
        extractedQuestions: preview.questions,
      });

      setPreview(null);
      setSelectedFile(null);
      setPaperName('');
      setExamYear('');
      setNotes('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Failed to save paper',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingPaper(false);
    }
  };

  const handleConfirmDeletePaper = async () => {
    if (!confirmDeletePaper) return;
    setDeleting(true);
    try {
      await deletePaper(confirmDeletePaper.id);
      setConfirmDeletePaper(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteLegacyPdf = async () => {
    if (!confirmDeleteLegacyPdf) return;
    setDeleting(true);
    try {
      await deletePdf(confirmDeleteLegacyPdf.id);
      setConfirmDeleteLegacyPdf(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return papers.filter((paper) => {
      const matchesSubject = !filterSubject || paper.subjectId === filterSubject;
      const matchesSearch =
        !q ||
        paper.paperName.toLowerCase().includes(q) ||
        paper.fileName.toLowerCase().includes(q) ||
        paper.subjectName.toLowerCase().includes(q) ||
        paper.examYear.toLowerCase().includes(q);
      return matchesSubject && matchesSearch;
    });
  }, [papers, search, filterSubject]);

  const previewSubjectDisplay = preview
    ? preview.subjectValue === '__custom__'
      ? preview.customSubjectName
      : preview.subjectValue.startsWith('preset:')
      ? preview.subjectValue.slice(7)
      : subjects.find((s) => s.id === preview.subjectValue.slice(3))?.name ?? ''
    : '';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Upload PDF Question Paper
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select a subject, upload a multi-page or scanned PDF paper (Hindi or English), review all extracted MCQs and answer keys, and save them for timed testing.
        </p>
      </div>

      {/* Review Before Saving View */}
      {preview ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-[#0F2744] dark:text-white">
                Review Extracted Question Paper
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                <span>
                  Paper Name: <strong className="text-slate-900 dark:text-white">{preview.paperName}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Subject: <strong className="text-slate-900 dark:text-white">{previewSubjectDisplay}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Total Questions Found: <strong>{preview.questions.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{preview.numPages} pages</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={savingPaper}
                onClick={addMissingDraftQuestion}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                <Plus className="w-4 h-4" />
                Add Missing Question
              </button>
              <button
                type="button"
                disabled={savingPaper}
                onClick={() => setPreview(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPaper || preview.questions.length === 0}
                onClick={() => void handleSaveCompletePaper()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
              >
                {savingPaper ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving Paper...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Save Complete Paper
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Extraction Warnings */}
          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Extraction Notes &amp; Warnings
              </div>
              <ul className="list-disc pl-5 text-xs sm:text-sm text-amber-800 dark:text-amber-200 space-y-1">
                {preview.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Extracted Questions List */}
          {preview.questions.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No questions detected in this PDF"
              description="Try adding questions manually using 'Add Missing Question' or verify the PDF file is readable."
              actionLabel="Add Question Manually"
              onAction={addMissingDraftQuestion}
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {preview.questions.map((q) => {
                const isEditing = editingDraftId === q.tempId;
                return (
                  <div key={q.tempId} className="py-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#0F2744] dark:text-blue-400">
                          Question {q.questionNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        {q.correctAnswer ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Correct Answer: {q.correctAnswer}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Answer Needs Review
                          </span>
                        )}
                        {q.needsReview && q.reviewReason && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-300">
                              {q.reviewReason}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingDraftId(isEditing ? null : q.tempId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDraft(q.tempId)}
                          aria-label={`Delete question ${q.questionNumber}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Question #
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={q.questionNumber}
                              onChange={(e) =>
                                updateDraft(q.tempId, {
                                  questionNumber: Number(e.target.value) || 1,
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Correct Answer
                            </label>
                            <select
                              value={q.correctAnswer}
                              onChange={(e) =>
                                updateDraft(q.tempId, {
                                  correctAnswer: e.target.value as 'A' | 'B' | 'C' | 'D' | '',
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                            >
                              <option value="">Needs Manual Review (Unknown)</option>
                              <option value="A">Option A</option>
                              <option value="B">Option B</option>
                              <option value="C">Option C</option>
                              <option value="D">Option D</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Question Text
                          </label>
                          <textarea
                            rows={2}
                            value={q.questionText}
                            onChange={(e) =>
                              updateDraft(q.tempId, { questionText: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(
                            [
                              ['optionA', 'Option A', q.optionA],
                              ['optionB', 'Option B', q.optionB],
                              ['optionC', 'Option C', q.optionC],
                              ['optionD', 'Option D', q.optionD],
                            ] as const
                          ).map(([key, label, val]) => (
                            <div key={key}>
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                                {label}
                              </label>
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  updateDraft(q.tempId, { [key]: e.target.value })
                                }
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100">
                          {q.questionText || <span className="italic text-red-600">(Missing question text)</span>}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                          {(
                            [
                              ['A', q.optionA],
                              ['B', q.optionB],
                              ['C', q.optionC],
                              ['D', q.optionD],
                            ] as const
                          ).map(([letter, text]) => {
                            const isAns = q.correctAnswer === letter;
                            return (
                              <div
                                key={letter}
                                className={`px-3 py-2 rounded-lg border ${
                                  isAns
                                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-emerald-100 font-medium'
                                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <span className="font-mono text-xs font-semibold mr-2">
                                  {letter}.
                                </span>
                                {text || <span className="italic text-amber-600">(Empty)</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Save Bar */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Saving will store the paper and all {preview.questions.length} questions under{' '}
              <strong>{previewSubjectDisplay}</strong>.
            </span>
            <button
              type="button"
              disabled={savingPaper || preview.questions.length === 0}
              onClick={() => void handleSaveCompletePaper()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60"
            >
              {savingPaper ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Complete Paper...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Save Complete Paper
                </>
              )}
            </button>
          </div>
        </section>
      ) : (
        /* Step 1: Upload & Extract Form */
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6">
          <form onSubmit={(e) => void handleExtractSubmit(e)} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            {/* Required Subject & Paper Name */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pdf-subject-select"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Select Subject *
                </label>
                <select
                  id="pdf-subject-select"
                  required
                  value={selectedSubjectOption}
                  onChange={(e) => setSelectedSubjectOption(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">-- Choose a subject --</option>
                  {availableSubjectOptions.userSubjects.length > 0 && (
                    <optgroup label="Your Subjects">
                      {availableSubjectOptions.userSubjects.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableSubjectOptions.presets.length > 0 && (
                    <optgroup label="Standard Subjects">
                      {availableSubjectOptions.presets.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value="__custom__">+ Custom Subject</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="paper-name-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Paper Name *
                </label>
                <input
                  id="paper-name-input"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.PAPER_NAME_MAX}
                  value={paperName}
                  onChange={(e) => setPaperName(e.target.value)}
                  placeholder="e.g., Hindi Practice Paper 01"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {selectedSubjectOption === '__custom__' && (
              <div>
                <label
                  htmlFor="custom-subject-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Custom Subject Name *
                </label>
                <input
                  id="custom-subject-input"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.SUBJECT_NAME_MAX}
                  value={customSubjectName}
                  onChange={(e) => setCustomSubjectName(e.target.value)}
                  placeholder="Enter custom subject name..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pdf-year"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Exam Year (optional)
                </label>
                <input
                  id="pdf-year"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.EXAM_YEAR_MAX}
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  placeholder="e.g., 2024"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="pdf-notes"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Notes (optional)
                </label>
                <input
                  id="pdf-notes"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.PDF_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shift, set code, or answer key notes..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                validateAndPickFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
              }`}
            >
              <input
                ref={fileInputRef}
                id="pdf-file-input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => validateAndPickFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0F2744] dark:text-blue-400 flex items-center justify-center mb-3">
                <UploadCloud className="w-6 h-6" />
              </div>
              {selectedFile ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Drag and drop your PDF question paper here, or browse
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Supports Hindi &amp; English multi-page PDFs, answer keys, and scanned OCR · Max 50 MB
                  </p>
                </div>
              )}
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors"
                >
                  {selectedFile ? 'Choose Another PDF' : 'Browse PDF File'}
                </button>
                {selectedFile && !extracting && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-red-600"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {extracting && (
              <div
                role="status"
                className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-4 flex items-center gap-3"
              >
                <Loader2 className="w-5 h-5 text-blue-700 dark:text-blue-400 animate-spin shrink-0" />
                <div className="text-sm text-slate-800 dark:text-slate-200">
                  {extractionStage ||
                    'Extracting all questions, options (A–D), and answer key from your PDF...'}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={extracting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Extracting Questions...
                  </>
                ) : (
                  <>
                    <FileUp className="w-4 h-4" />
                    Upload &amp; Extract Questions
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Saved Uploaded Papers Library */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Uploaded Question Papers ({papers.length})
          </h3>

          {papers.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search papers..."
                  aria-label="Search uploaded papers"
                  className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                aria-label="Filter papers by subject"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
        </div>

        {papers.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No question papers saved yet"
            description="Select a subject and upload a PDF paper above to automatically extract its questions and answer key."
          />
        ) : filteredPapers.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching papers"
            description="No saved papers match your current search or subject filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearch('');
              setFilterSubject('');
            }}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredPapers.map((paper) => (
              <div
                key={paper.id}
                className="py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F2744] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {paper.paperName}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {paper.subjectName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {paper.totalQuestions} questions
                      </span>
                      {paper.examYear && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{paper.examYear}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Uploaded {formatDateShort(paper.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {paper.hasAnswerKey ? 'Answer key linked' : 'Manual answer review'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startPaperTest(paper.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Test
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePaper(paper)}
                    aria-label={`Delete ${paper.paperName}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Legacy PDF entries (if any existed before update) */}
      {pdfs.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Previously Indexed Files ({pdfs.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pdfs.map((pdf) => (
              <div key={pdf.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                    {pdf.fileName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pdf.subjectName} · {formatFileSize(pdf.fileSizeBytes)} · {formatDateShort(pdf.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteLegacyPdf(pdf)}
                  aria-label={`Remove ${pdf.fileName}`}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeletePaper)}
        title="Delete question paper?"
        description={`Delete "${confirmDeletePaper?.paperName ?? ''}" and all ${confirmDeletePaper?.totalQuestions ?? 0} questions extracted from it? Past test history records will remain preserved.`}
        confirmLabel="Delete Paper"
        loading={deleting}
        onCancel={() => setConfirmDeletePaper(null)}
        onConfirm={() => void handleConfirmDeletePaper()}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteLegacyPdf)}
        title="Remove indexed file?"
        description={`Remove "${confirmDeleteLegacyPdf?.fileName ?? ''}"?`}
        confirmLabel="Remove"
        loading={deleting}
        onCancel={() => setConfirmDeleteLegacyPdf(null)}
        onConfirm={() => void handleConfirmDeleteLegacyPdf()}
      />
    </div>
  );
};
