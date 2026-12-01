import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { TradeDetailModal } from '@/components/journal/TradeDetailModal';
import { TradeFormModal } from '@/components/journal/TradeFormModal';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatSignedPnl } from '@/lib/currency';
import { calculateRMultiple } from '@/lib/financial';
import { formatDateTimeInTimezone } from '@/lib/timezone';
import type { Trade } from '@/types/trading';

type SortField = 'date' | 'netPnl' | 'symbol' | 'lots' | 'result';

export function TradeJournalPage() {
  const {
    trades,
    accounts,
    activeAccountId,
    instruments,
    strategies,
    displayTimezone,
    deleteTrade,
  } = useTrading();

  const [searchQuery, setSearchQuery] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('all');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [strategyFilter, setStrategyFilter] = useState('all');
  const [timeframeFilter, setTimeframeFilter] = useState('all');
  const [resultFilter, setResultFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [duplicateTrade, setDuplicateTrade] = useState<Trade | null>(null);
  const [detailTrade, setDetailTrade] = useState<Trade | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Trade | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trades
      .filter((t) => {
        if (activeAccountId !== 'all' && t.accountId !== activeAccountId) return false;
        if (symbolFilter !== 'all' && t.symbol !== symbolFilter) return false;
        if (sessionFilter !== 'all' && t.tradingSession !== sessionFilter) return false;
        if (strategyFilter !== 'all' && (t.setupName || '') !== strategyFilter) return false;
        if (timeframeFilter !== 'all' && t.timeframe !== timeframeFilter) return false;
        if (resultFilter !== 'all' && t.result !== resultFilter) return false;
        if (dateFrom && t.tradeDate < dateFrom) return false;
        if (dateTo && t.tradeDate > dateTo) return false;

        if (q) {
          const hay = [
            t.tradeId,
            t.brokerTradeId ?? '',
            t.symbol,
            t.setupName ?? '',
            t.mistakeLesson,
            t.tags.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        switch (sortField) {
          case 'netPnl':
            cmp = (a.netPnl ?? 0) - (b.netPnl ?? 0);
            break;
          case 'symbol':
            cmp = a.symbol.localeCompare(b.symbol);
            break;
          case 'lots':
            cmp = a.lots - b.lots;
            break;
          case 'result':
            cmp = a.result.localeCompare(b.result);
            break;
          case 'date':
          default:
            cmp = new Date(a.entryTime).getTime() - new Date(b.entryTime).getTime();
            break;
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [
    trades,
    activeAccountId,
    symbolFilter,
    sessionFilter,
    strategyFilter,
    timeframeFilter,
    resultFilter,
    dateFrom,
    dateTo,
    searchQuery,
    sortField,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTrades = filteredTrades.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteTrade(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const uniqueSymbols = useMemo(() => {
    const s = new Set(instruments.map((i) => i.symbol));
    trades.forEach((t) => s.add(t.symbol));
    return Array.from(s).sort();
  }, [instruments, trades]);

  const uniqueStrategies = useMemo(() => {
    const s = new Set(strategies.map((st) => st.name));
    trades.forEach((t) => {
      if (t.setupName) s.add(t.setupName);
    });
    return Array.from(s).sort();
  }, [strategies, trades]);

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Trade Journal</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Showing {filteredTrades.length} trade{filteredTrades.length === 1 ? '' : 's'} • Times displayed in{' '}
            {displayTimezone === 'UTC' ? 'UTC' : 'India Standard Time (IST)'}
          </p>
        </div>

        <Button
          onClick={() => {
            setEditingTrade(null);
            setDuplicateTrade(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Trade
        </Button>
      </div>

      {/* Filters Card */}
      <Card className="p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
            <Input
              placeholder="Search Trade ID, Broker ID, symbol, tag..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>

          <Select
            aria-label="Filter by symbol"
            value={symbolFilter}
            onChange={(e) => {
              setSymbolFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Symbols</option>
            {uniqueSymbols.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by session"
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Sessions</option>
            <option value="Asian">Asian</option>
            <option value="London">London</option>
            <option value="New York">New York</option>
            <option value="Custom">Custom</option>
          </Select>

          <Select
            aria-label="Filter by strategy"
            value={strategyFilter}
            onChange={(e) => {
              setStrategyFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Strategies / Setups</option>
            {uniqueStrategies.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-center">
          <Select
            aria-label="Filter by timeframe"
            value={timeframeFilter}
            onChange={(e) => {
              setTimeframeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Timeframes</option>
            {['1M', '5M', '15M', '30M', '1H', '4H', '1D', 'Custom'].map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by result"
            value={resultFilter}
            onChange={(e) => {
              setResultFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Results</option>
            <option value="Win">Win</option>
            <option value="Loss">Loss</option>
            <option value="Breakeven">Breakeven</option>
            <option value="Open">Open</option>
          </Select>

          <Input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchQuery('');
              setSymbolFilter('all');
              setSessionFilter('all');
              setStrategyFilter('all');
              setTimeframeFilter('all');
              setResultFilter('all');
              setDateFrom('');
              setDateTo('');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {/* Journal Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Trade ID</th>
                <th className="px-3 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    Entry / Exit ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('symbol')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    Symbol
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 font-semibold">Session / TF</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('lots')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    Lots
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 font-semibold">Setup</th>
                <th className="px-3 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('result')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    Result
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('netPnl')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    Net P&L
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 font-semibold text-right">R</th>
                <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {pagedTrades.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[var(--text-muted)]">
                    No trades match your filters. Click <strong>Add Trade</strong> or import a CSV file to get started.
                  </td>
                </tr>
              ) : (
                pagedTrades.map((trade) => {
                  const account = accounts.find((a) => a.id === trade.accountId);
                  const currency = account?.currency ?? 'USD';
                  const r = calculateRMultiple(trade.netPnl, trade.riskAmount);

                  return (
                    <tr
                      key={trade.id}
                      onClick={() => setDetailTrade(trade)}
                      className="hover:bg-[var(--bg-surface-elevated)]/70 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5 font-mono-num font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {trade.tradeId}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num whitespace-nowrap text-[var(--text-secondary)]">
                        <div>{formatDateTimeInTimezone(trade.entryTime, displayTimezone)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {trade.exitTime
                            ? `→ ${formatDateTimeInTimezone(trade.exitTime, displayTimezone)}`
                            : 'Open position'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {trade.symbol}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                        {trade.tradingSession === 'Custom' ? trade.customSession : trade.tradingSession} •{' '}
                        {trade.timeframe === 'Custom' ? trade.customTimeframe : trade.timeframe}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <Badge variant={trade.tradeType === 'Buy' ? 'profit' : 'loss'}>
                          {trade.tradeType}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-right">{trade.lots.toFixed(2)}</td>
                      <td className="px-3 py-2.5 max-w-[180px] truncate text-[var(--text-secondary)]">
                        {trade.setupName || '—'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <Badge
                          variant={
                            trade.result === 'Win'
                              ? 'profit'
                              : trade.result === 'Loss'
                                ? 'loss'
                                : trade.result === 'Open'
                                  ? 'info'
                                  : 'neutral'
                          }
                        >
                          {trade.result}
                        </Badge>
                      </td>
                      <td
                        className={`px-3 py-2.5 font-mono-num font-semibold text-right whitespace-nowrap ${
                          (trade.netPnl ?? 0) > 0
                            ? 'text-emerald-500'
                            : (trade.netPnl ?? 0) < 0
                              ? 'text-red-500'
                              : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {trade.status === 'Open'
                          ? trade.unrealizedPnl !== null
                            ? formatSignedPnl(trade.unrealizedPnl, currency)
                            : 'Open'
                          : formatSignedPnl(trade.netPnl, currency)}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-right text-[var(--text-secondary)] whitespace-nowrap">
                        {r !== null ? `${r >= 0 ? '+' : ''}${r}R` : '—'}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTrade(trade)}
                            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="View trade details"
                            aria-label={`View ${trade.tradeId}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrade(trade);
                              setDuplicateTrade(null);
                              setFormOpen(true);
                            }}
                            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-blue-400 cursor-pointer"
                            title="Edit trade"
                            aria-label={`Edit ${trade.tradeId}`}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrade(null);
                              setDuplicateTrade(trade);
                              setFormOpen(true);
                            }}
                            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Duplicate trade"
                            aria-label={`Duplicate ${trade.tradeId}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(trade)}
                            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                            title="Delete trade"
                            aria-label={`Delete ${trade.tradeId}`}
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

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <Select
              aria-label="Rows per page"
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="w-20 py-1 text-xs"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <TradeFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTrade(null);
          setDuplicateTrade(null);
        }}
        editingTrade={editingTrade}
        duplicateFrom={duplicateTrade}
      />

      <TradeDetailModal
        trade={detailTrade}
        open={Boolean(detailTrade)}
        onClose={() => setDetailTrade(null)}
        onEdit={(t) => {
          setEditingTrade(t);
          setDuplicateTrade(null);
          setFormOpen(true);
        }}
        onDuplicate={(t) => {
          setEditingTrade(null);
          setDuplicateTrade(t);
          setFormOpen(true);
        }}
        onDelete={(t) => setConfirmDelete(t)}
      />

      {/* Delete Confirmation */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Confirm Trade Deletion"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--text-secondary)]">
            Are you sure you want to permanently delete trade{' '}
            <strong className="font-mono-num text-[var(--text-primary)]">
              {confirmDelete?.tradeId}
            </strong>{' '}
            ({confirmDelete?.symbol})? This action will update your balance, reports, and calendar.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={deleting} onClick={() => void handleConfirmDelete()}>
              {deleting ? 'Deleting...' : 'Delete Trade'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
