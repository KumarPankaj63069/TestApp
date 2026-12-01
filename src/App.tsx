import React, { useState } from 'react';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ToastContainer';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ExamifyProvider, useExamify } from './context/ExamifyContext';
import { DashboardPage } from './pages/DashboardPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { UploadPdfPage } from './pages/UploadPdfPage';
import { CreateTestPage } from './pages/CreateTestPage';
import { PracticeQuestionsPage } from './pages/PracticeQuestionsPage';
import { WrongQuestionsPage } from './pages/WrongQuestionsPage';
import { TestHistoryPage } from './pages/TestHistoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

const ExamifyShell: React.FC = () => {
  const { activePage, toasts, dismissToast } = useExamify();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'upload-pdf':
        return <UploadPdfPage />;
      case 'create-test':
        return <CreateTestPage />;
      case 'practice':
        return <PracticeQuestionsPage />;
      case 'wrong-questions':
        return <WrongQuestionsPage />;
      case 'history':
        return <TestHistoryPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'profile':
        return <ProfilePage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#09111E] text-slate-900 dark:text-slate-100">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-[264px] flex flex-col min-h-screen">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {renderPage()}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ExamifyProvider>
        <ExamifyShell />
      </ExamifyProvider>
    </ErrorBoundary>
  );
}
