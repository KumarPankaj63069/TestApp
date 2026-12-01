import React from 'react';
import { Cloud, CloudOff, LogIn, Menu, Moon, Sun, User } from 'lucide-react';
import { useExamify } from '../../context/ExamifyContext';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    activePage,
    navigateTo,
    theme,
    toggleTheme,
    isCloudSynced,
    user,
    profile,
    isAuthBusy,
    signInWithGoogle,
  } = useExamify();

  const currentItem = NAV_ITEMS.find((i) => i.id === activePage) ?? NAV_ITEMS[0];

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#0F1B2E]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
            {currentItem.label}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={() => void toggleTheme()}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-[#0F2744] shrink-0" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>

        {isCloudSynced && user ? (
          <button
            type="button"
            onClick={() => navigateTo('profile')}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="max-w-[120px] truncate">
              {profile.displayName || user.displayName || 'Account'}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              title="Local workspace profile"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <CloudOff className="w-3.5 h-3.5 text-slate-400" />
              <span>Local Mode</span>
            </button>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isAuthBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F2744] hover:bg-[#183B66] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
            >
              {isAuthBusy ? (
                <span>Connecting...</span>
              ) : (
                <>
                  <LogIn className="w-4 h-4 shrink-0 hidden sm:inline" />
                  <User className="w-4 h-4 shrink-0 sm:hidden" />
                  <span>Sign in</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
