import Papa from 'papaparse';
import { calculateNetPnl, deriveTradeResult } from '@/lib/financial';
import { computeTradeDedupHash, generateTradeId } from '@/lib/idGenerator';
import { getDateKeyInTimezone, parseBrokerTimestampToUtcIso } from '@/lib/timezone';
import type {
  CsvErrorRow,
  Instrument,
  TimeframeOption,
  Trade,
  TradeResult,
  TradeType,
  TradingSession,
  TradingStrategy,
} from '@/types/trading';

export type JournalTargetField =
  | 'brokerTradeId'
  | 'symbol'
  | 'tradeDate'
  | 'tradingSession'
  | 'timeframe'
  | 'tradeType'
  | 'lots'
  | 'entryTime'
  | 'exitTime'
  | 'entryPrice'
  | 'exitPrice'
  | 'setupName'
  | 'stopLoss'
  | 'takeProfit'
  | 'riskAmount'
  | 'result'
  | 'netPnl'
  | 'grossPnl'
  | 'commission'
  | 'swap'
  | 'otherCosts'
  | 'mistakeLesson'
  | 'followedRules'
  | 'tags';

export interface TargetFieldSpec {
  key: JournalTargetField;
  label: string;
  required: boolean;
  aliases: string[];
}

export const JOURNAL_FIELD_SPECS: TargetFieldSpec[] = [
  {
    key: 'brokerTradeId',
    label: 'Broker Trade ID / Ticket',
    required: false,
    aliases: ['ticket', 'order', 'order id', 'deal', 'deal id', 'position', 'position id', 'broker id', 'id', 'trade id'],
  },
  {
    key: 'symbol',
    label: 'Instrument / Symbol',
    required: true,
    aliases: ['symbol', 'instrument', 'pair', 'ticker', 'asset', 'market', 'currency pair'],
  },
  {
    key: 'tradeDate',
    label: 'Trade Date',
    required: false,
    aliases: ['date', 'trade date', 'close date', 'open date'],
  },
  {
    key: 'tradingSession',
    label: 'Trading Session',
    required: false,
    aliases: ['session', 'trading session'],
  },
  {
    key: 'timeframe',
    label: 'Time Frame',
    required: false,
    aliases: ['timeframe', 'time frame', 'tf', 'chart'],
  },
  {
    key: 'tradeType',
    label: 'Type (Buy / Sell)',
    required: true,
    aliases: ['type', 'side', 'direction', 'action', 'buy/sell', 'cmd'],
  },
  {
    key: 'lots',
    label: 'Lots / Volume',
    required: true,
    aliases: ['volume', 'lots', 'lot', 'size', 'qty', 'quantity', 'units'],
  },
  {
    key: 'entryTime',
    label: 'Entry Time',
    required: true,
    aliases: ['open time', 'entry time', 'time open', 'opened', 'open datetime', 'start time'],
  },
  {
    key: 'exitTime',
    label: 'Exit Time',
    required: false,
    aliases: ['close time', 'exit time', 'time close', 'closed', 'close datetime', 'end time'],
  },
  {
    key: 'entryPrice',
    label: 'Entry Price',
    required: true,
    aliases: ['open price', 'entry price', 'price open', 'avg entry', 'entry'],
  },
  {
    key: 'exitPrice',
    label: 'Exit Price',
    required: false,
    aliases: ['close price', 'exit price', 'price close', 'avg exit', 'exit'],
  },
  {
    key: 'setupName',
    label: 'Setup / Strategy',
    required: false,
    aliases: ['setup', 'strategy', 'playbook', 'pattern'],
  },
  {
    key: 'stopLoss',
    label: 'Stop Loss',
    required: false,
    aliases: ['stop loss', 's/l', 'sl', 'stop'],
  },
  {
    key: 'takeProfit',
    label: 'Take Profit',
    required: false,
    aliases: ['take profit', 't/p', 'tp', 'target'],
  },
  {
    key: 'riskAmount',
    label: 'Risk Amount',
    required: false,
    aliases: ['risk', 'risk amount', 'planned risk'],
  },
  {
    key: 'result',
    label: 'Result (Win / Loss / BE)',
    required: false,
    aliases: ['result', 'outcome', 'status'],
  },
  {
    key: 'netPnl',
    label: 'Profit or Loss (Actual P&L)',
    required: false,
    aliases: ['profit', 'net profit', 'pnl', 'p&l', 'net pnl', 'profit/loss', 'net p&l', 'realized pnl'],
  },
  {
    key: 'grossPnl',
    label: 'Gross P&L (if separate from Net)',
    required: false,
    aliases: ['gross profit', 'gross pnl', 'gross p&l'],
  },
  {
    key: 'commission',
    label: 'Commission',
    required: false,
    aliases: ['commission', 'comm', 'fee', 'fees', 'brokerage'],
  },
  {
    key: 'swap',
    label: 'Swap / Rollover',
    required: false,
    aliases: ['swap', 'swaps', 'rollover', 'financing'],
  },
  {
    key: 'otherCosts',
    label: 'Other Trading Costs',
    required: false,
    aliases: ['other costs', 'taxes', 'tax', 'charges'],
  },
  {
    key: 'mistakeLesson',
    label: 'Mistake / Lesson / Notes',
    required: false,
    aliases: ['mistake', 'lesson', 'mistake/lesson', 'notes', 'comment', 'comments'],
  },
  {
    key: 'followedRules',
    label: 'Followed Rules?',
    required: false,
    aliases: ['followed rules', 'rules', 'discipline'],
  },
  {
    key: 'tags',
    label: 'Tags',
    required: false,
    aliases: ['tags', 'tag', 'labels'],
  },
];

