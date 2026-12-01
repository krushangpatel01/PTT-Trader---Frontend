import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { Download, FlaskConical, KeyRound, Plus, Trash2, Wallet } from 'lucide-react';
import { Badge, Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatCurrency, formatSignedPnl, SUPPORTED_CURRENCIES } from '@/lib/currency';
import { calculatePerformanceMetrics, roundMoney, toDecimal } from '@/lib/financial';
import { SUPPORTED_TIMEZONES } from '@/lib/timezone';
import { downloadTextFile } from '@/lib/utils';
import type { InstrumentCategory, ThemeMode, TimeframeOption, TimezoneOption, TradingSession } from '@/types/trading';

export function SettingsPage() {
  const {
    mode,
    isDemoMode,
    toggleDemoMode,
    profile,
    strategies,
    instruments,
    trades,
    transactions,
    accounts,
    activeAccountId,
    displayTimezone,
    exchangeRates,
    setExchangeRate,
    updateProfile,
    updateAccount,
    createStrategy,
    deleteStrategy,
    createInstrument,
    deleteInstrument,
    changePassword,
    deleteUserAccount,
  } = useTrading();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [currency, setCurrency] = useState(profile?.defaultCurrency ?? 'USD');
  const [timezone, setTimezone] = useState<TimezoneOption>(profile?.defaultTimezone ?? 'UTC');
  const [theme, setTheme] = useState<ThemeMode>(profile?.theme ?? 'dark');
  const [defaultSession, setDefaultSession] = useState<TradingSession>(
    profile?.defaultSession ?? 'London'
  );
  const [defaultTimeframe, setDefaultTimeframe] = useState<TimeframeOption>(
    profile?.defaultTimeframe ?? '15M'
  );
  const [csvTimezone, setCsvTimezone] = useState(
    profile?.importPreferences.defaultCsvTimezone ?? 'UTC'
  );
  const [skipDuplicates, setSkipDuplicates] = useState(
    profile?.importPreferences.skipDuplicates ?? true
  );
  const [pnlAlreadyNet, setPnlAlreadyNet] = useState(
    profile?.importPreferences.pnlAlreadyNet ?? true
  );
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Account Balance Configuration
  const defaultBalanceAccountId = useMemo(() => {
    if (activeAccountId !== 'all') return activeAccountId;
    return accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
  }, [accounts, activeAccountId]);

  const [balAccountId, setBalAccountId] = useState(defaultBalanceAccountId);
  const [balanceMode, setBalanceMode] = useState<'current' | 'initial'>('current');
  const [balanceInput, setBalanceInput] = useState('');
  const [balCurrency, setBalCurrency] = useState('USD');
  const [balanceMsg, setBalanceMsg] = useState<string | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [savingBalance, setSavingBalance] = useState(false);

  const selectedBalAccount = useMemo(
    () => accounts.find((a) => a.id === balAccountId) ?? accounts[0] ?? null,
    [accounts, balAccountId]
  );

  const selectedBalMetrics = useMemo(() => {
    if (!selectedBalAccount) return null;
    return calculatePerformanceMetrics({
      trades: trades.filter((t) => t.accountId === selectedBalAccount.id),
      transactions: transactions.filter((tx) => tx.accountId === selectedBalAccount.id),
      accounts: [selectedBalAccount],
      accountIdFilter: selectedBalAccount.id,
      timeZone: displayTimezone,
    });
  }, [selectedBalAccount, trades, transactions, displayTimezone]);

  useEffect(() => {
    if (!selectedBalAccount) return;
    if (!balAccountId) setBalAccountId(selectedBalAccount.id);
    setBalCurrency(selectedBalAccount.currency);
    if (balanceMode === 'initial') {
      setBalanceInput(String(selectedBalAccount.initialBalance));
    } else if (selectedBalMetrics) {
      setBalanceInput(String(selectedBalMetrics.currentBalance));
    }
  }, [selectedBalAccount, balAccountId, balanceMode, selectedBalMetrics]);

  // New Strategy Form
  const [stratName, setStratName] = useState('');
  const [stratCategory, setStratCategory] = useState('EMA 9/21 Crossover');
  const [stratRules, setStratRules] = useState('');

  // New Instrument Form
  const [instSymbol, setInstSymbol] = useState('');
  const [instName, setInstName] = useState('');
  const [instCategory, setInstCategory] = useState<InstrumentCategory>('forex');
  const [instContractSize, setInstContractSize] = useState('100000');
  const [instTickSize, setInstTickSize] = useState('0.0001');
  const [instTickValue, setInstTickValue] = useState('10');
  const [instQuoteCurrency, setInstQuoteCurrency] = useState('USD');

  // Exchange Rate Manual Entry
  const [rateFrom, setRateFrom] = useState('USD');
  const [rateTo, setRateTo] = useState('INR');
  const [rateValue, setRateValue] = useState('');

  // Security
  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const handleUpdateBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBalAccount || !selectedBalMetrics) return;
    setBalanceMsg(null);
    setBalanceError(null);

    const parsed = Number(balanceInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setBalanceError('Please enter a valid non-negative balance amount.');
      return;
    }

    const nextInitialBalance =
      balanceMode === 'initial'
        ? roundMoney(parsed)
        : roundMoney(
            toDecimal(parsed)
              .minus(toDecimal(selectedBalMetrics.netDeposits))
              .minus(toDecimal(selectedBalMetrics.realizedNetPnl))
          );

    setSavingBalance(true);
    try {
      await updateAccount(selectedBalAccount.id, {
        initialBalance: nextInitialBalance,
        currency: balCurrency,
      });
      setBalanceMsg('Account balance updated.');
    } catch (err) {
      setBalanceError(err instanceof Error ? err.message : 'Failed to update balance.');
    } finally {
      setSavingBalance(false);
    }
  };

  const handleResetBalanceToZero = async () => {
    if (!selectedBalAccount) return;
    setBalanceMsg(null);
    setBalanceError(null);
    setSavingBalance(true);
    try {
      await updateAccount(selectedBalAccount.id, {
        initialBalance: 0,
        currency: balCurrency,
      });
      setBalanceInput('0');
      setBalanceMsg(`Account balance reset to ${formatCurrency(0, balCurrency)}.`);
    } catch (err) {
      setBalanceError(err instanceof Error ? err.message : 'Failed to reset balance.');
    } finally {
      setSavingBalance(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await updateProfile({
      displayName,
      defaultCurrency: currency,
      defaultTimezone: timezone,
      theme,
      defaultSession,
      defaultTimeframe,
      importPreferences: {
        defaultCsvTimezone: csvTimezone,
        skipDuplicates,
        pnlAlreadyNet,
      },
    });
    setSavedMsg('Settings saved successfully.');
  };

  const handleAddStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stratName.trim()) return;
    await createStrategy({
      name: stratName.trim(),
      category: stratCategory,
      description: '',
      rules: stratRules.trim(),
      isDefault: false,
    });
    setStratName('');
    setStratRules('');
  };

  const handleAddInstrument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instSymbol.trim()) return;
    await createInstrument({
      symbol: instSymbol.trim().toUpperCase(),
      name: instName.trim() || instSymbol.trim().toUpperCase(),
      category: instCategory,
      contractSize: Number(instContractSize) || 100000,
      tickSize: Number(instTickSize) || 0.0001,
      tickValue: Number(instTickValue) || 10,
      quoteCurrency: instQuoteCurrency,
      pipDigits: 4,
      isCustom: true,
    });
    setInstSymbol('');
    setInstName('');
  };

  const handleExportJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      mode,
      profile,
      accounts,
      instruments,
      strategies,
      trades,
      transactions,
    };
    downloadTextFile(
      `ptt-trader-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json'
    );
  };

  const handleExportTradesCsv = () => {
    const csv = Papa.unparse(
      trades.map((t) => ({
        TradeID: t.tradeId,
        BrokerTradeID: t.brokerTradeId ?? '',
        Symbol: t.symbol,
        Date: t.tradeDate,
        Session: t.tradingSession,
        Timeframe: t.timeframe,
        Type: t.tradeType,
        Lots: t.lots,
        EntryTimeUTC: t.entryTime,
        ExitTimeUTC: t.exitTime ?? '',
        EntryPrice: t.entryPrice,
        ExitPrice: t.exitPrice ?? '',
        Setup: t.setupName ?? '',
        StopLoss: t.stopLoss ?? '',
        TakeProfit: t.takeProfit ?? '',
        RiskAmount: t.riskAmount ?? '',
        Result: t.result,
        NetPnL: t.netPnl ?? '',
        Commission: t.commission,
        Swap: t.swap,
        MistakeLesson: t.mistakeLesson,
        FollowedRules: t.followedRules === true ? 'Yes' : t.followedRules === false ? 'No' : '',
        Tags: t.tags.join(';'),
      }))
    );
    downloadTextFile(`ptt-trader-trades-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      setPasswordStatus('Password updated.');
    } catch (err) {
      setPasswordStatus(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Settings</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Manage currency, timezone, theme, custom strategies, instruments, import defaults, and security.
        </p>
      </div>

      {/* General & Import Preferences */}
      <Card className="p-5">
        <form onSubmit={handleSavePreferences} className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">General & Import Preferences</h3>
            {savedMsg && <Badge variant="profit">{savedMsg}</Badge>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <Label>Display Name</Label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <Label>Base Account Currency</Label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Display Timezone</Label>
              <Select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value as TimezoneOption)}
              >
                <option value="UTC">UTC</option>
                <option value="Asia/Kolkata">India Standard Time (Asia/Kolkata)</option>
              </Select>
            </div>

            <div>
              <Label>Theme</Label>
              <Select value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)}>
                <option value="dark">Classic Dark Navy</option>
                <option value="light">Classic Light Slate</option>
              </Select>
            </div>
            <div>
              <Label>Default Trading Session</Label>
              <Select
                value={defaultSession}
                onChange={(e) => setDefaultSession(e.target.value as TradingSession)}
              >
                <option value="Asian">Asian</option>
                <option value="London">London</option>
                <option value="New York">New York</option>
                <option value="Custom">Custom</option>
              </Select>
            </div>
            <div>
              <Label>Default Timeframe</Label>
              <Select
                value={defaultTimeframe}
                onChange={(e) => setDefaultTimeframe(e.target.value as TimeframeOption)}
              >
                {['1M', '5M', '15M', '30M', '1H', '4H', '1D', 'Custom'].map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label>Default CSV Import Timezone</Label>
              <Select value={csvTimezone} onChange={(e) => setCsvTimezone(e.target.value)}>
                {SUPPORTED_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col justify-end gap-1.5 pb-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                <span>Skip CSV duplicate trades by default</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={pnlAlreadyNet}
                  onChange={(e) => setPnlAlreadyNet(e.target.checked)}
                />
                <span>Broker CSV profit is already net</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit">Save Preferences</Button>
          </div>
        </form>
      </Card>

      {/* Account Balance Configuration */}
      <Card className="p-5">
        <form onSubmit={handleUpdateBalance} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Wallet className="h-4 w-4 text-blue-500" />
                Set Account Balance
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Set your current broker balance directly or configure your starting initial balance without altering recorded deposits or trading P&amp;L.
              </p>
            </div>
            {balanceMsg && <Badge variant="profit">{balanceMsg}</Badge>}
          </div>

          {balanceError && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {balanceError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="bal-account">Trading Account</Label>
              <Select
                id="bal-account"
                value={selectedBalAccount?.id ?? ''}
                onChange={(e) => setBalAccountId(e.target.value)}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="bal-mode">Balance Mode</Label>
              <Select
                id="bal-mode"
                value={balanceMode}
                onChange={(e) => setBalanceMode(e.target.value as 'current' | 'initial')}
              >
                <option value="current">Set Current Account Balance</option>
                <option value="initial">Set Starting (Initial) Balance</option>
              </Select>
            </div>

            <div>
              <Label htmlFor="bal-amount" required>
                {balanceMode === 'current' ? 'Target Current Balance' : 'Starting Initial Balance'}
              </Label>
              <Input
                id="bal-amount"
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 5000.00"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                className="font-mono-num"
                required
              />
            </div>

            <div>
              <Label htmlFor="bal-currency">Account Currency</Label>
              <Select
                id="bal-currency"
                value={balCurrency}
                onChange={(e) => setBalCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol.trim()})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {selectedBalAccount && selectedBalMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 text-xs">
              <div>
                <div className="text-[var(--text-muted)]">Initial Balance</div>
                <div className="font-mono-num font-semibold mt-0.5">
                  {formatCurrency(selectedBalAccount.initialBalance, balCurrency)}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Net Deposits</div>
                <div className="font-mono-num font-semibold mt-0.5">
                  {formatCurrency(selectedBalMetrics.netDeposits, balCurrency)}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Realized Net P&amp;L</div>
                <div
                  className={`font-mono-num font-semibold mt-0.5 ${
                    selectedBalMetrics.realizedNetPnl >= 0 ? 'text-emerald-500' : 'text-red-500'
                  }`}
                >
                  {formatSignedPnl(selectedBalMetrics.realizedNetPnl, balCurrency)}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Current Balance</div>
                <div className="font-mono-num font-bold text-blue-400 mt-0.5">
                  {formatCurrency(selectedBalMetrics.currentBalance, balCurrency)}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingBalance || !selectedBalAccount}
              onClick={() => void handleResetBalanceToZero()}
            >
              Reset Initial Balance to {formatCurrency(0, balCurrency)}
            </Button>
            <Button type="submit" disabled={savingBalance || !selectedBalAccount}>
              {savingBalance ? 'Updating Balance...' : 'Update Account Balance'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Manual Exchange Rates (never hardcoded) */}
      <Card className="p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Manual Currency Exchange Rates</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Explicit user-configured conversion rates (no hardcoded conversion rates are ever assumed).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-28">
            <Label>From</Label>
            <Select value={rateFrom} onChange={(e) => setRateFrom(e.target.value)}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-28">
            <Label>To</Label>
            <Select value={rateTo} onChange={(e) => setRateTo(e.target.value)}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-36">
            <Label>Rate</Label>
            <Input
              type="number"
              step="0.0001"
              placeholder="e.g. 84.50"
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const r = Number(rateValue);
              if (Number.isFinite(r) && r > 0 && rateFrom !== rateTo) {
                setExchangeRate(rateFrom, rateTo, r);
                setRateValue('');
              }
            }}
          >
            Save Rate
          </Button>
        </div>

        {Object.keys(exchangeRates).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {Object.entries(exchangeRates).map(([pair, val]) => (
              <Badge key={pair} variant="info">
                {pair.replace('_', ' → ')}: {val}
              </Badge>
            ))}
          </div>
        )}
      </Card>

      {/* Custom Trading Strategies */}
      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">Custom Trading Strategies ({strategies.length})</h3>
        <form onSubmit={handleAddStrategy} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <div>
            <Label required>Strategy Name</Label>
            <Input
              value={stratName}
              onChange={(e) => setStratName(e.target.value)}
              placeholder="e.g. London Open NY Reversal"
            />
          </div>
          <div>
            <Label>Category</Label>
            <Input
              value={stratCategory}
              onChange={(e) => setStratCategory(e.target.value)}
              placeholder="e.g. EMA 9/21 Crossover"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <Label>Rules Summary</Label>
              <Input
                value={stratRules}
                onChange={(e) => setStratRules(e.target.value)}
                placeholder="Optional entry checklist"
              />
            </div>
            <Button type="submit" size="md">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </form>

        <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)]">
          {strategies.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-3 py-2 text-xs">
              <div>
                <div className="font-medium text-[var(--text-primary)]">{s.name}</div>
                <div className="text-[var(--text-muted)]">
                  {s.category} {s.rules ? `• ${s.rules}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void deleteStrategy(s.id)}
                className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                title="Delete strategy"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Custom Instruments */}
      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">Trading Instruments & Contract Specifications</h3>
        <form onSubmit={handleAddInstrument} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end">
          <div>
            <Label required>Symbol</Label>
            <Input value={instSymbol} onChange={(e) => setInstSymbol(e.target.value)} placeholder="NAS100" />
          </div>
          <div>
            <Label>Category</Label>
            <Select
              value={instCategory}
              onChange={(e) => setInstCategory(e.target.value as InstrumentCategory)}
            >
              <option value="forex">Forex</option>
              <option value="metal">Metal</option>
              <option value="crypto">Crypto</option>
              <option value="index">Index</option>
              <option value="commodity">Commodity</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <div>
            <Label>Contract Size</Label>
            <Input value={instContractSize} onChange={(e) => setInstContractSize(e.target.value)} />
          </div>
          <div>
            <Label>Tick Size</Label>
            <Input value={instTickSize} onChange={(e) => setInstTickSize(e.target.value)} />
          </div>
          <div>
            <Label>Tick Value</Label>
            <Input value={instTickValue} onChange={(e) => setInstTickValue(e.target.value)} />
          </div>
          <div>
            <Label>Quote CCY</Label>
            <Input value={instQuoteCurrency} onChange={(e) => setInstQuoteCurrency(e.target.value)} />
          </div>
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2 font-semibold">Symbol</th>
                <th className="px-3 py-2 font-semibold">Category</th>
                <th className="px-3 py-2 font-semibold text-right">Contract Size</th>
                <th className="px-3 py-2 font-semibold text-right">Tick Size</th>
                <th className="px-3 py-2 font-semibold text-right">Tick Value</th>
                <th className="px-3 py-2 font-semibold">Quote</th>
                <th className="px-3 py-2 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {instruments.map((inst) => (
                <tr key={inst.id}>
                  <td className="px-3 py-2 font-semibold">{inst.symbol}</td>
                  <td className="px-3 py-2 capitalize text-[var(--text-muted)]">{inst.category}</td>
                  <td className="px-3 py-2 text-right font-mono-num">{inst.contractSize}</td>
                  <td className="px-3 py-2 text-right font-mono-num">{inst.tickSize}</td>
                  <td className="px-3 py-2 text-right font-mono-num">{inst.tickValue}</td>
                  <td className="px-3 py-2 font-mono-num">{inst.quoteCurrency}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => void deleteInstrument(inst.id)}
                      className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                      title="Delete instrument"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Data Export, Demo Mode & Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold">Data Export & Demo Workspace</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleExportTradesCsv}>
              <Download className="h-3.5 w-3.5" />
              Export Trades CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportJson}>
              <Download className="h-3.5 w-3.5" />
              Export Full JSON Backup
            </Button>
          </div>
          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-muted)]">
              Demo Mode uses an isolated database and never mixes with your real trades.
            </div>
            <Button
              size="sm"
              variant={isDemoMode ? 'danger' : 'secondary'}
              onClick={() => void toggleDemoMode(!isDemoMode)}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {isDemoMode ? 'Exit Demo Mode' : 'Launch Demo Mode'}
            </Button>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold">Account Security</h3>
          <form onSubmit={handlePasswordChange} className="flex items-end gap-2">
            <div className="flex-1">
              <Label>New Password</Label>
              <Input
                type="password"
                minLength={6}
                placeholder="Minimum 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" variant="secondary">
              <KeyRound className="h-3.5 w-3.5" />
              Change Password
            </Button>
          </form>
          {passwordStatus && (
            <div className="text-xs text-blue-400">{passwordStatus}</div>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)]">
              Permanently delete your account and all trading records.
            </span>
            <Button variant="danger" size="sm" onClick={() => setDeleteModalOpen(true)}>
              Delete Account
            </Button>
          </div>
        </Card>
      </div>

      {/* Destructive Account Deletion Confirmation */}
      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete Trading Account Permanently"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--text-secondary)]">
            This will permanently delete your profile, all trades, deposits, withdrawals, strategies, and screenshots. Type <strong>DELETE</strong> to confirm.
          </p>
          <Input
            placeholder="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== 'DELETE'}
              onClick={async () => {
                await deleteUserAccount();
                setDeleteModalOpen(false);
              }}
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
