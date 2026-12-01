import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Upload,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Input, Label, Select } from '@/components/ui/Primitives';
import { useTrading } from '@/context/TradingContext';
import {
  autoDetectColumnMapping,
  buildCsvImportPreview,
  buildErrorReportCsv,
  type ColumnMapping,
  JOURNAL_FIELD_SPECS,
  type JournalTargetField,
  parseCsvFileAsync,
  type PreviewTradeRow,
} from '@/lib/csvImporter';
import { formatSignedPnl } from '@/lib/currency';
import { formatDateTimeInTimezone, SUPPORTED_TIMEZONES } from '@/lib/timezone';
import { downloadTextFile } from '@/lib/utils';
import type { CsvErrorRow } from '@/types/trading';

export function CsvImportPage() {
  const {
    accounts,
    activeAccountId,
    instruments,
    strategies,
    trades,
    profile,
    displayTimezone,
    importHistory,
    createTradesBatch,
    createImportHistory,
    setActiveNav,
  } = useTrading();

  const defaultAccountId = useMemo(() => {
    if (activeAccountId !== 'all') return activeAccountId;
    return accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
  }, [accounts, activeAccountId]);

  const [targetAccountId, setTargetAccountId] = useState(defaultAccountId);
  const [sourceTimezone, setSourceTimezone] = useState(
    profile?.importPreferences.defaultCsvTimezone ?? 'UTC'
  );
  const [pnlAlreadyNet, setPnlAlreadyNet] = useState(
    profile?.importPreferences.pnlAlreadyNet ?? true
  );
  const [skipDuplicates, setSkipDuplicates] = useState(
    profile?.importPreferences.skipDuplicates ?? true
  );

  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [rowSkipOverrides, setRowSkipOverrides] = useState<Record<number, boolean>>({});
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedCount: number;
    errorCount: number;
    errorRows: CsvErrorRow[];
  } | null>(null);

  const effectiveAccountId = targetAccountId || defaultAccountId;
  const targetAccount = accounts.find((a) => a.id === effectiveAccountId);
  const currency = targetAccount?.currency ?? 'USD';

  const handleFile = async (file: File) => {
    setParseError(null);
    setImportSummary(null);
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setParseError('Please upload a valid .csv file.');
      return;
    }

    setParsing(true);
    try {
      const parsed = await parseCsvFileAsync(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setParseError('The uploaded CSV file contains no header columns or trade rows.');
        return;
      }
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoDetectColumnMapping(parsed.headers));
      setRowSkipOverrides({});
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
    } finally {
      setParsing(false);
    }
  };

  const previewRows: PreviewTradeRow[] = useMemo(() => {
    if (rawRows.length === 0 || !effectiveAccountId) return [];
    const base = buildCsvImportPreview({
      rows: rawRows,
      mapping,
      accountId: effectiveAccountId,
      sourceTimezone,
      pnlAlreadyNet,
      defaultSession: profile?.defaultSession ?? 'London',
      defaultTimeframe: profile?.defaultTimeframe ?? '15M',
      existingTrades: trades,
      instruments,
      strategies,
    });

    return base.map((r) => {
      const hasOverride = rowSkipOverrides[r.rowNumber] !== undefined;
      const shouldSkip =
        r.errors.length > 0
          ? true
          : hasOverride
            ? rowSkipOverrides[r.rowNumber]
            : r.isDuplicate && skipDuplicates;
      return {
        ...r,
        skipRow: shouldSkip,
      };
    });
  }, [
    rawRows,
    effectiveAccountId,
    mapping,
    sourceTimezone,
    pnlAlreadyNet,
    profile,
    trades,
    instruments,
    strategies,
    rowSkipOverrides,
    skipDuplicates,
  ]);

  const stats = useMemo(() => {
    const errorCount = previewRows.filter((r) => r.errors.length > 0).length;
    const duplicateCount = previewRows.filter((r) => r.errors.length === 0 && r.isDuplicate).length;
    const readyCount = previewRows.filter((r) => r.errors.length === 0 && !r.skipRow && r.draft).length;
    const skippedCount = previewRows.filter((r) => r.errors.length === 0 && r.skipRow).length;
    return { errorCount, duplicateCount, readyCount, skippedCount };
  }, [previewRows]);

  const handleEditRawCell = (rowIndex: number, targetField: JournalTargetField, newValue: string) => {
    let colName = mapping[targetField];
    if (!colName) {
      // Create a synthetic column if field wasn't mapped yet
      colName = `__manual_${targetField}`;
      setHeaders((prev) => (prev.includes(colName!) ? prev : [...prev, colName!]));
      setMapping((prev) => ({ ...prev, [targetField]: colName! }));
    }
    setRawRows((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? { ...row, [colName!]: newValue } : row))
    );
  };

  const handleImportValidTrades = async () => {
    if (!effectiveAccountId) return;
    const toImport = previewRows.filter((r) => r.errors.length === 0 && !r.skipRow && r.draft);
    const errorRows: CsvErrorRow[] = previewRows
      .filter((r) => r.errors.length > 0)
      .map((r) => ({
        rowNumber: r.rowNumber,
        reasons: r.errors,
        rawData: r.rawData,
      }));
    const skippedCount = previewRows.filter((r) => r.errors.length === 0 && r.skipRow).length;

    setImporting(true);
    setParseError(null);
    try {
      const historyRecord = await createImportHistory({
        accountId: effectiveAccountId,
        fileName,
        sourceTimezone,
        totalRows: previewRows.length,
        importedCount: toImport.length,
        skippedCount,
        errorCount: errorRows.length,
        columnMapping: mapping as Record<string, string>,
        errorReport: errorRows,
      });

      if (toImport.length > 0) {
        await createTradesBatch(
          toImport.map((r) => ({
            ...r.draft!,
            importId: historyRecord.id,
          }))
        );
      }

      setImportSummary({
        importedCount: toImport.length,
        skippedCount,
        errorCount: errorRows.length,
        errorRows,
      });
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Database import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Ticket,Symbol,Type,Volume,Open Time,Close Time,Open Price,Close Price,Stop Loss,Take Profit,Commission,Swap,Profit,Setup,Timeframe,Session',
      '901241,XAUUSD,Buy,0.20,2026-11-18 08:15:00,2026-11-18 11:30:00,2612.40,2624.80,2605.00,2625.00,-1.40,0.00,248.00,EMA 9 crossing above EMA 21,15M,London',
      '901242,EURUSD,Sell,0.50,2026-11-19 13:45:00,2026-11-19 15:20:00,1.0585,1.0602,1.0602,1.0545,-3.50,-0.40,-85.00,EMA 9 crossing below EMA 21,15M,New York',
    ].join('\n');
    downloadTextFile('ptt-trader-sample-trades.csv', sample);
  };

  const handleDownloadErrors = () => {
    if (!importSummary || importSummary.errorRows.length === 0) return;
    const csv = buildErrorReportCsv(importSummary.errorRows);
    downloadTextFile(`import-errors-${fileName || 'report'}.csv`, csv);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Import Trades from CSV</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Upload broker CSV exports with flexible column mapping, timezone conversion, and duplicate protection.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleDownloadSampleCsv}>
          <Download className="h-3.5 w-3.5" />
          Download Sample CSV
        </Button>
      </div>

      {/* Upload & Import Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50'
            }`}
          >
            <FileSpreadsheet className="h-9 w-9 text-blue-500 mb-3" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {fileName ? `Loaded: ${fileName} (${rawRows.length} rows)` : 'Drag and drop your broker CSV file here'}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Supports MT4, MT5, cTrader, TradingView, and custom broker statements
            </p>
            <label className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>{parsing ? 'Parsing CSV...' : 'Choose CSV File'}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </label>
          </div>

          {parseError && (
            <div className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {parseError}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Import Configuration
          </div>

          <div>
            <Label htmlFor="import-account">Target Trading Account</Label>
            <Select
              id="import-account"
              value={effectiveAccountId}
              onChange={(e) => setTargetAccountId(e.target.value)}
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="import-tz">Original CSV Timezone</Label>
            <Select
              id="import-tz"
              value={sourceTimezone}
              onChange={(e) => setSourceTimezone(e.target.value)}
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </Select>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Timestamps without explicit offset are converted accurately from this timezone to UTC.
            </p>
          </div>

          <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={pnlAlreadyNet}
              onChange={(e) => setPnlAlreadyNet(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              CSV Profit column is already net of Commission & Swap (do not subtract costs again)
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="mt-0.5"
            />
            <span>Automatically skip detected duplicate trades</span>
          </label>
        </Card>
      </div>

      {/* Import Summary Banner */}
      {importSummary && (
        <Card className="p-4 border-emerald-500/30 bg-emerald-500/5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  Import Complete — {fileName}
                </div>
                <div className="text-[var(--text-secondary)] mt-0.5">
                  Imported: <strong>{importSummary.importedCount}</strong> • Skipped:{' '}
                  <strong>{importSummary.skippedCount}</strong> • Errors:{' '}
                  <strong>{importSummary.errorCount}</strong>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {importSummary.errorRows.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleDownloadErrors}>
                  <Download className="h-3.5 w-3.5" />
                  Download Failed Rows CSV
                </Button>
              )}
              <Button size="sm" onClick={() => setActiveNav('journal')}>
                View in Trade Journal
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Column Mapping Section */}
      {headers.length > 0 && (
        <Card className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Column Mapping ({headers.length} CSV columns detected)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Auto-mapped columns can be adjusted below. Missing optional fields remain blank.
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setMapping(autoDetectColumnMapping(headers))}
            >
              Re-run Auto-Detect
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {JOURNAL_FIELD_SPECS.map((spec) => (
              <div key={spec.key}>
                <Label required={spec.required}>{spec.label}</Label>
                <Select
                  value={mapping[spec.key] ?? ''}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [spec.key]: e.target.value || undefined,
                    }))
                  }
                  className="text-xs"
                >
                  <option value="">— Not Mapped —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Preview & Inline Error Correction */}
      {previewRows.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="profit">Ready to Import: {stats.readyCount}</Badge>
              <Badge variant="warning">Duplicates: {stats.duplicateCount}</Badge>
              <Badge variant="loss">Errors: {stats.errorCount}</Badge>
              <Badge variant="neutral">Skipped: {stats.skippedCount}</Badge>
            </div>

            <Button
              disabled={importing || stats.readyCount === 0}
              onClick={() => void handleImportValidTrades()}
            >
              {importing
                ? 'Importing...'
                : `Import ${stats.readyCount} Valid Trade${stats.readyCount === 1 ? '' : 's'}`}
            </Button>
          </div>

          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Row</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Broker ID</th>
                  <th className="px-3 py-2 font-semibold">Symbol</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Lots</th>
                  <th className="px-3 py-2 font-semibold">Entry Time</th>
                  <th className="px-3 py-2 font-semibold">Exit Time</th>
                  <th className="px-3 py-2 font-semibold">Entry Price</th>
                  <th className="px-3 py-2 font-semibold">Exit Price</th>
                  <th className="px-3 py-2 font-semibold">Net P&L</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {previewRows.slice(0, 250).map((row, idx) => {
                  const hasErrors = row.errors.length > 0;
                  return (
                    <tr
                      key={row.rowNumber}
                      className={
                        hasErrors
                          ? 'bg-red-500/5'
                          : row.isDuplicate
                            ? 'bg-amber-500/5'
                            : ''
                      }
                    >
                      <td className="px-3 py-2 font-mono-num">{row.rowNumber}</td>
                      <td className="px-3 py-2 min-w-[190px]">
                        {hasErrors ? (
                          <div className="flex items-start gap-1 text-red-400">
                            <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>{row.errors.join(' ')}</span>
                          </div>
                        ) : row.isDuplicate ? (
                          <div className="flex items-start gap-1 text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>{row.duplicateReason}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-emerald-500">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Valid ({row.draft?.tradeId})
                              {row.warnings.length > 0 ? ` • ${row.warnings[0]}` : ''}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono-num text-[var(--text-muted)]">
                        {row.draft?.brokerTradeId || '—'}
                      </td>
                      <td className="px-2 py-1.5 min-w-[110px]">
                        <Input
                          value={(mapping.symbol ? row.rawData[mapping.symbol] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'symbol', e.target.value)}
                          className="py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[90px]">
                        <Input
                          value={(mapping.tradeType ? row.rawData[mapping.tradeType] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'tradeType', e.target.value)}
                          className="py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[80px]">
                        <Input
                          value={(mapping.lots ? row.rawData[mapping.lots] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'lots', e.target.value)}
                          className="py-1 text-xs font-mono-num"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[155px]">
                        <Input
                          value={(mapping.entryTime ? row.rawData[mapping.entryTime] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'entryTime', e.target.value)}
                          className="py-1 text-xs font-mono-num"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[155px]">
                        <Input
                          value={(mapping.exitTime ? row.rawData[mapping.exitTime] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'exitTime', e.target.value)}
                          className="py-1 text-xs font-mono-num"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[100px]">
                        <Input
                          value={(mapping.entryPrice ? row.rawData[mapping.entryPrice] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'entryPrice', e.target.value)}
                          className="py-1 text-xs font-mono-num"
                        />
                      </td>
                      <td className="px-2 py-1.5 min-w-[100px]">
                        <Input
                          value={(mapping.exitPrice ? row.rawData[mapping.exitPrice] : '') ?? ''}
                          onChange={(e) => handleEditRawCell(idx, 'exitPrice', e.target.value)}
                          className="py-1 text-xs font-mono-num"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono-num font-semibold whitespace-nowrap">
                        {row.draft
                          ? formatSignedPnl(row.draft.netPnl, currency)
                          : (mapping.netPnl ? row.rawData[mapping.netPnl] : '—')}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {!hasErrors && (
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!row.skipRow}
                              onChange={(e) =>
                                setRowSkipOverrides((prev) => ({
                                  ...prev,
                                  [row.rowNumber]: !e.target.checked,
                                }))
                              }
                            />
                            <span>Import</span>
                          </label>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {previewRows.length > 250 && (
            <div className="px-4 py-2 text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
              Previewing first 250 rows of {previewRows.length}. All valid non-duplicate rows will be imported.
            </div>
          )}
        </Card>
      )}

      {/* CSV Import History */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
          <History className="h-4 w-4 text-blue-500" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Import History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2 font-semibold">Import Date ({displayTimezone === 'UTC' ? 'UTC' : 'IST'})</th>
                <th className="px-4 py-2 font-semibold">CSV File Name</th>
                <th className="px-4 py-2 font-semibold">Source TZ</th>
                <th className="px-4 py-2 font-semibold text-right">Total</th>
                <th className="px-4 py-2 font-semibold text-right">Imported</th>
                <th className="px-4 py-2 font-semibold text-right">Skipped</th>
                <th className="px-4 py-2 font-semibold text-right">Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {importHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[var(--text-muted)]">
                    No CSV imports recorded yet.
                  </td>
                </tr>
              ) : (
                importHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2 font-mono-num">
                      {formatDateTimeInTimezone(h.importedAt, displayTimezone)}
                    </td>
                    <td className="px-4 py-2 font-medium">{h.fileName}</td>
                    <td className="px-4 py-2 text-[var(--text-muted)]">{h.sourceTimezone}</td>
                    <td className="px-4 py-2 text-right font-mono-num">{h.totalRows}</td>
                    <td className="px-4 py-2 text-right font-mono-num text-emerald-500 font-semibold">
                      {h.importedCount}
                    </td>
                    <td className="px-4 py-2 text-right font-mono-num text-amber-400">{h.skippedCount}</td>
                    <td className="px-4 py-2 text-right font-mono-num text-red-400">{h.errorCount}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
