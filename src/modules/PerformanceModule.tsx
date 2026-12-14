import { useCallback, useEffect, useState } from 'react';
import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, RefreshCw, Search, Shield } from 'lucide-react';
import { ExportReportMenu } from '../components/ExportReportMenu.tsx';
import { api } from '../lib/api.ts';
import { formatBytes, formatTimeShort } from '../lib/format.ts';
import type { ProcessInfo, SystemMetricsSnapshot } from '../shared/types.ts';

interface PerformanceModuleProps {
  metrics: SystemMetricsSnapshot | null;
  history: Array<{ timestamp: string; cpuPercent: number; ramPercent: number; diskPercent: number }>;
}

export function PerformanceModule({ metrics, history }: PerformanceModuleProps) {
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'foreground' | 'background' | 'system'>('all');
  const [query, setQuery] = useState('');

  const loadProcesses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getProcesses(60);
      setProcesses(data.processes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProcesses();
  }, [loadProcesses]);

  const filtered = processes.filter((proc) => {
    if (scopeFilter !== 'all' && proc.scope !== scopeFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        proc.name.toLowerCase().includes(q) ||
        proc.command.toLowerCase().includes(q) ||
        String(proc.pid).includes(q)
      );
    }
    return true;
  });

  const chartData = history.map((h) => ({
    time: formatTimeShort(h.timestamp),
    cpu: h.cpuPercent,
    ram: h.ramPercent,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Live Linux /proc Inspector · Read-Only Telemetry · Startup & Service Governance
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Performance & Process Manager
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ExportReportMenu />
          <button
            type="button"
            onClick={() => void loadProcesses()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Process Table
          </button>
        </div>
      </div>

      {/* Live Load Averages & Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              CPU & Memory Utilization History
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Load avg: {metrics ? metrics.cpu.loadAvg.join(' · ') : '—'}
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Line type="monotone" dataKey="cpu" name="CPU %" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="ram" name="RAM %" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Resource Saver Honest Governance */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-semibold">Resource Saver Policy</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              No universal OS API can arbitrarily shrink an active app's RAM from 2 GB to 200 MB while
              it stays running. Safe memory recovery happens by identifying high-RSS apps, disabling
              optional startup items, or closing unused workspaces.
            </p>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              <Shield className="h-3.5 w-3.5" /> Critical Processes Protected
            </div>
            <p className="mt-1">
              End-task, suspend/resume, and systemd/Windows startup toggles require native Tauri 2 elevation
              so OS confirmation dialogs are never bypassed.
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {(['all', 'foreground', 'background', 'system'] as const).map((scope) => (
            <button
              key={scope}
              type="button"
              onClick={() => setScopeFilter(scope)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                scopeFilter === scope
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {scope}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by PID, name, or command…"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Live Process Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">PID</th>
                <th className="px-4 py-3 font-medium">Process</th>
                <th className="px-4 py-3 font-medium">Scope</th>
                <th className="px-4 py-3 font-medium">State</th>
                <th className="px-4 py-3 font-medium">Tier</th>
                <th className="px-4 py-3 text-right font-medium">Resident RAM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((proc) => (
                <tr key={proc.pid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">{proc.pid}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{proc.name}</div>
                    <div className="max-w-md truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {proc.command}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 capitalize text-slate-600 dark:text-slate-300">
                    {proc.scope}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{proc.state}</td>
                  <td className="px-4 py-2.5 capitalize">
                    <span
                      className={
                        proc.riskTier === 'critical'
                          ? 'font-medium text-red-600 dark:text-red-400'
                          : proc.riskTier === 'review'
                            ? 'font-medium text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      {proc.riskTier}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatBytes(proc.rssBytes)}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No processes match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