export type ColumnMapping = Partial<Record<JournalTargetField, string>>;

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const usedHeaders = new Set<string>();

  for (const spec of JOURNAL_FIELD_SPECS) {
    for (const header of headers) {
      if (usedHeaders.has(header)) continue;
      const norm = normalizeHeader(header);
      if (spec.aliases.includes(norm)) {
        mapping[spec.key] = header;
        usedHeaders.add(header);
        break;
      }
    }
  }

  for (const spec of JOURNAL_FIELD_SPECS) {
    if (mapping[spec.key]) continue;
    for (const header of headers) {
      if (usedHeaders.has(header)) continue;
      const norm = normalizeHeader(header);
      if (spec.aliases.some((alias) => norm.includes(alias) && alias.length >= 3)) {
        mapping[spec.key] = header;
        usedHeaders.add(header);
        break;
      }
    }
  }

  return mapping;
}

export interface ParsedCsvData {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsvFileAsync(file: File): Promise<ParsedCsvData> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      worker: true,
      transformHeader: (h) => h.trim(),
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(results.errors[0].message));
          return;
        }
        const headers = results.meta.fields ?? [];
        resolve({ headers, rows: results.data });
      },
      error: (err) => reject(err),
    });
  });
}

export function parseCsvText(csvText: string): ParsedCsvData {
  const results = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  return {
    headers: results.meta.fields ?? [],
    rows: results.data,
  };
}

function parseNumberStrict(raw: string | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = raw.trim().replace(/[$,₹€£¥\s,]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeSymbol(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^[A-Z]{6}$/.test(clean) && !clean.includes('/')) {
    return `${clean.slice(0, 3)}/${clean.slice(3, 6)}`;
  }
  return clean;
}

function parseTradeType(raw: string | undefined): TradeType | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'buy' || v === 'long' || v === 'b' || v === '0') return 'Buy';
  if (v === 'sell' || v === 'short' || v === 's' || v === '1') return 'Sell';
  if (v.includes('buy') || v.includes('long')) return 'Buy';
  if (v.includes('sell') || v.includes('short')) return 'Sell';
  return null;
}

function parseSession(raw: string | undefined, fallback: TradingSession): { session: TradingSession; custom: string | null } {
  if (!raw || !raw.trim()) return { session: fallback, custom: null };
  const v = raw.trim().toLowerCase();
  if (v.includes('asian') || v.includes('asia') || v.includes('tokyo')) return { session: 'Asian', custom: null };
  if (v.includes('london') || v.includes('eu')) return { session: 'London', custom: null };
  if (v.includes('new york') || v === 'ny') return { session: 'New York', custom: null };
  return { session: 'Custom', custom: raw.trim() };
}

function parseTimeframe(raw: string | undefined, fallback: TimeframeOption): { timeframe: TimeframeOption; custom: string | null } {
  if (!raw || !raw.trim()) return { timeframe: fallback, custom: null };
  const v = raw.trim().toUpperCase();
  const allowed: TimeframeOption[] = ['1M', '5M', '15M', '30M', '1H', '4H', '1D'];
  if (allowed.includes(v as TimeframeOption)) {
    return { timeframe: v as TimeframeOption, custom: null };
  }
  return { timeframe: 'Custom', custom: raw.trim() };
}

function parseFollowedRules(raw: string | undefined): boolean | null {
  if (!raw || !raw.trim()) return null;
  const v = raw.trim().toLowerCase();
  if (['yes', 'true', '1', 'y'].includes(v)) return true;
  if (['no', 'false', '0', 'n'].includes(v)) return false;
  return null;
}

function parseResultOverride(raw: string | undefined): TradeResult | null {
  if (!raw || !raw.trim()) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'win' || v === 'won' || v === 'profit') return 'Win';
  if (v === 'loss' || v === 'lost' || v === 'lose') return 'Loss';
  if (v === 'breakeven' || v === 'be' || v === 'even') return 'Breakeven';
  if (v === 'open') return 'Open';
  return null;
}

