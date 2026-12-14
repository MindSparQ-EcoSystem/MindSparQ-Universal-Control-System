import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ExportReportMenu } from '../components/ExportReportMenu.tsx';
import { api } from '../lib/api.ts';
import { formatBytes, formatDateTime } from '../lib/format.ts';
import type {
  ActivityLogEntry,
  CleanupPreviewResponse,
  SystemTriageResponse,
} from '../shared/types.ts';

export function CleanerModule() {
  const [scanData, setScanData] = useState<CleanupPreviewResponse | null>(null);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'junk' | 'developer' | 'protected'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [triageById, setTriageById] = useState<Record<string, SystemTriageResponse>>({});
  const [triageLoadingId, setTriageLoadingId] = useState<string | null>(null);
  const [triageError, setTriageError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [scan, activity] = await Promise.all([api.scanCleaner(), api.getActivity(20)]);
      setScanData(scan);
      setLogs(activity.logs);
      setSelectedIds(
        scan.candidates
          .filter((c) => c.cleanable && c.risk === 'low' && c.sizeBytes > 0)
          .map((c) => c.id),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan cleanup targets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const verifyWithDecisionApi = async (candidateId: string) => {
    setTriageLoadingId(candidateId);
    setTriageError(null);
    try {
      const { triage } = await api.runTriage({ mode: 'cleanup', candidateId });
      setTriageById((prev) => ({ ...prev, [candidateId]: triage }));
      const activity = await api.getActivity(20);
      setLogs(activity.logs);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Decision API verification failed.');
    } finally {
      setTriageLoadingId(null);
    }
  };

  const handleConfirmClean = async () => {
    if (selectedIds.length === 0) return;
    setCleaning(true);
    setError(null);
    setFeedback(null);
    try {
      const { result, refreshed } = await api.executeCleaner(selectedIds);
      setScanData(refreshed);
      setSelectedIds([]);
      setPreviewOpen(false);
      setFeedback(
        `Cleaned ${result.cleaned.length} allowlisted target(s), reclaiming ${formatBytes(result.totalReclaimedBytes)}.`,
      );
      const activity = await api.getActivity(20);
      setLogs(activity.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cleanup execution failed.');
    } finally {
      setCleaning(false);
    }
  };

  const visibleCandidates = (scanData?.candidates ?? []).filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'protected') return !c.cleanable;
    return c.category === filter;
  });

  const selectedCandidates = (scanData?.candidates ?? []).filter((c) => selectedIds.includes(c.id));
  const selectedTotalBytes = selectedCandidates.reduce((s, c) => s + c.sizeBytes, 0);
  const selectedTotalFiles = selectedCandidates.reduce((s, c) => s + c.fileCount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            5-Layer Safety Engine · Read-Only Scan · Preview Before Action · Audit Log
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Advanced System & Developer Cleaner
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-Scan (Read-Only)
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Preview Cleanup ({selectedIds.length})
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Reclaimable Total</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {scanData ? formatBytes(scanData.totalBytes) : '—'}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            {scanData ? `${scanData.totalFiles.toLocaleString()} files scanned` : 'Scanning'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Low-Risk Candidates</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {scanData ? formatBytes(scanData.safeBytes) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Auto-regenerating caches</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Review Required</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {scanData ? formatBytes(scanData.reviewBytes) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Rebuild needed if cleared</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Protected by Policy</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {scanData ? `${scanData.blockedCount} paths locked` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Source, .git, .data protected</div>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {(error || triageError) && (
        <div className="rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error || triageError}
        </div>
      )}

      {/* Layer 3 Preview Confirmation Drawer */}
      {previewOpen && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 dark:border-blue-900/70 dark:bg-blue-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Layer 3 Cleanup Preview — Explicit Confirmation Required
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {selectedCandidates.length} allowlisted target(s) · {selectedTotalFiles.toLocaleString()} files ·{' '}
                <span className="font-mono font-semibold">{formatBytes(selectedTotalBytes)}</span> to reclaim.
                User documents, source code, and databases remain locked.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleaning}
                onClick={handleConfirmClean}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {cleaning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm & Clean Selected
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Segmented Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {(
            [
              { id: 'all', label: 'All Scanned' },
              { id: 'developer', label: 'Developer Caches' },
              { id: 'junk', label: 'Temporary Junk' },
              { id: 'protected', label: 'Protected Policy' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === item.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Verify any item with Gemini Decision 1 before approving removal
        </span>
      </div>

      {/* Candidate List Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-4 py-3 font-medium">Pick</th>
                <th className="px-4 py-3 font-medium">Target & Path</th>
                <th className="px-4 py-3 font-medium">Risk & Policy</th>
                <th className="px-4 py-3 text-right font-medium">Files</th>
                <th className="px-4 py-3 text-right font-medium">Size</th>
                <th className="px-4 py-3 text-right font-medium">AI Safety Check</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleCandidates.map((item) => {
                const checked = selectedIds.includes(item.id);
                const triage = triageById[item.id];
                const riskTextTone =
                  item.risk === 'critical'
                    ? 'text-red-600 dark:text-red-400'
                    : item.risk === 'high'
                      ? 'text-orange-600 dark:text-orange-400'
                      : item.risk === 'medium'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400';

                return (
                  <tr
                    key={item.id}
                    className="align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5">
                      {item.cleanable ? (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(item.id)}
                          aria-label={`Select ${item.name}`}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      ) : (
                        <Lock className="h-4 w-4 text-slate-400" aria-label="Protected" />
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.path}
                      </div>
                      <p className="mt-1 max-w-xl text-[11px] text-slate-600 dark:text-slate-300">
                        {item.protectedReason || item.rebuildImpact}
                      </p>
                      {triage && (
                        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] dark:border-slate-700 dark:bg-slate-900/80">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-slate-700 dark:text-slate-200">
                            <span>
                              Safe: {triage.noul.answer.verdict ? 'Yes' : 'No'} (
                              {(triage.noul.answer.probability * 100).toFixed(0)}%)
                            </span>
                            <span>·</span>
                            <span>Policy: {triage.choice.answer.choice}</span>
                            <span>·</span>
                            <span>
                              Risk Score: {triage.score.answer.score.toFixed(2)}/{triage.score.answer.maxIndex}
                            </span>
                          </div>
                          <div className="mt-1 text-slate-500 dark:text-slate-400">
                            {triage.score.answer.topLevelLabel}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className={`font-semibold capitalize ${riskTextTone}`}>{item.risk} Risk</div>
                      <div className="mt-0.5 text-[11px] capitalize text-slate-500 dark:text-slate-400">
                        {item.category} · {item.cleanable ? 'Allowlisted' : 'Locked'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.fileCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBytes(item.sizeBytes)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={triageLoadingId === item.id}
                        onClick={() => void verifyWithDecisionApi(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
                      >
                        {triageLoadingId === item.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        Score Risk
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Layer 5 Activity History Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-500" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Layer 5 Activity & Audit History (SQLite)
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-400">{logs.length} recent records</span>
            <ExportReportMenu compact />
          </div>
        </div>

        {logs.length === 0 ? (
          <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
            No cleanup or triage operations logged yet. Actions you approve appear here permanently.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-4 font-medium">Time</th>
                  <th className="py-2 pr-4 font-medium">Module</th>
                  <th className="py-2 pr-4 font-medium">Action & Target</th>
                  <th className="py-2 pr-4 font-medium">Outcome</th>
                  <th className="py-2 text-right font-medium">Reclaimed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-4 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 whitespace-nowrap dark:text-slate-300">
                      {entry.module}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {entry.action}
                      </span>{' '}
                      · {entry.target} — <span className="text-slate-500">{entry.details}</span>
                    </td>
                    <td className="py-2.5 pr-4 capitalize whitespace-nowrap">
                      <span
                        className={
                          entry.status === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : entry.status === 'blocked'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {entry.reclaimedBytes > 0 ? formatBytes(entry.reclaimedBytes) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
