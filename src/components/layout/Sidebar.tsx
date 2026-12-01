import React, { useEffect } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileUp,
  History,
  LayoutDashboard,
  ListChecks,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useExamify } from '../../context/ExamifyContext';
import type { NavPageId } from '../../types/examify';

export interface NavItemConfig {
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'subjects', label: 'My Subjects', icon: BookOpen },
  { id: 'upload-pdf', label: 'Upload PDF', icon: FileUp },
  { id: 'create-test', label: 'Create Test', icon: ClipboardCheck },
  { id: 'practice', label: 'Practice Questions', icon: ListChecks },
  { id: 'wrong-questions', label: 'Wrong Questions', icon: AlertCircle },
  { id: 'history', label: 'Test History', icon: History },
  { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { activePage, navigateTo, questions } = useExamify();

  const unresolvedWrongCount = questions.filter((q) => q.wrongCount > 0 && !q.resolved).length;

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (id: NavPageId) => {
    navigateTo(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F1B2E] border-r border-slate-200 dark:border-slate-800">
      {/* Brand / Logo Area */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
        >
          <div className="w-10 h-10 rounded-xl bg-[#0F2744] dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <path
                d="M4 6.5C4 5.67157 4.67157 5 5.5 5H14.5C15.3284 5 16 5.67157 16 6.5V19L10 15.8L4 19V6.5Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M19 8V18.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M8.5 10.5L9.8 11.8L12.5 9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-[#0F2744] dark:text-white leading-none">
              EXAMIFY
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
              Smart Test &amp; PYQ Practice
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isActive
                  ? 'bg-[#0F2744] text-white dark:bg-blue-600 dark:text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-blue-200 dark:text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="whitespace-nowrap truncate">{item.label}</span>
              </span>
              {item.id === 'wrong-questions' && unresolvedWrongCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive
                      ? 'text-blue-100'
                      : 'text-amber-700 dark:text-amber-400 font-semibold'
                  }`}
                >
                  {unresolvedWrongCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Quick Summary */}
      <div className="px-4 py-4 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleSelect('create-test')}
          className="w-full py-2.5 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F2744] dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
        >
          Start New Test
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[264px] lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{navContent}</div>
        </div>
      )}
    </>
  );
};
