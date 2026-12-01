import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as firebaseUpdateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  clampNumber,
  clampString,
  clearLocalWorkspace,
  cloudApi,
  createEmptyWorkspace,
  createEntityId,
  ensureCloudUserRoot,
  getSavedTheme,
  loadLocalWorkspace,
  saveLocalTheme,
  saveLocalWorkspace,
  subscribeToCloudWorkspace,
  uploadPaperPdfToStorage,
} from '../lib/storage';
import {
  BLUEPRINT_LIMITS,
  type ActivityActionType,
  type ActivityLog,
  type ExtractedQuestionDraft,
  type NavPageId,
  type Paper,
  type PdfDocument,
  type Question,
  type Subject,
  type TestAttempt,
  type TestSession,
  type ThemeMode,
  type ToastMessage,
  type UserPreferences,
  type UserProfile,
  type WorkspaceSnapshot,
} from '../types/examify';

interface NavigationContextHint {
  subjectId?: string;
  paperId?: string;
  examYear?: string;
  sourceType?: Question['sourceType'];
  openCreateModal?: boolean;
}

const LETTER_TO_INDEX: Record<'A' | 'B' | 'C' | 'D', 0 | 1 | 2 | 3> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
};

interface ExamifyContextValue {
  activePage: NavPageId;
  navHint: NavigationContextHint | null;
  clearNavHint: () => void;
  navigateTo: (page: NavPageId, hint?: NavigationContextHint) => void;

  theme: ThemeMode;
  toggleTheme: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;

  user: User | null;
  authReady: boolean;
  isCloudSynced: boolean;
  isLoadingData: boolean;
  isAuthBusy: boolean;
  authSetupNotice: string | null;
  clearAuthSetupNotice: () => void;
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  hasLocalGuestData: boolean;
  syncLocalToCloud: () => Promise<void>;

  profile: UserProfile;
  preferences: UserPreferences;
  subjects: Subject[];
  papers: Paper[];
  pdfs: PdfDocument[];
  questions: Question[];
  tests: TestSession[];
  attempts: TestAttempt[];
  activities: ActivityLog[];

  activeTestId: string | null;
  setActiveTestId: (testId: string | null) => void;

  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  updateProfile: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'targetExam' | 'dailyGoalMinutes' | 'bio'>>
  ) => Promise<void>;
  updatePreferences: (
    patch: Partial<Omit<UserPreferences, 'uid' | 'updatedAt'>>
  ) => Promise<void>;

  addSubject: (
    input: Pick<Subject, 'name' | 'code' | 'description' | 'color' | 'targetQuestions'>
  ) => Promise<Subject>;
  updateSubject: (
    subjectId: string,
    patch: Pick<Subject, 'name' | 'code' | 'description' | 'color' | 'targetQuestions'>
  ) => Promise<void>;
  deleteSubject: (subjectId: string) => Promise<void>;

  saveExtractedPaper: (input: {
    subjectId: string;
    subjectName: string;
    paperName: string;
    examYear: string;
    notes: string;
    file: File | null;
    fileName: string;
    fileSizeBytes: number;
    hasAnswerKey: boolean;
    extractedQuestions: ExtractedQuestionDraft[];
  }) => Promise<Paper>;
  deletePaper: (paperId: string) => Promise<void>;

  addPdf: (input: Omit<PdfDocument, 'id' | 'uid' | 'createdAt'>) => Promise<PdfDocument>;
  deletePdf: (pdfId: string) => Promise<void>;

  addQuestion: (
    input: Omit<Question, 'id' | 'uid' | 'wrongCount' | 'resolved' | 'createdAt' | 'updatedAt'>
  ) => Promise<Question>;
  updateQuestion: (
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
  ) => Promise<void>;
  deleteQuestion: (questionId: string) => Promise<void>;
  recordPracticeAnswer: (questionId: string, isCorrect: boolean) => Promise<void>;
  markWrongQuestionResolved: (questionId: string, resolved: boolean) => Promise<void>;

  createTest: (
    input: Omit<TestSession, 'id' | 'uid' | 'status' | 'createdAt' | 'updatedAt'>
  ) => Promise<TestSession>;
  startPaperTest: (paperId: string, durationMinutes?: number) => Promise<TestSession>;
  startTestSession: (testId: string) => Promise<void>;
  submitTestAttempt: (params: {
    testId: string;
    answers: Record<string, number | null>;
    durationSeconds: number;
  }) => Promise<TestAttempt>;
  deleteTest: (testId: string) => Promise<void>;
  deleteAttempt: (attemptId: string) => Promise<void>;

  clearAllWorkspaceData: () => Promise<void>;
  exportWorkspaceJson: () => void;
}

const ExamifyContext = createContext<ExamifyContextValue | null>(null);

function formatAuthError(error: unknown): { message: string; setupNotice: string | null } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : 'Authentication failed.';

  if (code === 'auth/operation-not-allowed') {
    return {
      message: 'Email/Password sign-in is not enabled in Firebase Authentication yet.',
      setupNotice:
        'Enable Email/Password in Firebase Console -> Authentication -> Sign-in method -> Email/Password, then try registering or signing in again.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return { message: 'An account with this email already exists. Try logging in.', setupNotice: null };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { message: 'Invalid email or password.', setupNotice: null };
  }
  if (code === 'auth/weak-password') {
    return { message: 'Password must be at least 6 characters long.', setupNotice: null };
  }
  if (code === 'auth/invalid-email') {
    return { message: 'Please enter a valid email address.', setupNotice: null };
  }
  return { message: msg, setupNotice: null };
}

