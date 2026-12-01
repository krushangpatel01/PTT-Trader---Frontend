import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { generateUuid } from '@/lib/idGenerator';
import {
  buildDefaultAccount,
  buildDefaultInstruments,
  buildDefaultProfile,
  buildDefaultStrategies,
} from '@/services/defaults';
import type { AuthSession, TradingRepository } from '@/services/repository';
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

interface LocalCredentialRecord {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

interface PttTraderDb extends DBSchema {
  credentials: {
    key: string;
    value: LocalCredentialRecord;
  };
  profiles: {
    key: string;
    value: UserProfile;
  };
  accounts: {
    key: string;
    value: TradingAccount;
    indexes: { 'by-user': string };
  };
  instruments: {
    key: string;
    value: Instrument;
    indexes: { 'by-user': string };
  };
  strategies: {
    key: string;
    value: TradingStrategy;
    indexes: { 'by-user': string };
  };
  trades: {
    key: string;
    value: Omit<Trade, 'screenshots'>;
    indexes: { 'by-user': string };
  };
  screenshots: {
    key: string;
    value: TradeScreenshot;
    indexes: { 'by-user': string; 'by-trade': string };
  };
  transactions: {
    key: string;
    value: AccountTransaction;
    indexes: { 'by-user': string };
  };
  importHistory: {
    key: string;
    value: CsvImportHistory;
    indexes: { 'by-user': string };
  };
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}::${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  const raw = `${salt}::${password}`;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `fallback-${hash}`;
}

export class IndexedDbRepository implements TradingRepository {
  private dbName: string;
  private sessionStorageKey: string;
  private dbPromise: Promise<IDBPDatabase<PttTraderDb>> | null = null;

  constructor(dbName = 'ptt_trader_local_v1') {
    this.dbName = dbName;
    this.sessionStorageKey = `ptt_trader_session_${dbName}`;
  }

  getMode(): 'supabase' | 'local' {
    return 'local';
  }

