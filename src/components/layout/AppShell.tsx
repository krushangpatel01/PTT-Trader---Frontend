import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { LiveClock } from '@/components/layout/LiveClock';
import { Badge, Button, Select } from '@/components/ui/Primitives';
import { type NavSection, useTrading } from '@/context/TradingContext';
import { cn } from '@/lib/utils';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'journal', label: 'Trade Journal', icon: BookOpen },
  { id: 'import', label: 'Import Trades', icon: FileSpreadsheet },
  { id: 'calendar', label: 'Trading Calendar', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'accounts', label: 'Account & Deposits', icon: Wallet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  onQuickAddTrade,
  children,
}: {
  onQuickAddTrade: () => void;
  children: React.ReactNode;
}) {
  const {
    mode,
    isDemoMode,
    toggleDemoMode,
    session,
    accounts,
    activeAccountId,
    setActiveAccountId,
    displayTimezone,
    setDisplayTimezone,
    theme,
    setTheme,
    activeNav,
    setActiveNav,
    signOut,
  } = useTrading();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-[var(--border-subtle)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-[0_4px_14px_rgba(79,70,229,0.45)]">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">PTT Trader</div>
            <div className="text-[10px] uppercase tracking-wider text-indigo-400/90 font-medium">
              Forex Analytics
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all cursor-pointer',
                  active
                    ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/15 text-blue-400 border border-indigo-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-primary)] border border-transparent'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active && 'text-blue-400')} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] text-[var(--text-muted)]">Storage</span>
            <Badge variant={isDemoMode ? 'warning' : mode === 'supabase' ? 'profit' : 'info'}>
              {isDemoMode ? 'Demo Mode' : mode === 'supabase' ? 'Supabase' : 'Local DB'}
            </Badge>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                {session?.displayName || 'Trader'}
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">{session?.email}</div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#03050c]/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col">
            <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <span className="font-bold text-sm">PTT Trader</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-[var(--text-muted)]"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium cursor-pointer',
                      active
                        ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/15 text-blue-400 border border-indigo-500/35'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)]'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[var(--border-subtle)]">
              <Button variant="outline" size="sm" className="w-full" onClick={() => void signOut()}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {isDemoMode && (
          <div className="bg-amber-500/12 border-b border-amber-500/30 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-300">
            <div className="flex items-center gap-2 font-medium">
              <FlaskConical className="h-4 w-4 shrink-0" />
              <span>
                DEMO MODE ACTIVE — Viewing isolated sample trading data. Your real trading journal is untouched.
              </span>
            </div>
            <Button size="sm" variant="outline" onClick={() => void toggleDemoMode(false)}>
              Exit Demo Mode
            </Button>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--text-primary)]">
                {NAV_ITEMS.find((i) => i.id === activeNav)?.label}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <LiveClock />

              {/* Account Selector */}
              <div className="w-40 sm:w-44">
                <Select
                  aria-label="Active trading account"
                  value={activeAccountId}
                  onChange={(e) => setActiveAccountId(e.target.value)}
                  className="py-1 text-xs"
                >
                  <option value="all">All Accounts</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </Select>
              </div>

              {/* Timezone Switcher */}
              <div className="w-28">
                <Select
                  aria-label="Display timezone"
                  value={displayTimezone}
                  onChange={(e) => void setDisplayTimezone(e.target.value as 'UTC' | 'Asia/Kolkata')}
                  className="py-1 text-xs"
                >
                  <option value="UTC">View: UTC</option>
                  <option value="Asia/Kolkata">View: IST</option>
                </Select>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={() => void setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-glow)] cursor-pointer transition-colors"
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <Button size="sm" onClick={onQuickAddTrade}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Trade</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
