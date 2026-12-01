import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  BLUEPRINT_LIMITS,
  type ActivityActionType,
  type ActivityLog,
  type Paper,
  type PdfDocument,
  type Question,
  type Subject,
  type TestAttempt,
  type TestSession,
  type ThemeMode,
  type UserPreferences,
  type UserProfile,
  type WorkspaceSnapshot,
} from '../types/examify';

const LOCAL_WORKSPACE_KEY = 'examify_workspace_v1';
const LOCAL_THEME_KEY = 'examify_theme';

export function createEntityId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const id = `${prefix}_${raw}`.slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return BLUEPRINT_LIMITS.ID_PATTERN.test(id) ? id : `${prefix}_${Date.now()}`;
}

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function getSavedTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(LOCAL_THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveLocalTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(LOCAL_THEME_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function createEmptyWorkspace(uid = 'local_learner'): WorkspaceSnapshot {
  const now = new Date().toISOString();
  const theme = getSavedTheme();
  return {
    profile: {
      uid,
      displayName: 'Student',
      email: '',
      targetExam: '',
      dailyGoalMinutes: 90,
      bio: '',
      createdAt: now,
      updatedAt: now,
    },
    preferences: {
      uid,
      theme,
      defaultQuestionCount: 15,
      defaultDurationMinutes: 30,
      showTimerDuringPractice: true,
      autoAddWrongQuestions: true,
      updatedAt: now,
    },
    subjects: [],
    papers: [],
    pdfs: [],
    questions: [],
    tests: [],
    attempts: [],
    activities: [],
  };
}

export function loadLocalWorkspace(): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (!raw) return createEmptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    const base = createEmptyWorkspace();
    return {
      profile: { ...base.profile, ...(parsed.profile ?? {}) },
      preferences: {
        ...base.preferences,
        ...(parsed.preferences ?? {}),
        theme: getSavedTheme(),
      },
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      papers: Array.isArray(parsed.papers) ? parsed.papers : [],
      pdfs: Array.isArray(parsed.pdfs) ? parsed.pdfs : [],
      questions: Array.isArray(parsed.questions)
        ? parsed.questions.map((q) => ({
            ...q,
            paperId: q.paperId ?? '',
            questionNumber: q.questionNumber ?? 0,
            answerConfidence: q.answerConfidence ?? 'manual',
            needsReview: Boolean(q.needsReview ?? false),
          }))
        : [],
      tests: Array.isArray(parsed.tests)
        ? parsed.tests.map((t) => ({
            ...t,
            paperId: t.paperId ?? '',
            paperName: t.paperName ?? '',
          }))
        : [],
      attempts: Array.isArray(parsed.attempts)
        ? parsed.attempts.map((a) => ({
            ...a,
            paperId: a.paperId ?? '',
            paperName: a.paperName ?? '',
            totalMarks: a.totalMarks ?? a.totalQuestions,
            score: a.score ?? a.correctCount,
          }))
        : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch {
    return createEmptyWorkspace();
  }
}

export function saveLocalWorkspace(snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalWorkspace(): WorkspaceSnapshot {
  const empty = createEmptyWorkspace();
  try {
    localStorage.removeItem(LOCAL_WORKSPACE_KEY);
  } catch {
    // Ignore
  }
  return empty;
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function ensureCloudUserRoot(
  uid: string,
  displayName: string,
  email: string
): Promise<void> {
  const userPath = `users/${uid}`;
  const prefPath = `users/${uid}/settings/preferences`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName:
          clampString(displayName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
          'Student',
        email: clampString(email || '', BLUEPRINT_LIMITS.EMAIL_MAX),
        targetExam: '',
        dailyGoalMinutes: 90,
        bio: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const prefRef = doc(db, 'users', uid, 'settings', 'preferences');
    const prefSnap = await getDoc(prefRef);
    if (!prefSnap.exists()) {
      await setDoc(prefRef, {
        uid,
        theme: getSavedTheme(),
        defaultQuestionCount: 15,
        defaultDurationMinutes: 30,
        showTimerDuringPractice: true,
        autoAddWrongQuestions: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${prefPath}`);
  }
}

export function subscribeToCloudWorkspace(
  uid: string,
  callbacks: {
    onProfile: (profile: UserProfile) => void;
    onPreferences: (preferences: UserPreferences) => void;
    onSubjects: (subjects: Subject[]) => void;
    onPapers: (papers: Paper[]) => void;
    onPdfs: (pdfs: PdfDocument[]) => void;
    onQuestions: (questions: Question[]) => void;
    onTests: (tests: TestSession[]) => void;
    onAttempts: (attempts: TestAttempt[]) => void;
    onActivities: (activities: ActivityLog[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const profilePath = `users/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onProfile({
          uid: String(d.uid ?? uid),
          displayName: String(d.displayName ?? 'Student'),
          email: String(d.email ?? ''),
          targetExam: String(d.targetExam ?? ''),
          dailyGoalMinutes: Number(d.dailyGoalMinutes ?? 90),
          bio: String(d.bio ?? ''),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, profilePath);
        } catch (err) {
          callbacks.onError(err as Error);
        }
      }
    )
  );

  const prefPath = `users/${uid}/settings/preferences`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'preferences'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onPreferences({
          uid: String(d.uid ?? uid),
          theme: d.theme === 'dark' ? 'dark' : 'light',
          defaultQuestionCount: Number(d.defaultQuestionCount ?? 15),
          defaultDurationMinutes: Number(d.defaultDurationMinutes ?? 30),
          showTimerDuringPractice: Boolean(d.showTimerDuringPractice ?? true),
          autoAddWrongQuestions: Boolean(d.autoAddWrongQuestions ?? true),
          updatedAt: toIsoString(d.updatedAt),
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, prefPath);
        } catch (err) {
          callbacks.onError(err as Error);
        }
      }
    )
  );

  const watchSubcollection = <T,>(
    colName: string,
    mapper: (id: string, d: Record<string, unknown>) => T,
    sorter: (a: T, b: T) => number,
    onData: (items: T[]) => void
  ) => {
    const colPath = `users/${uid}/${colName}`;
    const q = query(collection(db, 'users', uid, colName), where('uid', '==', uid));
    unsubs.push(
      onSnapshot(
        q,
        (snapshot) => {
          const items = snapshot.docs.map((docSnap) =>
            mapper(docSnap.id, docSnap.data() as Record<string, unknown>)
          );
          items.sort(sorter);
          onData(items);
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, colPath);
          } catch (err) {
            callbacks.onError(err as Error);
          }
        }
      )
    );
  };

  watchSubcollection<Subject>(
    'subjects',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      name: String(d.name ?? ''),
      code: String(d.code ?? ''),
      description: String(d.description ?? ''),
      color: String(d.color ?? '#0F2744'),
      targetQuestions: Number(d.targetQuestions ?? 50),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    }),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    callbacks.onSubjects
  );

  watchSubcollection<Paper>(
    'papers',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      subjectId: String(d.subjectId ?? ''),
      subjectName: String(d.subjectName ?? ''),
      paperName: String(d.paperName ?? ''),
      fileName: String(d.fileName ?? ''),
      fileSizeBytes: Number(d.fileSizeBytes ?? 0),
      pdfUrl: String(d.pdfUrl ?? ''),
      totalQuestions: Number(d.totalQuestions ?? 0),
      hasAnswerKey: Boolean(d.hasAnswerKey ?? false),
      extractionStatus:
        d.extractionStatus === 'needs_review' || d.extractionStatus === 'manual'
          ? d.extractionStatus
          : 'extracted',
      examYear: String(d.examYear ?? ''),
      notes: String(d.notes ?? ''),
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    }),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    callbacks.onPapers
  );

  watchSubcollection<PdfDocument>(
    'pdfs',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      fileName: String(d.fileName ?? ''),
      fileSizeBytes: Number(d.fileSizeBytes ?? 0),
      subjectId: String(d.subjectId ?? ''),
      subjectName: String(d.subjectName ?? ''),
      examYear: String(d.examYear ?? ''),
      notes: String(d.notes ?? ''),
      extractionStatus:
        d.extractionStatus === 'manual_linked' ? 'manual_linked' : 'stored_for_phase_2',
      createdAt: toIsoString(d.createdAt),
    }),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    callbacks.onPdfs
  );

  watchSubcollection<Question>(
    'questions',
    (id, d) => {
      const opts = Array.isArray(d.options) ? d.options.map(String) : ['', '', '', ''];
      return {
        id,
        uid: String(d.uid ?? uid),
        paperId: String(d.paperId ?? ''),
        questionNumber: Number(d.questionNumber ?? 0),
        subjectId: String(d.subjectId ?? ''),
        subjectName: String(d.subjectName ?? ''),
        prompt: String(d.prompt ?? ''),
        options: [opts[0] ?? '', opts[1] ?? '', opts[2] ?? '', opts[3] ?? ''],
        correctIndex: clampNumber(Number(d.correctIndex ?? 0), -1, 3) as -1 | 0 | 1 | 2 | 3,
        answerConfidence:
          d.answerConfidence === 'high' || d.answerConfidence === 'uncertain'
            ? d.answerConfidence
            : 'manual',
        needsReview: Boolean(d.needsReview ?? false),
        explanation: String(d.explanation ?? ''),
        difficulty:
          d.difficulty === 'easy' || d.difficulty === 'hard' ? d.difficulty : 'medium',
        sourceType:
          d.sourceType === 'pyq' || d.sourceType === 'mock' ? d.sourceType : 'custom',
        examYear: String(d.examYear ?? ''),
        wrongCount: Number(d.wrongCount ?? 0),
        resolved: Boolean(d.resolved ?? false),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    },
    (a, b) => {
      if (a.paperId && a.paperId === b.paperId) {
        return a.questionNumber - b.questionNumber;
      }
      return b.createdAt.localeCompare(a.createdAt);
    },
    callbacks.onQuestions
  );

  watchSubcollection<TestSession>(
    'tests',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      paperId: String(d.paperId ?? ''),
      paperName: String(d.paperName ?? ''),
      title: String(d.title ?? ''),
      subjectId: String(d.subjectId ?? ''),
      subjectName: String(d.subjectName ?? ''),
      questionIds: Array.isArray(d.questionIds) ? d.questionIds.map(String) : [],
      durationMinutes: Number(d.durationMinutes ?? 30),
      mode:
        d.mode === 'pyq_practice' ||
        d.mode === 'wrong_review' ||
        d.mode === 'paper_test'
          ? d.mode
          : 'timed_test',
      status:
        d.status === 'in_progress' || d.status === 'completed' ? d.status : 'ready',
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    }),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    callbacks.onTests
  );

  watchSubcollection<TestAttempt>(
    'attempts',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      testId: String(d.testId ?? ''),
      paperId: String(d.paperId ?? ''),
      paperName: String(d.paperName ?? ''),
      testTitle: String(d.testTitle ?? ''),
      subjectId: String(d.subjectId ?? ''),
      subjectName: String(d.subjectName ?? ''),
      totalQuestions: Number(d.totalQuestions ?? 0),
      totalMarks: Number(d.totalMarks ?? d.totalQuestions ?? 0),
      score: Number(d.score ?? d.correctCount ?? 0),
      correctCount: Number(d.correctCount ?? 0),
      wrongCount: Number(d.wrongCount ?? 0),
      skippedCount: Number(d.skippedCount ?? 0),
      accuracyPercent: Number(d.accuracyPercent ?? 0),
      durationSeconds: Number(d.durationSeconds ?? 0),
      completedAt: toIsoString(d.completedAt),
    }),
    (a, b) => b.completedAt.localeCompare(a.completedAt),
    callbacks.onAttempts
  );

  watchSubcollection<ActivityLog>(
    'activities',
    (id, d) => ({
      id,
      uid: String(d.uid ?? uid),
      actionType: (d.actionType as ActivityActionType) ?? 'subject_added',
      title: String(d.title ?? ''),
      detail: String(d.detail ?? ''),
      createdAt: toIsoString(d.createdAt),
    }),
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    callbacks.onActivities
  );

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}

