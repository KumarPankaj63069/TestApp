import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useExamify } from '../context/ExamifyContext';
import { BLUEPRINT_LIMITS } from '../types/examify';

type AuthTab = 'login' | 'register' | 'reset';

export const ProfilePage: React.FC = () => {
  const {
    user,
    isCloudSynced,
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
    profile,
    updateProfile,
  } = useExamify();

  // Email/Password Auth form state
  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [resetSentEmail, setResetSentEmail] = useState('');

  // Profile form state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [targetExam, setTargetExam] = useState(profile.targetExam);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(String(profile.dailyGoalMinutes));
  const [bio, setBio] = useState(profile.bio);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setTargetExam(profile.targetExam);
    setDailyGoalMinutes(String(profile.dailyGoalMinutes));
    setBio(profile.bio);
  }, [profile]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setResetSentEmail('');

    const emailTrimmed = authEmail.trim();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    if (authTab === 'reset') {
      try {
        await sendPasswordReset(emailTrimmed);
        setResetSentEmail(emailTrimmed);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Could not send reset email.');
      }
      return;
    }

    if (authPassword.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    if (authTab === 'register') {
      if (!authName.trim()) {
        setAuthError('Please enter your full name.');
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
      try {
        await registerWithEmail(authName.trim(), emailTrimmed, authPassword);
        setAuthPassword('');
        setAuthConfirmPassword('');
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Registration failed.');
      }
      return;
    }

    try {
      await loginWithEmail(emailTrimmed, authPassword);
      setAuthPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedName = displayName.trim();
    const parsedGoal = Number(dailyGoalMinutes);

    if (!trimmedName) {
      setError('Display name is required.');
      return;
    }
    if (
      !Number.isFinite(parsedGoal) ||
      parsedGoal < BLUEPRINT_LIMITS.DAILY_GOAL_MIN ||
      parsedGoal > BLUEPRINT_LIMITS.DAILY_GOAL_MAX
    ) {
      setError(
        `Daily study goal must be between ${BLUEPRINT_LIMITS.DAILY_GOAL_MIN} and ${BLUEPRINT_LIMITS.DAILY_GOAL_MAX} minutes.`
      );
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        displayName: trimmedName,
        targetExam: targetExam.trim(),
        dailyGoalMinutes: Math.round(parsedGoal),
        bio: bio.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          My Profile
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your learner account, login credentials, target exam details, and cloud synchronization.
        </p>
      </div>

      {/* Firebase Auth Configuration Notice (if Email/Password isn't enabled in Console yet) */}
      {authSetupNotice && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Firebase Email/Password Sign-In Setup Needed</p>
              <p>{authSetupNotice}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearAuthSetupNotice}
            aria-label="Dismiss notice"
            className="p-1 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Account & Cloud Sync Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isCloudSynced
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isCloudSynced ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isCloudSynced && user
                  ? user.displayName || profile.displayName
                  : 'Sign In to Cloud Workspace'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {isCloudSynced && user
                  ? `${user.email ?? 'Signed in'} · Synced to Firebase`
                  : 'Sign in or register to save your uploaded PDFs, subjects, questions, and test history across sessions.'}
              </p>
            </div>
          </div>

          {isCloudSynced && (
            <button
              type="button"
              disabled={isAuthBusy}
              onClick={() => void signOutUser()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          )}
        </div>

        {/* Auth Form when Signed Out */}
        {!isCloudSynced && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            {/* Auth Mode Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthError('');
                  setResetSentEmail('');
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  authTab === 'login'
                    ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setAuthError('');
                  setResetSentEmail('');
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  authTab === 'register'
                    ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('reset');
                  setAuthError('');
                  setResetSentEmail('');
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  authTab === 'reset'
                    ? 'bg-white dark:bg-[#0F1B2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Forgot Password
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
              >
                {authError}
              </div>
            )}

            {resetSentEmail && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-300">
                Password reset instructions were sent to <strong>{resetSentEmail}</strong>. Check your inbox and spam folder.
              </div>
            )}

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3.5">
              {authTab === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Full Name *
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email Address *
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {authTab !== 'reset' && (
                <div className={authTab === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5' : ''}>
                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Password *
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  {authTab === 'register' && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Confirm Password *
                      </label>
                      <input
                        id="auth-confirm-password"
                        type="password"
                        required
                        minLength={6}
                        value={authConfirmPassword}
                        onChange={(e) => setAuthConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  disabled={isAuthBusy}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {authTab === 'register' ? (
                    <>
                      <UserPlus className="w-4 h-4" />
                      {isAuthBusy ? 'Creating Account...' : 'Create Account'}
                    </>
                  ) : authTab === 'reset' ? (
                    <>
                      <KeyRound className="w-4 h-4" />
                      {isAuthBusy ? 'Sending Email...' : 'Send Reset Link'}
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      {isAuthBusy ? 'Signing In...' : 'Login with Email'}
                    </>
                  )}
                </button>

                {authTab === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('reset');
                      setAuthError('');
                    }}
                    className="text-xs font-medium text-[#0F2744] dark:text-blue-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              <span className="shrink mx-3 text-xs uppercase tracking-wider text-slate-400">
                or
              </span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            </div>

            <button
              type="button"
              disabled={isAuthBusy}
              onClick={() => void signInWithGoogle()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {isAuthBusy ? 'Connecting...' : 'Continue with Google'}
            </button>
          </div>
        )}

        {isCloudSynced && hasLocalGuestData && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>You have unsynced items saved locally in this browser.</span>
            </div>
            <button
              type="button"
              onClick={() => void syncLocalToCloud()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Upload Local Data to Account
            </button>
          </div>
        )}
      </section>

      {/* Profile Form */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B2E] p-6">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Learner Details
          </h3>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Display Name *
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="profile-exam"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Target Exam
              </label>
              <input
                id="profile-exam"
                type="text"
                maxLength={BLUEPRINT_LIMITS.TARGET_EXAM_MAX}
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                placeholder="e.g., GATE CS 2027, UPSC CSE, NEET"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-goal"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Daily Study Goal (minutes) *
            </label>
            <input
              id="profile-goal"
              type="number"
              required
              min={BLUEPRINT_LIMITS.DAILY_GOAL_MIN}
              max={BLUEPRINT_LIMITS.DAILY_GOAL_MAX}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="profile-bio"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Preparation Notes
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Write your study focus, attempt strategy, or key milestones..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
