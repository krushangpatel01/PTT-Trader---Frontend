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

const apiBaseUrl = import.meta.env.VITE_API_URL as string | undefined;
const API_TOKEN_KEY = 'ptt_trader_api_token_v1';
const API_SESSION_KEY = 'ptt_trader_api_session_v1';

export function isBackendApiConfigured(): boolean {
  return Boolean(apiBaseUrl && apiBaseUrl.trim().startsWith('http'));
}

export class ApiRepository implements TradingRepository {
  private baseUrl: string;

  constructor(baseUrl = apiBaseUrl ?? '') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  getMode(): 'supabase' | 'local' {
    return 'supabase';
  }

  private getToken(): string | null {
    return typeof window !== 'undefined' ? window.localStorage.getItem(API_TOKEN_KEY) : null;
  }

  private setAuth(token: string | null, session: AuthSession | null) {
    if (typeof window === 'undefined') return;
    if (token && session) {
      window.localStorage.setItem(API_TOKEN_KEY, token);
      window.localStorage.setItem(API_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(API_TOKEN_KEY);
      window.localStorage.removeItem(API_SESSION_KEY);
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Backend API error (${res.status})`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const token = this.getToken();
    if (!token) return null;
    try {
      return await this.request<AuthSession>('/api/auth/session');
    } catch {
      this.setAuth(null, null);
      return null;
    }
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const data = await this.request<{ token: string; session: AuthSession }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setAuth(data.token, data.session);
    return data.session;
  }

  async signUp(email: string, password: string, displayName: string): Promise<AuthSession> {
    const data = await this.request<{ token: string; session: AuthSession }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
    this.setAuth(data.token, data.session);
    return data.session;
  }

  async signOut(): Promise<void> {
    this.setAuth(null, null);
  }

  async changePassword(newPassword: string): Promise<void> {
    await this.request('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }

  async deleteUserAccount(): Promise<void> {
    await this.request('/api/auth/account', { method: 'DELETE' });
    this.setAuth(null, null);
  }

  async getProfile(_userId: string): Promise<UserProfile> {
    return this.request<UserProfile>('/api/profile');
  }

  async updateProfile(_userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    return this.request<UserProfile>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async listAccounts(_userId: string): Promise<TradingAccount[]> {
    return this.request<TradingAccount[]>('/api/accounts');
  }

  async createAccount(
    _userId: string,
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingAccount> {
    return this.request<TradingAccount>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateAccount(_userId: string, id: string, patch: Partial<TradingAccount>): Promise<TradingAccount> {
    return this.request<TradingAccount>(`/api/accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteAccount(_userId: string, id: string): Promise<void> {
    await this.request(`/api/accounts/${id}`, { method: 'DELETE' });
  }

  async listInstruments(_userId: string): Promise<Instrument[]> {
    return this.request<Instrument[]>('/api/instruments');
  }

  async createInstrument(
    _userId: string,
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Instrument> {
    return this.request<Instrument>('/api/instruments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateInstrument(_userId: string, id: string, patch: Partial<Instrument>): Promise<Instrument> {
    return this.request<Instrument>(`/api/instruments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteInstrument(_userId: string, id: string): Promise<void> {
    await this.request(`/api/instruments/${id}`, { method: 'DELETE' });
  }

  async listStrategies(_userId: string): Promise<TradingStrategy[]> {
    return this.request<TradingStrategy[]>('/api/strategies');
  }

  async createStrategy(
    _userId: string,
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingStrategy> {
    return this.request<TradingStrategy>('/api/strategies', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateStrategy(
    _userId: string,
    id: string,
    patch: Partial<TradingStrategy>
  ): Promise<TradingStrategy> {
    return this.request<TradingStrategy>(`/api/strategies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteStrategy(_userId: string, id: string): Promise<void> {
    await this.request(`/api/strategies/${id}`, { method: 'DELETE' });
  }

  async listTrades(_userId: string): Promise<Trade[]> {
    return this.request<Trade[]>('/api/trades');
  }

  async createTrade(
    _userId: string,
    input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Trade> {
    return this.request<Trade>('/api/trades', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async createTradesBatch(
    _userId: string,
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ): Promise<Trade[]> {
    return this.request<Trade[]>('/api/trades/batch', {
      method: 'POST',
      body: JSON.stringify({ trades: inputs }),
    });
  }

  async updateTrade(_userId: string, id: string, patch: Partial<Trade>): Promise<Trade> {
    return this.request<Trade>(`/api/trades/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteTrade(_userId: string, id: string): Promise<void> {
    await this.request(`/api/trades/${id}`, { method: 'DELETE' });
  }

  async addScreenshot(
    _userId: string,
    tradeDbId: string,
    screenshot: Omit<TradeScreenshot, 'id' | 'userId' | 'tradeId' | 'createdAt'>
  ): Promise<TradeScreenshot> {
    return this.request<TradeScreenshot>(`/api/trades/${tradeDbId}/screenshots`, {
      method: 'POST',
      body: JSON.stringify(screenshot),
    });
  }

  async deleteScreenshot(_userId: string, screenshotId: string): Promise<void> {
    await this.request(`/api/screenshots/${screenshotId}`, { method: 'DELETE' });
  }

  async listTransactions(_userId: string): Promise<AccountTransaction[]> {
    return this.request<AccountTransaction[]>('/api/transactions');
  }

  async createTransaction(
    _userId: string,
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<AccountTransaction> {
    return this.request<AccountTransaction>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateTransaction(
    _userId: string,
    id: string,
    patch: Partial<AccountTransaction>
  ): Promise<AccountTransaction> {
    return this.request<AccountTransaction>(`/api/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteTransaction(_userId: string, id: string): Promise<void> {
    await this.request(`/api/transactions/${id}`, { method: 'DELETE' });
  }

  async listImportHistory(_userId: string): Promise<CsvImportHistory[]> {
    return this.request<CsvImportHistory[]>('/api/imports');
  }

  async createImportHistory(
    _userId: string,
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ): Promise<CsvImportHistory> {
    return this.request<CsvImportHistory>('/api/imports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }
}
