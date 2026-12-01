import { useState } from 'react';
import { AccountsDepositsPage } from '@/components/accounts/AccountsDepositsPage';
import { AnalyticsReportsPage } from '@/components/analytics/AnalyticsReportsPage';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { TradingCalendarPage } from '@/components/calendar/TradingCalendarPage';
import { DashboardPage } from '@/components/dashboard/DashboardPage';
import { CsvImportPage } from '@/components/import/CsvImportPage';
import { TradeFormModal } from '@/components/journal/TradeFormModal';
import { TradeJournalPage } from '@/components/journal/TradeJournalPage';
import { AppShell } from '@/components/layout/AppShell';
import { SettingsPage } from '@/components/settings/SettingsPage';
import { TradingProvider, useTrading } from '@/context/TradingContext';

function MainRouter() {
  const { session, loading, error, clearError, activeNav } = useTrading();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-muted)]">
        Loading PTT Trader workspace...
      </div>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <AppShell onQuickAddTrade={() => setQuickAddOpen(true)}>
      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
          <span>{error}</span>
          <button type="button" onClick={clearError} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {activeNav === 'dashboard' && <DashboardPage />}
      {activeNav === 'journal' && <TradeJournalPage />}
      {activeNav === 'import' && <CsvImportPage />}
      {activeNav === 'calendar' && <TradingCalendarPage />}
      {activeNav === 'analytics' && <AnalyticsReportsPage />}
      {activeNav === 'accounts' && <AccountsDepositsPage />}
      {activeNav === 'settings' && <SettingsPage />}

      <TradeFormModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </AppShell>
  );
}

export function App() {
  return (
    <TradingProvider>
      <MainRouter />
    </TradingProvider>
  );
}

export default App;
