import { computeTradeDedupHash, generateTradeId, generateTransactionId } from '@/lib/idGenerator';
import { deriveTradeResult } from '@/lib/financial';
import type { IndexedDbRepository } from '@/services/indexedDbRepository';
import type { TradeType, TradingSession, TimeframeOption } from '@/types/trading';

const DEMO_SEEDED_FLAG = 'ptt_trader_demo_seeded_v1';

export async function ensureDemoWorkspaceSeeded(demoRepo: IndexedDbRepository): Promise<string> {
  const session = await demoRepo.startLocalWorkspace('demo@ptttrader.local', 'Demo Trader');
  const existingTrades = await demoRepo.listTrades(session.userId);
  if (existingTrades.length > 0 || window.localStorage.getItem(DEMO_SEEDED_FLAG) === 'true') {
    return session.userId;
  }

  const accounts = await demoRepo.listAccounts(session.userId);
  const primaryAcc = accounts[0];
  await demoRepo.updateAccount(session.userId, primaryAcc.id, {
    name: 'Demo Institutional ECN',
    broker: 'IC Markets (Demo)',
    accountNumber: 'DEMO-88421',
    currency: 'USD',
    initialBalance: 10000,
    notes: 'Sample demo account — isolated from your real trading journal',
  });

  const existingTxnIds = new Set<string>();
  const txSamples: Array<{
    date: string;
    type: 'Deposit' | 'Withdrawal';
    amount: number;
    notes: string;
  }> = [
    { date: '2026-09-01T08:00:00.000Z', type: 'Deposit', amount: 2500, notes: 'Q3 capital top-up' },
    { date: '2026-10-20T12:00:00.000Z', type: 'Withdrawal', amount: 800, notes: 'Monthly profit withdrawal' },
    { date: '2026-11-05T09:30:00.000Z', type: 'Deposit', amount: 1500, notes: 'Scaling lot size reserve' },
  ];

  for (const tx of txSamples) {
    await demoRepo.createTransaction(session.userId, {
      transactionId: generateTransactionId(existingTxnIds, tx.date.slice(0, 10)),
      accountId: primaryAcc.id,
      transactionDate: tx.date,
      transactionType: tx.type,
      amount: tx.amount,
      currency: 'USD',
      notes: tx.notes,
    });
  }

  const strategies = await demoRepo.listStrategies(session.userId);
  const instruments = await demoRepo.listInstruments(session.userId);

  const findStrategyId = (name: string) =>
    strategies.find((s) => s.name === name)?.id ?? null;
  const findInstrumentId = (symbol: string) =>
    instruments.find((i) => i.symbol === symbol)?.id ?? null;

  const sampleTrades: Array<{
    symbol: string;
    date: string;
    entryTime: string;
    exitTime: string;
    session: TradingSession;
    timeframe: TimeframeOption;
    type: TradeType;
    lots: number;
    entry: number;
    exit: number;
    sl: number;
    tp: number;
    risk: number;
    gross: number;
    comm: number;
    swap: number;
    setup: string;
    lesson: string;
    followed: boolean;
    tags: string[];
  }> = [
    {
      symbol: 'XAU/USD',
      date: '2026-09-14',
      entryTime: '2026-09-14T08:15:00.000Z',
      exitTime: '2026-09-14T11:40:00.000Z',
      session: 'London',
      timeframe: '15M',
      type: 'Buy',
      lots: 0.2,
      entry: 2562.4,
      exit: 2576.8,
      sl: 2555.0,
      tp: 2577.0,
      risk: 148,
      gross: 288.0,
      comm: 1.4,
      swap: 0,
      setup: 'EMA 9 crossing above EMA 21',
      lesson: 'Clean London open expansion after 9/21 bullish cross on 15M.',
      followed: true,
      tags: ['london-open', 'trend-continuation'],
    },
    {
      symbol: 'EUR/USD',
      date: '2026-09-18',
      entryTime: '2026-09-18T13:30:00.000Z',
      exitTime: '2026-09-18T15:10:00.000Z',
      session: 'New York',
      timeframe: '15M',
      type: 'Sell',
      lots: 0.5,
      entry: 1.1145,
      exit: 1.1165,
      sl: 1.1165,
      tp: 1.1105,
      risk: 100,
      gross: -100.0,
      comm: 3.5,
      swap: 0,
      setup: 'EMA 9 crossing below EMA 21',
      lesson: 'Entered ahead of FOMC speaker volatility without waiting for candle close.',
      followed: false,
      tags: ['news-risk', 'early-entry'],
    },
    {
      symbol: 'GBP/USD',
      date: '2026-10-06',
      entryTime: '2026-10-06T07:45:00.000Z',
      exitTime: '2026-10-06T12:20:00.000Z',
      session: 'London',
      timeframe: '1H',
      type: 'Buy',
      lots: 0.4,
      entry: 1.3082,
      exit: 1.3145,
      sl: 1.3052,
      tp: 1.3145,
      risk: 120,
      gross: 252.0,
      comm: 2.8,
      swap: 0,
      setup: 'Breakout & Retest',
      lesson: 'Patience paid off waiting for 1H retest of Asian high.',
      followed: true,
      tags: ['asian-range-break', 'a-plus-setup'],
    },
    {
      symbol: 'USD/JPY',
      date: '2026-10-15',
      entryTime: '2026-10-15T02:10:00.000Z',
      exitTime: '2026-10-15T05:30:00.000Z',
      session: 'Asian',
      timeframe: '30M',
      type: 'Buy',
      lots: 0.3,
      entry: 149.2,
      exit: 149.2,
      sl: 148.9,
      tp: 149.8,
      risk: 60,
      gross: 0.0,
      comm: 2.1,
      swap: 0,
      setup: 'EMA 9 crossing above EMA 21',
      lesson: 'Moved stop to breakeven at +1R; stopped flat before Tokyo fix.',
      followed: true,
      tags: ['breakeven-management'],
    },
    {
      symbol: 'XAU/USD',
      date: '2026-11-04',
      entryTime: '2026-11-04T14:05:00.000Z',
      exitTime: '2026-11-04T16:50:00.000Z',
      session: 'New York',
      timeframe: '15M',
      type: 'Sell',
      lots: 0.25,
      entry: 2742.5,
      exit: 2726.1,
      sl: 2750.5,
      tp: 2726.0,
      risk: 200,
      gross: 410.0,
      comm: 1.75,
      swap: 0,
      setup: 'EMA 9 crossing below EMA 21',
      lesson: 'Strong NY overlap rejection off daily supply with crisp 9/21 cross.',
      followed: true,
      tags: ['ny-overlap', 'gold'],
    },
    {
      symbol: 'EUR/USD',
      date: '2026-11-12',
      entryTime: '2026-11-12T08:30:00.000Z',
      exitTime: '2026-11-12T10:45:00.000Z',
      session: 'London',
      timeframe: '5M',
      type: 'Sell',
      lots: 0.5,
      entry: 1.0635,
      exit: 1.0653,
      sl: 1.0653,
      tp: 1.0595,
      risk: 90,
      gross: -90.0,
      comm: 3.5,
      swap: 0,
      setup: 'Liquidity Sweep Reversal',
      lesson: '5M noise stopped position; stick to 15M confirmation.',
      followed: true,
      tags: ['5m-noise'],
    },
    {
      symbol: 'XAU/USD',
      date: '2026-11-19',
      entryTime: '2026-11-19T09:15:00.000Z',
      exitTime: '2026-11-19T14:30:00.000Z',
      session: 'London',
      timeframe: '1H',
      type: 'Buy',
      lots: 0.3,
      entry: 2624.0,
      exit: 2642.5,
      sl: 2614.0,
      tp: 2644.0,
      risk: 300,
      gross: 555.0,
      comm: 2.1,
      swap: 0,
      setup: 'EMA 9 crossing above EMA 21',
      lesson: 'Held full target through London-NY overlap without micromanaging.',
      followed: true,
      tags: ['a-plus-setup', 'gold'],
    },
    {
      symbol: 'GBP/USD',
      date: '2026-11-26',
      entryTime: '2026-11-26T13:45:00.000Z',
      exitTime: '2026-11-26T16:10:00.000Z',
      session: 'New York',
      timeframe: '15M',
      type: 'Sell',
      lots: 0.35,
      entry: 1.2588,
      exit: 1.2542,
      sl: 1.2610,
      tp: 1.2540,
      risk: 77,
      gross: 161.0,
      comm: 2.45,
      swap: 0,
      setup: 'EMA 9 crossing below EMA 21',
      lesson: 'Followed checklist 100%, clean 2R capture.',
      followed: true,
      tags: ['ny-session', 'checklist-verified'],
    },
  ];

  const existingTradeIds = new Set<string>();
  const batch = sampleTrades.map((s) => {
    const netPnl = Number((s.gross - s.comm - s.swap).toFixed(2));
    const tradeId = generateTradeId(existingTradeIds, s.date);
    return {
      accountId: primaryAcc.id,
      tradeId,
      brokerTradeId: null,
      importId: null,
      instrumentId: findInstrumentId(s.symbol),
      symbol: s.symbol,
      tradeDate: s.date,
      tradingSession: s.session,
      customSession: null,
      timeframe: s.timeframe,
      customTimeframe: null,
      tradeType: s.type,
      lots: s.lots,
      entryTime: s.entryTime,
      exitTime: s.exitTime,
      entryPrice: s.entry,
      exitPrice: s.exit,
      strategyId: findStrategyId(s.setup),
      setupName: s.setup,
      stopLoss: s.sl,
      takeProfit: s.tp,
      riskAmount: s.risk,
      result: deriveTradeResult(netPnl, 'Closed'),
      resultOverridden: false,
      grossPnl: s.gross,
      commission: s.comm,
      swap: s.swap,
      otherCosts: 0,
      netPnl,
      pnlIsNetFromBroker: false,
      unrealizedPnl: null,
      status: 'Closed' as const,
      screenshots: [],
      mistakeLesson: s.lesson,
      followedRules: s.followed,
      tags: s.tags,
      dedupHash: computeTradeDedupHash({
        accountId: primaryAcc.id,
        symbol: s.symbol,
        tradeType: s.type,
        lots: s.lots,
        entryTime: s.entryTime,
        exitTime: s.exitTime,
        entryPrice: s.entry,
        exitPrice: s.exit,
        netPnl,
      }),
    };
  });

  await demoRepo.createTradesBatch(session.userId, batch);
  window.localStorage.setItem(DEMO_SEEDED_FLAG, 'true');
  return session.userId;
}
