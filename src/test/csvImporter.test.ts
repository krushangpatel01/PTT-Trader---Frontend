import { describe, expect, it } from 'vitest';
import {
  autoDetectColumnMapping,
  buildCsvImportPreview,
  buildErrorReportCsv,
  parseCsvFileAsync,
  parseCsvText,
} from '@/lib/csvImporter';
import { buildDefaultInstruments, buildDefaultStrategies } from '@/services';
import type { Trade } from '@/types/trading';

describe('CSV Importer, Auto-Mapping, Validation & Deduplication', () => {
  it('auto-detects flexible broker column names', () => {
    const headers = [
      'Ticket',
      'Symbol',
      'Type',
      'Volume',
      'Open Time',
      'Close Time',
      'Open Price',
      'Close Price',
      'Stop Loss',
      'Take Profit',
      'Commission',
      'Swap',
      'Profit',
    ];
    const mapping = autoDetectColumnMapping(headers);
    expect(mapping.brokerTradeId).toBe('Ticket');
    expect(mapping.symbol).toBe('Symbol');
    expect(mapping.tradeType).toBe('Type');
    expect(mapping.lots).toBe('Volume');
    expect(mapping.entryTime).toBe('Open Time');
    expect(mapping.exitTime).toBe('Close Time');
    expect(mapping.entryPrice).toBe('Open Price');
    expect(mapping.exitPrice).toBe('Close Price');
    expect(mapping.stopLoss).toBe('Stop Loss');
    expect(mapping.takeProfit).toBe('Take Profit');
    expect(mapping.netPnl).toBe('Profit');
  });

  it('validates invalid rows, preserves broker profit, and detects duplicates safely', () => {
    const csv = [
      'Ticket,Symbol,Type,Volume,Open Time,Close Time,Open Price,Close Price,Profit,Commission',
      '1001,XAUUSD,Buy,0.20,2026-11-10 08:00:00,2026-11-10 10:00:00,2600.00,2610.00,198.50,-1.50',
      '1001,XAUUSD,Buy,0.20,2026-11-10 08:00:00,2026-11-10 10:00:00,2600.00,2610.00,198.50,-1.50',
      '1002,,Sell,-1,bad-date,,0,,50.00,0',
    ].join('\n');

    const parsed = parseCsvText(csv);
    const mapping = autoDetectColumnMapping(parsed.headers);
    const existingTrade: Trade = {
      id: 'db-1',
      userId: 'u1',
      accountId: 'acc-1',
      tradeId: 'PTT-20261110-0001',
      brokerTradeId: '9999',
      importId: null,
      instrumentId: null,
      symbol: 'EUR/USD',
      tradeDate: '2026-11-01',
      tradingSession: 'London',
      customSession: null,
      timeframe: '15M',
      customTimeframe: null,
      tradeType: 'Buy',
      lots: 0.1,
      entryTime: '2026-11-01T08:00:00Z',
      exitTime: '2026-11-01T09:00:00Z',
      entryPrice: 1.08,
      exitPrice: 1.09,
      strategyId: null,
      setupName: null,
      stopLoss: null,
      takeProfit: null,
      riskAmount: null,
      result: 'Win',
      resultOverridden: false,
      grossPnl: 100,
      commission: 0,
      swap: 0,
      otherCosts: 0,
      netPnl: 100,
      pnlIsNetFromBroker: true,
      unrealizedPnl: null,
      status: 'Closed',
      screenshots: [],
      mistakeLesson: '',
      followedRules: null,
      tags: [],
      dedupHash: null,
      createdAt: '',
      updatedAt: '',
    };

    const preview = buildCsvImportPreview({
      rows: parsed.rows,
      mapping,
      accountId: 'acc-1',
      sourceTimezone: 'UTC',
      pnlAlreadyNet: true,
      defaultSession: 'London',
      defaultTimeframe: '15M',
      existingTrades: [existingTrade],
      instruments: buildDefaultInstruments('u1'),
      strategies: buildDefaultStrategies('u1'),
    });

    expect(preview[0].errors).toHaveLength(0);
    expect(preview[0].isDuplicate).toBe(false);
    expect(preview[0].draft?.symbol).toBe('XAU/USD');
    expect(preview[0].draft?.netPnl).toBe(198.5);
    expect(preview[0].draft?.brokerTradeId).toBe('1001');
    expect(preview[0].draft?.tradeId).toMatch(/^PTT-20261110-\d{4}$/);

    expect(preview[1].isDuplicate).toBe(true);
    expect(preview[1].skipRow).toBe(true);

    expect(preview[2].errors.length).toBeGreaterThanOrEqual(3);

    const errCsv = buildErrorReportCsv([
      { rowNumber: preview[2].rowNumber, reasons: preview[2].errors, rawData: preview[2].rawData },
    ]);
    expect(errCsv).toContain('RowNumber,Errors');
    expect(errCsv).toContain('Missing required Symbol');
  });

  it('parses uploaded CSV File asynchronously with trimmed headers without worker clone errors', async () => {
    const csvContent = [
      ' Symbol , Type , Volume , Open Time , Open Price ',
      'EURUSD,Buy,0.10,2026-11-10 08:00:00,1.0800',
    ].join('\n');
    const file = new File([csvContent], 'trades.csv', { type: 'text/csv' });
    const parsed = await parseCsvFileAsync(file);

    expect(parsed.headers).toEqual(['Symbol', 'Type', 'Volume', 'Open Time', 'Open Price']);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].Symbol).toBe('EURUSD');
  });
});
