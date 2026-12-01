import { useCallback, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, Input, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatCurrency, formatSignedPnl } from '@/lib/currency';
import {
  calculatePerformanceMetrics,
  filterTrades,
  filterTransactions,
  getTradeRealizationDateKey,
  roundMoney,
  toDecimal,
} from '@/lib/financial';
import { getWeekdayInTimezone } from '@/lib/timezone';
import type { DashboardFilter, DateRangePreset } from '@/types/trading';

const PRESET_LABELS: { value: DateRangePreset; label: string }[] = [
  { value: 'all_time', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'custom', label: 'Custom Date Range' },
];

export function DashboardPage() {
  const {
    trades,
    transactions,
    accounts,
    instruments,
    strategies,
    activeAccountId,
    displayCurrency,
    displayTimezone,
  } = useTrading();

  const [preset, setPreset] = useState<DateRangePreset>('all_time');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('all');
  const [strategyFilter, setStrategyFilter] = useState('all');
  const [curveGranularity, setCurveGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const filter: DashboardFilter = useMemo(
    () => ({
      preset,
      customStartDate,
      customEndDate,
      accountId: activeAccountId,
      symbol: symbolFilter,
      strategy: strategyFilter,
    }),
    [preset, customStartDate, customEndDate, activeAccountId, symbolFilter, strategyFilter]
  );

  const filteredTrades = useMemo(
    () => filterTrades(trades, filter, displayTimezone),
    [trades, filter, displayTimezone]
  );

  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, filter, displayTimezone),
    [transactions, filter, displayTimezone]
  );

  const metrics = useMemo(
    () =>
      calculatePerformanceMetrics({
        trades: filteredTrades,
        transactions: filteredTransactions,
        accounts,
        accountIdFilter: activeAccountId,
        timeZone: displayTimezone,
      }),
    [filteredTrades, filteredTransactions, accounts, activeAccountId, displayTimezone]
  );

  const closedTrades = useMemo(
    () =>
      filteredTrades
        .filter((t) => t.status === 'Closed')
        .sort(
          (a, b) =>
            new Date(a.exitTime || a.entryTime).getTime() -
            new Date(b.exitTime || b.entryTime).getTime()
        ),
    [filteredTrades]
  );

  // Equity & P&L curve (Daily / Weekly / Monthly)
  const pnlCurveData = useMemo(() => {
    const bucketMap = new Map<string, { pnl: number; label: string }>();

    const getBucketKey = (dateKey: string): string => {
      if (curveGranularity === 'monthly') return dateKey.slice(0, 7);
      if (curveGranularity === 'weekly') {
        const dt = new Date(`${dateKey}T00:00:00Z`);
        const day = dt.getUTCDay();
        const diff = day === 0 ? -6 : 1 - day;
        dt.setUTCDate(dt.getUTCDate() + diff);
        return dt.toISOString().slice(0, 10);
      }
      return dateKey;
    };

    for (const t of closedTrades) {
      const dateKey = getTradeRealizationDateKey(t, displayTimezone);
      if (!dateKey) continue;
      const bucket = getBucketKey(dateKey);
      const existing = bucketMap.get(bucket) ?? { pnl: 0, label: bucket };
      existing.pnl = roundMoney(toDecimal(existing.pnl).plus(toDecimal(t.netPnl ?? 0)));
      bucketMap.set(bucket, existing);
    }

    const sortedKeys = Array.from(bucketMap.keys()).sort();
    let cumPnl = toDecimal(0);
    const baseEquity = toDecimal(metrics.initialBalance).plus(toDecimal(metrics.netDeposits));

    return sortedKeys.map((key) => {
      const entry = bucketMap.get(key)!;
      cumPnl = cumPnl.plus(toDecimal(entry.pnl));
      return {
        period: curveGranularity === 'weekly' ? `Wk ${entry.label}` : entry.label,
        periodPnl: entry.pnl,
        cumulativePnl: roundMoney(cumPnl),
        accountEquity: roundMoney(baseEquity.plus(cumPnl)),
      };
    });
  }, [closedTrades, curveGranularity, displayTimezone, metrics.initialBalance, metrics.netDeposits]);

  const monthlyBarData = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of closedTrades) {
      const key = getTradeRealizationDateKey(t, displayTimezone).slice(0, 7);
      map.set(key, roundMoney((map.get(key) ?? 0) + (t.netPnl ?? 0)));
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, pnl]) => ({ month, pnl }));
  }, [closedTrades, displayTimezone]);

  const yearlyBarData = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of closedTrades) {
      const key = getTradeRealizationDateKey(t, displayTimezone).slice(0, 4);
      map.set(key, roundMoney((map.get(key) ?? 0) + (t.netPnl ?? 0)));
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([year, pnl]) => ({ year, pnl }));
  }, [closedTrades, displayTimezone]);

  const winLossData = useMemo(
    () => [
      { name: 'Wins', value: metrics.winningTrades, color: '#22c55e' },
      { name: 'Losses', value: metrics.losingTrades, color: '#ef4444' },
      { name: 'Breakeven', value: metrics.breakevenTrades, color: '#64748b' },
    ],
    [metrics.winningTrades, metrics.losingTrades, metrics.breakevenTrades]
  );

  const buildGroupedPnl = useCallback(
    (keyFn: (t: (typeof closedTrades)[number]) => string) => {
      const map = new Map<string, { name: string; pnl: number; count: number }>();
      for (const t of closedTrades) {
        const key = keyFn(t);
        const cur = map.get(key) ?? { name: key, pnl: 0, count: 0 };
        cur.pnl = roundMoney(cur.pnl + (t.netPnl ?? 0));
        cur.count += 1;
        map.set(key, cur);
      }
      return Array.from(map.values());
    },
    [closedTrades]
  );

  const sessionData = useMemo(
    () =>
      buildGroupedPnl((t) =>
        t.tradingSession === 'Custom' && t.customSession ? t.customSession : t.tradingSession
      ),
    [buildGroupedPnl]
  );

  const instrumentData = useMemo(() => buildGroupedPnl((t) => t.symbol), [buildGroupedPnl]);

  const strategyData = useMemo(
    () => buildGroupedPnl((t) => t.setupName || 'Unspecified'),
    [buildGroupedPnl]
  );

  const timeframeData = useMemo(
    () =>
      buildGroupedPnl((t) =>
        t.timeframe === 'Custom' && t.customTimeframe ? t.customTimeframe : t.timeframe
      ),
    [buildGroupedPnl]
  );

  const weekdayData = useMemo(() => {
    const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const map = new Map<string, number>();
    order.forEach((d) => map.set(d, 0));
    for (const t of closedTrades) {
      const wd = getWeekdayInTimezone(t.exitTime || t.entryTime, displayTimezone);
      map.set(wd, roundMoney((map.get(wd) ?? 0) + (t.netPnl ?? 0)));
    }
    return order.map((day) => ({ name: day, pnl: map.get(day) ?? 0 }));
  }, [closedTrades, displayTimezone]);

  const uniqueSymbols = useMemo(() => {
    const s = new Set(instruments.map((i) => i.symbol));
    trades.forEach((t) => s.add(t.symbol));
    return Array.from(s).sort();
  }, [instruments, trades]);

  const uniqueStrategies = useMemo(() => {
    const s = new Set(strategies.map((st) => st.name));
    trades.forEach((t) => {
      if (t.setupName) s.add(t.setupName);
    });
    return Array.from(s).sort();
  }, [strategies, trades]);

  const kpiCards: { label: string; value: string; sub?: string; tone?: 'profit' | 'loss' | 'neutral' }[] = [
    {
      label: 'Total Account Balance',
      value: formatCurrency(metrics.currentBalance, displayCurrency),
      sub: `Equity: ${formatCurrency(metrics.accountEquity, displayCurrency)}`,
      tone: 'neutral',
    },
    {
      label: 'Total Deposits',
      value: formatCurrency(metrics.totalDeposits, displayCurrency),
      tone: 'neutral',
    },
    {
      label: 'Total Withdrawals',
      value: formatCurrency(metrics.totalWithdrawals, displayCurrency),
      tone: 'neutral',
    },
    {
      label: 'Total Net Profit/Loss',
      value: formatSignedPnl(metrics.realizedNetPnl, displayCurrency),
      tone:
        metrics.realizedNetPnl > 0 ? 'profit' : metrics.realizedNetPnl < 0 ? 'loss' : 'neutral',
    },
    {
      label: 'Winning Trades',
      value: String(metrics.winningTrades),
      tone: 'profit',
    },
    {
      label: 'Losing Trades',
      value: String(metrics.losingTrades),
      tone: 'loss',
    },
    {
      label: 'Breakeven Trades',
      value: String(metrics.breakevenTrades),
      tone: 'neutral',
    },
    {
      label: 'Win Rate',
      value: metrics.winRate !== null ? `${metrics.winRate.toFixed(1)}%` : 'N/A',
      sub: 'Excludes breakeven',
      tone:
        metrics.winRate === null ? 'neutral' : metrics.winRate >= 50 ? 'profit' : 'loss',
    },
    {
      label: 'Profit Factor',
      value: metrics.profitFactor !== null ? metrics.profitFactor.toFixed(2) : 'N/A',
      sub: metrics.losingTrades === 0 ? 'No losing trades' : undefined,
      tone:
        metrics.profitFactor === null
          ? 'neutral'
          : metrics.profitFactor >= 1
            ? 'profit'
            : 'loss',
    },
    {
      label: 'Avg Profit / Trade',
      value:
        metrics.averageProfitPerTrade !== null
          ? formatCurrency(metrics.averageProfitPerTrade, displayCurrency)
          : '—',
      tone: 'profit',
    },
    {
      label: 'Avg Loss / Trade',
      value:
        metrics.averageLossPerTrade !== null
          ? formatCurrency(metrics.averageLossPerTrade, displayCurrency)
          : '—',
      tone: 'loss',
    },
    {
      label: 'Total Trading Costs',
      value: formatCurrency(metrics.totalTradingCosts, displayCurrency),
      tone: 'neutral',
    },
    {
      label: 'Maximum Drawdown',
      value: formatCurrency(metrics.realizedMaxDrawdown, displayCurrency),
      sub:
        metrics.realizedMaxDrawdownPercent !== null
          ? `Realized: ${metrics.realizedMaxDrawdownPercent}% • Equity DD: ${formatCurrency(metrics.equityMaxDrawdown, displayCurrency)}`
          : `Equity DD: ${formatCurrency(metrics.equityMaxDrawdown, displayCurrency)}`,
      tone: metrics.realizedMaxDrawdown > 0 ? 'loss' : 'neutral',
    },
    {
      label: 'Total Trading Days',
      value: String(metrics.totalTradingDays),
      sub: `${metrics.totalClosedTrades} closed trades`,
      tone: 'neutral',
    },
  ];

  const renderPnlBarChart = (title: string, data: { name: string; pnl: number }[]) => (
    <Card className="p-4">
      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">{title}</h3>
      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-[var(--text-muted)]">
          No closed trade data for current filters.
        </div>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
                formatter={(value: number) => [formatSignedPnl(value, displayCurrency), 'Net P&L']}
              />
              <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>
                {data.map((entry, idx) => (
                  <Cell key={idx} fill={entry.pnl >= 0 ? '#22c55e' : '#ef4444'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-5">
      {/* Dashboard Filters */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-44">
            <Select
              aria-label="Date range preset"
              value={preset}
              onChange={(e) => setPreset(e.target.value as DateRangePreset)}
            >
              {PRESET_LABELS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>

          {preset === 'custom' && (
            <>
              <Input
                type="date"
                aria-label="Custom start date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-40"
              />
              <Input
                type="date"
                aria-label="Custom end date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-40"
              />
            </>
          )}

          <div className="w-40">
            <Select
              aria-label="Dashboard instrument filter"
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
            >
              <option value="all">All Instruments</option>
              {uniqueSymbols.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-52">
            <Select
              aria-label="Dashboard strategy filter"
              value={strategyFilter}
              onChange={(e) => setStrategyFilter(e.target.value)}
            >
              <option value="all">All Strategies</option>
              {uniqueStrategies.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </div>

          <div className="ml-auto text-xs text-[var(--text-muted)]">
            Base Currency: <strong className="text-[var(--text-primary)]">{displayCurrency}</strong>
          </div>
        </div>
      </Card>

      {/* 14 Financial Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {kpiCards.map((card) => (
          <Card
            key={card.label}
            className="p-3.5 flex flex-col justify-between hover:border-[var(--border-glow)]"
          >
            <div className="text-[11px] font-medium text-[var(--text-muted)]">{card.label}</div>
            <div
              className={`mt-1.5 text-base font-bold font-mono-num tracking-tight ${
                card.tone === 'profit'
                  ? 'text-emerald-500'
                  : card.tone === 'loss'
                    ? 'text-red-500'
                    : 'text-[var(--text-primary)]'
              }`}
            >
              {card.value}
            </div>
            {card.sub && (
              <div className="mt-1 text-[10px] text-[var(--text-muted)] truncate" title={card.sub}>
                {card.sub}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Main Interactive Equity & P&L Line Chart */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Profit & Loss / Account Equity Over Time
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Daily/Period P&L, Cumulative P&L, and Account Equity ({displayCurrency})
            </p>
          </div>
          <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-0.5 text-xs">
            {(['daily', 'weekly', 'monthly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setCurveGranularity(g)}
                className={`px-2.5 py-1 rounded capitalize cursor-pointer ${
                  curveGranularity === g
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {pnlCurveData.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-xs text-[var(--text-muted)]">
            No closed trades in the selected range yet.
          </div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pnlCurveData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                  formatter={(value: number, name: string) => [
                    formatCurrency(value, displayCurrency),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="accountEquity"
                  name="Account Equity"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="cumulativePnl"
                  name="Cumulative P&L"
                  stroke="#22c55e"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="periodPnl"
                  name="Period P&L"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Secondary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {renderPnlBarChart(
          'Monthly Profit / Loss',
          monthlyBarData.map((d) => ({ name: d.month, pnl: d.pnl }))
        )}
        {renderPnlBarChart(
          'Yearly Profit / Loss',
          yearlyBarData.map((d) => ({ name: d.year, pnl: d.pnl }))
        )}

        <Card className="p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
            Winning vs Losing Trades
          </h3>
          {metrics.totalClosedTrades === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[var(--text-muted)]">
              No closed trades yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={winLossData.filter((d) => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {winLossData
                      .filter((d) => d.value > 0)
                      .map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderPnlBarChart('Profit / Loss by Trading Session', sessionData)}
        {renderPnlBarChart('Profit / Loss by Instrument', instrumentData)}
        {renderPnlBarChart('Profit / Loss by Strategy / Setup', strategyData)}
        {renderPnlBarChart('Profit / Loss by Timeframe', timeframeData)}
      </div>

      {renderPnlBarChart('Trading Performance by Weekday', weekdayData)}
    </div>
  );
}
