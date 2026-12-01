import { generateUuid } from '@/lib/idGenerator';
import type { Instrument, TradingAccount, TradingStrategy, UserProfile } from '@/types/trading';

export function buildDefaultProfile(userId: string, email: string, displayName: string): UserProfile {
  const now = new Date().toISOString();
  return {
    id: userId,
    email,
    displayName,
    defaultCurrency: 'USD',
    defaultTimezone: 'UTC',
    theme: 'dark',
    defaultSession: 'London',
    defaultTimeframe: '15M',
    importPreferences: {
      defaultCsvTimezone: 'UTC',
      skipDuplicates: true,
      pnlAlreadyNet: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDefaultAccount(userId: string, currency = 'USD'): TradingAccount {
  const now = new Date().toISOString();
  return {
    id: generateUuid(),
    userId,
    name: 'Primary Forex Account',
    broker: '',
    accountNumber: '',
    currency,
    initialBalance: 0,
    isDefault: true,
    notes: 'Default trading account',
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDefaultInstruments(userId: string): Instrument[] {
  const now = new Date().toISOString();
  const base: Omit<Instrument, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[] = [
    {
      symbol: 'XAU/USD',
      name: 'Gold Spot vs US Dollar',
      category: 'metal',
      contractSize: 100,
      tickSize: 0.01,
      tickValue: 1,
      quoteCurrency: 'USD',
      pipDigits: 2,
      isCustom: false,
    },
    {
      symbol: 'EUR/USD',
      name: 'Euro vs US Dollar',
      category: 'forex',
      contractSize: 100000,
      tickSize: 0.0001,
      tickValue: 10,
      quoteCurrency: 'USD',
      pipDigits: 4,
      isCustom: false,
    },
    {
      symbol: 'GBP/USD',
      name: 'British Pound vs US Dollar',
      category: 'forex',
      contractSize: 100000,
      tickSize: 0.0001,
      tickValue: 10,
      quoteCurrency: 'USD',
      pipDigits: 4,
      isCustom: false,
    },
    {
      symbol: 'USD/JPY',
      name: 'US Dollar vs Japanese Yen',
      category: 'forex',
      contractSize: 100000,
      tickSize: 0.01,
      tickValue: 1000,
      quoteCurrency: 'JPY',
      pipDigits: 2,
      isCustom: false,
    },
    {
      symbol: 'BTC/USD',
      name: 'Bitcoin vs US Dollar',
      category: 'crypto',
      contractSize: 1,
      tickSize: 1,
      tickValue: 1,
      quoteCurrency: 'USD',
      pipDigits: 2,
      isCustom: false,
    },
  ];

  return base.map((item) => ({
    ...item,
    id: generateUuid(),
    userId,
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildDefaultStrategies(userId: string): TradingStrategy[] {
  const now = new Date().toISOString();
  const base: Omit<TradingStrategy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[] = [
    {
      name: 'EMA 9 crossing above EMA 21',
      description: 'Bullish momentum crossover when 9 EMA crosses above 21 EMA with higher-timeframe alignment.',
      category: 'EMA 9/21 Crossover',
      rules: 'Confirm candle close with 9 EMA > 21 EMA, SL below recent swing low, minimum 1:2 RR.',
      isDefault: true,
    },
    {
      name: 'EMA 9 crossing below EMA 21',
      description: 'Bearish momentum crossover when 9 EMA crosses below 21 EMA with higher-timeframe alignment.',
      category: 'EMA 9/21 Crossover',
      rules: 'Confirm candle close with 9 EMA < 21 EMA, SL above recent swing high, minimum 1:2 RR.',
      isDefault: true,
    },
    {
      name: 'Breakout & Retest',
      description: 'Clean key level breakout followed by structure retest confirmation.',
      category: 'Price Action',
      rules: 'Wait for strong close outside range and rejection wick on retest.',
      isDefault: false,
    },
    {
      name: 'Liquidity Sweep Reversal',
      description: 'Sweep of session high/low liquidity followed by market structure shift.',
      category: 'Smart Money',
      rules: 'Confirm stop hunt + displacement candle before entry.',
      isDefault: false,
    },
  ];

  return base.map((item) => ({
    ...item,
    id: generateUuid(),
    userId,
    createdAt: now,
    updatedAt: now,
  }));
}
