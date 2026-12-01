import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ApiRepository,
  type AuthSession,
  ensureDemoWorkspaceSeeded,
  IndexedDbRepository,
  isBackendApiConfigured,
  isSupabaseConfigured,
  SupabaseRepository,
  type TradingRepository,
} from '@/services';
import type {
  AccountTransaction,
  AppMode,
  CsvImportHistory,
  ExchangeRatesMap,
  Instrument,
  ThemeMode,
  TimezoneOption,
  Trade,
  TradingAccount,
  TradingStrategy,
  UserProfile,
} from '@/types/trading';

export type NavSection =
  | 'dashboard'
  | 'journal'
  | 'import'
  | 'calendar'
  | 'analytics'
  | 'accounts'
  | 'settings';

interface TradingContextValue {
  mode: AppMode;
  isDemoMode: boolean;
  session: AuthSession | null;
  profile: UserProfile | null;
  accounts: TradingAccount[];
  instruments: Instrument[];
  strategies: TradingStrategy[];
  trades: Trade[];
  transactions: AccountTransaction[];
  importHistory: CsvImportHistory[];
  activeAccountId: string | 'all';
  setActiveAccountId: (id: string | 'all') => void;
  displayCurrency: string;
  displayTimezone: TimezoneOption;
  setDisplayTimezone: (tz: TimezoneOption) => Promise<void>;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => Promise<void>;
  exchangeRates: ExchangeRatesMap;
  setExchangeRate: (from: string, to: string, rate: number) => void;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  continueLocalWorkspace: () => Promise<void>;
  toggleDemoMode: (enable: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
  repo: TradingRepository;

  // Domain mutations that auto-update global reactive state
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  deleteUserAccount: () => Promise<void>;

  createTrade: (input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<Trade>;
  createTradesBatch: (
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ) => Promise<Trade[]>;
  updateTrade: (id: string, patch: Partial<Trade>) => Promise<Trade>;
  deleteTrade: (id: string) => Promise<void>;

  createAccount: (
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<TradingAccount>;
  updateAccount: (id: string, patch: Partial<TradingAccount>) => Promise<TradingAccount>;
  deleteAccount: (id: string) => Promise<void>;

  createTransaction: (
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<AccountTransaction>;
  updateTransaction: (
    id: string,
    patch: Partial<AccountTransaction>
  ) => Promise<AccountTransaction>;
  deleteTransaction: (id: string) => Promise<void>;

  createStrategy: (
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<TradingStrategy>;
  updateStrategy: (id: string, patch: Partial<TradingStrategy>) => Promise<TradingStrategy>;
  deleteStrategy: (id: string) => Promise<void>;

  createInstrument: (
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<Instrument>;
  updateInstrument: (id: string, patch: Partial<Instrument>) => Promise<Instrument>;
  deleteInstrument: (id: string) => Promise<void>;

  createImportHistory: (
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ) => Promise<CsvImportHistory>;
}

const TradingContext = createContext<TradingContextValue | null>(null);

const localRepo = new IndexedDbRepository('ptt_trader_local_v1');
const demoRepo = new IndexedDbRepository('ptt_trader_demo_v1');
const supabaseRepo = new SupabaseRepository();
const apiRepo = new ApiRepository();

const RATES_STORAGE_KEY = 'ptt_trader_exchange_rates_v1';

export function TradingProvider({ children }: { children: React.ReactNode }) {
  const apiAvailable = isBackendApiConfigured();
  const supabaseAvailable = isSupabaseConfigured();
  const [isDemoMode, setIsDemoMode] = useState(false);

  const primaryRepo: TradingRepository = useMemo(() => {
    if (apiAvailable) return apiRepo;
    if (supabaseAvailable) return supabaseRepo;
    return localRepo;
  }, [apiAvailable, supabaseAvailable]);

  const repo: TradingRepository = useMemo(() => {
    if (isDemoMode) return demoRepo;
    return primaryRepo;
  }, [isDemoMode, primaryRepo]);

  const mode: AppMode = repo.getMode();

  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [strategies, setStrategies] = useState<TradingStrategy[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [transactions, setTransactions] = useState<AccountTransaction[]>([]);
  const [importHistory, setImportHistory] = useState<CsvImportHistory[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | 'all'>('all');
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [exchangeRates, setExchangeRates] = useState<ExchangeRatesMap>(() => {
    try {
      const raw = window.localStorage.getItem(RATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ExchangeRatesMap) : {};
    } catch {
      return {};
    }
  });

  const theme: ThemeMode = profile?.theme ?? 'dark';
  const displayTimezone: TimezoneOption = profile?.defaultTimezone ?? 'UTC';

  const displayCurrency = useMemo(() => {
    if (activeAccountId !== 'all') {
      const acc = accounts.find((a) => a.id === activeAccountId);
      if (acc) return acc.currency;
    }
    return profile?.defaultCurrency ?? accounts.find((a) => a.isDefault)?.currency ?? 'USD';
  }, [activeAccountId, accounts, profile]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadWorkspaceData = useCallback(
    async (activeRepo: TradingRepository, userId: string) => {
      const [prof, accs, insts, strats, trds, txns, hist] = await Promise.all([
        activeRepo.getProfile(userId),
        activeRepo.listAccounts(userId),
        activeRepo.listInstruments(userId),
        activeRepo.listStrategies(userId),
        activeRepo.listTrades(userId),
        activeRepo.listTransactions(userId),
        activeRepo.listImportHistory(userId),
      ]);
      setProfile(prof);
      setAccounts(accs);
      setInstruments(insts);
      setStrategies(strats);
      setTrades(trds);
      setTransactions(txns);
      setImportHistory(hist);
    },
    []
  );

  const initialize = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const activeRepo = isDemoMode ? demoRepo : primaryRepo;
      if (isDemoMode) {
        const demoUserId = await ensureDemoWorkspaceSeeded(demoRepo);
        const sess = await demoRepo.getCurrentSession();
        setSession(sess);
        await loadWorkspaceData(demoRepo, demoUserId);
      } else {
        const sess = await activeRepo.getCurrentSession();
        setSession(sess);
        if (sess) {
          await loadWorkspaceData(activeRepo, sess.userId);
        } else {
          setProfile(null);
          setAccounts([]);
          setInstruments([]);
          setStrategies([]);
          setTrades([]);
          setTransactions([]);
          setImportHistory([]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, loadWorkspaceData, primaryRepo]);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const refreshAll = useCallback(async () => {
    if (!session) return;
    await loadWorkspaceData(repo, session.userId);
  }, [loadWorkspaceData, repo, session]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    setIsDemoMode(false);
    const activeRepo = primaryRepo;
    const sess = await activeRepo.signIn(email, password);
    setSession(sess);
    await loadWorkspaceData(activeRepo, sess.userId);
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    setError(null);
    setIsDemoMode(false);
    const activeRepo = primaryRepo;
    const sess = await activeRepo.signUp(email, password, displayName);
    setSession(sess);
    await loadWorkspaceData(activeRepo, sess.userId);
  };

  const continueLocalWorkspace = async () => {
    setError(null);
    setIsDemoMode(false);
    const sess = await localRepo.startLocalWorkspace();
    setSession(sess);
    await loadWorkspaceData(localRepo, sess.userId);
  };

  const toggleDemoMode = async (enable: boolean) => {
    setError(null);
    setActiveAccountId('all');
    setIsDemoMode(enable);
  };

  const signOut = async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      return;
    }
    await repo.signOut();
    setSession(null);
    setProfile(null);
    setAccounts([]);
    setTrades([]);
    setTransactions([]);
    setImportHistory([]);
  };

  const setExchangeRate = (from: string, to: string, rate: number) => {
    const key = `${from.toUpperCase()}_${to.toUpperCase()}`;
    setExchangeRates((prev) => {
      const next = { ...prev, [key]: rate };
      window.localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateProfile = async (patch: Partial<UserProfile>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateProfile(session.userId, patch);
    setProfile(updated);
  };

  const setDisplayTimezone = async (tz: TimezoneOption) => {
    await updateProfile({ defaultTimezone: tz });
  };

  const setTheme = async (nextTheme: ThemeMode) => {
    await updateProfile({ theme: nextTheme });
  };

  const changePassword = async (newPassword: string) => {
    await repo.changePassword(newPassword);
  };

  const deleteUserAccount = async () => {
    await repo.deleteUserAccount();
    setSession(null);
    setProfile(null);
    setAccounts([]);
    setTrades([]);
    setTransactions([]);
  };

  const createTrade = async (
    input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createTrade(session.userId, input);
    setTrades((prev) => [created, ...prev]);
    return created;
  };

  const createTradesBatch = async (
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createTradesBatch(session.userId, inputs);
    setTrades((prev) => [...created, ...prev].sort(
      (a, b) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime()
    ));
    return created;
  };

  const updateTrade = async (id: string, patch: Partial<Trade>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateTrade(session.userId, id, patch);
    setTrades((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  };

  const deleteTrade = async (id: string) => {
    if (!session) throw new Error('Not authenticated.');
    await repo.deleteTrade(session.userId, id);
    setTrades((prev) => prev.filter((t) => t.id !== id));
  };

  const createAccount = async (
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createAccount(session.userId, input);
    const refreshed = await repo.listAccounts(session.userId);
    setAccounts(refreshed);
    return created;
  };

  const updateAccount = async (id: string, patch: Partial<TradingAccount>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateAccount(session.userId, id, patch);
    const refreshed = await repo.listAccounts(session.userId);
    setAccounts(refreshed);
    return updated;
  };

  const deleteAccount = async (id: string) => {
    if (!session) throw new Error('Not authenticated.');
    await repo.deleteAccount(session.userId, id);
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    if (activeAccountId === id) setActiveAccountId('all');
  };

  const createTransaction = async (
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createTransaction(session.userId, input);
    setTransactions((prev) => [created, ...prev]);
    return created;
  };

  const updateTransaction = async (id: string, patch: Partial<AccountTransaction>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateTransaction(session.userId, id, patch);
    setTransactions((prev) => prev.map((tx) => (tx.id === id ? updated : tx)));
    return updated;
  };

  const deleteTransaction = async (id: string) => {
    if (!session) throw new Error('Not authenticated.');
    await repo.deleteTransaction(session.userId, id);
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
  };

  const createStrategy = async (
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createStrategy(session.userId, input);
    setStrategies((prev) => [...prev, created]);
    return created;
  };

  const updateStrategy = async (id: string, patch: Partial<TradingStrategy>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateStrategy(session.userId, id, patch);
    setStrategies((prev) => prev.map((s) => (s.id === id ? updated : s)));
    return updated;
  };

  const deleteStrategy = async (id: string) => {
    if (!session) throw new Error('Not authenticated.');
    await repo.deleteStrategy(session.userId, id);
    setStrategies((prev) => prev.filter((s) => s.id !== id));
  };

  const createInstrument = async (
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createInstrument(session.userId, input);
    setInstruments((prev) => [...prev, created]);
    return created;
  };

  const updateInstrument = async (id: string, patch: Partial<Instrument>) => {
    if (!session) throw new Error('Not authenticated.');
    const updated = await repo.updateInstrument(session.userId, id, patch);
    setInstruments((prev) => prev.map((i) => (i.id === id ? updated : i)));
    return updated;
  };

  const deleteInstrument = async (id: string) => {
    if (!session) throw new Error('Not authenticated.');
    await repo.deleteInstrument(session.userId, id);
    setInstruments((prev) => prev.filter((i) => i.id !== id));
  };

  const createImportHistory = async (
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ) => {
    if (!session) throw new Error('Not authenticated.');
    const created = await repo.createImportHistory(session.userId, input);
    setImportHistory((prev) => [created, ...prev]);
    return created;
  };

  return (
    <TradingContext.Provider
      value={{
        mode,
        isDemoMode,
        session,
        profile,
        accounts,
        instruments,
        strategies,
        trades,
        transactions,
        importHistory,
        activeAccountId,
        setActiveAccountId,
        displayCurrency,
        displayTimezone,
        setDisplayTimezone,
        theme,
        setTheme,
        exchangeRates,
        setExchangeRate,
        loading,
        error,
        clearError: () => setError(null),
        activeNav,
        setActiveNav,
        signIn,
        signUp,
        continueLocalWorkspace,
        toggleDemoMode,
        signOut,
        refreshAll,
        repo,
        updateProfile,
        changePassword,
        deleteUserAccount,
        createTrade,
        createTradesBatch,
        updateTrade,
        deleteTrade,
        createAccount,
        updateAccount,
        deleteAccount,
        createTransaction,
        updateTransaction,
        deleteTransaction,
        createStrategy,
        updateStrategy,
        deleteStrategy,
        createInstrument,
        updateInstrument,
        deleteInstrument,
        createImportHistory,
      }}
    >
      {children}
    </TradingContext.Provider>
  );
}

export function useTrading() {
  const ctx = useContext(TradingContext);
  if (!ctx) {
    throw new Error('useTrading must be used inside TradingProvider');
  }
  return ctx;
}
