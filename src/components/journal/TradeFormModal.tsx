import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { getCurrencyMeta } from '@/lib/currency';
import {
  calculateGrossPnlFromPrices,
  calculateNetPnl,
  calculateRMultiple,
  deriveTradeResult,
} from '@/lib/financial';
import { computeTradeDedupHash, generateTradeId, generateUuid } from '@/lib/idGenerator';
import { dateAndTimeInputsToUtcIso, getDateAndTimeInputsInTimezone } from '@/lib/timezone';
import type {
  ScreenshotLabel,
  TimeframeOption,
  Trade,
  TradeResult,
  TradeScreenshot,
  TradeStatus,
  TradeType,
  TradingSession,
} from '@/types/trading';

interface TradeFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTrade?: Trade | null;
  initialDate?: string | null; // YYYY-MM-DD when opened from Calendar
  duplicateFrom?: Trade | null;
}

const SESSIONS: TradingSession[] = ['Asian', 'London', 'New York', 'Custom'];
const TIMEFRAMES: TimeframeOption[] = ['1M', '5M', '15M', '30M', '1H', '4H', '1D', 'Custom'];

export function TradeFormModal({
  open,
  onClose,
  editingTrade,
  initialDate,
  duplicateFrom,
}: TradeFormModalProps) {
  const {
    accounts,
    activeAccountId,
    instruments,
    strategies,
    trades,
    profile,
    displayTimezone,
    createTrade,
    updateTrade,
    createStrategy,
    createInstrument,
  } = useTrading();

  const defaultAccount = useMemo(() => {
    if (activeAccountId !== 'all') {
      return accounts.find((a) => a.id === activeAccountId) ?? accounts[0];
    }
    return accounts.find((a) => a.isDefault) ?? accounts[0];
  }, [accounts, activeAccountId]);

  const [accountId, setAccountId] = useState('');
  const [tradeId, setTradeId] = useState('');
  const [symbol, setSymbol] = useState('XAU/USD');
  const [tradeDate, setTradeDate] = useState('');
  const [tradingSession, setTradingSession] = useState<TradingSession>('London');
  const [customSession, setCustomSession] = useState('');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('15M');
  const [customTimeframe, setCustomTimeframe] = useState('');
  const [tradeType, setTradeType] = useState<TradeType>('Buy');
  const [lots, setLots] = useState('0.10');
  const [entryDateInput, setEntryDateInput] = useState('');
  const [entryTimeInput, setEntryTimeInput] = useState('09:00');
  const [exitDateInput, setExitDateInput] = useState('');
  const [exitTimeInput, setExitTimeInput] = useState('');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [setupName, setSetupName] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [riskAmount, setRiskAmount] = useState('');
  const [status, setStatus] = useState<TradeStatus>('Closed');
  const [pnlMode, setPnlMode] = useState<'direct_net' | 'gross_minus_costs'>('direct_net');
  const [netPnlInput, setNetPnlInput] = useState('');
  const [grossPnlInput, setGrossPnlInput] = useState('');
  const [commissionInput, setCommissionInput] = useState('0');
  const [swapInput, setSwapInput] = useState('0');
  const [otherCostsInput, setOtherCostsInput] = useState('0');
  const [unrealizedPnlInput, setUnrealizedPnlInput] = useState('');
  const [result, setResult] = useState<TradeResult>('Breakeven');
  const [resultOverridden, setResultOverridden] = useState(false);
  const [screenshots, setScreenshots] = useState<TradeScreenshot[]>([]);
  const [mistakeLesson, setMistakeLesson] = useState('');
  const [followedRules, setFollowedRules] = useState<'yes' | 'no' | 'unset'>('unset');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');

  // Quick inline strategy / instrument creation
  const [newStrategyName, setNewStrategyName] = useState('');
  const [showNewStrategy, setShowNewStrategy] = useState(false);
  const [newSymbolName, setNewSymbolName] = useState('');
  const [showNewSymbol, setShowNewSymbol] = useState(false);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormErrors([]);

    const source = editingTrade ?? duplicateFrom;
    const existingIds = new Set(trades.map((t) => t.tradeId));

    if (source) {
      setAccountId(source.accountId);
      setTradeId(
        editingTrade
          ? source.tradeId
          : generateTradeId(existingIds, initialDate || source.tradeDate)
      );
      setSymbol(source.symbol);
      const targetDate = editingTrade ? source.tradeDate : initialDate || source.tradeDate;
      setTradeDate(targetDate);
      setTradingSession(source.tradingSession);
      setCustomSession(source.customSession ?? '');
      setTimeframe(source.timeframe);
      setCustomTimeframe(source.customTimeframe ?? '');
      setTradeType(source.tradeType);
      setLots(String(source.lots));

      const entryParts = getDateAndTimeInputsInTimezone(source.entryTime, displayTimezone);
      setEntryDateInput(entryParts.date || targetDate);
      setEntryTimeInput(entryParts.time.slice(0, 5) || '09:00');

      if (source.exitTime) {
        const exitParts = getDateAndTimeInputsInTimezone(source.exitTime, displayTimezone);
        setExitDateInput(exitParts.date);
        setExitTimeInput(exitParts.time.slice(0, 5));
      } else {
        setExitDateInput('');
        setExitTimeInput('');
      }

      setEntryPrice(String(source.entryPrice));
      setExitPrice(source.exitPrice !== null ? String(source.exitPrice) : '');
      setSetupName(source.setupName ?? '');
      setStopLoss(source.stopLoss !== null ? String(source.stopLoss) : '');
      setTakeProfit(source.takeProfit !== null ? String(source.takeProfit) : '');
      setRiskAmount(source.riskAmount !== null ? String(source.riskAmount) : '');
      setStatus(source.status);
      setPnlMode(source.pnlIsNetFromBroker ? 'direct_net' : 'gross_minus_costs');
      setNetPnlInput(source.netPnl !== null ? String(source.netPnl) : '');
      setGrossPnlInput(source.grossPnl !== null ? String(source.grossPnl) : '');
      setCommissionInput(String(source.commission ?? 0));
      setSwapInput(String(source.swap ?? 0));
      setOtherCostsInput(String(source.otherCosts ?? 0));
      setUnrealizedPnlInput(source.unrealizedPnl !== null ? String(source.unrealizedPnl) : '');
      setResult(source.result);
      setResultOverridden(source.resultOverridden);
      setScreenshots(editingTrade ? source.screenshots : []);
      setMistakeLesson(source.mistakeLesson);
      setFollowedRules(
        source.followedRules === true ? 'yes' : source.followedRules === false ? 'no' : 'unset'
      );
      setTags(source.tags ?? []);
    } else {
      const todayParts = getDateAndTimeInputsInTimezone(new Date(), displayTimezone);
      const baseDate = initialDate || todayParts.date;
      setAccountId(defaultAccount?.id ?? '');
      setTradeId(generateTradeId(existingIds, baseDate));
      setSymbol(instruments[0]?.symbol ?? 'XAU/USD');
      setTradeDate(baseDate);
      setTradingSession(profile?.defaultSession ?? 'London');
      setCustomSession('');
      setTimeframe(profile?.defaultTimeframe ?? '15M');
      setCustomTimeframe('');
      setTradeType('Buy');
      setLots('0.10');
      setEntryDateInput(baseDate);
      setEntryTimeInput(todayParts.time.slice(0, 5) || '09:00');
      setExitDateInput(baseDate);
      setExitTimeInput(todayParts.time.slice(0, 5) || '10:00');
      setEntryPrice('');
      setExitPrice('');
      setSetupName(strategies[0]?.name ?? '');
      setStopLoss('');
      setTakeProfit('');
      setRiskAmount('');
      setStatus('Closed');
      setPnlMode('direct_net');
      setNetPnlInput('');
      setGrossPnlInput('');
      setCommissionInput('0');
      setSwapInput('0');
      setOtherCostsInput('0');
      setUnrealizedPnlInput('');
      setResult('Breakeven');
      setResultOverridden(false);
      setScreenshots([]);
      setMistakeLesson('');
      setFollowedRules('unset');
      setTags([]);
    }
  }, [
    open,
    editingTrade,
    duplicateFrom,
    initialDate,
    defaultAccount,
    displayTimezone,
    instruments,
    profile,
    strategies,
    trades,
  ]);

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? defaultAccount;
  const currencyCode = selectedAccount?.currency ?? 'USD';
  const currencyMeta = getCurrencyMeta(currencyCode);

  const selectedInstrument = instruments.find(
    (i) => i.symbol.toUpperCase() === symbol.toUpperCase()
  );

  // Compute live Net P&L
  const computedNetPnl = useMemo(() => {
    if (status === 'Open') return null;
    if (pnlMode === 'direct_net') {
      if (netPnlInput.trim() === '') return null;
      const n = Number(netPnlInput);
      return Number.isFinite(n) ? n : null;
    }
    const gross = grossPnlInput.trim() === '' ? null : Number(grossPnlInput);
    if (gross === null || !Number.isFinite(gross)) return null;
    return calculateNetPnl({
      grossPnl: gross,
      commission: Number(commissionInput) || 0,
      swap: Number(swapInput) || 0,
      otherCosts: Number(otherCostsInput) || 0,
      pnlIsNetFromBroker: false,
    });
  }, [status, pnlMode, netPnlInput, grossPnlInput, commissionInput, swapInput, otherCostsInput]);

  // Auto-update Result unless manually overridden
  useEffect(() => {
    if (resultOverridden) return;
    setResult(deriveTradeResult(computedNetPnl, status));
  }, [computedNetPnl, status, resultOverridden]);

  const liveRMultiple = useMemo(() => {
    const risk = Number(riskAmount);
    if (!Number.isFinite(risk) || risk <= 0) return null;
    return calculateRMultiple(computedNetPnl, risk);
  }, [computedNetPnl, riskAmount]);

  const handleEstimateFromPrices = () => {
    const ep = Number(entryPrice);
    const xp = Number(exitPrice);
    const l = Number(lots);
    if (!selectedInstrument || !Number.isFinite(ep) || !Number.isFinite(xp) || !Number.isFinite(l)) {
      return;
    }
    const est = calculateGrossPnlFromPrices({
      tradeType,
      lots: l,
      entryPrice: ep,
      exitPrice: xp,
      instrument: selectedInstrument,
    });
    if (est !== null) {
      if (pnlMode === 'direct_net') {
        setNetPnlInput(String(est));
      } else {
        setGrossPnlInput(String(est));
      }
    }
  };

  const handleScreenshotUpload = async (
    files: FileList | null,
    label: ScreenshotLabel
  ) => {
    if (!files || files.length === 0) return;
    const added: TradeScreenshot[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      added.push({
        id: generateUuid(),
        userId: '',
        tradeId: editingTrade?.id ?? '',
        label,
        fileName: file.name,
        dataUrl,
        caption: '',
        createdAt: new Date().toISOString(),
      });
    }
    setScreenshots((prev) => [...prev, ...added]);
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagDraft('');
  };

  const handleQuickCreateStrategy = async () => {
    if (!newStrategyName.trim()) return;
    try {
      const created = await createStrategy({
        name: newStrategyName.trim(),
        description: '',
        category: 'Custom',
        rules: '',
        isDefault: false,
      });
      setSetupName(created.name);
      setNewStrategyName('');
      setShowNewStrategy(false);
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to create strategy.']);
    }
  };

  const handleQuickCreateSymbol = async () => {
    const clean = newSymbolName.trim().toUpperCase();
    if (!clean) return;
    try {
      const created = await createInstrument({
        symbol: clean,
        name: clean,
        category: 'other',
        contractSize: 100000,
        tickSize: 0.0001,
        tickValue: 10,
        quoteCurrency: 'USD',
        pipDigits: 4,
        isCustom: true,
      });
      setSymbol(created.symbol);
      setNewSymbolName('');
      setShowNewSymbol(false);
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to add instrument.']);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: string[] = [];

    if (!accountId) errors.push('Please select a trading account.');
    if (!symbol.trim()) errors.push('Instrument / Symbol is required.');
    if (!tradeDate) errors.push('Trade Date is required.');
    const lotsNum = Number(lots);
    if (!Number.isFinite(lotsNum) || lotsNum <= 0) errors.push('Lots must be greater than 0.');
    const entryPriceNum = Number(entryPrice);
    if (!entryPrice.trim() || !Number.isFinite(entryPriceNum) || entryPriceNum <= 0) {
      errors.push('Valid Entry Price is required.');
    }

    const entryTimeIso = dateAndTimeInputsToUtcIso(entryDateInput || tradeDate, entryTimeInput, displayTimezone);
    if (!entryTimeIso) errors.push('Valid Entry Date & Time is required.');

    let exitTimeIso: string | null = null;
    if (status === 'Closed' && exitDateInput) {
      exitTimeIso = dateAndTimeInputsToUtcIso(exitDateInput, exitTimeInput || '00:00', displayTimezone);
      if (!exitTimeIso) errors.push('Invalid Exit Date & Time.');
      if (entryTimeIso && exitTimeIso && new Date(exitTimeIso) < new Date(entryTimeIso)) {
        errors.push('Exit Time cannot be earlier than Entry Time.');
      }
    }

    const exitPriceNum = exitPrice.trim() ? Number(exitPrice) : null;
    if (exitPrice.trim() && (exitPriceNum === null || !Number.isFinite(exitPriceNum))) {
      errors.push('Exit Price must be a valid number.');
    }

    const slNum = stopLoss.trim() ? Number(stopLoss) : null;
    const tpNum = takeProfit.trim() ? Number(takeProfit) : null;
    const riskNum = riskAmount.trim() ? Number(riskAmount) : null;

    if (riskNum !== null && (!Number.isFinite(riskNum) || riskNum < 0)) {
      errors.push('Risk Amount cannot be negative.');
    }

    if (errors.length > 0 || !entryTimeIso) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);
    setFormErrors([]);

    try {
      const matchedStrategy = strategies.find((s) => s.name === setupName);
      const comm = Number(commissionInput) || 0;
      const swap = Number(swapInput) || 0;
      const other = Number(otherCostsInput) || 0;
      const gross =
        pnlMode === 'gross_minus_costs' && grossPnlInput.trim() !== ''
          ? Number(grossPnlInput)
          : computedNetPnl;

      const unrealized =
        status === 'Open' && unrealizedPnlInput.trim() !== ''
          ? Number(unrealizedPnlInput)
          : null;

      const dedupHash = computeTradeDedupHash({
        accountId,
        brokerTradeId: editingTrade?.brokerTradeId ?? null,
        symbol,
        tradeType,
        lots: lotsNum,
        entryTime: entryTimeIso,
        exitTime: exitTimeIso,
        entryPrice: entryPriceNum,
        exitPrice: exitPriceNum,
        netPnl: computedNetPnl,
      });

      const payload: Omit<Trade, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
        accountId,
        tradeId,
        brokerTradeId: editingTrade?.brokerTradeId ?? null,
        importId: editingTrade?.importId ?? null,
        instrumentId: selectedInstrument?.id ?? null,
        symbol: symbol.trim().toUpperCase(),
        tradeDate,
        tradingSession,
        customSession: tradingSession === 'Custom' ? customSession.trim() || null : null,
        timeframe,
        customTimeframe: timeframe === 'Custom' ? customTimeframe.trim() || null : null,
        tradeType,
        lots: lotsNum,
        entryTime: entryTimeIso,
        exitTime: exitTimeIso,
        entryPrice: entryPriceNum,
        exitPrice: exitPriceNum,
        strategyId: matchedStrategy?.id ?? null,
        setupName: setupName || null,
        stopLoss: slNum,
        takeProfit: tpNum,
        riskAmount: riskNum,
        result,
        resultOverridden,
        grossPnl: gross,
        commission: comm,
        swap,
        otherCosts: other,
        netPnl: computedNetPnl,
        pnlIsNetFromBroker: pnlMode === 'direct_net',
        unrealizedPnl: unrealized,
        status,
        screenshots,
        mistakeLesson,
        followedRules:
          followedRules === 'yes' ? true : followedRules === 'no' ? false : null,
        tags,
        dedupHash,
      };

      if (editingTrade) {
        await updateTrade(editingTrade.id, payload);
      } else {
        await createTrade(payload);
      }
      onClose();
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to save trade.']);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTrade ? `Edit Trade (${editingTrade.tradeId})` : 'Add New Trade'}
      subtitle={`Times entered in ${displayTimezone === 'UTC' ? 'UTC' : 'India Time (IST)'} • Currency: ${currencyCode}`}
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {formErrors.length > 0 && (
          <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400 space-y-1">
            {formErrors.map((err, i) => (
              <div key={i}>• {err}</div>
            ))}
          </div>
        )}

        {/* Row 1: Trade ID, Account, Symbol, Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <Label htmlFor="trade-id">1. Trade ID (Auto)</Label>
            <Input id="trade-id" value={tradeId} readOnly className="font-mono-num opacity-80" />
          </div>

          <div>
            <Label htmlFor="trade-account" required>
              Trading Account
            </Label>
            <Select
              id="trade-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <Label htmlFor="trade-symbol" required className="mb-0">
                2. Instrument / Symbol
              </Label>
              <button
                type="button"
                onClick={() => setShowNewSymbol((v) => !v)}
                className="text-[11px] text-blue-500 hover:underline cursor-pointer"
              >
                + Custom
              </button>
            </div>
            {showNewSymbol ? (
              <div className="flex gap-1">
                <Input
                  placeholder="e.g. NAS100"
                  value={newSymbolName}
                  onChange={(e) => setNewSymbolName(e.target.value)}
                />
                <Button type="button" size="sm" onClick={() => void handleQuickCreateSymbol()}>
                  Add
                </Button>
              </div>
            ) : (
              <Select
                id="trade-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              >
                {instruments.map((inst) => (
                  <option key={inst.id} value={inst.symbol}>
                    {inst.symbol}
                  </option>
                ))}
                {!instruments.some((i) => i.symbol === symbol) && symbol && (
                  <option value={symbol}>{symbol}</option>
                )}
              </Select>
            )}
          </div>

          <div>
            <Label htmlFor="trade-date" required>
              3. Trade Date
            </Label>
            <Input
              id="trade-date"
              type="date"
              value={tradeDate}
              onChange={(e) => setTradeDate(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Row 2: Session, Timeframe, Type, Lots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <Label htmlFor="trade-session" required>
              4. Trading Session
            </Label>
            <Select
              id="trade-session"
              value={tradingSession}
              onChange={(e) => setTradingSession(e.target.value as TradingSession)}
            >
              {SESSIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            {tradingSession === 'Custom' && (
              <Input
                className="mt-1.5"
                placeholder="Custom session name"
                value={customSession}
                onChange={(e) => setCustomSession(e.target.value)}
              />
            )}
          </div>

          <div>
            <Label htmlFor="trade-timeframe" required>
              5. Time Frame
            </Label>
            <Select
              id="trade-timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as TimeframeOption)}
            >
              {TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </Select>
            {timeframe === 'Custom' && (
              <Input
                className="mt-1.5"
                placeholder="e.g. 2H, 10M"
                value={customTimeframe}
                onChange={(e) => setCustomTimeframe(e.target.value)}
              />
            )}
          </div>

          <div>
            <Label htmlFor="trade-type" required>
              6. Type
            </Label>
            <Select
              id="trade-type"
              value={tradeType}
              onChange={(e) => setTradeType(e.target.value as TradeType)}
            >
              <option value="Buy">Buy (Long)</option>
              <option value="Sell">Sell (Short)</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="trade-lots" required>
              7. Lots
            </Label>
            <Input
              id="trade-lots"
              type="number"
              step="0.01"
              min="0.01"
              value={lots}
              onChange={(e) => setLots(e.target.value)}
              className="font-mono-num"
              required
            />
          </div>
        </div>

        {/* Row 3: Entry/Exit Times & Prices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <Label required>8. Entry Date & Time ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})</Label>
            <div className="grid grid-cols-2 gap-1.5">
              <Input
                type="date"
                aria-label="Entry date"
                value={entryDateInput}
                onChange={(e) => setEntryDateInput(e.target.value)}
                required
              />
              <Input
                type="time"
                aria-label="Entry time"
                value={entryTimeInput}
                onChange={(e) => setEntryTimeInput(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <Label>9. Exit Date & Time ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})</Label>
            <div className="grid grid-cols-2 gap-1.5">
              <Input
                type="date"
                aria-label="Exit date"
                value={exitDateInput}
                onChange={(e) => setExitDateInput(e.target.value)}
                disabled={status === 'Open'}
              />
              <Input
                type="time"
                aria-label="Exit time"
                value={exitTimeInput}
                onChange={(e) => setExitTimeInput(e.target.value)}
                disabled={status === 'Open'}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="entry-price" required>
              10. Entry Price
            </Label>
            <Input
              id="entry-price"
              type="number"
              step="any"
              placeholder="e.g. 2650.50"
              value={entryPrice}
              onChange={(e) => setEntryPrice(e.target.value)}
              className="font-mono-num"
              required
            />
          </div>

          <div>
            <Label htmlFor="exit-price">11. Exit Price</Label>
            <Input
              id="exit-price"
              type="number"
              step="any"
              placeholder="e.g. 2664.20"
              value={exitPrice}
              onChange={(e) => setExitPrice(e.target.value)}
              className="font-mono-num"
              disabled={status === 'Open'}
            />
          </div>
        </div>

        {/* Row 4: Setup, SL, TP, Risk Amount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label htmlFor="trade-setup" className="mb-0">
                12. Setup / Strategy
              </Label>
              <button
                type="button"
                onClick={() => setShowNewStrategy((v) => !v)}
                className="text-[11px] text-blue-500 hover:underline cursor-pointer"
              >
                + New Setup
              </button>
            </div>
            {showNewStrategy ? (
              <div className="flex gap-1">
                <Input
                  placeholder="Strategy name"
                  value={newStrategyName}
                  onChange={(e) => setNewStrategyName(e.target.value)}
                />
                <Button type="button" size="sm" onClick={() => void handleQuickCreateStrategy()}>
                  Add
                </Button>
              </div>
            ) : (
              <Select
                id="trade-setup"
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
              >
                <option value="">— Optional —</option>
                {strategies.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div>
            <Label htmlFor="stop-loss">13. Stop Loss</Label>
            <Input
              id="stop-loss"
              type="number"
              step="any"
              placeholder="Optional"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              className="font-mono-num"
            />
          </div>

          <div>
            <Label htmlFor="take-profit">14. Take Profit</Label>
            <Input
              id="take-profit"
              type="number"
              step="any"
              placeholder="Optional"
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              className="font-mono-num"
            />
          </div>

          <div>
            <Label htmlFor="risk-amount">15. Risk Amount ({currencyCode})</Label>
            <Input
              id="risk-amount"
              type="number"
              step="0.01"
              min="0"
              placeholder={`Optional (${currencyMeta.symbol})`}
              value={riskAmount}
              onChange={(e) => setRiskAmount(e.target.value)}
              className="font-mono-num"
            />
          </div>
        </div>

        {/* Row 5: Status, P&L, Costs, Result */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Financial Result ({currencyCode})
              </span>
              <Select
                aria-label="Trade status"
                value={status}
                onChange={(e) => {
                  const next = e.target.value as TradeStatus;
                  setStatus(next);
                  setResultOverridden(false);
                }}
                className="w-28 py-1 text-xs"
              >
                <option value="Closed">Closed</option>
                <option value="Open">Open</option>
              </Select>
            </div>

            {status === 'Closed' && (
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="P&L entry mode"
                  value={pnlMode}
                  onChange={(e) => setPnlMode(e.target.value as 'direct_net' | 'gross_minus_costs')}
                  className="w-48 py-1 text-xs"
                >
                  <option value="direct_net">Actual Net P&L (Broker)</option>
                  <option value="gross_minus_costs">Gross P&L minus Costs</option>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleEstimateFromPrices}
                  title="Estimate P&L from Entry/Exit prices & instrument tick specs"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Calc from Prices
                </Button>
              </div>
            )}
          </div>

          {status === 'Closed' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {pnlMode === 'direct_net' ? (
                <div className="lg:col-span-2">
                  <Label htmlFor="net-pnl">17. Profit or Loss (Net {currencyCode})</Label>
                  <Input
                    id="net-pnl"
                    type="number"
                    step="0.01"
                    placeholder="e.g. 125.50 or -45.00"
                    value={netPnlInput}
                    onChange={(e) => setNetPnlInput(e.target.value)}
                    className="font-mono-num"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <Label htmlFor="gross-pnl">Gross P&L ({currencyCode})</Label>
                    <Input
                      id="gross-pnl"
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={grossPnlInput}
                      onChange={(e) => setGrossPnlInput(e.target.value)}
                      className="font-mono-num"
                    />
                  </div>
                  <div>
                    <Label htmlFor="commission">Commission</Label>
                    <Input
                      id="commission"
                      type="number"
                      step="0.01"
                      value={commissionInput}
                      onChange={(e) => setCommissionInput(e.target.value)}
                      className="font-mono-num"
                    />
                  </div>
                  <div>
                    <Label htmlFor="swap">Swap</Label>
                    <Input
                      id="swap"
                      type="number"
                      step="0.01"
                      value={swapInput}
                      onChange={(e) => setSwapInput(e.target.value)}
                      className="font-mono-num"
                    />
                  </div>
                  <div>
                    <Label htmlFor="other-costs">Other Costs</Label>
                    <Input
                      id="other-costs"
                      type="number"
                      step="0.01"
                      value={otherCostsInput}
                      onChange={(e) => setOtherCostsInput(e.target.value)}
                      className="font-mono-num"
                    />
                  </div>
                </>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label htmlFor="trade-result" className="mb-0">
                    16. Result
                  </Label>
                  {resultOverridden && (
                    <button
                      type="button"
                      onClick={() => setResultOverridden(false)}
                      className="text-[10px] text-blue-500 hover:underline cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <Select
                  id="trade-result"
                  value={result}
                  onChange={(e) => {
                    setResult(e.target.value as TradeResult);
                    setResultOverridden(true);
                  }}
                >
                  <option value="Win">Win</option>
                  <option value="Loss">Loss</option>
                  <option value="Breakeven">Breakeven</option>
                </Select>
              </div>

              <div className="flex flex-col justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                <span className="text-[10px] uppercase text-[var(--text-muted)]">
                  Net P&L / R-Multiple
                </span>
                <div className="flex items-center justify-between text-xs font-mono-num font-semibold mt-0.5">
                  <span
                    className={
                      computedNetPnl === null
                        ? 'text-[var(--text-muted)]'
                        : computedNetPnl > 0
                          ? 'text-emerald-500'
                          : computedNetPnl < 0
                            ? 'text-red-500'
                            : 'text-[var(--text-primary)]'
                    }
                  >
                    {computedNetPnl !== null
                      ? `${computedNetPnl >= 0 ? '+' : '-'}${currencyMeta.symbol}${Math.abs(computedNetPnl).toFixed(currencyMeta.decimals)}`
                      : '—'}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {liveRMultiple !== null ? `${liveRMultiple >= 0 ? '+' : ''}${liveRMultiple}R` : '—'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="unrealized-pnl">
                  Unrealized P&L ({currencyCode}) — affects Equity only, not Balance
                </Label>
                <Input
                  id="unrealized-pnl"
                  type="number"
                  step="0.01"
                  placeholder="Optional floating P&L"
                  value={unrealizedPnlInput}
                  onChange={(e) => setUnrealizedPnlInput(e.target.value)}
                  className="font-mono-num"
                />
              </div>
            </div>
          )}
        </div>

        {/* Row 6: Mistake/Lesson, Followed Rules, Tags */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <Label htmlFor="mistake-lesson">19. Mistake / Lesson Learned</Label>
            <Textarea
              id="mistake-lesson"
              rows={3}
              placeholder="Document execution quality, emotional state, rule adherence, or key takeaway..."
              value={mistakeLesson}
              onChange={(e) => setMistakeLesson(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            <div>
              <Label htmlFor="followed-rules">20. Followed Rules?</Label>
              <Select
                id="followed-rules"
                value={followedRules}
                onChange={(e) => setFollowedRules(e.target.value as 'yes' | 'no' | 'unset')}
              >
                <option value="unset">— Optional —</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </Select>
            </div>

            <div>
              <Label htmlFor="trade-tags">Tags</Label>
              <div className="flex gap-1.5">
                <Input
                  id="trade-tags"
                  placeholder="Add tag & press +"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                />
                <Button type="button" size="sm" variant="secondary" onClick={handleAddTag}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="info" className="pr-1">
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                        className="hover:text-white cursor-pointer"
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 7: Field 18 - Before & After Screenshots */}
        <div className="rounded-lg border border-[var(--border-subtle)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                18. Chart Screenshots (Before & After)
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Attach multiple chart screenshots for trade review.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90">
                <ImagePlus className="h-3.5 w-3.5 text-blue-500" />
                <span>+ Before Chart</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleScreenshotUpload(e.target.files, 'Before')}
                />
              </label>
              <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90">
                <ImagePlus className="h-3.5 w-3.5 text-emerald-500" />
                <span>+ After Chart</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleScreenshotUpload(e.target.files, 'After')}
                />
              </label>
            </div>
          </div>

          {screenshots.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="relative group rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] overflow-hidden"
                >
                  {shot.dataUrl && (
                    <img
                      src={shot.dataUrl}
                      alt={shot.fileName}
                      className="h-24 w-full object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between px-2 py-1 text-[10px]">
                    <Badge variant={shot.label === 'Before' ? 'info' : 'profit'}>
                      {shot.label}
                    </Badge>
                    <button
                      type="button"
                      onClick={() =>
                        setScreenshots((prev) => prev.filter((s) => s.id !== shot.id))
                      }
                      className="text-red-400 hover:text-red-300 cursor-pointer"
                      aria-label="Delete screenshot"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving Trade...' : editingTrade ? 'Update Trade' : 'Save Trade'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
