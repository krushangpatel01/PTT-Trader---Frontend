export type AppMode = 'supabase' | 'local';
export type ThemeMode = 'dark' | 'light';
export type TimezoneOption = 'UTC' | 'Asia/Kolkata';

export type TradingSession = 'Asian' | 'London' | 'New York' | 'Custom';
export type TimeframeOption = '1M' | '5M' | '15M' | '30M' | '1H' | '4H' | '1D' | 'Custom';
export type TradeType = 'Buy' | 'Sell';
export type TradeResult = 'Win' | 'Loss' | 'Breakeven' | 'Open';
export type TradeStatus = 'Open' | 'Closed';
export type ScreenshotLabel = 'Before' | 'After' | 'Other';
export type TransactionType = 'Deposit' | 'Withdrawal';

export type InstrumentCategory = 'forex' | 'metal' | 'crypto' | 'index' | 'commodity' | 'other';

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'this_year'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'all_time'
  | 'custom';

export interface ImportPreferences {
  defaultCsvTimezone: string;
  skipDuplicates: boolean;
  pnlAlreadyNet: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  defaultCurrency: string;
  defaultTimezone: TimezoneOption;
  theme: ThemeMode;
  defaultSession: TradingSession;
  defaultTimeframe: TimeframeOption;
  importPreferences: ImportPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface TradingAccount {
  id: string;
  userId: string;
  name: string;
  broker: string;
  accountNumber: string;
  currency: string;
  initialBalance: number;
  isDefault: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Instrument {
  id: string;
  userId: string;
  symbol: string;
  name: string;
  category: InstrumentCategory;
  contractSize: number;
  tickSize: number;
  tickValue: number;
  quoteCurrency: string;
  pipDigits: number;
  isCustom: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TradingStrategy {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  rules: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TradeScreenshot {
  id: string;
  userId: string;
  tradeId: string;
  label: ScreenshotLabel;
  fileName: string;
  storagePath?: string | null;
  dataUrl?: string | null;
  caption?: string | null;
  createdAt: string;
}

export interface Trade {
  id: string;
  userId: string;
  accountId: string;
  tradeId: string;
  brokerTradeId: string | null;
  importId: string | null;
  instrumentId: string | null;
  symbol: string;
  tradeDate: string;
  tradingSession: TradingSession;
  customSession: string | null;
  timeframe: TimeframeOption;
  customTimeframe: string | null;
  tradeType: TradeType;
  lots: number;
  entryTime: string;
  exitTime: string | null;
  entryPrice: number;
  exitPrice: number | null;
  strategyId: string | null;
  setupName: string | null;
  stopLoss: number | null;
  takeProfit: number | null;
  riskAmount: number | null;
  result: TradeResult;
  resultOverridden: boolean;
  grossPnl: number | null;
  commission: number;
  swap: number;
  otherCosts: number;
  netPnl: number | null;
  pnlIsNetFromBroker: boolean;
  unrealizedPnl: number | null;
  status: TradeStatus;
  screenshots: TradeScreenshot[];
  mistakeLesson: string;
  followedRules: boolean | null;
  tags: string[];
  dedupHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AccountTransaction {
  id: string;
  userId: string;
  transactionId: string;
  accountId: string;
  transactionDate: string;
  transactionType: TransactionType;
  amount: number;
  currency: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CsvErrorRow {
  rowNumber: number;
  reasons: string[];
  rawData: Record<string, string>;
}

export interface CsvImportHistory {
  id: string;
  userId: string;
  accountId: string | null;
  fileName: string;
  sourceTimezone: string;
  importedAt: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
  columnMapping: Record<string, string>;
  errorReport: CsvErrorRow[];
}

export interface DashboardFilter {
  preset: DateRangePreset;
  customStartDate?: string;
  customEndDate?: string;
  accountId: string | 'all';
  symbol: string | 'all';
  strategy: string | 'all';
}

export interface PerformanceMetrics {
  initialBalance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  netDeposits: number;
  realizedNetPnl: number;
  unrealizedPnl: number;
  currentBalance: number;
  accountEquity: number;
  grossWinningProfit: number;
  grossLosingAmount: number;
  totalTradingCosts: number;
  totalClosedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number | null;
  profitFactor: number | null;
  averageProfitPerTrade: number | null;
  averageLossPerTrade: number | null;
  realizedMaxDrawdown: number;
  realizedMaxDrawdownPercent: number | null;
  equityMaxDrawdown: number;
  totalTradingDays: number;
}

export interface MonthlyReportRow {
  year: number;
  month: number;
  monthLabel: string;
  startingBalance: number;
  deposits: number;
  withdrawals: number;
  grossProfit: number;
  grossLoss: number;
  tradingCosts: number;
  netPnl: number;
  tradeCount: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number | null;
  profitFactor: number | null;
  endingBalance: number;
}

export interface YearlyReportRow {
  year: number;
  startingBalance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  grossProfit: number;
  grossLoss: number;
  totalTradingCosts: number;
  netPnl: number;
  tradeCount: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number | null;
  profitFactor: number | null;
  maxDrawdown: number;
  endingBalance: number;
}

export interface StrategyAnalyticsRow {
  strategyName: string;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number | null;
  netPnl: number;
  profitFactor: number | null;
  averageRMultiple: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  maxDrawdown: number;
  bestTimeframe: string;
  bestSession: string;
}

export interface CalendarDaySummary {
  dateKey: string;
  netPnl: number;
  tradeCount: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  trades: Trade[];
}

export interface ExchangeRatesMap {
  [pairKey: string]: number;
}