export const ExamifyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [navHint, setNavHint] = useState<NavigationContextHint | null>(null);
  const [activeTestId, setActiveTestId] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => getSavedTheme());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authSetupNotice, setAuthSetupNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => loadLocalWorkspace());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [hasLocalGuestData, setHasLocalGuestData] = useState<boolean>(() => {
    const local = loadLocalWorkspace();
    return (
      local.subjects.length > 0 ||
      local.papers.length > 0 ||
      local.pdfs.length > 0 ||
      local.questions.length > 0 ||
      local.tests.length > 0 ||
      local.attempts.length > 0
    );
  });

  const isCloudSynced = Boolean(user);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = createEntityId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAuthSetupNotice = useCallback(() => {
    setAuthSetupNotice(null);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveLocalTheme(theme);
  }, [theme]);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        setIsLoadingData(true);
        try {
          await ensureCloudUserRoot(
            firebaseUser.uid,
            firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Student',
            firebaseUser.email || ''
          );

          const emptyCloud = createEmptyWorkspace(firebaseUser.uid);
          setWorkspace(emptyCloud);

          unsubCloud = subscribeToCloudWorkspace(firebaseUser.uid, {
            onProfile: (profile) => setWorkspace((prev) => ({ ...prev, profile })),
            onPreferences: (preferences) => {
              setWorkspace((prev) => ({ ...prev, preferences }));
              setTheme(preferences.theme);
            },
            onSubjects: (subjects) => setWorkspace((prev) => ({ ...prev, subjects })),
            onPapers: (papers) => setWorkspace((prev) => ({ ...prev, papers })),
            onPdfs: (pdfs) => setWorkspace((prev) => ({ ...prev, pdfs })),
            onQuestions: (questions) => setWorkspace((prev) => ({ ...prev, questions })),
            onTests: (tests) => setWorkspace((prev) => ({ ...prev, tests })),
            onAttempts: (attempts) => setWorkspace((prev) => ({ ...prev, attempts })),
            onActivities: (activities) => setWorkspace((prev) => ({ ...prev, activities })),
            onError: (err) => {
              pushToast({
                type: 'error',
                title: 'Cloud sync error',
                description: err.message,
              });
            },
          });

          const local = loadLocalWorkspace();
          setHasLocalGuestData(
            local.subjects.length > 0 ||
              local.papers.length > 0 ||
              local.pdfs.length > 0 ||
              local.questions.length > 0 ||
              local.tests.length > 0 ||
              local.attempts.length > 0
          );
        } catch (err) {
          pushToast({
            type: 'error',
            title: 'Failed to connect cloud workspace',
            description: err instanceof Error ? err.message : 'Please try again.',
          });
        } finally {
          setIsLoadingData(false);
        }
      } else {
        const local = loadLocalWorkspace();
        setWorkspace(local);
        setTheme(getSavedTheme());
        setHasLocalGuestData(
          local.subjects.length > 0 ||
            local.papers.length > 0 ||
            local.pdfs.length > 0 ||
            local.questions.length > 0 ||
            local.tests.length > 0 ||
            local.attempts.length > 0
        );
        setIsLoadingData(false);
      }
    });

    return () => {
      if (unsubCloud) unsubCloud();
      unsubAuth();
    };
  }, [pushToast]);

  const mutateLocal = useCallback((updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      saveLocalWorkspace(next);
      setHasLocalGuestData(
        next.subjects.length > 0 ||
          next.papers.length > 0 ||
          next.pdfs.length > 0 ||
          next.questions.length > 0 ||
          next.tests.length > 0 ||
          next.attempts.length > 0
      );
      return next;
    });
  }, []);

  const recordActivity = useCallback(
    async (actionType: ActivityActionType, title: string, detail: string) => {
      const activity: ActivityLog = {
        id: createEntityId('act'),
        uid: user?.uid ?? 'local_learner',
        actionType,
        title: clampString(title, BLUEPRINT_LIMITS.ACTIVITY_TITLE_MAX),
        detail: clampString(detail, BLUEPRINT_LIMITS.ACTIVITY_DETAIL_MAX),
        createdAt: new Date().toISOString(),
      };
      if (isCloudSynced && user) {
        await cloudApi.logActivity(user.uid, activity);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          activities: [activity, ...prev.activities].slice(0, 60),
        }));
      }
    },
    [isCloudSynced, user, mutateLocal]
  );

  const navigateTo = useCallback((page: NavPageId, hint?: NavigationContextHint) => {
    setActivePage(page);
    setNavHint(hint ?? null);
  }, []);

  const clearNavHint = useCallback(() => {
    setNavHint(null);
  }, []);

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      setTheme(mode);
      saveLocalTheme(mode);
      if (isCloudSynced && user) {
        await cloudApi.updatePreferences(user.uid, { theme: mode });
      } else {
        mutateLocal((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            theme: mode,
            updatedAt: new Date().toISOString(),
          },
        }));
      }
    },
    [isCloudSynced, user, mutateLocal]
  );

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    await setThemeMode(next);
  }, [theme, setThemeMode]);

  const signInWithGoogle = useCallback(async () => {
    setIsAuthBusy(true);
    setAuthSetupNotice(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      pushToast({
        type: 'success',
        title: `Signed in as ${result.user.displayName || result.user.email || 'Student'}`,
        description: 'Your EXAMIFY workspace is now synced with your account.',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to complete sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        pushToast({ type: 'error', title: 'Sign-in failed', description: msg });
      }
    } finally {
      setIsAuthBusy(false);
    }
  }, [pushToast]);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      setIsAuthBusy(true);
      setAuthSetupNotice(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = clampString(name, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || 'Student';
        await firebaseUpdateProfile(cred.user, { displayName: trimmedName });
        await ensureCloudUserRoot(cred.user.uid, trimmedName, cred.user.email || email.trim());
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Optional verification email failure shouldn't block signup
        }
        pushToast({
          type: 'success',
          title: `Account created for ${trimmedName}`,
          description: 'Your personal EXAMIFY workspace is active and synced.',
        });
      } catch (error) {
        const { message, setupNotice } = formatAuthError(error);
        if (setupNotice) setAuthSetupNotice(setupNotice);
        pushToast({ type: 'error', title: 'Registration failed', description: message });
        throw new Error(message);
      } finally {
        setIsAuthBusy(false);
      }
    },
    [pushToast]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setIsAuthBusy(true);
      setAuthSetupNotice(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        pushToast({
          type: 'success',
          title: `Welcome back, ${cred.user.displayName || cred.user.email || 'Student'}`,
          description: 'Loaded your synced subjects, papers, and test history.',
        });
      } catch (error) {
        const { message, setupNotice } = formatAuthError(error);
        if (setupNotice) setAuthSetupNotice(setupNotice);
        pushToast({ type: 'error', title: 'Login failed', description: message });
        throw new Error(message);
      } finally {
        setIsAuthBusy(false);
      }
    },
    [pushToast]
  );

  const sendPasswordReset = useCallback(
    async (email: string) => {
      setIsAuthBusy(true);
      setAuthSetupNotice(null);
      try {
        await sendPasswordResetEmail(auth, email.trim());
        pushToast({
          type: 'success',
          title: 'Password reset email sent',
          description: `Check ${email.trim()} for a reset link.`,
        });
      } catch (error) {
        const { message, setupNotice } = formatAuthError(error);
        if (setupNotice) setAuthSetupNotice(setupNotice);
        pushToast({ type: 'error', title: 'Reset failed', description: message });
        throw new Error(message);
      } finally {
        setIsAuthBusy(false);
      }
    },
    [pushToast]
  );

  const signOutUser = useCallback(async () => {
    setIsAuthBusy(true);
    try {
      await signOut(auth);
      setActiveTestId(null);
      pushToast({
        type: 'info',
        title: 'Signed out',
        description: 'Switched back to local browser workspace.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Sign-out failed',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setIsAuthBusy(false);
    }
  }, [pushToast]);

  const syncLocalToCloud = useCallback(async () => {
    if (!isCloudSynced || !user) return;
    const local = loadLocalWorkspace();
    setIsLoadingData(true);
    try {
      for (const s of local.subjects) {
        await cloudApi.createSubject(user.uid, {
          id: s.id,
          name: s.name,
          code: s.code,
          description: s.description,
          color: s.color,
          targetQuestions: s.targetQuestions,
        });
      }
      for (const p of local.papers) {
        await cloudApi.createPaper(user.uid, {
          id: p.id,
          subjectId: p.subjectId,
          subjectName: p.subjectName,
          paperName: p.paperName,
          fileName: p.fileName,
          fileSizeBytes: p.fileSizeBytes,
          pdfUrl: p.pdfUrl,
          totalQuestions: p.totalQuestions,
          hasAnswerKey: p.hasAnswerKey,
          extractionStatus: p.extractionStatus,
          examYear: p.examYear,
          notes: p.notes,
        });
      }
      for (const p of local.pdfs) {
        await cloudApi.createPdf(user.uid, {
          id: p.id,
          fileName: p.fileName,
          fileSizeBytes: p.fileSizeBytes,
          subjectId: p.subjectId,
          subjectName: p.subjectName,
          examYear: p.examYear,
          notes: p.notes,
          extractionStatus: p.extractionStatus,
        });
      }
      await cloudApi.batchCreateQuestions(
        user.uid,
        local.questions.map((q) => ({
          id: q.id,
          paperId: q.paperId,
          questionNumber: q.questionNumber,
          subjectId: q.subjectId,
          subjectName: q.subjectName,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          answerConfidence: q.answerConfidence,
          needsReview: q.needsReview,
          explanation: q.explanation,
          difficulty: q.difficulty,
          sourceType: q.sourceType,
          examYear: q.examYear,
          wrongCount: q.wrongCount,
          resolved: q.resolved,
        }))
      );
      for (const t of local.tests) {
        await cloudApi.createTest(user.uid, {
          id: t.id,
          paperId: t.paperId,
          paperName: t.paperName,
          title: t.title,
          subjectId: t.subjectId,
          subjectName: t.subjectName,
          questionIds: t.questionIds,
          durationMinutes: t.durationMinutes,
          mode: t.mode,
          status: t.status,
        });
      }
      for (const a of local.attempts) {
        await cloudApi.createAttempt(user.uid, {
          id: a.id,
          testId: a.testId,
          paperId: a.paperId,
          paperName: a.paperName,
          testTitle: a.testTitle,
          subjectId: a.subjectId,
          subjectName: a.subjectName,
          totalQuestions: a.totalQuestions,
          totalMarks: a.totalMarks,
          score: a.score,
          correctCount: a.correctCount,
          wrongCount: a.wrongCount,
          skippedCount: a.skippedCount,
          accuracyPercent: a.accuracyPercent,
          durationSeconds: a.durationSeconds,
        });
      }
      clearLocalWorkspace();
      setHasLocalGuestData(false);
      pushToast({
        type: 'success',
        title: 'Local data synced',
        description: 'Your browser workspace items were uploaded to your cloud account.',
      });
    } catch (error) {
      pushToast({
        type: 'error',
        title: 'Sync failed',
        description: error instanceof Error ? error.message : 'Unable to sync local items.',
      });
    } finally {
      setIsLoadingData(false);
    }
  }, [isCloudSynced, user, pushToast]);

  const updateProfile = useCallback(
    async (
      patch: Partial<Pick<UserProfile, 'displayName' | 'targetExam' | 'dailyGoalMinutes' | 'bio'>>
    ) => {
      const nextDisplay =
        patch.displayName !== undefined
          ? clampString(patch.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || 'Student'
          : workspace.profile.displayName;
      const nextTarget =
        patch.targetExam !== undefined
          ? clampString(patch.targetExam, BLUEPRINT_LIMITS.TARGET_EXAM_MAX)
          : workspace.profile.targetExam;
      const nextGoal =
        patch.dailyGoalMinutes !== undefined
          ? clampNumber(
              patch.dailyGoalMinutes,
              BLUEPRINT_LIMITS.DAILY_GOAL_MIN,
              BLUEPRINT_LIMITS.DAILY_GOAL_MAX
            )
          : workspace.profile.dailyGoalMinutes;
      const nextBio =
        patch.bio !== undefined
          ? clampString(patch.bio, BLUEPRINT_LIMITS.BIO_MAX)
          : workspace.profile.bio;

      if (isCloudSynced && user) {
        await cloudApi.updateProfile(user.uid, {
          displayName: nextDisplay,
          targetExam: nextTarget,
          dailyGoalMinutes: nextGoal,
          bio: nextBio,
        });
      } else {
        mutateLocal((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            displayName: nextDisplay,
            targetExam: nextTarget,
            dailyGoalMinutes: nextGoal,
            bio: nextBio,
            updatedAt: new Date().toISOString(),
          },
        }));
      }
      pushToast({ type: 'success', title: 'Profile updated' });
    },
    [isCloudSynced, user, workspace.profile, mutateLocal, pushToast]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<Omit<UserPreferences, 'uid' | 'updatedAt'>>) => {
      if (patch.theme) {
        setTheme(patch.theme);
        saveLocalTheme(patch.theme);
      }
      if (isCloudSynced && user) {
        await cloudApi.updatePreferences(user.uid, patch);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        }));
      }
      pushToast({ type: 'success', title: 'Settings saved' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const addSubject = useCallback(
    async (input: Pick<Subject, 'name' | 'code' | 'description' | 'color' | 'targetQuestions'>) => {
      const now = new Date().toISOString();
      const subject: Subject = {
        id: createEntityId('sub'),
        uid: user?.uid ?? 'local_learner',
        name: clampString(input.name, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        code: clampString(input.code, BLUEPRINT_LIMITS.SUBJECT_CODE_MAX),
        description: clampString(input.description, BLUEPRINT_LIMITS.SUBJECT_DESC_MAX),
        color: clampString(input.color, BLUEPRINT_LIMITS.SUBJECT_COLOR_MAX) || '#0F2744',
        targetQuestions: clampNumber(
          input.targetQuestions,
          BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN,
          BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX
        ),
        createdAt: now,
        updatedAt: now,
      };
      if (isCloudSynced && user) {
        await cloudApi.createSubject(user.uid, subject);
      } else {
        mutateLocal((prev) => ({ ...prev, subjects: [subject, ...prev.subjects] }));
      }
      await recordActivity(
        'subject_added',
        `Added subject: ${subject.name}`,
        `Target ${subject.targetQuestions} questions`
      );
      pushToast({ type: 'success', title: 'Subject added', description: subject.name });
      return subject;
    },
    [isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const updateSubject = useCallback(
    async (
      subjectId: string,
      patch: Pick<Subject, 'name' | 'code' | 'description' | 'color' | 'targetQuestions'>
    ) => {
      if (isCloudSynced && user) {
        await cloudApi.updateSubject(user.uid, subjectId, patch);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          subjects: prev.subjects.map((s) =>
            s.id === subjectId
              ? {
                  ...s,
                  name: clampString(patch.name, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
                  code: clampString(patch.code, BLUEPRINT_LIMITS.SUBJECT_CODE_MAX),
                  description: clampString(patch.description, BLUEPRINT_LIMITS.SUBJECT_DESC_MAX),
                  color: clampString(patch.color, BLUEPRINT_LIMITS.SUBJECT_COLOR_MAX),
                  targetQuestions: clampNumber(
                    patch.targetQuestions,
                    BLUEPRINT_LIMITS.TARGET_QUESTIONS_MIN,
                    BLUEPRINT_LIMITS.TARGET_QUESTIONS_MAX
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : s
          ),
        }));
      }
      pushToast({ type: 'success', title: 'Subject updated' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      if (isCloudSynced && user) {
        await cloudApi.deleteSubject(user.uid, subjectId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          subjects: prev.subjects.filter((s) => s.id !== subjectId),
        }));
      }
      pushToast({ type: 'success', title: 'Subject deleted' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const saveExtractedPaper = useCallback(
    async (input: {
      subjectId: string;
      subjectName: string;
      paperName: string;
      examYear: string;
      notes: string;
      file: File | null;
      fileName: string;
      fileSizeBytes: number;
      hasAnswerKey: boolean;
      extractedQuestions: ExtractedQuestionDraft[];
    }) => {
      const now = new Date().toISOString();
      const paperId = createEntityId('pap');
      const uid = user?.uid ?? 'local_learner';

      let pdfUrl = '';
      if (isCloudSynced && user && input.file) {
        const uploadRes = await uploadPaperPdfToStorage(user.uid, paperId, input.file);
        pdfUrl = uploadRes.pdfUrl;
        if (uploadRes.storageWarning) {
          pushToast({
            type: 'info',
            title: 'PDF saved without Storage bucket',
            description: uploadRes.storageWarning,
          });
        }
      }

      const anyReview = input.extractedQuestions.some((q) => q.needsReview || !q.correctAnswer);
      const anyAnswer = input.extractedQuestions.some((q) => Boolean(q.correctAnswer));

      const paper: Paper = {
        id: paperId,
        uid,
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        paperName: clampString(input.paperName, BLUEPRINT_LIMITS.PAPER_NAME_MAX),
        fileName: clampString(input.fileName, BLUEPRINT_LIMITS.PDF_NAME_MAX),
        fileSizeBytes: clampNumber(input.fileSizeBytes, 1, BLUEPRINT_LIMITS.PDF_MAX_BYTES),
        pdfUrl,
        totalQuestions: input.extractedQuestions.length,
        hasAnswerKey: input.hasAnswerKey || anyAnswer,
        extractionStatus: anyReview ? 'needs_review' : 'extracted',
        examYear: clampString(input.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        notes: clampString(input.notes, BLUEPRINT_LIMITS.PDF_NOTES_MAX),
        createdAt: now,
        updatedAt: now,
      };

      const mappedQuestions: Question[] = input.extractedQuestions.map((draft, idx) => {
        const correctIdx: -1 | 0 | 1 | 2 | 3 =
          draft.correctAnswer && draft.correctAnswer in LETTER_TO_INDEX
            ? LETTER_TO_INDEX[draft.correctAnswer]
            : -1;
        return {
          id: createEntityId('q'),
          uid,
          paperId,
          questionNumber: draft.questionNumber > 0 ? draft.questionNumber : idx + 1,
          subjectId: paper.subjectId,
          subjectName: paper.subjectName,
          prompt: clampString(draft.questionText, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX) || `Question ${idx + 1}`,
          options: [
            clampString(draft.optionA, BLUEPRINT_LIMITS.OPTION_MAX),
            clampString(draft.optionB, BLUEPRINT_LIMITS.OPTION_MAX),
            clampString(draft.optionC, BLUEPRINT_LIMITS.OPTION_MAX),
            clampString(draft.optionD, BLUEPRINT_LIMITS.OPTION_MAX),
          ],
          correctIndex: correctIdx,
          answerConfidence: correctIdx === -1 ? 'uncertain' : draft.answerConfidence,
          needsReview: draft.needsReview || correctIdx === -1,
          explanation: clampString(draft.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
          difficulty: 'medium',
          sourceType: 'pyq',
          examYear: paper.examYear,
          wrongCount: 0,
          resolved: false,
          createdAt: now,
          updatedAt: now,
        };
      });

      if (isCloudSynced && user) {
        await cloudApi.createPaper(user.uid, paper);
        await cloudApi.batchCreateQuestions(user.uid, mappedQuestions);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          papers: [paper, ...prev.papers],
          questions: [...mappedQuestions, ...prev.questions],
        }));
      }

      await recordActivity(
        'paper_saved',
        `Saved paper: ${paper.paperName}`,
        `${paper.subjectName} · ${mappedQuestions.length} questions`
      );
      pushToast({
        type: 'success',
        title: `Saved "${paper.paperName}"`,
        description: `${mappedQuestions.length} questions added under ${paper.subjectName}.`,
      });
      return paper;
    },
    [isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const deletePaper = useCallback(
    async (paperId: string) => {
      if (isCloudSynced && user) {
        await cloudApi.deletePaper(user.uid, paperId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          papers: prev.papers.filter((p) => p.id !== paperId),
          questions: prev.questions.filter((q) => q.paperId !== paperId),
        }));
      }
      pushToast({ type: 'success', title: 'Paper and linked questions deleted' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const addPdf = useCallback(
    async (input: Omit<PdfDocument, 'id' | 'uid' | 'createdAt'>) => {
      const pdf: PdfDocument = {
        id: createEntityId('pdf'),
        uid: user?.uid ?? 'local_learner',
        fileName: clampString(input.fileName, BLUEPRINT_LIMITS.PDF_NAME_MAX),
        fileSizeBytes: clampNumber(input.fileSizeBytes, 1, BLUEPRINT_LIMITS.PDF_MAX_BYTES),
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName || 'Unassigned', BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        examYear: clampString(input.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        notes: clampString(input.notes, BLUEPRINT_LIMITS.PDF_NOTES_MAX),
        extractionStatus: input.extractionStatus,
        createdAt: new Date().toISOString(),
      };
      if (isCloudSynced && user) {
        await cloudApi.createPdf(user.uid, pdf);
      } else {
        mutateLocal((prev) => ({ ...prev, pdfs: [pdf, ...prev.pdfs] }));
      }
      await recordActivity(
        'pdf_uploaded',
        `Indexed PDF: ${pdf.fileName}`,
        pdf.subjectName ? `Linked to ${pdf.subjectName}` : 'Saved to library'
      );
      pushToast({ type: 'success', title: 'PDF indexed', description: pdf.fileName });
      return pdf;
    },
    [isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const deletePdf = useCallback(
    async (pdfId: string) => {
      if (isCloudSynced && user) {
        await cloudApi.deletePdf(user.uid, pdfId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          pdfs: prev.pdfs.filter((p) => p.id !== pdfId),
        }));
      }
      pushToast({ type: 'success', title: 'PDF removed' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const addQuestion = useCallback(
    async (
      input: Omit<Question, 'id' | 'uid' | 'wrongCount' | 'resolved' | 'createdAt' | 'updatedAt'>
    ) => {
      const now = new Date().toISOString();
      const question: Question = {
        id: createEntityId('q'),
        uid: user?.uid ?? 'local_learner',
        paperId: input.paperId || '',
        questionNumber: input.questionNumber ?? 0,
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        prompt: clampString(input.prompt, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX),
        options: input.options.map((o) => clampString(o, BLUEPRINT_LIMITS.OPTION_MAX)) as [
          string,
          string,
          string,
          string,
        ],
        correctIndex: input.correctIndex,
        answerConfidence: input.answerConfidence ?? 'manual',
        needsReview: Boolean(input.needsReview ?? input.correctIndex === -1),
        explanation: clampString(input.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
        difficulty: input.difficulty,
        sourceType: input.sourceType,
        examYear: clampString(input.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
        wrongCount: 0,
        resolved: false,
        createdAt: now,
        updatedAt: now,
      };
      if (isCloudSynced && user) {
        await cloudApi.createQuestion(user.uid, question);
      } else {
        mutateLocal((prev) => ({ ...prev, questions: [question, ...prev.questions] }));
      }
      await recordActivity(
        'question_added',
        `Added ${question.sourceType.toUpperCase()} question`,
        `${question.subjectName}${question.examYear ? ` · ${question.examYear}` : ''}`
      );
      pushToast({ type: 'success', title: 'Question added to bank' });
      return question;
    },
    [isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const updateQuestion = useCallback(
    async (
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
    ) => {
      if (isCloudSynced && user) {
        await cloudApi.updateQuestionContent(user.uid, questionId, patch);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === questionId
              ? {
                  ...q,
                  paperId: patch.paperId,
                  questionNumber: patch.questionNumber,
                  subjectId: patch.subjectId,
                  subjectName: clampString(patch.subjectName, BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
                  prompt: clampString(patch.prompt, BLUEPRINT_LIMITS.QUESTION_PROMPT_MAX),
                  options: patch.options.map((o) => clampString(o, BLUEPRINT_LIMITS.OPTION_MAX)) as [
                    string,
                    string,
                    string,
                    string,
                  ],
                  correctIndex: patch.correctIndex,
                  answerConfidence: patch.answerConfidence,
                  needsReview: patch.needsReview,
                  explanation: clampString(patch.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
                  difficulty: patch.difficulty,
                  sourceType: patch.sourceType,
                  examYear: clampString(patch.examYear, BLUEPRINT_LIMITS.EXAM_YEAR_MAX),
                  updatedAt: new Date().toISOString(),
                }
              : q
          ),
        }));
      }
      pushToast({ type: 'success', title: 'Question updated' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const deleteQuestion = useCallback(
    async (questionId: string) => {
      if (isCloudSynced && user) {
        await cloudApi.deleteQuestion(user.uid, questionId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          questions: prev.questions.filter((q) => q.id !== questionId),
        }));
      }
      pushToast({ type: 'success', title: 'Question deleted' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const recordPracticeAnswer = useCallback(
    async (questionId: string, isCorrect: boolean) => {
      const target = workspace.questions.find((q) => q.id === questionId);
      if (!target) return;
      if (!isCorrect && workspace.preferences.autoAddWrongQuestions) {
        const nextWrong = target.wrongCount + 1;
        if (isCloudSynced && user) {
          await cloudApi.updateQuestionWrongState(user.uid, questionId, nextWrong, false);
        } else {
          mutateLocal((prev) => ({
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === questionId
                ? { ...q, wrongCount: nextWrong, resolved: false, updatedAt: new Date().toISOString() }
                : q
            ),
          }));
        }
      }
    },
    [workspace.questions, workspace.preferences.autoAddWrongQuestions, isCloudSynced, user, mutateLocal]
  );

  const markWrongQuestionResolved = useCallback(
    async (questionId: string, resolved: boolean) => {
      const target = workspace.questions.find((q) => q.id === questionId);
      if (!target) return;
      const nextWrongCount = target.wrongCount === 0 && !resolved ? 1 : target.wrongCount;
      if (isCloudSynced && user) {
        await cloudApi.updateQuestionWrongState(user.uid, questionId, nextWrongCount, resolved);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === questionId
              ? { ...q, wrongCount: nextWrongCount, resolved, updatedAt: new Date().toISOString() }
              : q
          ),
        }));
      }
      if (resolved) {
        await recordActivity('wrong_resolved', 'Resolved wrong question', target.subjectName);
        pushToast({ type: 'success', title: 'Marked as resolved' });
      }
    },
    [workspace.questions, isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const createTest = useCallback(
    async (input: Omit<TestSession, 'id' | 'uid' | 'status' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const test: TestSession = {
        id: createEntityId('tst'),
        uid: user?.uid ?? 'local_learner',
        paperId: input.paperId || '',
        paperName: clampString(input.paperName || '', BLUEPRINT_LIMITS.PAPER_NAME_MAX),
        title: clampString(input.title, BLUEPRINT_LIMITS.TEST_TITLE_MAX),
        subjectId: input.subjectId,
        subjectName: clampString(input.subjectName || 'Mixed Subjects', BLUEPRINT_LIMITS.SUBJECT_NAME_MAX),
        questionIds: input.questionIds.slice(0, BLUEPRINT_LIMITS.TEST_QUESTIONS_MAX),
        durationMinutes: clampNumber(
          input.durationMinutes,
          BLUEPRINT_LIMITS.DURATION_MIN,
          BLUEPRINT_LIMITS.DURATION_MAX
        ),
        mode: input.mode,
        status: 'ready',
        createdAt: now,
        updatedAt: now,
      };
      if (isCloudSynced && user) {
        await cloudApi.createTest(user.uid, test);
      } else {
        mutateLocal((prev) => ({ ...prev, tests: [test, ...prev.tests] }));
      }
      await recordActivity(
        'test_created',
        `Created test: ${test.title}`,
        `${test.questionIds.length} questions · ${test.durationMinutes} min`
      );
      pushToast({ type: 'success', title: 'Test created', description: test.title });
      return test;
    },
    [isCloudSynced, user, mutateLocal, recordActivity, pushToast]
  );

  const startTestSession = useCallback(
    async (testId: string) => {
      const test = workspace.tests.find((t) => t.id === testId);
      if (!test) return;
      if (test.status === 'ready') {
        if (isCloudSynced && user) {
          await cloudApi.updateTestStatus(user.uid, testId, 'in_progress');
        } else {
          mutateLocal((prev) => ({
            ...prev,
            tests: prev.tests.map((t) =>
              t.id === testId ? { ...t, status: 'in_progress', updatedAt: new Date().toISOString() } : t
            ),
          }));
        }
      }
      setActiveTestId(testId);
      setActivePage('create-test');
    },
    [workspace.tests, isCloudSynced, user, mutateLocal]
  );

  const startPaperTest = useCallback(
    async (paperId: string, durationMinutes?: number) => {
      const paper = workspace.papers.find((p) => p.id === paperId);
      if (!paper) {
        throw new Error('Selected PDF paper was not found.');
      }

      const paperQuestions = workspace.questions
        .filter((q) => q.paperId === paper.id)
        .sort((a, b) => a.questionNumber - b.questionNumber);

      if (paperQuestions.length === 0) {
        throw new Error('No questions are linked to this PDF paper.');
      }

      const now = new Date().toISOString();
      const test: TestSession = {
        id: createEntityId('tst'),
        uid: user?.uid ?? 'local_learner',
        paperId: paper.id,
        paperName: paper.paperName,
        title: paper.paperName,
        subjectId: paper.subjectId,
        subjectName: paper.subjectName,
        questionIds: paperQuestions.map((q) => q.id),
        durationMinutes: clampNumber(
          durationMinutes ?? Math.max(10, paperQuestions.length),
          BLUEPRINT_LIMITS.DURATION_MIN,
          BLUEPRINT_LIMITS.DURATION_MAX
        ),
        mode: 'paper_test',
        status: 'in_progress',
        createdAt: now,
        updatedAt: now,
      };

      if (isCloudSynced && user) {
        await cloudApi.createTest(user.uid, test);
      } else {
        mutateLocal((prev) => ({ ...prev, tests: [test, ...prev.tests] }));
      }

      await recordActivity(
        'test_created',
        `Started paper test: ${paper.paperName}`,
        `${paper.subjectName} · ${paperQuestions.length} questions`
      );
      setActiveTestId(test.id);
      setActivePage('create-test');
      return test;
    },
    [workspace.papers, workspace.questions, isCloudSynced, user, mutateLocal, recordActivity]
  );

  const submitTestAttempt = useCallback(
    async ({
      testId,
      answers,
      durationSeconds,
    }: {
      testId: string;
      answers: Record<string, number | null>;
      durationSeconds: number;
    }) => {
      const test = workspace.tests.find((t) => t.id === testId);
      if (!test) {
        throw new Error('Test session not found.');
      }

      const testQuestions = test.questionIds
        .map((id) => workspace.questions.find((q) => q.id === id))
        .filter((q): q is Question => Boolean(q));

      let correctCount = 0;
      let wrongCount = 0;
      let skippedCount = 0;
      let gradableCount = 0;
      const wrongIds: string[] = [];

      testQuestions.forEach((q) => {
        const chosen = answers[q.id];
        if (q.correctIndex >= 0 && q.correctIndex <= 3) {
          gradableCount += 1;
        }
        if (chosen === undefined || chosen === null) {
          skippedCount += 1;
        } else if (q.correctIndex === -1) {
          // Answer key missing in source PDF; do not mark wrong
          skippedCount += 1;
        } else if (chosen === q.correctIndex) {
          correctCount += 1;
        } else {
          wrongCount += 1;
          wrongIds.push(q.id);
        }
      });

      const totalQuestions = Math.max(1, testQuestions.length);
      const totalMarks = Math.max(1, gradableCount || totalQuestions);
      const score = correctCount;
      const accuracyPercent = Math.round((correctCount / totalMarks) * 100);

      const attempt: TestAttempt = {
        id: createEntityId('att'),
        uid: user?.uid ?? 'local_learner',
        testId: test.id,
        paperId: test.paperId || '',
        paperName: test.paperName || test.title,
        testTitle: test.title,
        subjectId: test.subjectId,
        subjectName: test.subjectName,
        totalQuestions,
        totalMarks,
        score,
        correctCount,
        wrongCount,
        skippedCount,
        accuracyPercent,
        durationSeconds: clampNumber(durationSeconds, 0, 36000),
        completedAt: new Date().toISOString(),
      };

      if (isCloudSynced && user) {
        await cloudApi.createAttempt(user.uid, attempt);
        if (test.status !== 'completed') {
          await cloudApi.updateTestStatus(user.uid, test.id, 'completed');
        }
        if (workspace.preferences.autoAddWrongQuestions) {
          for (const qId of wrongIds) {
            const q = workspace.questions.find((item) => item.id === qId);
            if (q) {
              await cloudApi.updateQuestionWrongState(user.uid, q.id, q.wrongCount + 1, false);
            }
          }
        }
      } else {
        mutateLocal((prev) => ({
          ...prev,
          attempts: [attempt, ...prev.attempts],
          tests: prev.tests.map((t) =>
            t.id === test.id
              ? { ...t, status: 'completed', updatedAt: new Date().toISOString() }
              : t
          ),
          questions: prev.preferences.autoAddWrongQuestions
            ? prev.questions.map((q) =>
                wrongIds.includes(q.id)
                  ? {
                      ...q,
                      wrongCount: q.wrongCount + 1,
                      resolved: false,
                      updatedAt: new Date().toISOString(),
                    }
                  : q
              )
            : prev.questions,
        }));
      }

      await recordActivity(
        'test_completed',
        `Completed: ${test.title}`,
        `${correctCount}/${totalMarks} correct (${accuracyPercent}%)`
      );
      pushToast({
        type: 'success',
        title: 'Test submitted',
        description: `Scored ${correctCount}/${totalMarks} (${accuracyPercent}% accuracy)`,
      });

      return attempt;
    },
    [
      workspace.tests,
      workspace.questions,
      workspace.preferences.autoAddWrongQuestions,
      isCloudSynced,
      user,
      mutateLocal,
      recordActivity,
      pushToast,
    ]
  );

  const deleteTest = useCallback(
    async (testId: string) => {
      if (activeTestId === testId) setActiveTestId(null);
      if (isCloudSynced && user) {
        await cloudApi.deleteTest(user.uid, testId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          tests: prev.tests.filter((t) => t.id !== testId),
        }));
      }
      pushToast({ type: 'success', title: 'Test deleted' });
    },
    [activeTestId, isCloudSynced, user, mutateLocal, pushToast]
  );

  const deleteAttempt = useCallback(
    async (attemptId: string) => {
      if (isCloudSynced && user) {
        await cloudApi.deleteAttempt(user.uid, attemptId);
      } else {
        mutateLocal((prev) => ({
          ...prev,
          attempts: prev.attempts.filter((a) => a.id !== attemptId),
        }));
      }
      pushToast({ type: 'success', title: 'Attempt record deleted' });
    },
    [isCloudSynced, user, mutateLocal, pushToast]
  );

  const clearAllWorkspaceData = useCallback(async () => {
    setActiveTestId(null);
    if (isCloudSynced && user) {
      await cloudApi.clearCloudData(user.uid);
    } else {
      const empty = clearLocalWorkspace();
      setWorkspace(empty);
      setHasLocalGuestData(false);
    }
    pushToast({
      type: 'info',
      title: 'Workspace cleared',
      description: 'All subjects, papers, PDFs, questions, tests, and history have been removed.',
    });
  }, [isCloudSynced, user, pushToast]);

  const exportWorkspaceJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'EXAMIFY – Smart Test & PYQ Practice',
      data: workspace,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `examify-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({ type: 'success', title: 'Backup exported' });
  }, [workspace, pushToast]);

  const value = useMemo<ExamifyContextValue>(
    () => ({
      activePage,
      navHint,
      clearNavHint,
      navigateTo,
      theme,
      toggleTheme,
      setThemeMode,
      user,
      authReady,
      isCloudSynced,
      isLoadingData,
      isAuthBusy,
      authSetupNotice,
      clearAuthSetupNotice,
      signInWithGoogle,
      registerWithEmail,
      loginWithEmail,
      sendPasswordReset,
      signOutUser,
      hasLocalGuestData,
      syncLocalToCloud,
      profile: workspace.profile,
      preferences: workspace.preferences,
      subjects: workspace.subjects,
      papers: workspace.papers,
      pdfs: workspace.pdfs,
      questions: workspace.questions,
      tests: workspace.tests,
      attempts: workspace.attempts,
      activities: workspace.activities,
      activeTestId,
      setActiveTestId,
      toasts,
      pushToast,
      dismissToast,
      updateProfile,
      updatePreferences,
      addSubject,
      updateSubject,
      deleteSubject,
      saveExtractedPaper,
      deletePaper,
      addPdf,
      deletePdf,
      addQuestion,
      updateQuestion,
      deleteQuestion,
      recordPracticeAnswer,
      markWrongQuestionResolved,
      createTest,
      startPaperTest,
      startTestSession,
      submitTestAttempt,
      deleteTest,
      deleteAttempt,
      clearAllWorkspaceData,
      exportWorkspaceJson,
    }),
    [
      activePage,
      navHint,
      clearNavHint,
      navigateTo,
      theme,
      toggleTheme,
      setThemeMode,
      user,
      authReady,
      isCloudSynced,
      isLoadingData,
      isAuthBusy,
      authSetupNotice,
      clearAuthSetupNotice,
      signInWithGoogle,
      registerWithEmail,
      loginWithEmail,
      sendPasswordReset,
      signOutUser,
      hasLocalGuestData,
      syncLocalToCloud,
      workspace,
      activeTestId,
      toasts,
      pushToast,
      dismissToast,
      updateProfile,
      updatePreferences,
      addSubject,
      updateSubject,
      deleteSubject,
      saveExtractedPaper,
      deletePaper,
      addPdf,
      deletePdf,
      addQuestion,
      updateQuestion,
      deleteQuestion,
      recordPracticeAnswer,
      markWrongQuestionResolved,
      createTest,
      startPaperTest,
      startTestSession,
      submitTestAttempt,
      deleteTest,
      deleteAttempt,
      clearAllWorkspaceData,
      exportWorkspaceJson,
    ]
  );

  return <ExamifyContext.Provider value={value}>{children}</ExamifyContext.Provider>;
};

export function useExamify(): ExamifyContextValue {
  const ctx = useContext(ExamifyContext);
  if (!ctx) {
    throw new Error('useExamify must be used within ExamifyProvider');
  }
  return ctx;
}
