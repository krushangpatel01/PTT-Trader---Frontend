import { describe, expect, it } from 'vitest';
import {
  buildCalendarDaySummaries,
  buildMonthlyReports,
  buildStrategyAnalytics,
  buildYearlyReports,
  calculateGrossPnlFromPrices,
  calculateNetPnl,
  calculatePerformanceMetrics,
  calculateRMultiple,
  deriveTradeResult,
} from '@/lib/financial';
import type { AccountTransaction, Instrument, Trade, TradingAccount } from '@/types/trading';

const acc: TradingAccount = {
  id: 'acc-1',
  userId: 'u-1',
  name: 'Primary',
  broker: 'IC',
  accountNumber: '123',
  currency: 'USD',
  initialBalance: 10000,
  isDefault: true,
  notes: '',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function makeTrade(overrides: Partial<Trade>): Trade {
  return {
    id: overrides.id ?? 'id-1',
    userId: 'u-1',
    accountId: 'acc-1',
    tradeId: overrides.tradeId ?? 'PTT-20260312-0001',
    brokerTradeId: null,
    importId: null,
    instrumentId: null,
    symbol: 'XAU/USD',
    tradeDate: '2026-03-12',
    tradingSession: 'London',
    customSession: null,
    timeframe: '15M',
    customTimeframe: null,
    tradeType: 'Buy',
    lots: 0.2,
    entryTime: '2026-03-12T08:00:00.000Z',
    exitTime: '2026-03-12T10:00:00.000Z',
    entryPrice: 2500,
    exitPrice: 2510,
    strategyId: null,
    setupName: 'EMA 9 crossing above EMA 21',
    stopLoss: 2495,
    takeProfit: 2510,
    riskAmount: 100,
    result: 'Win',
    resultOverridden: false,
    grossPnl: 200,
    commission: 2,
    swap: 0,
    otherCosts: 0,
    netPnl: 198,
    pnlIsNetFromBroker: false,
    unrealizedPnl: null,
    status: 'Closed',
    screenshots: [],
    mistakeLesson: '',
    followedRules: true,
    tags: [],
    dedupHash: null,
    createdAt: '2026-03-12T08:00:00.000Z',
    updatedAt: '2026-03-12T10:00:00.000Z',
    ...overrides,
  };
}

describe('Financial Calculations Engine', () => {
  it('computes Net P&L without double-subtracting costs when broker P&L is already net', () => {
    const netFromBroker = calculateNetPnl({
      grossPnl: 200,
      commission: 5,
      swap: 2,
      otherCosts: 1,
      pnlIsNetFromBroker: true,
      brokerNetPnl: 192,
    });
    expect(netFromBroker).toBe(192);

    const netCalculated = calculateNetPnl({
      grossPnl: 200,
      commission: 5,
      swap: 2,
      otherCosts: 1,
      pnlIsNetFromBroker: false,
    });
    expect(netCalculated).toBe(192);
  });

  it('derives trade result accurately and handles R-multiple safely', () => {
    expect(deriveTradeResult(125.5)).toBe('Win');
    expect(deriveTradeResult(-45)).toBe('Loss');
    expect(deriveTradeResult(0)).toBe('Breakeven');
    expect(deriveTradeResult(null, 'Open')).toBe('Open');

    expect(calculateRMultiple(250, 100)).toBe(2.5);
    expect(calculateRMultiple(250, 0)).toBeNull();
    expect(calculateRMultiple(250, null)).toBeNull();
  });

  it('calculates gross P&L from prices using instrument tick specs', () => {
    const xau: Instrument = {
      id: 'i1',
      userId: 'u1',
      symbol: 'XAU/USD',
      name: 'Gold',
      category: 'metal',
      contractSize: 100,
      tickSize: 0.01,
      tickValue: 1,
      quoteCurrency: 'USD',
      pipDigits: 2,
      isCustom: false,
      createdAt: '',
      updatedAt: '',
    };
    const pnl = calculateGrossPnlFromPrices({
      tradeType: 'Buy',
      lots: 0.2,
      entryPrice: 2500.0,
      exitPrice: 2510.0,
      instrument: xau,
    });
    expect(pnl).toBe(200);
  });

  it('excludes breakeven trades from win rate, returns null PF with no losses, and separates deposits from trading P&L', () => {
    const trades: Trade[] = [
      makeTrade({ id: 't1', netPnl: 200, result: 'Win', commission: 2, swap: 0 }),
      makeTrade({ id: 't2', netPnl: 0, result: 'Breakeven', commission: 0, swap: 0 }),
      makeTrade({
        id: 't3',
        status: 'Open',
        exitTime: null,
        exitPrice: null,
        result: 'Open',
        netPnl: null,
        unrealizedPnl: 50,
      }),
    ];

    const transactions: AccountTransaction[] = [
      {
        id: 'tx1',
        userId: 'u-1',
        transactionId: 'TXN-20260301-0001',
        accountId: 'acc-1',
        transactionDate: '2026-03-01T10:00:00Z',
        transactionType: 'Deposit',
        amount: 2000,
        currency: 'USD',
        notes: '',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx2',
        userId: 'u-1',
        transactionId: 'TXN-20260315-0001',
        accountId: 'acc-1',
        transactionDate: '2026-03-15T10:00:00Z',
        transactionType: 'Withdrawal',
        amount: 500,
        currency: 'USD',
        notes: '',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const metrics = calculatePerformanceMetrics({
      trades,
      transactions,
      accounts: [acc],
      accountIdFilter: 'acc-1',
      timeZone: 'UTC',
    });

    expect(metrics.currentBalance).toBe(11700);
    expect(metrics.accountEquity).toBe(11750);
    expect(metrics.realizedNetPnl).toBe(200);
    expect(metrics.winRate).toBe(100);
    expect(metrics.profitFactor).toBeNull();
  });

  it('builds monthly reports, yearly reports, strategy analytics, and calendar summaries accurately', () => {
    const trades: Trade[] = [
      makeTrade({
        id: 't1',
        tradeId: 'PTT-1',
        exitTime: '2026-03-12T12:00:00Z',
        netPnl: 125.5,
        result: 'Win',
        setupName: 'EMA 9 crossing above EMA 21',
        riskAmount: 50,
      }),
      makeTrade({
        id: 't2',
        tradeId: 'PTT-2',
        exitTime: '2026-03-12T16:00:00Z',
        netPnl: 74.5,
        result: 'Win',
        setupName: 'EMA 9 crossing above EMA 21',
        riskAmount: 50,
      }),
      makeTrade({
        id: 't3',
        tradeId: 'PTT-3',
        exitTime: '2026-03-13T10:00:00Z',
        netPnl: -45,
        result: 'Loss',
        setupName: 'EMA 9 crossing below EMA 21',
        riskAmount: 45,
      }),
    ];

    const calendar = buildCalendarDaySummaries(trades, 'UTC');
    expect(calendar.get('2026-03-12')?.netPnl).toBe(200);
    expect(calendar.get('2026-03-12')?.tradeCount).toBe(2);
    expect(calendar.get('2026-03-13')?.netPnl).toBe(-45);

    const monthly = buildMonthlyReports({
      trades,
      transactions: [],
      accounts: [acc],
      year: 2026,
      accountIdFilter: 'acc-1',
      timeZone: 'UTC',
    });
    const march = monthly.find((m) => m.month === 3)!;
    expect(march.netPnl).toBe(155);
    expect(march.endingBalance).toBe(10155);
    expect(march.profitFactor).toBe(4.44);

    const yearly = buildYearlyReports({
      trades,
      transactions: [],
      accounts: [acc],
      accountIdFilter: 'acc-1',
      timeZone: 'UTC',
    });
    expect(yearly[0].netPnl).toBe(155);
    expect(yearly[0].endingBalance).toBe(10155);

    const strategies = buildStrategyAnalytics(trades);
    expect(strategies.length).toBe(2);
    expect(strategies[0].strategyName).toBe('EMA 9 crossing above EMA 21');
    expect(strategies[0].winRate).toBe(100);
    expect(strategies[0].averageRMultiple).toBe(2);
  });
});