export async function uploadPaperPdfToStorage(
  uid: string,
  paperId: string,
  file: File
): Promise<{ pdfUrl: string; storageWarning?: string }> {
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'paper.pdf';
    const storageRef = ref(storage, `users/${uid}/papers/${paperId}/${safeName}`);
    await uploadBytes(storageRef, file, { contentType: 'application/pdf' });
    const pdfUrl = await getDownloadURL(storageRef);
    return { pdfUrl };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Firebase Storage upload unavailable';
    return {
      pdfUrl: '',
      storageWarning: `Questions saved to Firestore, but Firebase Storage file upload was skipped (${msg}).`,
    };
  }
}

export const cloudApi = {
  async updateProfile(
    uid: string,
    patch: Partial<
      Pick<UserProfile, 'displayName' | 'email' | 'targetExam' | 'dailyGoalMinutes' | 'bio'>
    >
  ): Promise<void> {
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...(patch.displayName !== undefined
          ? {
              displayName:
                clampString(patch.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
                'Student',
            }
          : {}),
        ...(patch.email !== undefined
          ? { email: clampString(patch.email, BLUEPRINT_LIMITS.EMAIL_MAX) }
          : {}),
        ...(patch.targetExam !== undefined
          ? { targetExam: clampString(patch.targetExam, BLUEPRINT_LIMITS.TARGET_EXAM_MAX) }
          : {}),
        ...(patch.dailyGoalMinutes !== undefined
          ? {
              dailyGoalMinutes: clampNumber(
                patch.dailyGoalMinutes,
                BLUEPRINT_LIMITS.DAILY_GOAL_MIN,
                BLUEPRINT_LIMITS.DAILY_GOAL_MAX
              ),
            }
          : {}),
        ...(patch.bio !== undefined
          ? { bio: clampString(patch.bio, BLUEPRINT_LIMITS.BIO_MAX) }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async updatePreferences(
    uid: string,
    patch: Partial<Omit<UserPreferences, 'uid' | 'updatedAt'>>
  ): Promise<void> {
    const path = `users/${uid}/settings/preferences`;
    try {
      await updateDoc(doc(db, 'users', uid, 'settings', 'preferences'), {
        ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
        ...(patch.defaultQuestionCount !== undefined
          ? {
              defaultQuestionCount: clampNumber(
                patch.defaultQuestionCount,
                BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MIN,
                BLUEPRINT_LIMITS.DEFAULT_Q_COUNT_MAX
              ),
            }
          : {}),
        ...(patch.defaultDurationMinutes !== undefined
          ? {
              defaultDurationMinutes: clampNumber(
                patch.defaultDurationMinutes,
                BLUEPRINT_LIMITS.DEFAULT_DURATION_MIN,
                BLUEPRINT_LIMITS.DEFAULT_DURATION_MAX
              ),
            }
          : {}),
        ...(patch.showTimerDuringPractice !== undefined
          ? { showTimerDuringPractice: Boolean(patch.showTimerDuringPractice) }
          : {}),
        ...(patch.autoAddWrongQuestions !== undefined
          ? { autoAddWrongQuestions: Boolean(patch.autoAddWrongQuestions) }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async createSubject(
    uid: string,
    subject: Omit<Subject, 'uid' | 'createdAt' | 'updatedAt'>
  ): Promise<void> {
    const path = `users/${uid}/subjects/${subject.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'subjects', subject.id), {
        id: subject.id,
        uid,
        name: clampString(subject.name, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        code: clampString(subject.code, BLUEPRINT_LIMITS.SUBJECT_CODE_MAX),
        description: clampString(subject.description, BLUEPRINT_LIMITS.SUBJECT_DESC_MAX),
        color: clampString(subject.color, BLUEPRINT_LIMITS.SUBJECT_COLOR_MAX),
        targetQuestions: clampNumber(
          subject.targetQuestions,
          BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN,
          BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateSubject(
    uid: string,
    subjectId: string,
    patch: Partial<Pick<Subject, 'name' | 'code' | 'description' | 'color' | 'targetQuestions'>>
  ): Promise<void> {
    const path = `users/${uid}/subjects/${subjectId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'subjects', subjectId), {
        ...(patch.name !== undefined
          ? { name: clampString(patch.name, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX) }
          : {}),
        ...(patch.code !== undefined
          ? { code: clampString(patch.code, BLUEPRINT_LIMITS.SUBJECT_CODE_MAX) }
          : {}),
        ...(patch.description !== undefined
          ? { description: clampString(patch.description, BLUEPRINT_LIMITS.SUBJECT_DESC_MAX) }
          : {}),
        ...(patch.color !== undefined
          ? { color: clampString(patch.color, BLUEPRINT_LIMITS.SUBJECT_COLOR_MAX) }
          : {}),
        ...(patch.targetQuestions !== undefined
          ? {
              targetQuestions: clampNumber(
                patch.targetQuestions,
                BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN,
                BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX
              ),
            }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteSubject(uid: string, subjectId: string): Promise<void> {
    const path = `users/${uid}/subjects/${subjectId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'subjects', subjectId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createPaper(
    uid: string,
    paper: Omit<Paper, 'uid' | 'createdAt' | 'updatedAt'>
  ): Promise<void> {
    const path = `users/${uid}/papers/${paper.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'papers', paper.id), {
        id: paper.id,
        uid,
        subjectId: paper.subjectId,
        subjectName: clampString(paper.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        paperName: clampString(paper.paperName, BLUEPRINT_LIMITS.PAPER_NAME_MAX),
        fileName: clampString(paper.fileName, BLUEPRINT_LIMITS.PDF_NAME_MAX),
        fileSizeBytes: clampNumber(paper.fileSizeBytes, 1, BLUEPRINT_LIMITS.PDF_MAX_BYTES),
        pdfUrl: clampString(paper.pdfUrl, BLUEPRINT_LIMITS.PDF_URL_MAX),
        totalQuestions: clampNumber(paper.totalQuestions, 0, 500),
        hasAnswerKey: Boolean(paper.hasAnswerKey),
        extractionStatus: paper.extractionStatus,
        examYear: clampString(paper.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        notes: clampString(paper.notes, BLUEPRINT_LIMITS.PDF_NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async deletePaper(uid: string, paperId: string): Promise<void> {
    const path = `users/${uid}/papers/${paperId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'papers', paperId));
      // Also delete questions belonging solely to this paper
      const qSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'questions'),
          where('uid', '==', uid),
          where('paperId', '==', paperId)
        )
      );
      if (!qSnap.empty) {
        const docs = qSnap.docs;
        for (let i = 0; i < docs.length; i += 400) {
          const batch = writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createPdf(uid: string, pdf: Omit<PdfDocument, 'uid' | 'createdAt'>): Promise<void> {
    const path = `users/${uid}/pdfs/${pdf.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'pdfs', pdf.id), {
        id: pdf.id,
        uid,
        fileName: clampString(pdf.fileName, BLUEPRINT_LIMITS.PDF_NAME_MAX),
        fileSizeBytes: clampNumber(pdf.fileSizeBytes, 1, BLUEPRINT_LIMITS.PDF_MAX_BYTES),
        subjectId: clampString(pdf.subjectId, BLUEPRINT_LIMITS.ID_MAX),
        subjectName: clampString(pdf.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        examYear: clampString(pdf.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        notes: clampString(pdf.notes, BLUEPRINT_LIMITS.PDF_NOTES_MAX),
        extractionStatus: pdf.extractionStatus,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async deletePdf(uid: string, pdfId: string): Promise<void> {
    const path = `users/${uid}/pdfs/${pdfId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'pdfs', pdfId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createQuestion(
    uid: string,
    question: Omit<Question, 'uid' | 'createdAt' | 'updatedAt'>
  ): Promise<void> {
    const path = `users/${uid}/questions/${question.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'questions', question.id), {
        id: question.id,
        uid,
        paperId: clampString(question.paperId, BLUEPRINT_LIMITS.ID_MAX),
        questionNumber: clampNumber(question.questionNumber, 0, 500),
        subjectId: question.subjectId,
        subjectName: clampString(question.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        prompt: clampString(question.prompt, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX) || 'Question',
        options: question.options.map((opt) => clampString(opt, BLUEPRINT_LIMITS.OPTION_MAX)),
        correctIndex: clampNumber(question.correctIndex, -1, 3),
        answerConfidence: question.answerConfidence,
        needsReview: Boolean(question.needsReview),
        explanation: clampString(question.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
        difficulty: question.difficulty,
        sourceType: question.sourceType,
        examYear: clampString(question.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        wrongCount: clampNumber(question.wrongCount, 0, 1000),
        resolved: Boolean(question.resolved),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async batchCreateQuestions(
    uid: string,
    questions: Omit<Question, 'uid' | 'createdAt' | 'updatedAt'>[]
  ): Promise<void> {
    const path = `users/${uid}/questions`;
    try {
      for (let i = 0; i < questions.length; i += 400) {
        const batch = writeBatch(db);
        const chunk = questions.slice(i, i + 400);
        chunk.forEach((q) => {
          const refDoc = doc(db, 'users', uid, 'questions', q.id);
          batch.set(refDoc, {
            id: q.id,
            uid,
            paperId: clampString(q.paperId, BLUEPRINT_LIMITS.ID_MAX),
            questionNumber: clampNumber(q.questionNumber, 0, 500),
            subjectId: q.subjectId,
            subjectName: clampString(q.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
            prompt: clampString(q.prompt, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX) || 'Question',
            options: q.options.map((opt) => clampString(opt, BLUEPRINT_LIMITS.OPTION_MAX)),
            correctIndex: clampNumber(q.correctIndex, -1, 3),
            answerConfidence: q.answerConfidence,
            needsReview: Boolean(q.needsReview),
            explanation: clampString(q.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
            difficulty: q.difficulty,
            sourceType: q.sourceType,
            examYear: clampString(q.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
            wrongCount: clampNumber(q.wrongCount, 0, 1000),
            resolved: Boolean(q.resolved),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async updateQuestionContent(
    uid: string,
    questionId: string,
    patch: Pick<
      Question,
      | 'paperId'
      | 'questionNumber'
      | 'subjectId'
      | 'subjectName'
      | 'prompt'
      | 'options'
      | 'correctIndex'
      | 'answerConfidence'
      | 'needsReview'
      | 'explanation'
      | 'difficulty'
      | 'sourceType'
      | 'examYear'
    >
  ): Promise<void> {
    const path = `users/${uid}/questions/${questionId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'questions', questionId), {
        paperId: clampString(patch.paperId, BLUEPRINT_LIMITS.ID_MAX),
        questionNumber: clampNumber(patch.questionNumber, 0, 500),
        subjectId: patch.subjectId,
        subjectName: clampString(patch.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        prompt: clampString(patch.prompt, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX) || 'Question',
        options: patch.options.map((opt) => clampString(opt, BLUEPRINT_LIMITS.OPTION_MAX)),
        correctIndex: clampNumber(patch.correctIndex, -1, 3),
        answerConfidence: patch.answerConfidence,
        needsReview: Boolean(patch.needsReview),
        explanation: clampString(patch.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
        difficulty: patch.difficulty,
        sourceType: patch.sourceType,
        examYear: clampString(patch.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async updateQuestionWrongState(
    uid: string,
    questionId: string,
    wrongCount: number,
    resolved: boolean
  ): Promise<void> {
    const path = `users/${uid}/questions/${questionId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'questions', questionId), {
        wrongCount: clampNumber(wrongCount, 0, 1000),
        resolved: Boolean(resolved),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteQuestion(uid: string, questionId: string): Promise<void> {
    const path = `users/${uid}/questions/${questionId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'questions', questionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createTest(
    uid: string,
    test: Omit<TestSession, 'uid' | 'createdAt' | 'updatedAt'>
  ): Promise<void> {
    const path = `users/${uid}/tests/${test.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'tests', test.id), {
        id: test.id,
        uid,
        paperId: clampString(test.paperId, BLUEPRINT_LIMITS.ID_MAX),
        paperName: clampString(test.paperName, BLUEPRINT_LIMITS.PAPER_NAME_MAX),
        title: clampString(test.title, BLUEPRINT_LIMITS.TEST_TITLE_MAX),
        subjectId: clampString(test.subjectId, BLUEPRINT_LIMITS.ID_MAX),
        subjectName: clampString(test.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        questionIds: test.questionIds.slice(0, BLUEPRINT_LIMITS.TEST_QUESTIONS_MAX),
        durationMinutes: clampNumber(
          test.durationMinutes,
          BLUEPRINT_LIMITS.DURATION_MIN,
          BLUEPRINT_LIMITS.DURATION_MAX
        ),
        mode: test.mode,
        status: test.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateTestStatus(
    uid: string,
    testId: string,
    status: TestSession['status']
  ): Promise<void> {
    const path = `users/${uid}/tests/${testId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'tests', testId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteTest(uid: string, testId: string): Promise<void> {
    const path = `users/${uid}/tests/${testId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'tests', testId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async createAttempt(
    uid: string,
    attempt: Omit<TestAttempt, 'uid' | 'completedAt'>
  ): Promise<void> {
    const path = `users/${uid}/attempts/${attempt.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'attempts', attempt.id), {
        id: attempt.id,
        uid,
        testId: attempt.testId,
        paperId: clampString(attempt.paperId, BLUEPRINT_LIMITS.ID_MAX),
        paperName: clampString(attempt.paperName, BLUEPRINT_LIMITS.PAPER_NAME_MAX),
        testTitle: clampString(attempt.testTitle, BLUEPRINT_LIMITS.TEST_TITLE_MAX),
        subjectId: clampString(attempt.subjectId, BLUEPRINT_LIMITS.ID_MAX),
        subjectName: clampString(attempt.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        totalQuestions: clampNumber(attempt.totalQuestions, 1, 200),
        totalMarks: clampNumber(attempt.totalMarks, 1, 1000),
        score: clampNumber(attempt.score, 0, 1000),
        correctCount: clampNumber(attempt.correctCount, 0, 200),
        wrongCount: clampNumber(attempt.wrongCount, 0, 200),
        skippedCount: clampNumber(attempt.skippedCount, 0, 200),
        accuracyPercent: clampNumber(attempt.accuracyPercent, 0, 100),
        durationSeconds: clampNumber(attempt.durationSeconds, 0, 36000),
        completedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async deleteAttempt(uid: string, attemptId: string): Promise<void> {
    const path = `users/${uid}/attempts/${attemptId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'attempts', attemptId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async logActivity(
    uid: string,
    activity: Omit<ActivityLog, 'uid' | 'createdAt'>
  ): Promise<void> {
    const path = `users/${uid}/activities/${activity.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'activities', activity.id), {
        id: activity.id,
        uid,
        actionType: activity.actionType,
        title: clampString(activity.title, BLUEPRINT_LIMITS.ACTIVITY_TITLE_MAX),
        detail: clampString(activity.detail, BLUEPRINT_LIMITS.ACTIVITY_DETAIL_MAX),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async clearCloudData(uid: string): Promise<void> {
    const collections = [
      'subjects',
      'papers',
      'pdfs',
      'questions',
      'tests',
      'attempts',
      'activities',
    ] as const;
    try {
      for (const colName of collections) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, colName), where('uid', '==', uid))
        );
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/*`);
    }
  },
};
