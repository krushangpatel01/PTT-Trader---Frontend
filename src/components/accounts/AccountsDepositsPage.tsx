import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Trash2, Wallet } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatCurrency, formatSignedPnl, SUPPORTED_CURRENCIES } from '@/lib/currency';
import { calculatePerformanceMetrics, roundMoney, toDecimal } from '@/lib/financial';
import { generateTransactionId } from '@/lib/idGenerator';
import {
  dateAndTimeInputsToUtcIso,
  formatDateTimeInTimezone,
  getDateAndTimeInputsInTimezone,
} from '@/lib/timezone';
import type { AccountTransaction, TradingAccount, TransactionType } from '@/types/trading';

export function AccountsDepositsPage() {
  const {
    accounts,
    trades,
    transactions,
    activeAccountId,
    displayCurrency,
    displayTimezone,
    createAccount,
    updateAccount,
    deleteAccount,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  } = useTrading();

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<AccountTransaction | null>(null);
  const [txAccountId, setTxAccountId] = useState('');
  const [txType, setTxType] = useState<TransactionType>('Deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState('');
  const [txTime, setTxTime] = useState('12:00');
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<TradingAccount | null>(null);
  const [accName, setAccName] = useState('');
  const [accBroker, setAccBroker] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [accCurrency, setAccCurrency] = useState('USD');
  const [accInitialBalance, setAccInitialBalance] = useState('0');
  const [accIsDefault, setAccIsDefault] = useState(false);
  const [accNotes, setAccNotes] = useState('');

  const [confirmDeleteTx, setConfirmDeleteTx] = useState<AccountTransaction | null>(null);

  const scopedTrades = useMemo(
    () => (activeAccountId === 'all' ? trades : trades.filter((t) => t.accountId === activeAccountId)),
    [trades, activeAccountId]
  );

  const scopedTransactions = useMemo(
    () =>
      activeAccountId === 'all'
        ? transactions
        : transactions.filter((tx) => tx.accountId === activeAccountId),
    [transactions, activeAccountId]
  );

  const metrics = useMemo(
    () =>
      calculatePerformanceMetrics({
        trades: scopedTrades,
        transactions: scopedTransactions,
        accounts,
        accountIdFilter: activeAccountId,
        timeZone: displayTimezone,
      }),
    [scopedTrades, scopedTransactions, accounts, activeAccountId, displayTimezone]
  );

  // Account Balance History timeline combining deposits, withdrawals, and closed trade P&L
  const balanceHistory = useMemo(() => {
    type Event = { ts: number; dateLabel: string; delta: number; label: string };
    const events: Event[] = [];

    for (const tx of scopedTransactions) {
      const delta = tx.transactionType === 'Deposit' ? tx.amount : -tx.amount;
      events.push({
        ts: new Date(tx.transactionDate).getTime(),
        dateLabel: formatDateTimeInTimezone(tx.transactionDate, displayTimezone),
        delta,
        label: `${tx.transactionType} (${tx.transactionId})`,
      });
    }

    for (const t of scopedTrades) {
      if (t.status !== 'Closed' || t.netPnl === null) continue;
      const tsIso = t.exitTime || t.entryTime;
      events.push({
        ts: new Date(tsIso).getTime(),
        dateLabel: formatDateTimeInTimezone(tsIso, displayTimezone),
        delta: t.netPnl,
        label: `Trade ${t.tradeId} (${t.symbol})`,
      });
    }

    events.sort((a, b) => a.ts - b.ts);
    let running = toDecimal(metrics.initialBalance);
    const points = [{ date: 'Initial', balance: roundMoney(running), event: 'Initial Balance' }];

    for (const ev of events) {
      running = running.plus(toDecimal(ev.delta));
      points.push({
        date: ev.dateLabel,
        balance: roundMoney(running),
        event: ev.label,
      });
    }

    return points;
  }, [scopedTransactions, scopedTrades, metrics.initialBalance, displayTimezone]);

  const openNewTxModal = () => {
    const defAcc =
      activeAccountId !== 'all'
        ? accounts.find((a) => a.id === activeAccountId)
        : accounts.find((a) => a.isDefault) ?? accounts[0];
    const nowParts = getDateAndTimeInputsInTimezone(new Date(), displayTimezone);
    setEditingTx(null);
    setTxAccountId(defAcc?.id ?? '');
    setTxType('Deposit');
    setTxAmount('');
    setTxDate(nowParts.date);
    setTxTime(nowParts.time.slice(0, 5));
    setTxNotes('');
    setTxError(null);
    setTxModalOpen(true);
  };

  const openEditTxModal = (tx: AccountTransaction) => {
    const parts = getDateAndTimeInputsInTimezone(tx.transactionDate, displayTimezone);
    setEditingTx(tx);
    setTxAccountId(tx.accountId);
    setTxType(tx.transactionType);
    setTxAmount(String(tx.amount));
    setTxDate(parts.date);
    setTxTime(parts.time.slice(0, 5));
    setTxNotes(tx.notes);
    setTxError(null);
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxError(null);
    const amountNum = Number(txAmount);
    if (!txAccountId) {
      setTxError('Select a trading account.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setTxError('Amount must be greater than 0.');
      return;
    }
    const iso = dateAndTimeInputsToUtcIso(txDate, txTime, displayTimezone);
    if (!iso) {
      setTxError('Valid date and time are required.');
      return;
    }

    const acc = accounts.find((a) => a.id === txAccountId);
    const currency = acc?.currency ?? 'USD';

    if (editingTx) {
      await updateTransaction(editingTx.id, {
        accountId: txAccountId,
        transactionDate: iso,
        transactionType: txType,
        amount: amountNum,
        currency,
        notes: txNotes,
      });
    } else {
      const existingIds = new Set(transactions.map((t) => t.transactionId));
      await createTransaction({
        transactionId: generateTransactionId(existingIds, txDate),
        accountId: txAccountId,
        transactionDate: iso,
        transactionType: txType,
        amount: amountNum,
        currency,
        notes: txNotes,
      });
    }
    setTxModalOpen(false);
  };

  const openNewAccModal = () => {
    setEditingAcc(null);
    setAccName('');
    setAccBroker('');
    setAccNumber('');
    setAccCurrency('USD');
    setAccInitialBalance('0');
    setAccIsDefault(accounts.length === 0);
    setAccNotes('');
    setAccModalOpen(true);
  };

  const openEditAccModal = (acc: TradingAccount) => {
    setEditingAcc(acc);
    setAccName(acc.name);
    setAccBroker(acc.broker);
    setAccNumber(acc.accountNumber);
    setAccCurrency(acc.currency);
    setAccInitialBalance(String(acc.initialBalance));
    setAccIsDefault(acc.isDefault);
    setAccNotes(acc.notes);
    setAccModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const initBal = Number(accInitialBalance) || 0;
    if (editingAcc) {
      await updateAccount(editingAcc.id, {
        name: accName.trim(),
        broker: accBroker.trim(),
        accountNumber: accNumber.trim(),
        currency: accCurrency,
        initialBalance: initBal,
        isDefault: accIsDefault,
        notes: accNotes,
      });
    } else {
      await createAccount({
        name: accName.trim(),
        broker: accBroker.trim(),
        accountNumber: accNumber.trim(),
        currency: accCurrency,
        initialBalance: initBal,
        isDefault: accIsDefault,
        notes: accNotes,
      });
    }
    setAccModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Trading Accounts, Deposits & Withdrawals
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Current Balance = Initial Balance + Deposits − Withdrawals + Realized Net P&L (Deposits/Withdrawals never count as trading P&L)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={openNewAccModal}>
            <Wallet className="h-3.5 w-3.5" />
            New Account
          </Button>
          <Button size="sm" onClick={openNewTxModal}>
            <Plus className="h-3.5 w-3.5" />
            Add Deposit / Withdrawal
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Total Deposits</div>
          <div className="text-base font-bold font-mono-num mt-1 text-emerald-500">
            {formatCurrency(metrics.totalDeposits, displayCurrency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Total Withdrawals</div>
          <div className="text-base font-bold font-mono-num mt-1 text-red-500">
            {formatCurrency(metrics.totalWithdrawals, displayCurrency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Net Deposits</div>
          <div className="text-base font-bold font-mono-num mt-1">
            {formatCurrency(metrics.netDeposits, displayCurrency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Realized Trading P&L</div>
          <div
            className={`text-base font-bold font-mono-num mt-1 ${
              metrics.realizedNetPnl >= 0 ? 'text-emerald-500' : 'text-red-500'
            }`}
          >
            {formatSignedPnl(metrics.realizedNetPnl, displayCurrency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Current Account Balance</div>
          <div className="text-base font-bold font-mono-num mt-1 text-blue-400">
            {formatCurrency(metrics.currentBalance, displayCurrency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-[var(--text-muted)]">Account Equity</div>
          <div className="text-base font-bold font-mono-num mt-1">
            {formatCurrency(metrics.accountEquity, displayCurrency)}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">
            Unrealized: {formatSignedPnl(metrics.unrealizedPnl, displayCurrency)}
          </div>
        </Card>
      </div>

      {/* Trading Accounts List */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
          <h3 className="text-sm font-semibold">Trading Accounts ({accounts.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Account Name</th>
                <th className="px-4 py-2.5 font-semibold">Broker / #</th>
                <th className="px-4 py-2.5 font-semibold">Currency</th>
                <th className="px-4 py-2.5 font-semibold text-right">Initial Balance</th>
                <th className="px-4 py-2.5 font-semibold text-right">Current Balance</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {accounts.map((acc) => {
                const accMetrics = calculatePerformanceMetrics({
                  trades: trades.filter((t) => t.accountId === acc.id),
                  transactions: transactions.filter((tx) => tx.accountId === acc.id),
                  accounts: [acc],
                  accountIdFilter: acc.id,
                  timeZone: displayTimezone,
                });
                return (
                  <tr key={acc.id}>
                    <td className="px-4 py-2.5 font-medium">
                      {acc.name}{' '}
                      {acc.isDefault && <Badge variant="info">Default</Badge>}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-muted)]">
                      {[acc.broker, acc.accountNumber].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num">{acc.currency}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {formatCurrency(acc.initialBalance, acc.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold">
                      {formatCurrency(accMetrics.currentBalance, acc.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditAccModal(acc)}
                          className="p-1 text-[var(--text-muted)] hover:text-blue-400 cursor-pointer"
                          title="Edit account"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        {accounts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void deleteAccount(acc.id)}
                            className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                            title="Delete account"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Account Balance History Chart */}
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Account Balance History ({displayCurrency})</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={balanceHistory} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
                formatter={(val: number) => [formatCurrency(val, displayCurrency), 'Balance']}
              />
              <Line
                type="monotone"
                dataKey="balance"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Deposits & Withdrawals Table */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
          <h3 className="text-sm font-semibold">Deposit & Withdrawal History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Transaction ID</th>
                <th className="px-4 py-2.5 font-semibold">Date ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})</th>
                <th className="px-4 py-2.5 font-semibold">Account</th>
                <th className="px-4 py-2.5 font-semibold">Type</th>
                <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-2.5 font-semibold">Notes</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {scopedTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    No deposits or withdrawals recorded yet.
                  </td>
                </tr>
              ) : (
                scopedTransactions.map((tx) => {
                  const acc = accounts.find((a) => a.id === tx.accountId);
                  return (
                    <tr key={tx.id}>
                      <td className="px-4 py-2.5 font-mono-num font-medium">{tx.transactionId}</td>
                      <td className="px-4 py-2.5 font-mono-num">
                        {formatDateTimeInTimezone(tx.transactionDate, displayTimezone)}
                      </td>
                      <td className="px-4 py-2.5">{acc?.name ?? 'Account'}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={tx.transactionType === 'Deposit' ? 'profit' : 'loss'}>
                          {tx.transactionType}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono-num font-semibold ${
                          tx.transactionType === 'Deposit' ? 'text-emerald-500' : 'text-red-500'
                        }`}
                      >
                        {tx.transactionType === 'Deposit' ? '+' : '-'}
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--text-muted)]">{tx.notes || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTxModal(tx)}
                            className="p-1 text-[var(--text-muted)] hover:text-blue-400 cursor-pointer"
                            title="Edit transaction"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTx(tx)}
                            className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                            title="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? `Edit Transaction (${editingTx.transactionId})` : 'Record Deposit / Withdrawal'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveTx} className="space-y-3.5">
          {txError && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
              {txError}
            </div>
          )}

          <div>
            <Label required>Trading Account</Label>
            <Select value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)}>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Transaction Type</Label>
              <Select
                value={txType}
                onChange={(e) => setTxType(e.target.value as TransactionType)}
              >
                <option value="Deposit">Deposit</option>
                <option value="Withdrawal">Withdrawal</option>
              </Select>
            </div>
            <div>
              <Label required>Amount</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className="font-mono-num"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Date ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})</Label>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required />
            </div>
            <div>
              <Label required>Time</Label>
              <Input type="time" value={txTime} onChange={(e) => setTxTime(e.target.value)} required />
            </div>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="Optional reference or transfer notes"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTxModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingTx ? 'Update' : 'Save Transaction'}</Button>
          </div>
        </form>
      </Modal>

      {/* Account Modal */}
      <Modal
        open={accModalOpen}
        onClose={() => setAccModalOpen(false)}
        title={editingAcc ? 'Edit Trading Account' : 'Create Trading Account'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveAccount} className="space-y-3.5">
          <div>
            <Label required>Account Name</Label>
            <Input
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="e.g. ICMarkets Live ECN"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Broker</Label>
              <Input value={accBroker} onChange={(e) => setAccBroker(e.target.value)} placeholder="Optional" />
            </div>
            <div>
              <Label>Account Number</Label>
              <Input value={accNumber} onChange={(e) => setAccNumber(e.target.value)} placeholder="Optional" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label required>Currency</Label>
              <Select value={accCurrency} onChange={(e) => setAccCurrency(e.target.value)}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol.trim()})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Initial Balance</Label>
              <Input
                type="number"
                step="0.01"
                value={accInitialBalance}
                onChange={(e) => setAccInitialBalance(e.target.value)}
                className="font-mono-num"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={accIsDefault}
              onChange={(e) => setAccIsDefault(e.target.checked)}
            />
            <span>Set as default account</span>
          </label>
          <div>
            <Label>Notes</Label>
            <Textarea rows={2} value={accNotes} onChange={(e) => setAccNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAccModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingAcc ? 'Save Changes' : 'Create Account'}</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Transaction Confirmation */}
      <Modal
        open={Boolean(confirmDeleteTx)}
        onClose={() => setConfirmDeleteTx(null)}
        title="Delete Transaction"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--text-secondary)]">
            Delete transaction <strong className="font-mono-num">{confirmDeleteTx?.transactionId}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmDeleteTx(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (confirmDeleteTx) {
                  await deleteTransaction(confirmDeleteTx.id);
                  setConfirmDeleteTx(null);
                }
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