export interface PreviewTradeRow {
  rowNumber: number;
  rawData: Record<string, string>;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
  duplicateReason: string | null;
  skipRow: boolean;
  draft: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'> | null;
}

export interface BuildPreviewParams {
  rows: Record<string, string>[];
  mapping: ColumnMapping;
  accountId: string;
  sourceTimezone: string;
  pnlAlreadyNet: boolean;
  defaultSession: TradingSession;
  defaultTimeframe: TimeframeOption;
  existingTrades: Trade[];
  instruments: Instrument[];
  strategies: TradingStrategy[];
}

export function buildCsvImportPreview(params: BuildPreviewParams): PreviewTradeRow[] {
  const {
    rows,
    mapping,
    accountId,
    sourceTimezone,
    pnlAlreadyNet,
    defaultSession,
    defaultTimeframe,
    existingTrades,
    instruments,
    strategies,
  } = params;

  const existingIds = new Set(existingTrades.map((t) => t.tradeId));
  const existingDedupHashes = new Set(
    existingTrades
      .filter((t) => t.accountId === accountId && t.dedupHash)
      .map((t) => t.dedupHash!)
  );
  const existingBrokerIds = new Set(
    existingTrades
      .filter((t) => t.accountId === accountId && t.brokerTradeId)
      .map((t) => t.brokerTradeId!.trim())
  );

  const seenHashesInFile = new Set<string>();
  const seenBrokerIdsInFile = new Set<string>();

  return rows.map((raw, idx) => {
    const rowNumber = idx + 1;
    const getVal = (field: JournalTargetField): string | undefined => {
      const col = mapping[field];
      return col ? raw[col] : undefined;
    };

    const errors: string[] = [];
    const warnings: string[] = [];

    const rawSymbol = getVal('symbol')?.trim();
    const symbol = rawSymbol ? normalizeSymbol(rawSymbol) : '';
    if (!symbol) errors.push('Missing required Symbol.');

    const tradeType = parseTradeType(getVal('tradeType'));
    if (!tradeType) errors.push('Invalid or missing Trade Type (expected Buy/Sell).');

    const lots = parseNumberStrict(getVal('lots'));
    if (lots === null || lots <= 0) errors.push('Invalid or missing Lots (must be > 0).');

    const entryTimeIso = parseBrokerTimestampToUtcIso(getVal('entryTime'), sourceTimezone);
    if (!entryTimeIso) errors.push('Invalid or missing Entry Time.');

    const rawExitTime = getVal('exitTime');
    const exitTimeIso = rawExitTime?.trim()
      ? parseBrokerTimestampToUtcIso(rawExitTime, sourceTimezone)
      : null;
    if (rawExitTime?.trim() && !exitTimeIso) {
      errors.push('Exit Time format could not be parsed.');
    }

    const entryPrice = parseNumberStrict(getVal('entryPrice'));
    if (entryPrice === null || entryPrice <= 0) errors.push('Invalid or missing Entry Price.');

    const rawExitPrice = getVal('exitPrice');
    const exitPrice = parseNumberStrict(rawExitPrice);
    if (rawExitPrice?.trim() && exitPrice === null) {
      errors.push('Exit Price is not a valid number.');
    }

    const stopLoss = parseNumberStrict(getVal('stopLoss'));
    const takeProfit = parseNumberStrict(getVal('takeProfit'));
    const riskAmount = parseNumberStrict(getVal('riskAmount'));

    const rawBrokerPnl = parseNumberStrict(getVal('netPnl'));
    const rawGrossPnl = parseNumberStrict(getVal('grossPnl'));

    const rawComm = parseNumberStrict(getVal('commission')) ?? 0;
    const rawSwap = parseNumberStrict(getVal('swap')) ?? 0;
    const rawOther = parseNumberStrict(getVal('otherCosts')) ?? 0;

    const commissionCost = Math.abs(rawComm);
    const swapCost = rawSwap < 0 ? Math.abs(rawSwap) : -rawSwap;
    const otherCost = Math.abs(rawOther);

    const status: 'Open' | 'Closed' = exitTimeIso || rawBrokerPnl !== null || exitPrice !== null ? 'Closed' : 'Open';

    let finalNetPnl: number | null = null;
    const finalGrossPnl: number | null = rawGrossPnl ?? rawBrokerPnl;

    if (pnlAlreadyNet) {
      if (rawBrokerPnl !== null) {
        finalNetPnl = rawBrokerPnl;
      } else if (rawGrossPnl !== null) {
        finalNetPnl = calculateNetPnl({
          grossPnl: rawGrossPnl,
          commission: commissionCost,
          swap: swapCost,
          otherCosts: otherCost,
          pnlIsNetFromBroker: false,
        });
      }
    } else {
      finalNetPnl = calculateNetPnl({
        grossPnl: finalGrossPnl,
        commission: commissionCost,
        swap: swapCost,
        otherCosts: otherCost,
        pnlIsNetFromBroker: false,
      });
    }

    if (status === 'Closed' && finalNetPnl === null) {
      warnings.push('No Profit/Loss column value found; P&L left blank (not invented).');
    }

    const brokerTradeId = getVal('brokerTradeId')?.trim() || null;

    if (errors.length > 0 || !entryTimeIso || !tradeType || lots === null || entryPrice === null) {
      return {
        rowNumber,
        rawData: raw,
        errors,
        warnings,
        isDuplicate: false,
        duplicateReason: null,
        skipRow: true,
        draft: null,
      };
    }

    const explicitDate = getVal('tradeDate')?.trim();
    const parsedExplicitDate = explicitDate
      ? parseBrokerTimestampToUtcIso(explicitDate, sourceTimezone)?.slice(0, 10)
      : null;
    const tradeDate =
      parsedExplicitDate ||
      getDateKeyInTimezone(exitTimeIso || entryTimeIso, sourceTimezone);

    const sess = parseSession(getVal('tradingSession'), defaultSession);
    const tf = parseTimeframe(getVal('timeframe'), defaultTimeframe);

    const setupRaw = getVal('setupName')?.trim() || null;
    const matchedStrategy = setupRaw
      ? strategies.find((s) => s.name.toLowerCase() === setupRaw.toLowerCase())
      : undefined;
    const matchedInstrument = instruments.find(
      (i) => i.symbol.toUpperCase() === symbol.toUpperCase()
    );

    const explicitResult = parseResultOverride(getVal('result'));
    const computedResult = explicitResult ?? deriveTradeResult(finalNetPnl, status);

    const tagsRaw = getVal('tags');
    const tags = tagsRaw
      ? tagsRaw
          .split(/[,;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const dedupHash = computeTradeDedupHash({
      accountId,
      brokerTradeId,
      symbol,
      tradeType,
      lots,
      entryTime: entryTimeIso,
      exitTime: exitTimeIso,
      entryPrice,
      exitPrice,
      netPnl: finalNetPnl,
    });

    let isDuplicate = false;
    let duplicateReason: string | null = null;

    if (brokerTradeId && existingBrokerIds.has(brokerTradeId)) {
      isDuplicate = true;
      duplicateReason = `Broker Trade ID "${brokerTradeId}" already exists in this account.`;
    } else if (existingDedupHashes.has(dedupHash)) {
      isDuplicate = true;
      duplicateReason = 'Identical trade already exists in your journal.';
    } else if (brokerTradeId && seenBrokerIdsInFile.has(brokerTradeId)) {
      isDuplicate = true;
      duplicateReason = `Duplicate Broker Trade ID "${brokerTradeId}" within CSV file.`;
    } else if (seenHashesInFile.has(dedupHash)) {
      isDuplicate = true;
      duplicateReason = 'Duplicate row within this CSV file.';
    }

    if (brokerTradeId) seenBrokerIdsInFile.add(brokerTradeId);
    seenHashesInFile.add(dedupHash);

    const tradeId = generateTradeId(existingIds, tradeDate);

    const draft: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      accountId,
      tradeId,
      brokerTradeId,
      importId: null,
      instrumentId: matchedInstrument?.id ?? null,
      symbol,
      tradeDate,
      tradingSession: sess.session,
      customSession: sess.custom,
      timeframe: tf.timeframe,
      customTimeframe: tf.custom,
      tradeType,
      lots,
      entryTime: entryTimeIso,
      exitTime: exitTimeIso,
      entryPrice,
      exitPrice,
      strategyId: matchedStrategy?.id ?? null,
      setupName: matchedStrategy?.name ?? setupRaw,
      stopLoss,
      takeProfit,
      riskAmount,
      result: computedResult,
      resultOverridden: Boolean(explicitResult),
      grossPnl: finalGrossPnl,
      commission: commissionCost,
      swap: swapCost,
      otherCosts: otherCost,
      netPnl: finalNetPnl,
      pnlIsNetFromBroker: pnlAlreadyNet,
      unrealizedPnl: null,
      status,
      screenshots: [],
      mistakeLesson: getVal('mistakeLesson')?.trim() ?? '',
      followedRules: parseFollowedRules(getVal('followedRules')),
      tags,
      dedupHash,
    };

    return {
      rowNumber,
      rawData: raw,
      errors,
      warnings,
      isDuplicate,
      duplicateReason,
      skipRow: isDuplicate,
      draft,
    };
  });
}

export function buildErrorReportCsv(errorRows: CsvErrorRow[]): string {
  const flat = errorRows.map((err) => ({
    RowNumber: err.rowNumber,
    Errors: err.reasons.join('; '),
    ...err.rawData,
  }));
  return Papa.unparse(flat);
}
