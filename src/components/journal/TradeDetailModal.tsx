import { Copy, Edit2, Trash2 } from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import { formatCurrency, formatSignedPnl } from '@/lib/currency';
import { calculateRMultiple } from '@/lib/financial';
import { formatDateTimeInTimezone } from '@/lib/timezone';
import type { Trade } from '@/types/trading';

export function TradeDetailModal({
  trade,
  open,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  trade: Trade | null;
  open: boolean;
  onClose: () => void;
  onEdit: (trade: Trade) => void;
  onDuplicate: (trade: Trade) => void;
  onDelete: (trade: Trade) => void;
}) {
  const { accounts } = useTrading();
  if (!trade) return null;

  const account = accounts.find((a) => a.id === trade.accountId);
  const currency = account?.currency ?? 'USD';
  const rMultiple = calculateRMultiple(trade.netPnl, trade.riskAmount);

  const resultBadgeVariant =
    trade.result === 'Win'
      ? 'profit'
      : trade.result === 'Loss'
        ? 'loss'
        : trade.result === 'Open'
          ? 'info'
          : 'neutral';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${trade.symbol} — ${trade.tradeType} (${trade.tradeId})`}
      subtitle={`Account: ${account?.name ?? 'Default'} (${currency}) ${trade.brokerTradeId ? `• Broker ID: ${trade.brokerTradeId}` : ''}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Top Banner Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
          <div className="flex items-center gap-3">
            <Badge variant={trade.tradeType === 'Buy' ? 'profit' : 'loss'}>
              {trade.tradeType}
            </Badge>
            <Badge variant={resultBadgeVariant}>{trade.result}</Badge>
            <span className="text-xs text-[var(--text-muted)] font-mono-num">
              {trade.lots} lots • {trade.timeframe === 'Custom' ? trade.customTimeframe : trade.timeframe} •{' '}
              {trade.tradingSession === 'Custom' ? trade.customSession : trade.tradingSession}
            </span>
          </div>
          <div className="text-right">
            <div
              className={`text-lg font-bold font-mono-num ${
                (trade.netPnl ?? 0) > 0
                  ? 'text-emerald-500'
                  : (trade.netPnl ?? 0) < 0
                    ? 'text-red-500'
                    : 'text-[var(--text-primary)]'
              }`}
            >
              {trade.status === 'Open'
                ? `Open (${trade.unrealizedPnl !== null ? formatSignedPnl(trade.unrealizedPnl, currency) : '—'})`
                : formatSignedPnl(trade.netPnl, currency)}
            </div>
            {rMultiple !== null && (
              <div className="text-xs text-[var(--text-muted)] font-mono-num">
                R-Multiple: {rMultiple >= 0 ? '+' : ''}{rMultiple}R
              </div>
            )}
          </div>
        </div>

        {/* All Details Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Entry (UTC)</div>
            <div className="font-mono-num font-medium mt-0.5">
              {formatDateTimeInTimezone(trade.entryTime, 'UTC', true)}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Entry (India IST)</div>
            <div className="font-mono-num font-medium mt-0.5">
              {formatDateTimeInTimezone(trade.entryTime, 'Asia/Kolkata', true)}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Entry Price</div>
            <div className="font-mono-num font-medium mt-0.5">{trade.entryPrice}</div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Exit (UTC)</div>
            <div className="font-mono-num font-medium mt-0.5">
              {formatDateTimeInTimezone(trade.exitTime, 'UTC', true)}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Exit (India IST)</div>
            <div className="font-mono-num font-medium mt-0.5">
              {formatDateTimeInTimezone(trade.exitTime, 'Asia/Kolkata', true)}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Exit Price</div>
            <div className="font-mono-num font-medium mt-0.5">{trade.exitPrice ?? '—'}</div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Stop Loss</div>
            <div className="font-mono-num font-medium mt-0.5">{trade.stopLoss ?? '—'}</div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Take Profit</div>
            <div className="font-mono-num font-medium mt-0.5">{trade.takeProfit ?? '—'}</div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Planned Risk</div>
            <div className="font-mono-num font-medium mt-0.5">
              {trade.riskAmount !== null ? formatCurrency(trade.riskAmount, currency) : '—'}
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Setup / Strategy</div>
            <div className="font-medium mt-0.5">{trade.setupName || '—'}</div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Followed Rules?</div>
            <div className="font-medium mt-0.5">
              {trade.followedRules === true
                ? 'Yes'
                : trade.followedRules === false
                  ? 'No'
                  : '—'}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-[var(--text-muted)]">Trading Costs</div>
            <div className="font-mono-num font-medium mt-0.5">
              {formatCurrency(trade.commission + trade.swap + trade.otherCosts, currency)}
            </div>
          </div>
        </div>

        {trade.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {trade.tags.map((tag) => (
              <Badge key={tag} variant="info">
                #{tag}
              </Badge>
            ))}
          </div>
        )}

        <div className="rounded-md border border-[var(--border-subtle)] p-3 text-xs">
          <div className="font-semibold text-[var(--text-secondary)] mb-1">Mistake / Lesson</div>
          <p className="text-[var(--text-primary)] whitespace-pre-wrap">
            {trade.mistakeLesson || 'No notes recorded for this trade.'}
          </p>
        </div>

        {trade.screenshots.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Chart Screenshots ({trade.screenshots.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {trade.screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="rounded-md border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-surface-elevated)]"
                >
                  {shot.dataUrl && (
                    <a href={shot.dataUrl} target="_blank" rel="noreferrer">
                      <img
                        src={shot.dataUrl}
                        alt={shot.fileName}
                        className="w-full max-h-64 object-contain bg-black/20"
                      />
                    </a>
                  )}
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs">
                    <Badge variant={shot.label === 'Before' ? 'info' : 'profit'}>
                      {shot.label}
                    </Badge>
                    <span className="truncate text-[var(--text-muted)]">{shot.fileName}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              onClose();
              onDelete(trade);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Trade
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onDuplicate(trade);
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onClose();
                onEdit(trade);
              }}
            >
              <Edit2 className="h-3.5 w-3.5" />
              Edit Trade
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
