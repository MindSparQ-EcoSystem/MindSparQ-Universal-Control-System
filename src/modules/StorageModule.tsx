import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CopyCheck, FileText, FolderOpen, HardDrive, RefreshCw } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatBytes, formatDateTime } from '../lib/format.ts';
import type { StorageAnalysisResponse } from '../shared/types.ts';

export function StorageModule() {
  const [data, setData] = useState<StorageAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'folders' | 'largest' | 'duplicates'>('folders');

  const loadStorage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getStorage();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStorage();
  }, [loadStorage]);

  const folderChartData = (data?.folders ?? []).slice(0, 8).map((f) => ({
    name: f.name,
    mb: Number((f.sizeBytes / (1024 * 1024)).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Live Disk Volume · Folder Breakdown · SHA-256 Exact Duplicate Detection
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Storage & Duplicate Analyzer
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadStorage()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Re-Analyze Storage
        </button>
      </div>

      {/* Volume Overview Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Mounted Volume ({data?.disk.mount ?? '—'})
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                Scanned workspace root: {data?.scannedRoot ?? '—'}
              </p>
            </div>
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {data
              ? `${formatBytes(data.disk.usedBytes)} used of ${formatBytes(data.disk.totalBytes)} (${data.disk.usagePercent}%)`
              : 'Analyzing…'}
          </div>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${Math.min(100, data?.disk.usagePercent ?? 0)}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums text-slate-500">
          <span>Free space: {data ? formatBytes(data.disk.freeBytes) : '—'}</span>
          <span>Duplicate groups found: {data ? data.duplicateGroups.length : 0}</span>
        </div>
      </div>

      {/* Folder Size Bar Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="mb-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Workspace Directory Footprint (MB)
        </h2>
        <div className="h-56 w-full">
          {folderChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={folderChartData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} unit=" MB" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="mb" name="Size (MB)" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Scanning directory sizes…
            </div>
          )}
        </div>
      </div>

      {/* Segmented Inspection Tabs */}
      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
        {(
          [
            { id: 'folders', label: 'Top Folders', icon: FolderOpen },
            { id: 'largest', label: 'Largest Files', icon: FileText },
            {
              id: 'duplicates',
              label: `Duplicates (${data?.duplicateGroups.length ?? 0})`,
              icon: CopyCheck,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Tables */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        {tab === 'folders' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Directory</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Files</th>
                  <th className="px-4 py-3 text-right font-medium">Total Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.folders ?? []).map((f) => (
                  <tr key={f.path} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{f.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{f.path}</div>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">
                      {f.category}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {f.fileCount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBytes(f.sizeBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'largest' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">File Path</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Modified</th>
                  <th className="px-4 py-3 text-right font-medium">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.largestFiles ?? []).map((file) => (
                  <tr key={file.path} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-slate-900 dark:text-slate-100">
                      {file.path}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{file.extension}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {formatDateTime(file.modifiedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBytes(file.sizeBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'duplicates' && (
          <div className="p-5">
            {(data?.duplicateGroups ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Zero identical duplicate files detected in the scanned workspace using SHA-256 content hashes.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data?.duplicateGroups.map((group) => (
                  <div key={group.hash} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        SHA-256 prefix: {group.hash}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatBytes(group.sizeBytes)} each · {group.files.length} copies
                      </span>
                    </div>
                    <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {group.files.map((fp) => (
                        <li key={fp}>{fp}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
