import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Database,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Card, Input, Label } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { isBackendApiConfigured, isSupabaseConfigured } from '@/services';

export function AuthScreen() {
  const { signIn, signUp, continueLocalWorkspace, toggleDemoMode } = useTrading();
  const remoteConfigured = isBackendApiConfigured() || isSupabaseConfigured();
  const supabaseReady = remoteConfigured;

  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (tab === 'signin') {
        await signIn(email, password);
      } else {
        await signUp(email, password, displayName);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] relative overflow-x-hidden">
      {/* Top CloudPeak-style Glass Pill Navbar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-[0_4px_14px_rgba(79,70,229,0.45)]">
              <BarChart3 className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">PTT Trader</span>
          </div>

          <div className="hidden md:flex items-center gap-6 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-5 py-1.5 text-xs text-[var(--text-secondary)]">
            <span>20-Field Journal</span>
            <span className="text-[var(--border-subtle)]">•</span>
            <span>CSV Auto-Import</span>
            <span className="text-[var(--border-subtle)]">•</span>
            <span>P&amp;L Calendar</span>
            <span className="text-[var(--border-subtle)]">•</span>
            <span>EMA 9/21 Analytics</span>
          </div>

          <div className="flex items-center gap-2">
            {!supabaseReady && (
              <Button size="sm" variant="outline" onClick={() => void toggleDemoMode(true)}>
                Demo Mode
              </Button>
            )}
            <a
              href="#auth-portal"
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-b from-blue-500 to-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:from-blue-400 hover:to-indigo-500"
            >
              Launch App
              <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section with Soft Cobalt/Indigo Radial Backdrop */}
      <section className="relative pt-12 pb-14 px-4 sm:px-6">
        <div className="cloud-hero-glow pointer-events-none absolute inset-x-0 top-0 h-[460px]" />

        <div className="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Hero Copy + Feature Highlights */}
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="info" className="px-3 py-1">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              {supabaseReady
                ? 'Production PostgreSQL & Supabase Auth'
                : 'Persistent Local IndexedDB & Cloud-Ready'}
            </Badge>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-[var(--text-primary)]">
                Elevate Your Edge with{' '}
                <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-blue-300 bg-clip-text text-transparent">
                  PTT Trader
                </span>
              </h1>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
                A precision forex trading journal and financial analytics engine. Import broker CSV
                statements, analyze EMA 9/21 crossovers, track deposits separately from trading P&amp;L,
                and inspect every trading day in UTC and India Time.
              </p>
            </div>

            {!supabaseReady && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" onClick={() => void continueLocalWorkspace()}>
                  Open Local Workspace (Persistent IndexedDB)
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => void toggleDemoMode(true)}>
                  Explore Demo Mode (Isolated Sample Data)
                </Button>
              </div>
            )}

            {/* Bento Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3">
              <Card className="p-3.5 hover:border-[var(--border-glow)]">
                <FileSpreadsheet className="h-4 w-4 text-blue-400 mb-2" />
                <div className="text-xs font-semibold">Smart CSV Import</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Auto-maps broker columns with duplicate &amp; timezone protection.
                </div>
              </Card>
              <Card className="p-3.5 hover:border-[var(--border-glow)]">
                <CalendarDays className="h-4 w-4 text-indigo-400 mb-2" />
                <div className="text-xs font-semibold">Interactive P&amp;L Calendar</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Monthly, weekly, and yearly green/red exit-date breakdowns.
                </div>
              </Card>
              <Card className="p-3.5 hover:border-[var(--border-glow)]">
                <TrendingUp className="h-4 w-4 text-emerald-400 mb-2" />
                <div className="text-xs font-semibold">True Financial Math</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Exact R-multiples, drawdown, profit factor &amp; PDF/CSV reports.
                </div>
              </Card>
            </div>
          </div>

          {/* Right Auth Portal Card */}
          <div id="auth-portal" className="lg:col-span-5">
            <Card className="p-6 space-y-5 border-[var(--border-glow)]/60">
              <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Database className="h-3.5 w-3.5 text-blue-400" />
                  <span>
                    {supabaseReady
                      ? 'Production Mode (Supabase PostgreSQL)'
                      : 'Local Development Mode (IndexedDB)'}
                  </span>
                </div>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              </div>

              <div className="grid grid-cols-2 rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-surface-elevated)]">
                <button
                  type="button"
                  onClick={() => {
                    setTab('signin');
                    setFormError(null);
                  }}
                  className={`rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    tab === 'signin'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('signup');
                    setFormError(null);
                  }}
                  className={`rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    tab === 'signup'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {tab === 'signup' && (
                  <div>
                    <Label htmlFor="auth-name" required>
                      Trader Name
                    </Label>
                    <Input
                      id="auth-name"
                      type="text"
                      placeholder="e.g. Krushang"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div>
                  <Label htmlFor="auth-email" required>
                    Email Address
                  </Label>
                  <Input
                    id="auth-email"
                    type="email"
                    placeholder="trader@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="auth-password" required>
                    Password
                  </Label>
                  <Input
                    id="auth-password"
                    type="password"
                    placeholder="Minimum 6 characters"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                {formError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                    {formError}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={submitting}>
                  <Lock className="h-3.5 w-3.5" />
                  {submitting
                    ? 'Please wait...'
                    : tab === 'signin'
                      ? 'Sign In to Journal'
                      : 'Create Trading Account'}
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
