import Decimal from 'decimal.js';
import type {
  AccountTransaction,
  CalendarDaySummary,
  DashboardFilter,
  Instrument,
  MonthlyReportRow,
  PerformanceMetrics,
  StrategyAnalyticsRow,
  TimezoneOption,
  Trade,
  TradeResult,
  TradeType,
  TradingAccount,
  YearlyReportRow,
} from '@/types/trading';
import { getDateKeyInTimezone } from '@/lib/timezone';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export function toDecimal(val: number | string | null | undefined): Decimal {
  if (val === null || val === undefined || val === '') return new Decimal(0);
  return new Decimal(val);
}

export function roundMoney(val: Decimal | number): number {
  return new Decimal(val).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function calculateNetPnl(params: {
  grossPnl: number | null;
  commission?: number | null;
  swap?: number | null;
  otherCosts?: number | null;
  pnlIsNetFromBroker?: boolean;
  brokerNetPnl?: number | null;
}): number | null {
  const {
    grossPnl,
    commission = 0,
    swap = 0,
    otherCosts = 0,
    pnlIsNetFromBroker = false,
    brokerNetPnl = null,
  } = params;

  if (pnlIsNetFromBroker && brokerNetPnl !== null && brokerNetPnl !== undefined) {
    return roundMoney(brokerNetPnl);
  }
  if (grossPnl === null || grossPnl === undefined) {
    return brokerNetPnl !== null && brokerNetPnl !== undefined ? roundMoney(brokerNetPnl) : null;
  }

  const net = toDecimal(grossPnl)
    .minus(toDecimal(commission))
    .minus(toDecimal(swap))
    .minus(toDecimal(otherCosts));
  return roundMoney(net);
}

export function deriveTradeResult(
  netPnl: number | null | undefined,
  status: 'Open' | 'Closed' = 'Closed'
): TradeResult {
  if (status === 'Open') return 'Open';
  if (netPnl === null || netPnl === undefined) return 'Breakeven';
  const d = new Decimal(netPnl);
  if (d.gt(0)) return 'Win';
  if (d.lt(0)) return 'Loss';
  return 'Breakeven';
}

export function calculateRMultiple(
  netPnl: number | null | undefined,
  riskAmount: number | null | undefined
): number | null {
  if (netPnl === null || netPnl === undefined) return null;
  if (riskAmount === null || riskAmount === undefined || riskAmount <= 0) return null;
  return toDecimal(netPnl).div(toDecimal(riskAmount)).toDecimalPlaces(2).toNumber();
}

export function calculateGrossPnlFromPrices(params: {
  tradeType: TradeType;
  lots: number;
  entryPrice: number;
  exitPrice: number | null;
  instrument: Instrument | null | undefined;
}): number | null {
  const { tradeType, lots, entryPrice, exitPrice, instrument } = params;
  if (exitPrice === null || exitPrice === undefined || !instrument) return null;
  if (lots <= 0 || instrument.tickSize <= 0 || instrument.tickValue <= 0) return null;

  const priceDiff =
    tradeType === 'Buy'
      ? toDecimal(exitPrice).minus(toDecimal(entryPrice))
      : toDecimal(entryPrice).minus(toDecimal(exitPrice));

  const ticks = priceDiff.div(toDecimal(instrument.tickSize));
  const rawPnl = ticks.times(toDecimal(instrument.tickValue)).times(toDecimal(lots));
  return roundMoney(rawPnl);
}

export function getTradeRealizationDateKey(
  trade: Trade,
  timeZone: TimezoneOption | string = 'UTC'
): string {
  if (trade.exitTime) {
    return getDateKeyInTimezone(trade.exitTime, timeZone);
  }
  return trade.tradeDate;
}

export function resolveDateRangeBounds(
  filter: DashboardFilter,
  timeZone: TimezoneOption | string = 'UTC',
  now: Date = new Date()
): { startDate: string | null; endDate: string | null } {
  const todayKey = getDateKeyInTimezone(now, timeZone);
  const [y, m, d] = todayKey.split('-').map(Number);

  const shiftDays = (days: number): string => {
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  };

  switch (filter.preset) {
    case 'today':
      return { startDate: todayKey, endDate: todayKey };
    case 'yesterday': {
      const yest = shiftDays(-1);
      return { startDate: yest, endDate: yest };
    }
    case 'this_week': {
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = dt.getUTCDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      return { startDate: shiftDays(diffToMonday), endDate: todayKey };
    }
    case 'this_month': {
      const start = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
      return { startDate: start, endDate: todayKey };
    }
    case 'this_year': {
      return { startDate: `${String(y).padStart(4, '0')}-01-01`, endDate: todayKey };
    }
    case 'last_7_days':
      return { startDate: shiftDays(-6), endDate: todayKey };
    case 'last_30_days':
      return { startDate: shiftDays(-29), endDate: todayKey };
    case 'last_90_days':
      return { startDate: shiftDays(-89), endDate: todayKey };
    case 'custom':
      return {
        startDate: filter.customStartDate || null,
        endDate: filter.customEndDate || null,
      };
    case 'all_time':
    default:
      return { startDate: null, endDate: null };
  }
}

export function filterTrades(
  trades: Trade[],
  filter: DashboardFilter,
  timeZone: TimezoneOption | string = 'UTC',
  now: Date = new Date()
): Trade[] {
  const { startDate, endDate } = resolveDateRangeBounds(filter, timeZone, now);

  return trades.filter((t) => {
    if (filter.accountId !== 'all' && t.accountId !== filter.accountId) return false;
    if (filter.symbol !== 'all' && t.symbol !== filter.symbol) return false;
    if (filter.strategy !== 'all' && (t.setupName || '') !== filter.strategy) return false;

    const dateKey = getTradeRealizationDateKey(t, timeZone);
    if (startDate && dateKey < startDate) return false;
    if (endDate && dateKey > endDate) return false;
    return true;
  });
}

export function filterTransactions(
  transactions: AccountTransaction[],
  filter: DashboardFilter,
  timeZone: TimezoneOption | string = 'UTC',
  now: Date = new Date()
): AccountTransaction[] {
  const { startDate, endDate } = resolveDateRangeBounds(filter, timeZone, now);

  return transactions.filter((tx) => {
    if (filter.accountId !== 'all' && tx.accountId !== filter.accountId) return false;
    const dateKey = getDateKeyInTimezone(tx.transactionDate, timeZone);
    if (startDate && dateKey < startDate) return false;
    if (endDate && dateKey > endDate) return false;
    return true;
  });
}

export function calculateMaxDrawdownFromSeries(values: number[]): {
  maxDrawdown: number;
  maxDrawdownPercent: number | null;
} {
  if (values.length === 0) return { maxDrawdown: 0, maxDrawdownPercent: null };

  let peak = new Decimal(values[0]);
  let maxDd = new Decimal(0);
  let maxDdPct: Decimal | null = null;

  for (const val of values) {
    const current = new Decimal(val);
    if (current.gt(peak)) {
      peak = current;
    }
    const dd = peak.minus(current);
    if (dd.gt(maxDd)) {
      maxDd = dd;
      if (peak.gt(0)) {
        maxDdPct = dd.div(peak).times(100);
      }
    }
  }

  return {
    maxDrawdown: roundMoney(maxDd),
    maxDrawdownPercent: maxDdPct ? maxDdPct.toDecimalPlaces(2).toNumber() : null,
  };
}

export function calculatePerformanceMetrics(params: {
  trades: Trade[];
  transactions: AccountTransaction[];
  accounts: TradingAccount[];
  accountIdFilter: string | 'all';
  timeZone: TimezoneOption | string;
}): PerformanceMetrics {
  const { trades, transactions, accounts, accountIdFilter, timeZone } = params;

  const relevantAccounts =
    accountIdFilter === 'all'
      ? accounts
      : accounts.filter((a) => a.id === accountIdFilter);

  const initialBalance = relevantAccounts.reduce(
    (sum, acc) => sum.plus(toDecimal(acc.initialBalance)),
    new Decimal(0)
  );

  let totalDeposits = new Decimal(0);
  let totalWithdrawals = new Decimal(0);
  for (const tx of transactions) {
    if (accountIdFilter !== 'all' && tx.accountId !== accountIdFilter) continue;
    if (tx.transactionType === 'Deposit') {
      totalDeposits = totalDeposits.plus(toDecimal(tx.amount));
    } else if (tx.transactionType === 'Withdrawal') {
      totalWithdrawals = totalWithdrawals.plus(toDecimal(tx.amount));
    }
  }
  const netDeposits = totalDeposits.minus(totalWithdrawals);

  const closedTrades = trades
    .filter((t) => t.status === 'Closed')
    .sort((a, b) => {
      const ta = new Date(a.exitTime || a.entryTime).getTime();
      const tb = new Date(b.exitTime || b.entryTime).getTime();
      return ta - tb;
    });

  const openTradesList = trades.filter((t) => t.status === 'Open');

  let realizedNetPnl = new Decimal(0);
  let grossWinningProfit = new Decimal(0);
  let grossLosingAmount = new Decimal(0);
  let totalTradingCosts = new Decimal(0);
  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;

  const tradingDaysSet = new Set<string>();
  const realizedCurve: number[] = [initialBalance.plus(netDeposits).toNumber()];
  let runningRealized = initialBalance.plus(netDeposits);

  for (const t of closedTrades) {
    const net = toDecimal(t.netPnl ?? 0);
    realizedNetPnl = realizedNetPnl.plus(net);
    runningRealized = runningRealized.plus(net);
    realizedCurve.push(runningRealized.toNumber());

    const costs = toDecimal(t.commission).plus(toDecimal(t.swap)).plus(toDecimal(t.otherCosts));
    totalTradingCosts = totalTradingCosts.plus(costs);

    const dayKey = getTradeRealizationDateKey(t, timeZone);
    if (dayKey) tradingDaysSet.add(dayKey);

    if (t.result === 'Win') {
      winningTrades += 1;
      if (net.gt(0)) grossWinningProfit = grossWinningProfit.plus(net);
    } else if (t.result === 'Loss') {
      losingTrades += 1;
      if (net.lt(0)) grossLosingAmount = grossLosingAmount.plus(net.abs());
    } else {
      breakevenTrades += 1;
    }
  }

  let unrealizedPnl = new Decimal(0);
  for (const t of openTradesList) {
    if (t.unrealizedPnl !== null && t.unrealizedPnl !== undefined) {
      unrealizedPnl = unrealizedPnl.plus(toDecimal(t.unrealizedPnl));
    }
  }

  const currentBalance = initialBalance.plus(netDeposits).plus(realizedNetPnl);
  const accountEquity = currentBalance.plus(unrealizedPnl);

  const decisiveTrades = winningTrades + losingTrades;
  const winRate =
    decisiveTrades > 0
      ? new Decimal(winningTrades).div(decisiveTrades).times(100).toDecimalPlaces(2).toNumber()
      : null;

  const profitFactor =
    grossLosingAmount.gt(0)
      ? grossWinningProfit.div(grossLosingAmount).toDecimalPlaces(2).toNumber()
      : null;

  const averageProfitPerTrade =
    winningTrades > 0 ? roundMoney(grossWinningProfit.div(winningTrades)) : null;

  const averageLossPerTrade =
    losingTrades > 0 ? roundMoney(grossLosingAmount.div(losingTrades).negated()) : null;

  const { maxDrawdown: realizedMaxDrawdown, maxDrawdownPercent: realizedMaxDrawdownPercent } =
    calculateMaxDrawdownFromSeries(realizedCurve);

  const equityCurve = [...realizedCurve];
  if (openTradesList.length > 0) {
    equityCurve.push(accountEquity.toNumber());
  }
  const { maxDrawdown: equityMaxDrawdown } = calculateMaxDrawdownFromSeries(equityCurve);

  return {
    initialBalance: roundMoney(initialBalance),
    totalDeposits: roundMoney(totalDeposits),
    totalWithdrawals: roundMoney(totalWithdrawals),
    netDeposits: roundMoney(netDeposits),
    realizedNetPnl: roundMoney(realizedNetPnl),
    unrealizedPnl: roundMoney(unrealizedPnl),
    currentBalance: roundMoney(currentBalance),
    accountEquity: roundMoney(accountEquity),
    grossWinningProfit: roundMoney(grossWinningProfit),
    grossLosingAmount: roundMoney(grossLosingAmount),
    totalTradingCosts: roundMoney(totalTradingCosts),
    totalClosedTrades: closedTrades.length,
    openTrades: openTradesList.length,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRate,
    profitFactor,
    averageProfitPerTrade,
    averageLossPerTrade,
    realizedMaxDrawdown,
    realizedMaxDrawdownPercent,
    equityMaxDrawdown,
    totalTradingDays: tradingDaysSet.size,
  };
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function buildMonthlyReports(params: {
  trades: Trade[];
  transactions: AccountTransaction[];
  accounts: TradingAccount[];
  year: number;
  accountIdFilter: string | 'all';
  timeZone: TimezoneOption | string;
}): MonthlyReportRow[] {
  const { trades, transactions, accounts, year, accountIdFilter, timeZone } = params;

  const relevantAccounts =
    accountIdFilter === 'all' ? accounts : accounts.filter((a) => a.id === accountIdFilter);

  let runningBalance = relevantAccounts.reduce(
    (sum, acc) => sum.plus(toDecimal(acc.initialBalance)),
    new Decimal(0)
  );

  const yearStartKey = `${String(year).padStart(4, '0')}-01-01`;

  for (const tx of transactions) {
    if (accountIdFilter !== 'all' && tx.accountId !== accountIdFilter) continue;
    const dk = getDateKeyInTimezone(tx.transactionDate, timeZone);
    if (dk < yearStartKey) {
      runningBalance =
        tx.transactionType === 'Deposit'
          ? runningBalance.plus(toDecimal(tx.amount))
          : runningBalance.minus(toDecimal(tx.amount));
    }
  }

  for (const t of trades) {
    if (t.status !== 'Closed') continue;
    if (accountIdFilter !== 'all' && t.accountId !== accountIdFilter) continue;
    const dk = getTradeRealizationDateKey(t, timeZone);
    if (dk < yearStartKey) {
      runningBalance = runningBalance.plus(toDecimal(t.netPnl ?? 0));
    }
  }

  const rows: MonthlyReportRow[] = [];

  for (let month = 1; month <= 12; month++) {
    const prefix = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    const startingBalance = roundMoney(runningBalance);

    let deposits = new Decimal(0);
    let withdrawals = new Decimal(0);
    for (const tx of transactions) {
      if (accountIdFilter !== 'all' && tx.accountId !== accountIdFilter) continue;
      const dk = getDateKeyInTimezone(tx.transactionDate, timeZone);
      if (dk.startsWith(prefix)) {
        if (tx.transactionType === 'Deposit') deposits = deposits.plus(toDecimal(tx.amount));
        else withdrawals = withdrawals.plus(toDecimal(tx.amount));
      }
    }

    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let tradingCosts = new Decimal(0);
    let netPnl = new Decimal(0);
    let winningTrades = 0;
    let losingTrades = 0;
    let breakevenTrades = 0;
    let tradeCount = 0;

    for (const t of trades) {
      if (t.status !== 'Closed') continue;
      if (accountIdFilter !== 'all' && t.accountId !== accountIdFilter) continue;
      const dk = getTradeRealizationDateKey(t, timeZone);
      if (!dk.startsWith(prefix)) continue;

      tradeCount += 1;
      const net = toDecimal(t.netPnl ?? 0);
      netPnl = netPnl.plus(net);

      const costs = toDecimal(t.commission).plus(toDecimal(t.swap)).plus(toDecimal(t.otherCosts));
      tradingCosts = tradingCosts.plus(costs);

      if (t.result === 'Win') {
        winningTrades += 1;
        if (net.gt(0)) grossProfit = grossProfit.plus(net);
      } else if (t.result === 'Loss') {
        losingTrades += 1;
        if (net.lt(0)) grossLoss = grossLoss.plus(net.abs());
      } else {
        breakevenTrades += 1;
      }
    }

    runningBalance = runningBalance.plus(deposits).minus(withdrawals).plus(netPnl);
    const decisive = winningTrades + losingTrades;
    const winRate =
      decisive > 0
        ? new Decimal(winningTrades).div(decisive).times(100).toDecimalPlaces(2).toNumber()
        : null;
    const profitFactor = grossLoss.gt(0)
      ? grossProfit.div(grossLoss).toDecimalPlaces(2).toNumber()
      : null;

    rows.push({
      year,
      month,
      monthLabel: MONTH_NAMES[month - 1],
      startingBalance,
      deposits: roundMoney(deposits),
      withdrawals: roundMoney(withdrawals),
      grossProfit: roundMoney(grossProfit),
      grossLoss: roundMoney(grossLoss),
      tradingCosts: roundMoney(tradingCosts),
      netPnl: roundMoney(netPnl),
      tradeCount,
      winningTrades,
      losingTrades,
      breakevenTrades,
      winRate,
      profitFactor,
      endingBalance: roundMoney(runningBalance),
    });
  }

  return rows;
}

export function buildYearlyReports(params: {
  trades: Trade[];
  transactions: AccountTransaction[];
  accounts: TradingAccount[];
  accountIdFilter: string | 'all';
  timeZone: TimezoneOption | string;
}): YearlyReportRow[] {
  const { trades, transactions, accounts, accountIdFilter, timeZone } = params;

  const yearsSet = new Set<number>([new Date().getUTCFullYear()]);
  for (const t of trades) {
    if (accountIdFilter !== 'all' && t.accountId !== accountIdFilter) continue;
    const dk = getTradeRealizationDateKey(t, timeZone);
    if (dk && dk.length >= 4) yearsSet.add(Number(dk.slice(0, 4)));
  }
  for (const tx of transactions) {
    if (accountIdFilter !== 'all' && tx.accountId !== accountIdFilter) continue;
    const dk = getDateKeyInTimezone(tx.transactionDate, timeZone);
    if (dk && dk.length >= 4) yearsSet.add(Number(dk.slice(0, 4)));
  }

  const years = Array.from(yearsSet).sort((a, b) => a - b);

  return years.map((year) => {
    const monthly = buildMonthlyReports({
      trades,
      transactions,
      accounts,
      year,
      accountIdFilter,
      timeZone,
    });

    const startingBalance = monthly[0]?.startingBalance ?? 0;
    const endingBalance = monthly[11]?.endingBalance ?? startingBalance;

    let totalDeposits = new Decimal(0);
    let totalWithdrawals = new Decimal(0);
    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let totalTradingCosts = new Decimal(0);
    let netPnl = new Decimal(0);
    let tradeCount = 0;
    let winningTrades = 0;
    let losingTrades = 0;
    let breakevenTrades = 0;

    for (const m of monthly) {
      totalDeposits = totalDeposits.plus(m.deposits);
      totalWithdrawals = totalWithdrawals.plus(m.withdrawals);
      grossProfit = grossProfit.plus(m.grossProfit);
      grossLoss = grossLoss.plus(m.grossLoss);
      totalTradingCosts = totalTradingCosts.plus(m.tradingCosts);
      netPnl = netPnl.plus(m.netPnl);
      tradeCount += m.tradeCount;
      winningTrades += m.winningTrades;
      losingTrades += m.losingTrades;
      breakevenTrades += m.breakevenTrades;
    }

    const yearPrefix = `${String(year).padStart(4, '0')}-`;
    const yearClosedTrades = trades
      .filter((t) => {
        if (t.status !== 'Closed') return false;
        if (accountIdFilter !== 'all' && t.accountId !== accountIdFilter) return false;
        return getTradeRealizationDateKey(t, timeZone).startsWith(yearPrefix);
      })
      .sort((a, b) => new Date(a.exitTime || a.entryTime).getTime() - new Date(b.exitTime || b.entryTime).getTime());

    const curve = [startingBalance];
    const running = new Decimal(startingBalance).plus(totalDeposits).minus(totalWithdrawals);
    if (yearClosedTrades.length > 0) {
      let cur = new Decimal(startingBalance);
      for (const t of yearClosedTrades) {
        cur = cur.plus(toDecimal(t.netPnl ?? 0));
        curve.push(cur.toNumber());
      }
    } else {
      curve.push(running.toNumber());
    }
    const { maxDrawdown } = calculateMaxDrawdownFromSeries(curve);

    const decisive = winningTrades + losingTrades;
    const winRate =
      decisive > 0
        ? new Decimal(winningTrades).div(decisive).times(100).toDecimalPlaces(2).toNumber()
        : null;
    const profitFactor = grossLoss.gt(0)
      ? grossProfit.div(grossLoss).toDecimalPlaces(2).toNumber()
      : null;

    return {
      year,
      startingBalance,
      totalDeposits: roundMoney(totalDeposits),
      totalWithdrawals: roundMoney(totalWithdrawals),
      grossProfit: roundMoney(grossProfit),
      grossLoss: roundMoney(grossLoss),
      totalTradingCosts: roundMoney(totalTradingCosts),
      netPnl: roundMoney(netPnl),
      tradeCount,
      winningTrades,
      losingTrades,
      breakevenTrades,
      winRate,
      profitFactor,
      maxDrawdown,
      endingBalance,
    };
  });
}

export function buildStrategyAnalytics(trades: Trade[]): StrategyAnalyticsRow[] {
  const closed = trades.filter((t) => t.status === 'Closed');
  const groups = new Map<string, Trade[]>();

  for (const t of closed) {
    const key = t.setupName?.trim() || 'Unspecified Setup';
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const rows: StrategyAnalyticsRow[] = [];

  for (const [strategyName, list] of groups.entries()) {
    const sorted = [...list].sort(
      (a, b) => new Date(a.exitTime || a.entryTime).getTime() - new Date(b.exitTime || b.entryTime).getTime()
    );

    let winningTrades = 0;
    let losingTrades = 0;
    let breakevenTrades = 0;
    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let netPnl = new Decimal(0);

    const rMultiples: number[] = [];
    const timeframePnl = new Map<string, number>();
    const sessionPnl = new Map<string, number>();
    const curve: number[] = [0];
    let running = new Decimal(0);

    for (const t of sorted) {
      const net = toDecimal(t.netPnl ?? 0);
      netPnl = netPnl.plus(net);
      running = running.plus(net);
      curve.push(running.toNumber());

      if (t.result === 'Win') {
        winningTrades += 1;
        if (net.gt(0)) grossProfit = grossProfit.plus(net);
      } else if (t.result === 'Loss') {
        losingTrades += 1;
        if (net.lt(0)) grossLoss = grossLoss.plus(net.abs());
      } else {
        breakevenTrades += 1;
      }

      const r = calculateRMultiple(t.netPnl, t.riskAmount);
      if (r !== null) rMultiples.push(r);

      const tf = t.timeframe === 'Custom' && t.customTimeframe ? t.customTimeframe : t.timeframe;
      timeframePnl.set(tf, (timeframePnl.get(tf) ?? 0) + net.toNumber());

      const sess = t.tradingSession === 'Custom' && t.customSession ? t.customSession : t.tradingSession;
      sessionPnl.set(sess, (sessionPnl.get(sess) ?? 0) + net.toNumber());
    }

    const decisive = winningTrades + losingTrades;
    const winRate =
      decisive > 0
        ? new Decimal(winningTrades).div(decisive).times(100).toDecimalPlaces(2).toNumber()
        : null;
    const profitFactor = grossLoss.gt(0)
      ? grossProfit.div(grossLoss).toDecimalPlaces(2).toNumber()
      : null;
    const averageRMultiple =
      rMultiples.length > 0
        ? new Decimal(rMultiples.reduce((a, b) => a + b, 0))
            .div(rMultiples.length)
            .toDecimalPlaces(2)
            .toNumber()
        : null;
    const averageWin = winningTrades > 0 ? roundMoney(grossProfit.div(winningTrades)) : null;
    const averageLoss = losingTrades > 0 ? roundMoney(grossLoss.div(losingTrades).negated()) : null;
    const { maxDrawdown } = calculateMaxDrawdownFromSeries(curve);

    const bestTimeframe =
      Array.from(timeframePnl.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';
    const bestSession =
      Array.from(sessionPnl.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';

    rows.push({
      strategyName,
      totalTrades: sorted.length,
      winningTrades,
      losingTrades,
      breakevenTrades,
      winRate,
      netPnl: roundMoney(netPnl),
      profitFactor,
      averageRMultiple,
      averageWin,
      averageLoss,
      maxDrawdown,
      bestTimeframe,
      bestSession,
    });
  }

  return rows.sort((a, b) => b.netPnl - a.netPnl);
}

export function buildCalendarDaySummaries(
  trades: Trade[],
  timeZone: TimezoneOption | string = 'UTC',
  accountIdFilter: string | 'all' = 'all',
  symbolFilter: string | 'all' = 'all'
): Map<string, CalendarDaySummary> {
  const map = new Map<string, CalendarDaySummary>();

  for (const t of trades) {
    if (t.status !== 'Closed') continue;
    if (accountIdFilter !== 'all' && t.accountId !== accountIdFilter) continue;
    if (symbolFilter !== 'all' && t.symbol !== symbolFilter) continue;

    const dateKey = getTradeRealizationDateKey(t, timeZone);
    if (!dateKey) continue;

    const existing = map.get(dateKey) ?? {
      dateKey,
      netPnl: 0,
      tradeCount: 0,
      winningTrades: 0,
      losingTrades: 0,
      breakevenTrades: 0,
      trades: [],
    };

    existing.netPnl = roundMoney(toDecimal(existing.netPnl).plus(toDecimal(t.netPnl ?? 0)));
    existing.tradeCount += 1;
    if (t.result === 'Win') existing.winningTrades += 1;
    else if (t.result === 'Loss') existing.losingTrades += 1;
    else existing.breakevenTrades += 1;
    existing.trades.push(t);

    map.set(dateKey, existing);
  }

  return map;
}
