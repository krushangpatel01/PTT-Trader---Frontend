export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateTradeId(existingIds: Set<string>, tradeDate?: string): string {
  const datePart = (tradeDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(0, 8);
  const prefix = `PTT-${datePart}-`;
  let seq = 1;
  while (existingIds.has(`${prefix}${String(seq).padStart(4, '0')}`)) {
    seq += 1;
  }
  const id = `${prefix}${String(seq).padStart(4, '0')}`;
  existingIds.add(id);
  return id;
}

export function generateTransactionId(existingIds: Set<string>, dateStr?: string): string {
  const datePart = (dateStr || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(0, 8);
  const prefix = `TXN-${datePart}-`;
  let seq = 1;
  while (existingIds.has(`${prefix}${String(seq).padStart(4, '0')}`)) {
    seq += 1;
  }
  const id = `${prefix}${String(seq).padStart(4, '0')}`;
  existingIds.add(id);
  return id;
}

export function computeTradeDedupHash(params: {
  accountId: string;
  brokerTradeId?: string | null;
  symbol: string;
  tradeType: string;
  lots: number;
  entryTime: string;
  exitTime?: string | null;
  entryPrice: number;
  exitPrice?: number | null;
  netPnl?: number | null;
}): string {
  const cleanSymbol = params.symbol.trim().toUpperCase().replace(/\s+/g, '');
  const entryTs = new Date(params.entryTime).toISOString().slice(0, 19);
  const exitTs = params.exitTime ? new Date(params.exitTime).toISOString().slice(0, 19) : 'OPEN';
  const brokerPart = params.brokerTradeId?.trim() ? `B:${params.brokerTradeId.trim()}` : '';

  return [
    params.accountId,
    brokerPart,
    cleanSymbol,
    params.tradeType,
    Number(params.lots).toFixed(4),
    entryTs,
    exitTs,
    Number(params.entryPrice).toFixed(6),
    params.exitPrice !== null && params.exitPrice !== undefined ? Number(params.exitPrice).toFixed(6) : 'NONE',
    params.netPnl !== null && params.netPnl !== undefined ? Number(params.netPnl).toFixed(2) : 'NONE',
  ].join('|');
}