  private async getDb(): Promise<IDBPDatabase<PttTraderDb>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<PttTraderDb>(this.dbName, 1, {
        upgrade(db) {
          db.createObjectStore('credentials', { keyPath: 'email' });
          db.createObjectStore('profiles', { keyPath: 'id' });

          const accounts = db.createObjectStore('accounts', { keyPath: 'id' });
          accounts.createIndex('by-user', 'userId');

          const instruments = db.createObjectStore('instruments', { keyPath: 'id' });
          instruments.createIndex('by-user', 'userId');

          const strategies = db.createObjectStore('strategies', { keyPath: 'id' });
          strategies.createIndex('by-user', 'userId');

          const trades = db.createObjectStore('trades', { keyPath: 'id' });
          trades.createIndex('by-user', 'userId');

          const screenshots = db.createObjectStore('screenshots', { keyPath: 'id' });
          screenshots.createIndex('by-user', 'userId');
          screenshots.createIndex('by-trade', 'tradeId');

          const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
          transactions.createIndex('by-user', 'userId');

          const importHistory = db.createObjectStore('importHistory', { keyPath: 'id' });
          importHistory.createIndex('by-user', 'userId');
        },
      });
    }
    return this.dbPromise;
  }

  private async ensureUserSeeded(userId: string, email: string, displayName: string): Promise<void> {
    const db = await this.getDb();
    const existingProfile = await db.get('profiles', userId);
    if (!existingProfile) {
      await db.put('profiles', buildDefaultProfile(userId, email, displayName));
    }

    const accounts = await db.getAllFromIndex('accounts', 'by-user', userId);
    if (accounts.length === 0) {
      await db.put('accounts', buildDefaultAccount(userId, existingProfile?.defaultCurrency ?? 'USD'));
    }

    const instruments = await db.getAllFromIndex('instruments', 'by-user', userId);
    if (instruments.length === 0) {
      for (const inst of buildDefaultInstruments(userId)) {
        await db.put('instruments', inst);
      }
    }

    const strategies = await db.getAllFromIndex('strategies', 'by-user', userId);
    if (strategies.length === 0) {
      for (const strat of buildDefaultStrategies(userId)) {
        await db.put('strategies', strat);
      }
    }
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(this.sessionStorageKey);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed.userId || !parsed.email) return null;
      await this.ensureUserSeeded(parsed.userId, parsed.email, parsed.displayName);
      return parsed;
    } catch {
      return null;
    }
  }

  async startLocalWorkspace(email = 'trader@local.ptt', displayName = 'Local Trader'): Promise<AuthSession> {
    const normalizedEmail = email.trim().toLowerCase();
    const db = await this.getDb();
    let cred = await db.get('credentials', normalizedEmail);
    if (!cred) {
      const userId = 'local-trader-default';
      cred = {
        userId,
        email: normalizedEmail,
        displayName,
        passwordHash: '',
        createdAt: new Date().toISOString(),
      };
      await db.put('credentials', cred);
    }
    await this.ensureUserSeeded(cred.userId, cred.email, cred.displayName);
    const session: AuthSession = {
      userId: cred.userId,
      email: cred.email,
      displayName: cred.displayName,
    };
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(this.sessionStorageKey, JSON.stringify(session));
    }
    return session;
  }

  async signUp(email: string, password: string, displayName: string): Promise<AuthSession> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password || password.length < 6) {
      throw new Error('Valid email and password (at least 6 characters) are required.');
    }
    const db = await this.getDb();
    const existing = await db.get('credentials', normalizedEmail);
    if (existing) {
      throw new Error('An account with this email already exists in local storage.');
    }

    const userId = generateUuid();
    const passwordHash = await hashPassword(password, normalizedEmail);
    const cred: LocalCredentialRecord = {
      userId,
      email: normalizedEmail,
      displayName: displayName.trim() || normalizedEmail.split('@')[0],
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    await db.put('credentials', cred);
    await this.ensureUserSeeded(userId, cred.email, cred.displayName);

    const session: AuthSession = {
      userId,
      email: cred.email,
      displayName: cred.displayName,
    };
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(this.sessionStorageKey, JSON.stringify(session));
    }
    return session;
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const normalizedEmail = email.trim().toLowerCase();
    const db = await this.getDb();
    const cred = await db.get('credentials', normalizedEmail);
    if (!cred) {
      throw new Error('No local account found for this email.');
    }
    const passwordHash = await hashPassword(password, normalizedEmail);
    if (cred.passwordHash && cred.passwordHash !== passwordHash) {
      throw new Error('Invalid password.');
    }

    await this.ensureUserSeeded(cred.userId, cred.email, cred.displayName);
    const session: AuthSession = {
      userId: cred.userId,
      email: cred.email,
      displayName: cred.displayName,
    };
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(this.sessionStorageKey, JSON.stringify(session));
    }
    return session;
  }

  async signOut(): Promise<void> {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(this.sessionStorageKey);
    }
  }

  async changePassword(newPassword: string): Promise<void> {
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Not signed in.');
    const db = await this.getDb();
    const cred = await db.get('credentials', session.email);
    if (!cred) throw new Error('Account record not found.');
    cred.passwordHash = await hashPassword(newPassword, session.email);
    await db.put('credentials', cred);
  }

  async deleteUserAccount(): Promise<void> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Not signed in.');
    const db = await this.getDb();
    const userId = session.userId;

    const deleteByUser = async (
      storeName: 'accounts' | 'instruments' | 'strategies' | 'trades' | 'screenshots' | 'transactions' | 'importHistory'
    ) => {
      const items = await db.getAllFromIndex(storeName, 'by-user', userId);
      for (const item of items) {
        await db.delete(storeName, item.id);
      }
    };

    await deleteByUser('screenshots');
    await deleteByUser('trades');
    await deleteByUser('transactions');
    await deleteByUser('importHistory');
    await deleteByUser('strategies');
    await deleteByUser('instruments');
    await deleteByUser('accounts');
    await db.delete('profiles', userId);
    await db.delete('credentials', session.email);

    await this.signOut();
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const db = await this.getDb();
    const profile = await db.get('profiles', userId);
    if (!profile) {
      throw new Error('User profile not found.');
    }
    return profile;
  }

  async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const db = await this.getDb();
    const existing = await this.getProfile(userId);
    const updated: UserProfile = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await db.put('profiles', updated);
    return updated;
  }

  async listAccounts(userId: string): Promise<TradingAccount[]> {
    const db = await this.getDb();
    return db.getAllFromIndex('accounts', 'by-user', userId);
  }

  async createAccount(
    userId: string,
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingAccount> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    if (input.isDefault) {
      const existing = await this.listAccounts(userId);
      for (const acc of existing) {
        if (acc.isDefault) {
          await db.put('accounts', { ...acc, isDefault: false, updatedAt: now });
        }
      }
    }
    const created: TradingAccount = {
      ...input,
      id: generateUuid(),
      userId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('accounts', created);
    return created;
  }

  async updateAccount(userId: string, id: string, patch: Partial<TradingAccount>): Promise<TradingAccount> {
    const db = await this.getDb();
    const existing = await db.get('accounts', id);
    if (!existing || existing.userId !== userId) throw new Error('Trading account not found.');
    const now = new Date().toISOString();
    if (patch.isDefault) {
      const all = await this.listAccounts(userId);
      for (const acc of all) {
        if (acc.id !== id && acc.isDefault) {
          await db.put('accounts', { ...acc, isDefault: false, updatedAt: now });
        }
      }
    }
    const updated: TradingAccount = { ...existing, ...patch, id, userId, updatedAt: now };
    await db.put('accounts', updated);
    return updated;
  }

  async deleteAccount(userId: string, id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await db.get('accounts', id);
    if (!existing || existing.userId !== userId) throw new Error('Trading account not found.');
    await db.delete('accounts', id);
  }

  async listInstruments(userId: string): Promise<Instrument[]> {
    const db = await this.getDb();
    return db.getAllFromIndex('instruments', 'by-user', userId);
  }

  async createInstrument(
    userId: string,
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Instrument> {
    const db = await this.getDb();
    const existing = await this.listInstruments(userId);
    if (existing.some((i) => i.symbol.toUpperCase() === input.symbol.trim().toUpperCase())) {
      throw new Error(`Instrument ${input.symbol} already exists.`);
    }
    const now = new Date().toISOString();
    const created: Instrument = {
      ...input,
      symbol: input.symbol.trim().toUpperCase(),
      id: generateUuid(),
      userId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('instruments', created);
    return created;
  }

  async updateInstrument(userId: string, id: string, patch: Partial<Instrument>): Promise<Instrument> {
    const db = await this.getDb();
    const existing = await db.get('instruments', id);
    if (!existing || existing.userId !== userId) throw new Error('Instrument not found.');
    const updated: Instrument = {
      ...existing,
      ...patch,
      id,
      userId,
      updatedAt: new Date().toISOString(),
    };
    await db.put('instruments', updated);
    return updated;
  }

  async deleteInstrument(userId: string, id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await db.get('instruments', id);
    if (!existing || existing.userId !== userId) throw new Error('Instrument not found.');
    await db.delete('instruments', id);
  }

  async listStrategies(userId: string): Promise<TradingStrategy[]> {
    const db = await this.getDb();
    return db.getAllFromIndex('strategies', 'by-user', userId);
  }

  async createStrategy(
    userId: string,
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingStrategy> {
    const db = await this.getDb();
    const existing = await this.listStrategies(userId);
    if (existing.some((s) => s.name.toLowerCase() === input.name.trim().toLowerCase())) {
      throw new Error(`Strategy "${input.name}" already exists.`);
    }
    const now = new Date().toISOString();
    const created: TradingStrategy = {
      ...input,
      name: input.name.trim(),
      id: generateUuid(),
      userId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('strategies', created);
    return created;
  }

  async updateStrategy(
    userId: string,
    id: string,
    patch: Partial<TradingStrategy>
  ): Promise<TradingStrategy> {
    const db = await this.getDb();
    const existing = await db.get('strategies', id);
    if (!existing || existing.userId !== userId) throw new Error('Strategy not found.');
    const updated: TradingStrategy = {
      ...existing,
      ...patch,
      id,
      userId,
      updatedAt: new Date().toISOString(),
    };
    await db.put('strategies', updated);
    return updated;
  }

  async deleteStrategy(userId: string, id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await db.get('strategies', id);
    if (!existing || existing.userId !== userId) throw new Error('Strategy not found.');
    await db.delete('strategies', id);
  }

  async listTrades(userId: string): Promise<Trade[]> {
    const db = await this.getDb();
    const rawTrades = await db.getAllFromIndex('trades', 'by-user', userId);
    const screenshots = await db.getAllFromIndex('screenshots', 'by-user', userId);

    const byTrade = new Map<string, TradeScreenshot[]>();
    for (const s of screenshots) {
      const list = byTrade.get(s.tradeId) ?? [];
      list.push(s);
      byTrade.set(s.tradeId, list);
    }

    return rawTrades
      .map((t) => ({
        ...t,
        screenshots: byTrade.get(t.id) ?? [],
      }))
      .sort((a, b) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime());
  }

  async createTrade(
    userId: string,
    input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Trade> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const id = generateUuid();
    const { screenshots, ...rest } = input;
    const tradeRecord: Omit<Trade, 'screenshots'> = {
      ...rest,
      id,
      userId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('trades', tradeRecord);

    const savedScreenshots: TradeScreenshot[] = [];
    for (const s of screenshots ?? []) {
      const shot: TradeScreenshot = {
        ...s,
        id: s.id || generateUuid(),
        userId,
        tradeId: id,
        createdAt: s.createdAt || now,
      };
      await db.put('screenshots', shot);
      savedScreenshots.push(shot);
    }

    return { ...tradeRecord, screenshots: savedScreenshots };
  }

  async createTradesBatch(
    userId: string,
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ): Promise<Trade[]> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const tx = db.transaction(['trades', 'screenshots'], 'readwrite');
    const created: Trade[] = [];

    for (const input of inputs) {
      const id = generateUuid();
      const { screenshots, ...rest } = input;
      const tradeRecord: Omit<Trade, 'screenshots'> = {
        ...rest,
        id,
        userId,
        createdAt: now,
        updatedAt: now,
      };
      await tx.objectStore('trades').put(tradeRecord);

      const savedScreenshots: TradeScreenshot[] = [];
      for (const s of screenshots ?? []) {
        const shot: TradeScreenshot = {
          ...s,
          id: s.id || generateUuid(),
          userId,
          tradeId: id,
          createdAt: s.createdAt || now,
        };
        await tx.objectStore('screenshots').put(shot);
        savedScreenshots.push(shot);
      }
      created.push({ ...tradeRecord, screenshots: savedScreenshots });
    }

    await tx.done;
    return created;
  }

  async updateTrade(userId: string, id: string, patch: Partial<Trade>): Promise<Trade> {
    const db = await this.getDb();
    const existing = await db.get('trades', id);
    if (!existing || existing.userId !== userId) throw new Error('Trade not found.');
    const now = new Date().toISOString();

    const { screenshots, ...restPatch } = patch;
    const updated: Omit<Trade, 'screenshots'> = {
      ...existing,
      ...restPatch,
      id,
      userId,
      updatedAt: now,
    };
    await db.put('trades', updated);

    let currentShots = await db.getAllFromIndex('screenshots', 'by-trade', id);
    if (screenshots !== undefined) {
      for (const oldShot of currentShots) {
        await db.delete('screenshots', oldShot.id);
      }
      currentShots = [];
      for (const s of screenshots) {
        const shot: TradeScreenshot = {
          ...s,
          id: s.id || generateUuid(),
          userId,
          tradeId: id,
          createdAt: s.createdAt || now,
        };
        await db.put('screenshots', shot);
        currentShots.push(shot);
      }
    }

    return { ...updated, screenshots: currentShots };
  }

  async deleteTrade(userId: string, id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await db.get('trades', id);
    if (!existing || existing.userId !== userId) throw new Error('Trade not found.');
    const shots = await db.getAllFromIndex('screenshots', 'by-trade', id);
    for (const shot of shots) {
      await db.delete('screenshots', shot.id);
    }
    await db.delete('trades', id);
  }

  async addScreenshot(
    userId: string,
    tradeDbId: string,
    screenshot: Omit<TradeScreenshot, 'id' | 'userId' | 'tradeId' | 'createdAt'>
  ): Promise<TradeScreenshot> {
    const db = await this.getDb();
    const created: TradeScreenshot = {
      ...screenshot,
      id: generateUuid(),
      userId,
      tradeId: tradeDbId,
      createdAt: new Date().toISOString(),
    };
    await db.put('screenshots', created);
    return created;
  }

  async deleteScreenshot(userId: string, screenshotId: string): Promise<void> {
    const db = await this.getDb();
    const shot = await db.get('screenshots', screenshotId);
    if (!shot || shot.userId !== userId) throw new Error('Screenshot not found.');
    await db.delete('screenshots', screenshotId);
  }

  async listTransactions(userId: string): Promise<AccountTransaction[]> {
    const db = await this.getDb();
    const all = await db.getAllFromIndex('transactions', 'by-user', userId);
    return all.sort(
      (a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime()
    );
  }

  async createTransaction(
    userId: string,
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<AccountTransaction> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const created: AccountTransaction = {
      ...input,
      id: generateUuid(),
      userId,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('transactions', created);
    return created;
  }

  async updateTransaction(
    userId: string,
    id: string,
    patch: Partial<AccountTransaction>
  ): Promise<AccountTransaction> {
    const db = await this.getDb();
    const existing = await db.get('transactions', id);
    if (!existing || existing.userId !== userId) throw new Error('Transaction not found.');
    const updated: AccountTransaction = {
      ...existing,
      ...patch,
      id,
      userId,
      updatedAt: new Date().toISOString(),
    };
    await db.put('transactions', updated);
    return updated;
  }

  async deleteTransaction(userId: string, id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await db.get('transactions', id);
    if (!existing || existing.userId !== userId) throw new Error('Transaction not found.');
    await db.delete('transactions', id);
  }

  async listImportHistory(userId: string): Promise<CsvImportHistory[]> {
    const db = await this.getDb();
    const all = await db.getAllFromIndex('importHistory', 'by-user', userId);
    return all.sort((a, b) => new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime());
  }

  async createImportHistory(
    userId: string,
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ): Promise<CsvImportHistory> {
    const db = await this.getDb();
    const created: CsvImportHistory = {
      ...input,
      id: generateUuid(),
      userId,
      importedAt: new Date().toISOString(),
    };
    await db.put('importHistory', created);
    return created;
  }
}
