import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { TradeFormModal } from '@/components/journal/TradeFormModal';
import { Badge, Button, Card, Modal, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatSignedPnl } from '@/lib/currency';
import { buildCalendarDaySummaries, roundMoney } from '@/lib/financial';
import { formatTimeOnlyInTimezone, getDateKeyInTimezone } from '@/lib/timezone';
import type { CalendarDaySummary } from '@/types/trading';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function TradingCalendarPage() {
  const {
    trades,
    accounts,
    instruments,
    activeAccountId,
    displayCurrency,
    displayTimezone,
  } = useTrading();

  const todayKey = getDateKeyInTimezone(new Date(), displayTimezone);
  const [todayYear, todayMonth] = todayKey.split('-').map(Number);

  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [selectedYear, setSelectedYear] = useState(todayYear);
  const [selectedMonth, setSelectedMonth] = useState(todayMonth); // 1..12
  const [weekAnchorDate, setWeekAnchorDate] = useState(todayKey);
  const [instrumentFilter, setInstrumentFilter] = useState('all');

  const [selectedDay, setSelectedDay] = useState<CalendarDaySummary | null>(null);
  const [emptyDayModalDate, setEmptyDayModalDate] = useState<string | null>(null);
  const [addTradeDate, setAddTradeDate] = useState<string | null>(null);

  const daySummaries = useMemo(
    () => buildCalendarDaySummaries(trades, displayTimezone, activeAccountId, instrumentFilter),
    [trades, displayTimezone, activeAccountId, instrumentFilter]
  );

  const uniqueSymbols = useMemo(() => {
    const s = new Set(instruments.map((i) => i.symbol));
    trades.forEach((t) => s.add(t.symbol));
    return Array.from(s).sort();
  }, [instruments, trades]);

  // Build Monthly 6x7 grid (Monday-first)
  const monthGridCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(selectedYear, selectedMonth - 1, 1));
    const daysInMonth = new Date(Date.UTC(selectedYear, selectedMonth, 0)).getUTCDate();
    const startWeekday = (firstDay.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6

    const cells: { dateKey: string | null; dayNumber: number | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateKey: null, dayNumber: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${String(selectedYear).padStart(4, '0')}-${String(selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateKey, dayNumber: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateKey: null, dayNumber: null });
    }
    return cells;
  }, [selectedYear, selectedMonth]);

  // Monthly totals
  const monthTotals = useMemo(() => {
    const prefix = `${String(selectedYear).padStart(4, '0')}-${String(selectedMonth).padStart(2, '0')}`;
    let netPnl = 0;
    let tradeCount = 0;
    let winDays = 0;
    let lossDays = 0;
    for (const [key, summary] of daySummaries.entries()) {
      if (key.startsWith(prefix)) {
        netPnl = roundMoney(netPnl + summary.netPnl);
        tradeCount += summary.tradeCount;
        if (summary.netPnl > 0) winDays += 1;
        else if (summary.netPnl < 0) lossDays += 1;
      }
    }
    return { netPnl, tradeCount, winDays, lossDays };
  }, [daySummaries, selectedYear, selectedMonth]);

  // Weekly 7 days (Mon..Sun containing weekAnchorDate)
  const weekDays = useMemo(() => {
    const anchor = new Date(`${weekAnchorDate}T00:00:00Z`);
    const offset = (anchor.getUTCDay() + 6) % 7;
    const monday = new Date(anchor.getTime() - offset * 86400000);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(monday.getTime() + i * 86400000);
      return dt.toISOString().slice(0, 10);
    });
  }, [weekAnchorDate]);

  const navigatePrev = () => {
    if (viewMode === 'monthly') {
      if (selectedMonth === 1) {
        setSelectedYear((y) => y - 1);
        setSelectedMonth(12);
      } else {
        setSelectedMonth((m) => m - 1);
      }
    } else if (viewMode === 'weekly') {
      const dt = new Date(`${weekAnchorDate}T00:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() - 7);
      setWeekAnchorDate(dt.toISOString().slice(0, 10));
    } else {
      setSelectedYear((y) => y - 1);
    }
  };

  const navigateNext = () => {
    if (viewMode === 'monthly') {
      if (selectedMonth === 12) {
        setSelectedYear((y) => y + 1);
        setSelectedMonth(1);
      } else {
        setSelectedMonth((m) => m + 1);
      }
    } else if (viewMode === 'weekly') {
      const dt = new Date(`${weekAnchorDate}T00:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + 7);
      setWeekAnchorDate(dt.toISOString().slice(0, 10));
    } else {
      setSelectedYear((y) => y + 1);
    }
  };

  const goToday = () => {
    setSelectedYear(todayYear);
    setSelectedMonth(todayMonth);
    setWeekAnchorDate(todayKey);
  };

  const handleDayClick = (dateKey: string) => {
    const summary = daySummaries.get(dateKey);
    if (summary) {
      setSelectedDay(summary);
    } else {
      setEmptyDayModalDate(dateKey);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Trading Calendar</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Aggregated by trade exit date in {displayTimezone === 'UTC' ? 'UTC' : 'India Time (IST)'} •{' '}
            Currency: {displayCurrency}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <Select
              aria-label="Calendar instrument filter"
              value={instrumentFilter}
              onChange={(e) => setInstrumentFilter(e.target.value)}
            >
              <option value="all">All Symbols</option>
              {uniqueSymbols.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
            {(['monthly', 'weekly', 'yearly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-2.5 py-1 rounded capitalize cursor-pointer ${
                  viewMode === m
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Navigation & Summary Bar */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={navigatePrev} aria-label="Previous period">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={goToday}>
            Today
          </Button>
          <Button size="sm" variant="outline" onClick={navigateNext} aria-label="Next period">
            <ChevronRight className="h-4 w-4" />
          </Button>

          <span className="ml-2 text-sm font-semibold text-[var(--text-primary)]">
            {viewMode === 'monthly'
              ? `${MONTHS[selectedMonth - 1]} ${selectedYear}`
              : viewMode === 'weekly'
                ? `Week of ${weekDays[0]} → ${weekDays[6]}`
                : `${selectedYear} Overview`}
          </span>
        </div>

        {viewMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-[var(--text-muted)]">Month Net P&L: </span>
              <span
                className={`font-mono-num font-bold ${
                  monthTotals.netPnl > 0
                    ? 'text-emerald-500'
                    : monthTotals.netPnl < 0
                      ? 'text-red-500'
                      : 'text-[var(--text-primary)]'
                }`}
              >
                {formatSignedPnl(monthTotals.netPnl, displayCurrency)}
              </span>
            </div>
            <div className="text-[var(--text-muted)]">
              Trades: <strong className="text-[var(--text-primary)]">{monthTotals.tradeCount}</strong>
            </div>
            <div className="text-emerald-500">Green Days: {monthTotals.winDays}</div>
            <div className="text-red-500">Red Days: {monthTotals.lossDays}</div>
          </div>
        )}
      </Card>

      {/* MONTHLY VIEW */}
      {viewMode === 'monthly' && (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
            {monthGridCells.map((cell, idx) => {
              if (!cell.dateKey) {
                return (
                  <div
                    key={idx}
                    className="min-h-[92px] sm:min-h-[112px] bg-[var(--bg-app)]/40"
                  />
                );
              }
              const summary = daySummaries.get(cell.dateKey);
              const isToday = cell.dateKey === todayKey;
              const isProfit = summary && summary.netPnl > 0;
              const isLoss = summary && summary.netPnl < 0;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => handleDayClick(cell.dateKey!)}
                  className={`min-h-[92px] sm:min-h-[112px] p-2 text-left flex flex-col justify-between transition-colors cursor-pointer hover:bg-[var(--bg-surface-elevated)]/80 ${
                    isProfit
                      ? 'bg-emerald-500/8'
                      : isLoss
                        ? 'bg-red-500/8'
                        : ''
                  } ${isToday ? 'ring-2 ring-inset ring-blue-500' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold ${
                        isToday
                          ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {summary && (
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {summary.tradeCount}t
                      </span>
                    )}
                  </div>

                  {summary && (
                    <div className="mt-1 space-y-0.5">
                      <div
                        className={`text-xs sm:text-sm font-bold font-mono-num truncate ${
                          summary.netPnl > 0
                            ? 'text-emerald-500'
                            : summary.netPnl < 0
                              ? 'text-red-500'
                              : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatSignedPnl(summary.netPnl, displayCurrency)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] hidden sm:block">
                        {summary.winningTrades}W / {summary.losingTrades}L
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* WEEKLY VIEW */}
      {viewMode === 'weekly' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map((dateKey, idx) => {
            const summary = daySummaries.get(dateKey);
            const isToday = dateKey === todayKey;
            return (
              <Card
                key={dateKey}
                onClick={() => handleDayClick(dateKey)}
                className={`p-3 cursor-pointer hover:border-blue-500/50 transition-colors ${
                  isToday ? 'ring-2 ring-blue-500' : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">{WEEKDAYS[idx]}</span>
                  <span className="font-mono-num text-[var(--text-muted)]">{dateKey.slice(5)}</span>
                </div>
                {summary ? (
                  <div className="mt-4 space-y-1">
                    <div
                      className={`text-base font-bold font-mono-num ${
                        summary.netPnl > 0
                          ? 'text-emerald-500'
                          : summary.netPnl < 0
                            ? 'text-red-500'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatSignedPnl(summary.netPnl, displayCurrency)}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {summary.tradeCount} trade{summary.tradeCount === 1 ? '' : 's'} ({summary.winningTrades}W / {summary.losingTrades}L)
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-xs text-[var(--text-muted)]">No closed trades</div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* YEARLY OVERVIEW */}
      {viewMode === 'yearly' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MONTHS.map((mName, idx) => {
            const mNum = idx + 1;
            const prefix = `${String(selectedYear).padStart(4, '0')}-${String(mNum).padStart(2, '0')}`;
            let netPnl = 0;
            let count = 0;
            let wins = 0;
            let losses = 0;
            for (const [k, s] of daySummaries.entries()) {
              if (k.startsWith(prefix)) {
                netPnl = roundMoney(netPnl + s.netPnl);
                count += s.tradeCount;
                wins += s.winningTrades;
                losses += s.losingTrades;
              }
            }
            return (
              <Card
                key={mName}
                onClick={() => {
                  setSelectedMonth(mNum);
                  setViewMode('monthly');
                }}
                className="p-4 cursor-pointer hover:border-blue-500/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{mName}</span>
                  <span className="text-xs text-[var(--text-muted)]">{count} trades</span>
                </div>
                <div
                  className={`mt-2 text-lg font-bold font-mono-num ${
                    count === 0
                      ? 'text-[var(--text-muted)]'
                      : netPnl > 0
                        ? 'text-emerald-500'
                        : netPnl < 0
                          ? 'text-red-500'
                          : 'text-[var(--text-primary)]'
                  }`}
                >
                  {count === 0 ? '—' : formatSignedPnl(netPnl, displayCurrency)}
                </div>
                {count > 0 && (
                  <div className="mt-1 text-xs text-[var(--text-muted)]">
                    {wins}W / {losses}L
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Day Detail Modal */}
      <Modal
        open={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={`Trades Closed on ${selectedDay?.dateKey ?? ''}`}
        subtitle={
          selectedDay
            ? `Total Net P&L: ${formatSignedPnl(selectedDay.netPnl, displayCurrency)} • ${selectedDay.tradeCount} trades (${selectedDay.winningTrades}W / ${selectedDay.losingTrades}L)`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {selectedDay && (
          <div className="space-y-4">
            <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)]">
              {selectedDay.trades.map((t) => {
                const cur = accounts.find((a) => a.id === t.accountId)?.currency ?? displayCurrency;
                return (
                  <div key={t.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{t.symbol}</span>
                        <Badge variant={t.tradeType === 'Buy' ? 'profit' : 'loss'}>
                          {t.tradeType}
                        </Badge>
                        <span className="font-mono-num text-[var(--text-muted)]">{t.tradeId}</span>
                      </div>
                      <div className="text-[var(--text-muted)]">
                        {formatTimeOnlyInTimezone(t.entryTime, displayTimezone)} →{' '}
                        {formatTimeOnlyInTimezone(t.exitTime, displayTimezone)} ({displayTimezone === 'UTC' ? 'UTC' : 'IST'}) •{' '}
                        {t.lots} lots • {t.setupName || 'No setup'}
                      </div>
                    </div>
                    <div
                      className={`font-mono-num font-bold ${
                        (t.netPnl ?? 0) > 0
                          ? 'text-emerald-500'
                          : (t.netPnl ?? 0) < 0
                            ? 'text-red-500'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatSignedPnl(t.netPnl, cur)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={() => {
                  const dk = selectedDay.dateKey;
                  setSelectedDay(null);
                  setAddTradeDate(dk);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Trade on {selectedDay.dateKey}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Empty Day Quick Add Modal */}
      <Modal
        open={Boolean(emptyDayModalDate)}
        onClose={() => setEmptyDayModalDate(null)}
        title={`No Trades on ${emptyDayModalDate ?? ''}`}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--text-secondary)]">
            No closed trades were recorded on <strong>{emptyDayModalDate}</strong>. Would you like to add a trade for this date?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEmptyDayModalDate(null)}>
              Close
            </Button>
            <Button
              onClick={() => {
                const dk = emptyDayModalDate!;
                setEmptyDayModalDate(null);
                setAddTradeDate(dk);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Trade
            </Button>
          </div>
        </div>
      </Modal>

      <TradeFormModal
        open={Boolean(addTradeDate)}
        onClose={() => setAddTradeDate(null)}
        initialDate={addTradeDate}
      />
    </div>
  );
}
