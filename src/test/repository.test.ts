import { describe, expect, it } from 'vitest';
import { IndexedDbRepository } from '@/services';

describe('IndexedDB Local Persistence Repository', () => {
  it('supports local user auth, trade CRUD, and deposit/withdrawal persistence', async () => {
    const repo = new IndexedDbRepository(`ptt_test_db_${Date.now()}`);
    const session = await repo.signUp('test@ptt.local', 'secret123', 'Test Trader');
    expect(session.email).toBe('test@ptt.local');

    const accounts = await repo.listAccounts(session.userId);
    expect(accounts.length).toBe(1);

    const createdTrade = await repo.createTrade(session.userId, {
      accountId: accounts[0].id,
      tradeId: 'PTT-20261130-0001',
      brokerTradeId: null,
      importId: null,
      instrumentId: null,
      symbol: 'XAU/USD',
      tradeDate: '2026-11-30',
      tradingSession: 'London',
      customSession: null,
      timeframe: '15M',
      customTimeframe: null,
      tradeType: 'Buy',
      lots: 0.1,
      entryTime: '2026-11-30T08:00:00.000Z',
      exitTime: '2026-11-30T10:00:00.000Z',
      entryPrice: 2640,
      exitPrice: 2655,
      strategyId: null,
      setupName: 'EMA 9 crossing above EMA 21',
      stopLoss: 2632,
      takeProfit: 2655,
      riskAmount: 80,
      result: 'Win',
      resultOverridden: false,
      grossPnl: 150,
      commission: 1,
      swap: 0,
      otherCosts: 0,
      netPnl: 149,
      pnlIsNetFromBroker: false,
      unrealizedPnl: null,
      status: 'Closed',
      screenshots: [],
      mistakeLesson: 'Clean execution',
      followedRules: true,
      tags: ['gold'],
      dedupHash: 'hash-1',
    });

    let trades = await repo.listTrades(session.userId);
    expect(trades).toHaveLength(1);
    expect(trades[0].tradeId).toBe('PTT-20261130-0001');

    await repo.updateTrade(session.userId, createdTrade.id, { netPnl: 155 });
    trades = await repo.listTrades(session.userId);
    expect(trades[0].netPnl).toBe(155);

    const txn = await repo.createTransaction(session.userId, {
      transactionId: 'TXN-20261130-0001',
      accountId: accounts[0].id,
      transactionDate: '2026-11-30T07:00:00.000Z',
      transactionType: 'Deposit',
      amount: 1000,
      currency: 'USD',
      notes: 'Initial funding',
    });
    expect(txn.amount).toBe(1000);

    await repo.deleteTrade(session.userId, createdTrade.id);
    trades = await repo.listTrades(session.userId);
    expect(trades).toHaveLength(0);
  });
});
