import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BatteryMedium,
  CheckCircle2,
  Cpu,
  HardDrive,
  Info,
  Leaf,
  Loader2,
  MemoryStick,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ExportReportMenu } from '../components/ExportReportMenu.tsx';
import { api } from '../lib/api.ts';
import { formatBytes, formatTimeShort, formatUptime } from '../lib/format.ts';
import type { BatteryRuntimeView } from '../lib/useBatteryStatus.ts';
import { POWER_PROFILES } from '../shared/registry.ts';
import type {
  NavModuleId,
  PowerProfile,
  PowerSettings,
  SmartNotification,
  SystemMetricsSnapshot,
  SystemTriageResponse,
} from '../shared/types.ts';

interface OverviewModuleProps {
  metrics: SystemMetricsSnapshot | null;
  history: Array<{ timestamp: string; cpuPercent: number; ramPercent: number; diskPercent: number }>;
  notifications: SmartNotification[];
  loading: boolean;
  powerSettings: PowerSettings;
  batteryStatus: BatteryRuntimeView;
  onToggleBatterySaver: () => void;
  onSelectPowerProfile: (profile: PowerProfile) => void;
  onRefresh: () => void;
  onNavigate: (moduleId: NavModuleId) => void;
}

export function OverviewModule({
  metrics,
  history,
  notifications,
  loading,
  powerSettings,
  batteryStatus,
  onToggleBatterySaver,
  onSelectPowerProfile,
  onRefresh,
  onNavigate,
}: OverviewModuleProps) {
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageResult, setTriageResult] = useState<SystemTriageResponse | null>(null);
  const [triageError, setTriageError] = useState<string | null>(null);

  const runBoostAnalysis = async () => {
    setTriageLoading(true);
    setTriageError(null);
    try {
      const { triage } = await api.runTriage({ mode: 'system' });
      setTriageResult(triage);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Unable to complete system triage.');
    } finally {
      setTriageLoading(false);
    }
  };

  const chartData = history.map((point) => ({
    time: formatTimeShort(point.timestamp),
    cpu: point.cpuPercent,
    ram: point.ramPercent,
  }));

  const pressureTone =
    metrics?.memory.pressure === 'high'
      ? 'text-red-600 dark:text-red-400'
      : metrics?.memory.pressure === 'elevated'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-600 dark:text-emerald-400';

  const pressureText =
    metrics?.memory.pressure === 'high'
      ? 'High Memory Pressure'
      : metrics?.memory.pressure === 'elevated'
        ? 'Moderate Load'
        : 'Nominal Operation';

  const activeProfileMeta =
    POWER_PROFILES.find((p) => p.id === powerSettings.profile) ?? POWER_PROFILES[1];

  return (
    <div className="space-y-6">
      {/* Top Executive Summary Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {metrics
              ? `${metrics.hostname} · ${metrics.platform} ${metrics.arch} · Uptime ${formatUptime(metrics.uptimeSeconds)}`
              : 'Connecting to host telemetry…'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            System Health & Smart Boost
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ExportReportMenu />
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={runBoostAnalysis}
            disabled={triageLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
          >
            {triageLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            Run Smart Boost Triage
          </button>
        </div>
      </div>

      {/* 4-Column Live KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>CPU Utilization</span>
            <Cpu className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics ? `${metrics.cpu.usagePercent}%` : '—'}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${Math.min(100, metrics?.cpu.usagePercent ?? 0)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {metrics
              ? `${metrics.cpu.cores} cores · Load ${metrics.cpu.loadAvg[0]}`
              : 'Sampling processor load'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Memory Usage</span>
            <MemoryStick className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics ? `${metrics.memory.usagePercent}%` : '—'}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                (metrics?.memory.usagePercent ?? 0) >= 80
                  ? 'bg-red-600'
                  : (metrics?.memory.usagePercent ?? 0) >= 65
                    ? 'bg-amber-500'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${Math.min(100, metrics?.memory.usagePercent ?? 0)}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {metrics
              ? `${formatBytes(metrics.memory.usedBytes)} / ${formatBytes(metrics.memory.totalBytes)}`
              : 'Reading /proc/meminfo'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Primary Storage</span>
            <HardDrive className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {metrics ? `${metrics.storage.usagePercent}%` : '—'}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                (metrics?.storage.usagePercent ?? 0) >= 85 ? 'bg-red-600' : 'bg-slate-700 dark:bg-slate-300'
              }`}
              style={{ width: `${Math.min(100, metrics?.storage.usagePercent ?? 0)}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {metrics ? `${formatBytes(metrics.storage.freeBytes)} available` : 'Checking filesystem'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Runtime Posture</span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <div className={`mt-2 font-display text-lg font-semibold ${pressureTone}`}>
            {pressureText}
          </div>
          <p className="mt-1 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {metrics ? `${metrics.processCount} active OS processes` : '—'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('performance')}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Inspect processes <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Quick Battery Saver & Power Profile Control Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Runtime & Sensor Readout */}
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                powerSettings.batterySaverEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {powerSettings.batterySaverEnabled ? (
                <Leaf className="h-5 w-5" />
              ) : batteryStatus.charging ? (
                <BatteryCharging className="h-5 w-5" />
              ) : (
                <BatteryMedium className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Power & Battery Saver
                </h2>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                  {batteryStatus.remainingLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {batteryStatus.remainingSubtext} · {activeProfileMeta.description}
              </p>
            </div>
          </div>

          {/* Power Profile Selector + Battery Saver Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Power profile selector"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80"
            >
              {POWER_PROFILES.map((prof) => {
                const active = powerSettings.profile === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => onSelectPowerProfile(prof.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={powerSettings.batterySaverEnabled}
              onClick={onToggleBatterySaver}
              className={`inline-flex items-center gap-2.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                powerSettings.batterySaverEnabled
                  ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Leaf className="h-3.5 w-3.5" />
              <span>{powerSettings.batterySaverEnabled ? 'Battery Saver On' : 'Battery Saver'}</span>
              <span
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  powerSettings.batterySaverEnabled
                    ? 'bg-white/25 justify-end'
                    : 'bg-slate-200 justify-start dark:bg-slate-700'
                }`}
              >
                <span className="h-3 w-3 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Gemini Decision 1 Calibrated Boost Triage Panel */}
      {(triageResult || triageError || triageLoading) && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Smart Boost Calibrated Triage
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              gemini-decision-1 · calibrated probabilities
            </span>
          </div>

          {triageLoading && (
            <div className="flex items-center gap-2.5 py-6 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Evaluating live CPU, RAM, disk, and top processes…
            </div>
          )}

          {triageError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {triageError}
            </div>
          )}

          {triageResult && !triageLoading && (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {triageResult.noul.label}
                </div>
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {triageResult.noul.answer.verdict ? 'Yes — Review Recommended' : 'No — Running Healthy'}
                </div>
                <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  P(yes) {(triageResult.noul.answer.probability * 100).toFixed(1)}% · Confidence{' '}
                  {(triageResult.noul.answer.confidence * 100).toFixed(1)}%
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {triageResult.choice.label}
                </div>
                <div className="font-display text-lg font-semibold capitalize text-slate-900 dark:text-slate-100">
                  {triageResult.choice.answer.choice.replace(/_/g, ' ')}
                </div>
                <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  Confidence {(triageResult.choice.answer.confidence * 100).toFixed(1)}%
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {triageResult.score.label}
                </div>
                <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {triageResult.score.answer.score.toFixed(2)} / {triageResult.score.answer.maxIndex}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {triageResult.score.answer.topLevelLabel}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Split: Live Resource Chart + Smart Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Telemetry History Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Real-Time Resource Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live host samples persisted to local SQLite history
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-blue-600" /> CPU %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs bg-slate-500" /> RAM %
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cpu"
                    name="CPU %"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="#2563eb"
                    fillOpacity={0.12}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="ram"
                    name="RAM %"
                    stroke="#64748b"
                    strokeWidth={2}
                    fill="#64748b"
                    fillOpacity={0.08}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Collecting initial telemetry samples…
              </div>
            )}
          </div>
        </div>

        {/* Smart Notification Center */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Smart Recommendations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Derived from live metrics · Never modifies system state automatically
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.map((note) => {
              const Icon =
                note.priority === 'critical'
                  ? ShieldAlert
                  : note.priority === 'warning'
                    ? AlertTriangle
                    : note.id === 'system-nominal'
                      ? CheckCircle2
                      : Info;
              const tone =
                note.priority === 'critical'
                  ? 'text-red-600 dark:text-red-400'
                  : note.priority === 'warning'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-blue-600 dark:text-blue-400';

              return (
                <div key={note.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {note.title}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                          {note.message}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {note.recommendation}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 pl-6.5">
                    <button
                      type="button"
                      onClick={() => onNavigate(note.actionModule)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Review in {note.actionModule} <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Action Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            title: '5-Layer Safe Cleaner',
            desc: 'Read-only scan, risk score, preview before action, and activity audit.',
            action: 'Open Cleaner',
            module: 'cleaner' as NavModuleId,
          },
          {
            title: 'SHA-256 Storage Analyzer',
            desc: 'Inspect directory footprint, largest files, and exact duplicate hashes.',
            action: 'Analyze Storage',
            module: 'storage' as NavModuleId,
          },
          {
            title: 'AI Deep Root-Cause Diagnosis',
            desc: 'Ask in English or Nepali why resources are loaded with Gemini 4 Carbon.',
            action: 'Open AI Assistant',
            module: 'ai' as NavModuleId,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
          >
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {card.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {card.desc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(card.module)}
              className="mt-4 inline-flex items-center gap-1.5 self-start text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              {card.action} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
