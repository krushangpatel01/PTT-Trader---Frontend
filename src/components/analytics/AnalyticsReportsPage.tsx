import { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';
import { Award, Download, FileText, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatCurrency, formatSignedPnl } from '@/lib/currency';
import {
  buildMonthlyReports,
  buildStrategyAnalytics,
  buildYearlyReports,
} from '@/lib/financial';
import { downloadTextFile } from '@/lib/utils';

export function AnalyticsReportsPage() {
  const {
    trades,
    transactions,
    accounts,
    activeAccountId,
    displayCurrency,
    displayTimezone,
  } = useTrading();

  const yearlyReports = useMemo(
    () =>
      buildYearlyReports({
        trades,
        transactions,
        accounts,
        accountIdFilter: activeAccountId,
        timeZone: displayTimezone,
      }),
    [trades, transactions, accounts, activeAccountId, displayTimezone]
  );

  const availableYears = useMemo(() => {
    const yrs = yearlyReports.map((r) => r.year);
    return yrs.length > 0 ? yrs : [new Date().getUTCFullYear()];
  }, [yearlyReports]);

  const [selectedYear, setSelectedYear] = useState<number>(
    () => availableYears[availableYears.length - 1]
  );
  const [compareYearA, setCompareYearA] = useState<number>(availableYears[0]);
  const [compareYearB, setCompareYearB] = useState<number>(
    availableYears[availableYears.length - 1]
  );
  const [compareMonthA, setCompareMonthA] = useState<number>(1);
  const [compareMonthB, setCompareMonthB] = useState<number>(new Date().getUTCMonth() + 1);
  const [selectedMonthDetail, setSelectedMonthDetail] = useState<number | 'all'>('all');

  const monthlyReports = useMemo(
    () =>
      buildMonthlyReports({
        trades,
        transactions,
        accounts,
        year: selectedYear,
        accountIdFilter: activeAccountId,
        timeZone: displayTimezone,
      }),
    [trades, transactions, accounts, selectedYear, activeAccountId, displayTimezone]
  );

  const activeMonthlyRows = useMemo(
    () =>
      selectedMonthDetail === 'all'
        ? monthlyReports
        : monthlyReports.filter((m) => m.month === selectedMonthDetail),
    [monthlyReports, selectedMonthDetail]
  );

  const bestAndWorstMonth = useMemo(() => {
    const withTrades = monthlyReports.filter((m) => m.tradeCount > 0);
    if (withTrades.length === 0) return { best: null, worst: null };
    const sorted = [...withTrades].sort((a, b) => b.netPnl - a.netPnl);
    return { best: sorted[0], worst: sorted[sorted.length - 1] };
  }, [monthlyReports]);

  const strategyAnalytics = useMemo(() => {
    const scoped =
      activeAccountId === 'all'
        ? trades
        : trades.filter((t) => t.accountId === activeAccountId);
    return buildStrategyAnalytics(scoped);
  }, [trades, activeAccountId]);

  const emaComparison = useMemo(() => {
    const above = strategyAnalytics.find((s) =>
      s.strategyName.toLowerCase().includes('crossing above')
    );
    const below = strategyAnalytics.find((s) =>
      s.strategyName.toLowerCase().includes('crossing below')
    );
    return { above, below };
  }, [strategyAnalytics]);

  const handleExportMonthlyCsv = () => {
    const csv = Papa.unparse(
      monthlyReports.map((m) => ({
        Year: m.year,
        Month: m.monthLabel,
        Currency: displayCurrency,
        StartingBalance: m.startingBalance,
        Deposits: m.deposits,
        Withdrawals: m.withdrawals,
        GrossProfit: m.grossProfit,
        GrossLoss: m.grossLoss,
        TradingCosts: m.tradingCosts,
        NetPnL: m.netPnl,
        Trades: m.tradeCount,
        WinRate: m.winRate !== null ? `${m.winRate}%` : 'N/A',
        ProfitFactor: m.profitFactor !== null ? m.profitFactor : 'N/A',
        EndingBalance: m.endingBalance,
      }))
    );
    downloadTextFile(`ptt-trader-monthly-report-${selectedYear}.csv`, csv);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`PTT Trader — Financial Report (${selectedYear})`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Currency: ${displayCurrency} | Timezone: ${displayTimezone}`, 14, 21);

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'Month',
          'Start Bal',
          'Deposits',
          'Withdrawals',
          'Gross Profit',
          'Gross Loss',
          'Costs',
          'Net P&L',
          'Trades',
          'Win Rate',
          'PF',
          'End Bal',
        ],
      ],
      body: monthlyReports.map((m) => [
        m.monthLabel,
        formatCurrency(m.startingBalance, displayCurrency),
        formatCurrency(m.deposits, displayCurrency),
        formatCurrency(m.withdrawals, displayCurrency),
        formatCurrency(m.grossProfit, displayCurrency),
        formatCurrency(m.grossLoss, displayCurrency),
        formatCurrency(m.tradingCosts, displayCurrency),
        formatSignedPnl(m.netPnl, displayCurrency),
        String(m.tradeCount),
        m.winRate !== null ? `${m.winRate}%` : 'N/A',
        m.profitFactor !== null ? m.profitFactor.toFixed(2) : 'N/A',
        formatCurrency(m.endingBalance, displayCurrency),
      ]),
      styles: { fontSize: 8 },
    });

    const afterMonthlyY =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 110;

    autoTable(doc, {
      startY: afterMonthlyY + 10,
      head: [
        [
          'Year',
          'Start Bal',
          'Deposits',
          'Withdrawals',
          'Gross Profit',
          'Gross Loss',
          'Costs',
          'Net P&L',
          'Trades',
          'Win Rate',
          'PF',
          'Max DD',
          'End Bal',
        ],
      ],
      body: yearlyReports.map((y) => [
        String(y.year),
        formatCurrency(y.startingBalance, displayCurrency),
        formatCurrency(y.totalDeposits, displayCurrency),
        formatCurrency(y.totalWithdrawals, displayCurrency),
        formatCurrency(y.grossProfit, displayCurrency),
        formatCurrency(y.grossLoss, displayCurrency),
        formatCurrency(y.totalTradingCosts, displayCurrency),
        formatSignedPnl(y.netPnl, displayCurrency),
        String(y.tradeCount),
        y.winRate !== null ? `${y.winRate}%` : 'N/A',
        y.profitFactor !== null ? y.profitFactor.toFixed(2) : 'N/A',
        formatCurrency(y.maxDrawdown, displayCurrency),
        formatCurrency(y.endingBalance, displayCurrency),
      ]),
      styles: { fontSize: 8 },
    });

    doc.save(`ptt-trader-report-${selectedYear}.pdf`);
  };

  const yearCompA = yearlyReports.find((y) => y.year === compareYearA);
  const yearCompB = yearlyReports.find((y) => y.year === compareYearB);
  const monthCompA = monthlyReports.find((m) => m.month === compareMonthA);
  const monthCompB = monthlyReports.find((m) => m.month === compareMonthB);

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Analytics & Financial Reports
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Monthly & yearly P&L statements, period comparisons, and strategy expectancy ({displayCurrency})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-28">
            <Select
              aria-label="Report year"
              value={String(selectedYear)}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-36">
            <Select
              aria-label="Month filter"
              value={String(selectedMonthDetail)}
              onChange={(e) =>
                setSelectedMonthDetail(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
            >
              <option value="all">All 12 Months</option>
              {monthlyReports.map((m) => (
                <option key={m.month} value={m.month}>
                  {m.monthLabel}
                </option>
              ))}
            </Select>
          </div>
          <Button size="sm" variant="outline" onClick={handleExportMonthlyCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button size="sm" onClick={handleExportPdf}>
            <FileText className="h-3.5 w-3.5" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Best & Worst Performing Months */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
              Best Performing Month ({selectedYear})
            </div>
            <div className="text-base font-bold mt-1">
              {bestAndWorstMonth.best ? bestAndWorstMonth.best.monthLabel : 'No closed trades'}
            </div>
            {bestAndWorstMonth.best && (
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                {bestAndWorstMonth.best.tradeCount} trades • Win Rate:{' '}
                {bestAndWorstMonth.best.winRate !== null ? `${bestAndWorstMonth.best.winRate}%` : 'N/A'}
              </div>
            )}
          </div>
          {bestAndWorstMonth.best && (
            <div className="text-lg font-bold font-mono-num text-emerald-500">
              {formatSignedPnl(bestAndWorstMonth.best.netPnl, displayCurrency)}
            </div>
          )}
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 text-red-500" />
              Worst Performing Month ({selectedYear})
            </div>
            <div className="text-base font-bold mt-1">
              {bestAndWorstMonth.worst ? bestAndWorstMonth.worst.monthLabel : 'No closed trades'}
            </div>
            {bestAndWorstMonth.worst && (
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                {bestAndWorstMonth.worst.tradeCount} trades • Win Rate:{' '}
                {bestAndWorstMonth.worst.winRate !== null
                  ? `${bestAndWorstMonth.worst.winRate}%`
                  : 'N/A'}
              </div>
            )}
          </div>
          {bestAndWorstMonth.worst && (
            <div
              className={`text-lg font-bold font-mono-num ${
                bestAndWorstMonth.worst.netPnl >= 0 ? 'text-emerald-500' : 'text-red-500'
              }`}
            >
              {formatSignedPnl(bestAndWorstMonth.worst.netPnl, displayCurrency)}
            </div>
          )}
        </Card>
      </div>

      {/* Monthly Financial Report Table */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
          <h3 className="text-sm font-semibold">Monthly Performance Breakdown — {selectedYear}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Month</th>
                <th className="px-3 py-2.5 font-semibold text-right">Start Balance</th>
                <th className="px-3 py-2.5 font-semibold text-right">Deposits</th>
                <th className="px-3 py-2.5 font-semibold text-right">Withdrawals</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross Profit</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross Loss</th>
                <th className="px-3 py-2.5 font-semibold text-right">Costs</th>
                <th className="px-3 py-2.5 font-semibold text-right">Net P&L</th>
                <th className="px-3 py-2.5 font-semibold text-right">Trades</th>
                <th className="px-3 py-2.5 font-semibold text-right">Win Rate</th>
                <th className="px-3 py-2.5 font-semibold text-right">Profit Factor</th>
                <th className="px-3 py-2.5 font-semibold text-right">End Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {activeMonthlyRows.map((m) => (
                <tr key={m.month} className="hover:bg-[var(--bg-surface-elevated)]/50">
                  <td className="px-3 py-2 font-medium">{m.monthLabel}</td>
                  <td className="px-3 py-2 text-right font-mono-num">
                    {formatCurrency(m.startingBalance, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[var(--text-secondary)]">
                    {formatCurrency(m.deposits, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[var(--text-secondary)]">
                    {formatCurrency(m.withdrawals, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-emerald-500">
                    {formatCurrency(m.grossProfit, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-red-500">
                    {formatCurrency(m.grossLoss, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[var(--text-muted)]">
                    {formatCurrency(m.tradingCosts, displayCurrency)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono-num font-semibold ${
                      m.netPnl > 0
                        ? 'text-emerald-500'
                        : m.netPnl < 0
                          ? 'text-red-500'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatSignedPnl(m.netPnl, displayCurrency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num">{m.tradeCount}</td>
                  <td className="px-3 py-2 text-right font-mono-num">
                    {m.winRate !== null ? `${m.winRate.toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num">
                    {m.profitFactor !== null ? m.profitFactor.toFixed(2) : 'N/A'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num font-semibold">
                    {formatCurrency(m.endingBalance, displayCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Yearly Financial Report Table */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
          <h3 className="text-sm font-semibold">Yearly Performance Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Year</th>
                <th className="px-3 py-2.5 font-semibold text-right">Start Balance</th>
                <th className="px-3 py-2.5 font-semibold text-right">Deposits</th>
                <th className="px-3 py-2.5 font-semibold text-right">Withdrawals</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross Profit</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross Loss</th>
                <th className="px-3 py-2.5 font-semibold text-right">Costs</th>
                <th className="px-3 py-2.5 font-semibold text-right">Net P&L</th>
                <th className="px-3 py-2.5 font-semibold text-right">Trades</th>
                <th className="px-3 py-2.5 font-semibold text-right">Win Rate</th>
                <th className="px-3 py-2.5 font-semibold text-right">PF</th>
                <th className="px-3 py-2.5 font-semibold text-right">Max DD</th>
                <th className="px-3 py-2.5 font-semibold text-right">End Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {yearlyReports.map((y) => (
                <tr key={y.year}>
                  <td className="px-3 py-2.5 font-semibold">{y.year}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {formatCurrency(y.startingBalance, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {formatCurrency(y.totalDeposits, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {formatCurrency(y.totalWithdrawals, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-emerald-500">
                    {formatCurrency(y.grossProfit, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-red-500">
                    {formatCurrency(y.grossLoss, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {formatCurrency(y.totalTradingCosts, displayCurrency)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono-num font-bold ${
                      y.netPnl > 0
                        ? 'text-emerald-500'
                        : y.netPnl < 0
                          ? 'text-red-500'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatSignedPnl(y.netPnl, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">{y.tradeCount}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {y.winRate !== null ? `${y.winRate.toFixed(1)}%` : 'N/A'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {y.profitFactor !== null ? y.profitFactor.toFixed(2) : 'N/A'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-red-500">
                    {formatCurrency(y.maxDrawdown, displayCurrency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                    {formatCurrency(y.endingBalance, displayCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Period Comparison Widgets (Compare Years & Compare Months) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Compare Years</h3>
            <div className="flex items-center gap-2">
              <Select
                aria-label="Compare year A"
                value={String(compareYearA)}
                onChange={(e) => setCompareYearA(Number(e.target.value))}
                className="w-24 py-1 text-xs"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
              <span className="text-xs text-[var(--text-muted)]">vs</span>
              <Select
                aria-label="Compare year B"
                value={String(compareYearB)}
                onChange={(e) => setCompareYearB(Number(e.target.value))}
                className="w-24 py-1 text-xs"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs border-t border-[var(--border-subtle)] pt-3">
            <div className="text-[var(--text-muted)]">Metric</div>
            <div className="font-semibold text-right">{compareYearA}</div>
            <div className="font-semibold text-right">{compareYearB}</div>

            <div>Net P&L</div>
            <div className="text-right font-mono-num">
              {yearCompA ? formatSignedPnl(yearCompA.netPnl, displayCurrency) : '—'}
            </div>
            <div className="text-right font-mono-num">
              {yearCompB ? formatSignedPnl(yearCompB.netPnl, displayCurrency) : '—'}
            </div>

            <div>Win Rate</div>
            <div className="text-right font-mono-num">
              {yearCompA?.winRate !== null && yearCompA ? `${yearCompA.winRate}%` : 'N/A'}
            </div>
            <div className="text-right font-mono-num">
              {yearCompB?.winRate !== null && yearCompB ? `${yearCompB.winRate}%` : 'N/A'}
            </div>

            <div>Profit Factor</div>
            <div className="text-right font-mono-num">
              {yearCompA?.profitFactor !== null && yearCompA ? yearCompA.profitFactor : 'N/A'}
            </div>
            <div className="text-right font-mono-num">
              {yearCompB?.profitFactor !== null && yearCompB ? yearCompB.profitFactor : 'N/A'}
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Compare Months ({selectedYear})</h3>
            <div className="flex items-center gap-2">
              <Select
                aria-label="Compare month A"
                value={String(compareMonthA)}
                onChange={(e) => setCompareMonthA(Number(e.target.value))}
                className="w-28 py-1 text-xs"
              >
                {monthlyReports.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.monthLabel}
                  </option>
                ))}
              </Select>
              <span className="text-xs text-[var(--text-muted)]">vs</span>
              <Select
                aria-label="Compare month B"
                value={String(compareMonthB)}
                onChange={(e) => setCompareMonthB(Number(e.target.value))}
                className="w-28 py-1 text-xs"
              >
                {monthlyReports.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.monthLabel}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs border-t border-[var(--border-subtle)] pt-3">
            <div className="text-[var(--text-muted)]">Metric</div>
            <div className="font-semibold text-right">{monthCompA?.monthLabel}</div>
            <div className="font-semibold text-right">{monthCompB?.monthLabel}</div>

            <div>Net P&L</div>
            <div className="text-right font-mono-num">
              {monthCompA ? formatSignedPnl(monthCompA.netPnl, displayCurrency) : '—'}
            </div>
            <div className="text-right font-mono-num">
              {monthCompB ? formatSignedPnl(monthCompB.netPnl, displayCurrency) : '—'}
            </div>

            <div>Trades</div>
            <div className="text-right font-mono-num">{monthCompA?.tradeCount ?? 0}</div>
            <div className="text-right font-mono-num">{monthCompB?.tradeCount ?? 0}</div>

            <div>Win Rate</div>
            <div className="text-right font-mono-num">
              {monthCompA?.winRate !== null && monthCompA ? `${monthCompA.winRate}%` : 'N/A'}
            </div>
            <div className="text-right font-mono-num">
              {monthCompB?.winRate !== null && monthCompB ? `${monthCompB.winRate}%` : 'N/A'}
            </div>
          </div>
        </Card>
      </div>

      {/* Strategy Analytics & EMA 9/21 Section */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-500" />
              Strategy Performance & EMA 9/21 Crossover Analytics
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Evaluated by Net P&L, Profit Factor, and R-Multiple — high win rate alone does not guarantee profitability.
            </p>
          </div>
        </div>

        {(emaComparison.above || emaComparison.below) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: 'EMA 9 crossing above EMA 21', data: emaComparison.above },
              { label: 'EMA 9 crossing below EMA 21', data: emaComparison.below },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">{item.label}</span>
                  {item.data && (
                    <Badge variant={item.data.netPnl >= 0 ? 'profit' : 'loss'}>
                      {formatSignedPnl(item.data.netPnl, displayCurrency)}
                    </Badge>
                  )}
                </div>
                {item.data ? (
                  <div className="grid grid-cols-4 gap-2 text-[11px] text-[var(--text-secondary)] pt-1">
                    <div>Trades: {item.data.totalTrades}</div>
                    <div>WR: {item.data.winRate !== null ? `${item.data.winRate}%` : 'N/A'}</div>
                    <div>PF: {item.data.profitFactor !== null ? item.data.profitFactor : 'N/A'}</div>
                    <div>
                      Avg R:{' '}
                      {item.data.averageRMultiple !== null
                        ? `${item.data.averageRMultiple}R`
                        : '—'}
                    </div>
                  </div>
                ) : (
                  <div className="text-[var(--text-muted)]">No closed trades recorded yet.</div>
                )}
              </div>
            ))}
          </div>
        )}

        {strategyAnalytics.length > 0 && (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={strategyAnalytics.map((s) => ({ name: s.strategyName, pnl: s.netPnl }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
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
                  formatter={(v: number) => [formatSignedPnl(v, displayCurrency), 'Net P&L']}
                />
                <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>
                  {strategyAnalytics.map((s, idx) => (
                    <Cell key={idx} fill={s.netPnl >= 0 ? '#22c55e' : '#ef4444'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2 font-semibold">Strategy</th>
                <th className="px-3 py-2 font-semibold text-right">Trades</th>
                <th className="px-3 py-2 font-semibold text-right">Win Rate</th>
                <th className="px-3 py-2 font-semibold text-right">Net P&L</th>
                <th className="px-3 py-2 font-semibold text-right">Profit Factor</th>
                <th className="px-3 py-2 font-semibold text-right">Avg R</th>
                <th className="px-3 py-2 font-semibold text-right">Avg Win</th>
                <th className="px-3 py-2 font-semibold text-right">Avg Loss</th>
                <th className="px-3 py-2 font-semibold text-right">Max DD</th>
                <th className="px-3 py-2 font-semibold">Best TF</th>
                <th className="px-3 py-2 font-semibold">Best Session</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {strategyAnalytics.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-6 text-center text-[var(--text-muted)]">
                    Record closed trades with setups to analyze strategy performance.
                  </td>
                </tr>
              ) : (
                strategyAnalytics.map((s) => (
                  <tr key={s.strategyName}>
                    <td className="px-3 py-2 font-medium">{s.strategyName}</td>
                    <td className="px-3 py-2 text-right font-mono-num">{s.totalTrades}</td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {s.winRate !== null ? `${s.winRate.toFixed(1)}%` : 'N/A'}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono-num font-semibold ${
                        s.netPnl > 0
                          ? 'text-emerald-500'
                          : s.netPnl < 0
                            ? 'text-red-500'
                            : ''
                      }`}
                    >
                      {formatSignedPnl(s.netPnl, displayCurrency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {s.profitFactor !== null ? s.profitFactor.toFixed(2) : 'N/A'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {s.averageRMultiple !== null ? `${s.averageRMultiple}R` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num text-emerald-500">
                      {s.averageWin !== null ? formatCurrency(s.averageWin, displayCurrency) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num text-red-500">
                      {s.averageLoss !== null ? formatCurrency(s.averageLoss, displayCurrency) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num text-red-400">
                      {formatCurrency(s.maxDrawdown, displayCurrency)}
                    </td>
                    <td className="px-3 py-2">{s.bestTimeframe}</td>
                    <td className="px-3 py-2">{s.bestSession}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
