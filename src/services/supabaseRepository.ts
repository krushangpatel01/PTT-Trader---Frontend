import { getSupabaseClient } from '@/services/supabaseClient';
import {
  buildDefaultAccount,
  buildDefaultInstruments,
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

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase credentials are not configured.');
  }
  return client;
}

function mapProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    email: String(row.email ?? ''),
    displayName: String(row.display_name ?? 'Trader'),
    defaultCurrency: String(row.default_currency ?? 'USD'),
    defaultTimezone: (row.default_timezone as UserProfile['defaultTimezone']) ?? 'UTC',
    theme: (row.theme as UserProfile['theme']) ?? 'dark',
    defaultSession: (row.default_session as UserProfile['defaultSession']) ?? 'London',
    defaultTimeframe: (row.default_timeframe as UserProfile['defaultTimeframe']) ?? '15M',
    importPreferences: (row.import_preferences as UserProfile['importPreferences']) ?? {
      defaultCsvTimezone: 'UTC',
      skipDuplicates: true,
      pnlAlreadyNet: true,
    },
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAccount(row: Record<string, unknown>): TradingAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    broker: String(row.broker ?? ''),
    accountNumber: String(row.account_number ?? ''),
    currency: String(row.currency ?? 'USD'),
    initialBalance: Number(row.initial_balance ?? 0),
    isDefault: Boolean(row.is_default),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapInstrument(row: Record<string, unknown>): Instrument {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    symbol: String(row.symbol),
    name: String(row.name ?? ''),
    category: (row.category as Instrument['category']) ?? 'forex',
    contractSize: Number(row.contract_size ?? 100000),
    tickSize: Number(row.tick_size ?? 0.0001),
    tickValue: Number(row.tick_value ?? 10),
    quoteCurrency: String(row.quote_currency ?? 'USD'),
    pipDigits: Number(row.pip_digits ?? 4),
    isCustom: Boolean(row.is_custom),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapStrategy(row: Record<string, unknown>): TradingStrategy {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    description: String(row.description ?? ''),
    category: String(row.category ?? 'Custom'),
    rules: String(row.rules ?? ''),
    isDefault: Boolean(row.is_default),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapScreenshot(row: Record<string, unknown>): TradeScreenshot {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tradeId: String(row.trade_id),
    label: (row.label as TradeScreenshot['label']) ?? 'Before',
    fileName: String(row.file_name),
    storagePath: row.storage_path ? String(row.storage_path) : null,
    dataUrl: row.data_url ? String(row.data_url) : null,
    caption: row.caption ? String(row.caption) : null,
    createdAt: String(row.created_at),
  };
}

function mapTrade(row: Record<string, unknown>, screenshots: TradeScreenshot[]): Trade {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountId: String(row.account_id),
    tradeId: String(row.trade_id),
    brokerTradeId: row.broker_trade_id ? String(row.broker_trade_id) : null,
    importId: row.import_id ? String(row.import_id) : null,
    instrumentId: row.instrument_id ? String(row.instrument_id) : null,
    symbol: String(row.symbol),
    tradeDate: String(row.trade_date),
    tradingSession: (row.trading_session as Trade['tradingSession']) ?? 'London',
    customSession: row.custom_session ? String(row.custom_session) : null,
    timeframe: (row.timeframe as Trade['timeframe']) ?? '15M',
    customTimeframe: row.custom_timeframe ? String(row.custom_timeframe) : null,
    tradeType: (row.trade_type as Trade['tradeType']) ?? 'Buy',
    lots: Number(row.lots),
    entryTime: String(row.entry_time),
    exitTime: row.exit_time ? String(row.exit_time) : null,
    entryPrice: Number(row.entry_price),
    exitPrice: row.exit_price !== null && row.exit_price !== undefined ? Number(row.exit_price) : null,
    strategyId: row.strategy_id ? String(row.strategy_id) : null,
    setupName: row.setup_name ? String(row.setup_name) : null,
    stopLoss: row.stop_loss !== null && row.stop_loss !== undefined ? Number(row.stop_loss) : null,
    takeProfit: row.take_profit !== null && row.take_profit !== undefined ? Number(row.take_profit) : null,
    riskAmount: row.risk_amount !== null && row.risk_amount !== undefined ? Number(row.risk_amount) : null,
    result: (row.result as Trade['result']) ?? 'Breakeven',
    resultOverridden: Boolean(row.result_overridden),
    grossPnl: row.gross_pnl !== null && row.gross_pnl !== undefined ? Number(row.gross_pnl) : null,
    commission: Number(row.commission ?? 0),
    swap: Number(row.swap ?? 0),
    otherCosts: Number(row.other_costs ?? 0),
    netPnl: row.net_pnl !== null && row.net_pnl !== undefined ? Number(row.net_pnl) : null,
    pnlIsNetFromBroker: Boolean(row.pnl_is_net_from_broker),
    unrealizedPnl:
      row.unrealized_pnl !== null && row.unrealized_pnl !== undefined
        ? Number(row.unrealized_pnl)
        : null,
    status: (row.status as Trade['status']) ?? 'Closed',
    screenshots,
    mistakeLesson: String(row.mistake_lesson ?? ''),
    followedRules:
      row.followed_rules === null || row.followed_rules === undefined
        ? null
        : Boolean(row.followed_rules),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    dedupHash: row.dedup_hash ? String(row.dedup_hash) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toDbTradePayload(
  userId: string,
  input: Partial<Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'screenshots'>>
) {
  const payload: Record<string, unknown> = { user_id: userId };
  if (input.accountId !== undefined) payload.account_id = input.accountId;
  if (input.tradeId !== undefined) payload.trade_id = input.tradeId;
  if (input.brokerTradeId !== undefined) payload.broker_trade_id = input.brokerTradeId;
  if (input.importId !== undefined) payload.import_id = input.importId;
  if (input.instrumentId !== undefined) payload.instrument_id = input.instrumentId;
  if (input.symbol !== undefined) payload.symbol = input.symbol;
  if (input.tradeDate !== undefined) payload.trade_date = input.tradeDate;
  if (input.tradingSession !== undefined) payload.trading_session = input.tradingSession;
  if (input.customSession !== undefined) payload.custom_session = input.customSession;
  if (input.timeframe !== undefined) payload.timeframe = input.timeframe;
  if (input.customTimeframe !== undefined) payload.custom_timeframe = input.customTimeframe;
  if (input.tradeType !== undefined) payload.trade_type = input.tradeType;
  if (input.lots !== undefined) payload.lots = input.lots;
  if (input.entryTime !== undefined) payload.entry_time = input.entryTime;
  if (input.exitTime !== undefined) payload.exit_time = input.exitTime;
  if (input.entryPrice !== undefined) payload.entry_price = input.entryPrice;
  if (input.exitPrice !== undefined) payload.exit_price = input.exitPrice;
  if (input.strategyId !== undefined) payload.strategy_id = input.strategyId;
  if (input.setupName !== undefined) payload.setup_name = input.setupName;
  if (input.stopLoss !== undefined) payload.stop_loss = input.stopLoss;
  if (input.takeProfit !== undefined) payload.take_profit = input.takeProfit;
  if (input.riskAmount !== undefined) payload.risk_amount = input.riskAmount;
  if (input.result !== undefined) payload.result = input.result;
  if (input.resultOverridden !== undefined) payload.result_overridden = input.resultOverridden;
  if (input.grossPnl !== undefined) payload.gross_pnl = input.grossPnl;
  if (input.commission !== undefined) payload.commission = input.commission;
  if (input.swap !== undefined) payload.swap = input.swap;
  if (input.otherCosts !== undefined) payload.other_costs = input.otherCosts;
  if (input.netPnl !== undefined) payload.net_pnl = input.netPnl;
  if (input.pnlIsNetFromBroker !== undefined)
    payload.pnl_is_net_from_broker = input.pnlIsNetFromBroker;
  if (input.unrealizedPnl !== undefined) payload.unrealized_pnl = input.unrealizedPnl;
  if (input.status !== undefined) payload.status = input.status;
  if (input.mistakeLesson !== undefined) payload.mistake_lesson = input.mistakeLesson;
  if (input.followedRules !== undefined) payload.followed_rules = input.followedRules;
  if (input.tags !== undefined) payload.tags = input.tags;
  if (input.dedupHash !== undefined) payload.dedup_hash = input.dedupHash;
  return payload;
}

export class SupabaseRepository implements TradingRepository {
  getMode(): 'supabase' | 'local' {
    return 'supabase';
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const supabase = requireClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(error.message);
    const user = data.session?.user;
    if (!user) return null;
    return {
      userId: user.id,
      email: user.email ?? '',
      displayName: (user.user_metadata?.display_name as string) || user.email?.split('@')[0] || 'Trader',
    };
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const supabase = requireClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(error?.message || 'Sign in failed.');
    return {
      userId: data.user.id,
      email: data.user.email ?? email,
      displayName: (data.user.user_metadata?.display_name as string) || email.split('@')[0],
    };
  }

  async signUp(email: string, password: string, displayName: string): Promise<AuthSession> {
    const supabase = requireClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error || !data.user) throw new Error(error?.message || 'Sign up failed.');
    if (!data.session) {
      throw new Error('Account created. Please verify your email address before signing in.');
    }
    return {
      userId: data.user.id,
      email: data.user.email ?? email,
      displayName,
    };
  }

  async signOut(): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  }

  async changePassword(newPassword: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  async deleteUserAccount(): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase.rpc('delete_own_account');
    if (error) throw new Error(error.message);
    await supabase.auth.signOut();
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) throw new Error(error.message);
    return mapProfile(data);
  }

  async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const supabase = requireClient();
    const payload: Record<string, unknown> = {};
    if (patch.displayName !== undefined) payload.display_name = patch.displayName;
    if (patch.defaultCurrency !== undefined) payload.default_currency = patch.defaultCurrency;
    if (patch.defaultTimezone !== undefined) payload.default_timezone = patch.defaultTimezone;
    if (patch.theme !== undefined) payload.theme = patch.theme;
    if (patch.defaultSession !== undefined) payload.default_session = patch.defaultSession;
    if (patch.defaultTimeframe !== undefined) payload.default_timeframe = patch.defaultTimeframe;
    if (patch.importPreferences !== undefined) payload.import_preferences = patch.importPreferences;

    const { data, error } = await supabase
      .from('user_profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapProfile(data);
  }

  async listAccounts(userId: string): Promise<TradingAccount[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('trading_accounts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      const def = buildDefaultAccount(userId);
      const created = await this.createAccount(userId, {
        name: def.name,
        broker: def.broker,
        accountNumber: def.accountNumber,
        currency: def.currency,
        initialBalance: def.initialBalance,
        isDefault: true,
        notes: def.notes,
      });
      return [created];
    }
    return data.map(mapAccount);
  }

  async createAccount(
    userId: string,
    input: Omit<TradingAccount, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingAccount> {
    const supabase = requireClient();
    if (input.isDefault) {
      await supabase.from('trading_accounts').update({ is_default: false }).eq('user_id', userId);
    }
    const { data, error } = await supabase
      .from('trading_accounts')
      .insert({
        user_id: userId,
        name: input.name,
        broker: input.broker,
        account_number: input.accountNumber,
        currency: input.currency,
        initial_balance: input.initialBalance,
        is_default: input.isDefault,
        notes: input.notes,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data);
  }

  async updateAccount(userId: string, id: string, patch: Partial<TradingAccount>): Promise<TradingAccount> {
    const supabase = requireClient();
    if (patch.isDefault) {
      await supabase.from('trading_accounts').update({ is_default: false }).eq('user_id', userId);
    }
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.broker !== undefined) payload.broker = patch.broker;
    if (patch.accountNumber !== undefined) payload.account_number = patch.accountNumber;
    if (patch.currency !== undefined) payload.currency = patch.currency;
    if (patch.initialBalance !== undefined) payload.initial_balance = patch.initialBalance;
    if (patch.isDefault !== undefined) payload.is_default = patch.isDefault;
    if (patch.notes !== undefined) payload.notes = patch.notes;

    const { data, error } = await supabase
      .from('trading_accounts')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data);
  }

  async deleteAccount(userId: string, id: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase
      .from('trading_accounts')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async listInstruments(userId: string): Promise<Instrument[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('instruments')
      .select('*')
      .eq('user_id', userId)
      .order('symbol', { ascending: true });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      const defaults = buildDefaultInstruments(userId);
      const created: Instrument[] = [];
      for (const item of defaults) {
        created.push(
          await this.createInstrument(userId, {
            symbol: item.symbol,
            name: item.name,
            category: item.category,
            contractSize: item.contractSize,
            tickSize: item.tickSize,
            tickValue: item.tickValue,
            quoteCurrency: item.quoteCurrency,
            pipDigits: item.pipDigits,
            isCustom: item.isCustom,
          })
        );
      }
      return created;
    }
    return data.map(mapInstrument);
  }

  async createInstrument(
    userId: string,
    input: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Instrument> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('instruments')
      .insert({
        user_id: userId,
        symbol: input.symbol.trim().toUpperCase(),
        name: input.name,
        category: input.category,
        contract_size: input.contractSize,
        tick_size: input.tickSize,
        tick_value: input.tickValue,
        quote_currency: input.quoteCurrency,
        pip_digits: input.pipDigits,
        is_custom: input.isCustom,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapInstrument(data);
  }

  async updateInstrument(userId: string, id: string, patch: Partial<Instrument>): Promise<Instrument> {
    const supabase = requireClient();
    const payload: Record<string, unknown> = {};
    if (patch.symbol !== undefined) payload.symbol = patch.symbol.trim().toUpperCase();
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.category !== undefined) payload.category = patch.category;
    if (patch.contractSize !== undefined) payload.contract_size = patch.contractSize;
    if (patch.tickSize !== undefined) payload.tick_size = patch.tickSize;
    if (patch.tickValue !== undefined) payload.tick_value = patch.tickValue;
    if (patch.quoteCurrency !== undefined) payload.quote_currency = patch.quoteCurrency;
    if (patch.pipDigits !== undefined) payload.pip_digits = patch.pipDigits;

    const { data, error } = await supabase
      .from('instruments')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapInstrument(data);
  }

  async deleteInstrument(userId: string, id: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase
      .from('instruments')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async listStrategies(userId: string): Promise<TradingStrategy[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('trading_strategies')
      .select('*')
      .eq('user_id', userId)
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      const defaults = buildDefaultStrategies(userId);
      const created: TradingStrategy[] = [];
      for (const item of defaults) {
        created.push(
          await this.createStrategy(userId, {
            name: item.name,
            description: item.description,
            category: item.category,
            rules: item.rules,
            isDefault: item.isDefault,
          })
        );
      }
      return created;
    }
    return data.map(mapStrategy);
  }

  async createStrategy(
    userId: string,
    input: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<TradingStrategy> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('trading_strategies')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        description: input.description,
        category: input.category,
        rules: input.rules,
        is_default: input.isDefault,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapStrategy(data);
  }

  async updateStrategy(
    userId: string,
    id: string,
    patch: Partial<TradingStrategy>
  ): Promise<TradingStrategy> {
    const supabase = requireClient();
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload.name = patch.name.trim();
    if (patch.description !== undefined) payload.description = patch.description;
    if (patch.category !== undefined) payload.category = patch.category;
    if (patch.rules !== undefined) payload.rules = patch.rules;
    if (patch.isDefault !== undefined) payload.is_default = patch.isDefault;

    const { data, error } = await supabase
      .from('trading_strategies')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapStrategy(data);
  }

  async deleteStrategy(userId: string, id: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase
      .from('trading_strategies')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async listTrades(userId: string): Promise<Trade[]> {
    const supabase = requireClient();
    const { data: tradesData, error: tradesErr } = await supabase
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('entry_time', { ascending: false });
    if (tradesErr) throw new Error(tradesErr.message);

    const { data: shotsData, error: shotsErr } = await supabase
      .from('trade_screenshots')
      .select('*')
      .eq('user_id', userId);
    if (shotsErr) throw new Error(shotsErr.message);

    const byTrade = new Map<string, TradeScreenshot[]>();
    for (const s of shotsData ?? []) {
      const mapped = mapScreenshot(s);
      const list = byTrade.get(mapped.tradeId) ?? [];
      list.push(mapped);
      byTrade.set(mapped.tradeId, list);
    }

    return (tradesData ?? []).map((row) => mapTrade(row, byTrade.get(String(row.id)) ?? []));
  }

  async createTrade(
    userId: string,
    input: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Trade> {
    const supabase = requireClient();
    const { screenshots, ...rest } = input;
    const payload = toDbTradePayload(userId, rest);

    const { data, error } = await supabase.from('trades').insert(payload).select('*').single();
    if (error) throw new Error(error.message);

    const savedShots: TradeScreenshot[] = [];
    for (const s of screenshots ?? []) {
      savedShots.push(
        await this.addScreenshot(userId, String(data.id), {
          label: s.label,
          fileName: s.fileName,
          storagePath: s.storagePath,
          dataUrl: s.dataUrl,
          caption: s.caption,
        })
      );
    }

    return mapTrade(data, savedShots);
  }

  async createTradesBatch(
    userId: string,
    inputs: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]
  ): Promise<Trade[]> {
    const supabase = requireClient();
    if (inputs.length === 0) return [];
    const payloads = inputs.map(({ screenshots: _shots, ...rest }) => toDbTradePayload(userId, rest));

    const { data, error } = await supabase.from('trades').insert(payloads).select('*');
    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => mapTrade(row, []));
  }

  async updateTrade(userId: string, id: string, patch: Partial<Trade>): Promise<Trade> {
    const supabase = requireClient();
    const { screenshots, ...rest } = patch;
    const payload = toDbTradePayload(userId, rest);

    const { data, error } = await supabase
      .from('trades')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);

    let currentShots: TradeScreenshot[] = [];
    if (screenshots !== undefined) {
      await supabase.from('trade_screenshots').delete().eq('trade_id', id).eq('user_id', userId);
      for (const s of screenshots) {
        currentShots.push(
          await this.addScreenshot(userId, id, {
            label: s.label,
            fileName: s.fileName,
            storagePath: s.storagePath,
            dataUrl: s.dataUrl,
            caption: s.caption,
          })
        );
      }
    } else {
      const { data: shotsData } = await supabase
        .from('trade_screenshots')
        .select('*')
        .eq('trade_id', id)
        .eq('user_id', userId);
      currentShots = (shotsData ?? []).map(mapScreenshot);
    }

    return mapTrade(data, currentShots);
  }

  async deleteTrade(userId: string, id: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase.from('trades').delete().eq('id', id).eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async addScreenshot(
    userId: string,
    tradeDbId: string,
    screenshot: Omit<TradeScreenshot, 'id' | 'userId' | 'tradeId' | 'createdAt'>
  ): Promise<TradeScreenshot> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('trade_screenshots')
      .insert({
        user_id: userId,
        trade_id: tradeDbId,
        label: screenshot.label,
        file_name: screenshot.fileName,
        storage_path: screenshot.storagePath ?? null,
        data_url: screenshot.dataUrl ?? null,
        caption: screenshot.caption ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapScreenshot(data);
  }

  async deleteScreenshot(userId: string, screenshotId: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase
      .from('trade_screenshots')
      .delete()
      .eq('id', screenshotId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async listTransactions(userId: string): Promise<AccountTransaction[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('account_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('transaction_date', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      transactionId: String(row.transaction_id),
      accountId: String(row.account_id),
      transactionDate: String(row.transaction_date),
      transactionType: row.transaction_type as AccountTransaction['transactionType'],
      amount: Number(row.amount),
      currency: String(row.currency),
      notes: String(row.notes ?? ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  async createTransaction(
    userId: string,
    input: Omit<AccountTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<AccountTransaction> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('account_transactions')
      .insert({
        user_id: userId,
        transaction_id: input.transactionId,
        account_id: input.accountId,
        transaction_date: input.transactionDate,
        transaction_type: input.transactionType,
        amount: input.amount,
        currency: input.currency,
        notes: input.notes,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      transactionId: String(data.transaction_id),
      accountId: String(data.account_id),
      transactionDate: String(data.transaction_date),
      transactionType: data.transaction_type,
      amount: Number(data.amount),
      currency: String(data.currency),
      notes: String(data.notes ?? ''),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async updateTransaction(
    userId: string,
    id: string,
    patch: Partial<AccountTransaction>
  ): Promise<AccountTransaction> {
    const supabase = requireClient();
    const payload: Record<string, unknown> = {};
    if (patch.accountId !== undefined) payload.account_id = patch.accountId;
    if (patch.transactionDate !== undefined) payload.transaction_date = patch.transactionDate;
    if (patch.transactionType !== undefined) payload.transaction_type = patch.transactionType;
    if (patch.amount !== undefined) payload.amount = patch.amount;
    if (patch.currency !== undefined) payload.currency = patch.currency;
    if (patch.notes !== undefined) payload.notes = patch.notes;

    const { data, error } = await supabase
      .from('account_transactions')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      transactionId: String(data.transaction_id),
      accountId: String(data.account_id),
      transactionDate: String(data.transaction_date),
      transactionType: data.transaction_type,
      amount: Number(data.amount),
      currency: String(data.currency),
      notes: String(data.notes ?? ''),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async deleteTransaction(userId: string, id: string): Promise<void> {
    const supabase = requireClient();
    const { error } = await supabase
      .from('account_transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }

  async listImportHistory(userId: string): Promise<CsvImportHistory[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('csv_import_history')
      .select('*')
      .eq('user_id', userId)
      .order('imported_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      accountId: row.account_id ? String(row.account_id) : null,
      fileName: String(row.file_name),
      sourceTimezone: String(row.source_timezone),
      importedAt: String(row.imported_at),
      totalRows: Number(row.total_rows),
      importedCount: Number(row.imported_count),
      skippedCount: Number(row.skipped_count),
      errorCount: Number(row.error_count),
      columnMapping: (row.column_mapping as Record<string, string>) ?? {},
      errorReport: (row.error_report as CsvImportHistory['errorReport']) ?? [],
    }));
  }

  async createImportHistory(
    userId: string,
    input: Omit<CsvImportHistory, 'id' | 'userId' | 'importedAt'>
  ): Promise<CsvImportHistory> {
    const supabase = requireClient();
    const { data, error } = await supabase
      .from('csv_import_history')
      .insert({
        user_id: userId,
        account_id: input.accountId,
        file_name: input.fileName,
        source_timezone: input.sourceTimezone,
        total_rows: input.totalRows,
        imported_count: input.importedCount,
        skipped_count: input.skippedCount,
        error_count: input.errorCount,
        column_mapping: input.columnMapping,
        error_report: input.errorReport,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      accountId: data.account_id ? String(data.account_id) : null,
      fileName: String(data.file_name),
      sourceTimezone: String(data.source_timezone),
      importedAt: String(data.imported_at),
      totalRows: Number(data.total_rows),
      importedCount: Number(data.imported_count),
      skippedCount: Number(data.skipped_count),
      errorCount: Number(data.error_count),
      columnMapping: (data.column_mapping as Record<string, string>) ?? {},
      errorReport: (data.error_report as CsvImportHistory['errorReport']) ?? [],
    };
  }
}
