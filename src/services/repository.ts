import type {
  AccountTransaction,
  CsvImportHistory,
  Instrument,
  Trade,
  TradeScreenshot,
  TradingAccount,
  TradingStrategy,
  UserProfile,
} from '@/types/trading';

export interface AuthSession {
  userId: string;
  email: string;
  displayName: string;
}

export interface TradingRepository {
  getMode(): 'supabase' | 'local';
  getCurrentSession(): Promise<AuthSession | null>;
  signIn(email: string, password: string): Promise<AuthSession>;
  signUp(email: string, password: string, displayName: string): Promise<AuthSession>;
  signOut(): Promise<void>;
  changePassword(newPassword: string): Promise<void>;
  deleteUserAccount(): Promise<void>;

  getProfile(userId: string): Promise<UserProfile>;
  updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile>;

  listAccounts(userId: string): Promise<TradingAccount[]>;
  createAccount(
    userId: string,
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingAccount>;
  updateAccount(userId: string, id: string, patch: Partial<TradingAccount>): Promise<TradingAccount>;
  deleteAccount(userId: string, id: string): Promise<void>;

  listInstruments(userId: string): Promise<Instrument[]>;
  createInstrument(
    userId: string,
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Instrument>;
  updateInstrument(userId: string, id: string, patch: Partial<Instrument>): Promise<Instrument>;
  deleteInstrument(userId: string, id: string): Promise<void>;

  listStrategies(userId: string): Promise<TradingStrategy[]>;
  createStrategy(
    userId: string,
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingStrategy>;
  updateStrategy(userId: string, id: string, patch: Partial<TradingStrategy>): Promise<TradingStrategy>;
  deleteStrategy(userId: string, id: string): Promise<void>;

  listTrades(userId: string): Promise<Trade[]>;
  createTrade(
    userId: string,
    input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Trade>;
  createTradesBatch(
    userId: string,
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ): Promise<Trade[]>;
  updateTrade(userId: string, id: string, patch: Partial<Trade>): Promise<Trade>;
  deleteTrade(userId: string, id: string): Promise<void>;

  addScreenshot(
    userId: string,
    tradeDbId: string,
    screenshot: Omit<TradeScreenshot, 'id' | 'userId' | 'tradeId' | 'createdAt'>
  ): Promise<TradeScreenshot>;
  deleteScreenshot(userId: string, screenshotId: string): Promise<void>;

  listTransactions(userId: string): Promise<AccountTransaction[]>;
  createTransaction(
    userId: string,
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<AccountTransaction>;
  updateTransaction(
    userId: string,
    id: string,
    patch: Partial<AccountTransaction>
  ): Promise<AccountTransaction>;
  deleteTransaction(userId: string, id: string): Promise<void>;

  listImportHistory(userId: string): Promise<CsvImportHistory[]>;
  createImportHistory(
    userId: string,
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ): Promise<CsvImportHistory>;
}
