import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Cpu,
  Globe,
  HardDrive,
  Laptop,
  Lock,
  Monitor,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatBytes, formatUptime } from '../lib/format.ts';
import {
  BENCHMARK_REFERENCES,
  IMPLEMENTATION_CHECKLIST,
  PLATFORM_CAPABILITIES,
} from '../shared/registry.ts';
import type {
  AppSettings,
  CapabilitySupport,
  DeveloperToolchainItem,
  FabSettings,
  NetworkInterfaceSummary,
  SecurityCheckItem,
  SystemMetricsSnapshot,
} from '../shared/types.ts';

/* ============================================================================
 * 1. APP MANAGER MODULE (Workspace packages + Native OS Package Contracts)
 * ========================================================================== */
export function AppManagerModule() {
  const [packages, setPackages] = useState<
    Array<{ name: string; version: string; source: string; scope: 'runtime' | 'dev' }>
  >([]);
  const [scope, setScope] = useState<'all' | 'runtime' | 'dev'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    void api.getPackages().then((d) => setPackages(d.packages)).catch(() => {});
  }, []);

  const filtered = packages.filter((p) => {
    if (scope !== 'all' && p.scope !== scope) return false;
    if (query.trim() && !p.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const adapters = [
    {
      platform: 'Windows',
      managers: 'WinGet · Windows Package Manager',
      capabilities: 'Install, upgrade, uninstall, export manifest, OS UAC confirmation',
      status: 'Native Tauri Adapter Ready',
    },
    {
      platform: 'Linux',
      managers: 'APT · DNF · Pacman · Flatpak · Snap',
      capabilities: 'Unified query, selective updates, polkit elevation, leftover audit',
      status: 'Native Tauri Adapter Ready',
    },
    {
      platform: 'macOS',
      managers: 'Homebrew · Native .app Leftover Scanner',
      capabilities: 'Brew formula/cask lifecycle & Library cache inspection before removal',
      status: 'Native Tauri Adapter Ready',
    },
    {
      platform: 'Android',
      managers: 'PackageManager · ADB · Optional Shizuku',
      capabilities: 'User-approved app inventory, storage permissions, opt-in ADB bridge',
      status: 'Kotlin Companion Contract',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Unified Software Lifecycle · Native Package Manager Contracts · Safe Uninstall Guardrails
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Application & Package Manager
        </h1>
      </div>

      {/* Native Adapter Architecture */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {adapters.map((a) => (
          <div
            key={a.platform}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {a.platform} Adapter
              </div>
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                {a.status}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
              {a.managers}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{a.capabilities}</p>
          </div>
        ))}
      </div>

      {/* Live Workspace Dependency Inventory */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active Workspace Packages (Live package.json Inventory)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              OS-level app uninstall never deletes personal documents without listing leftover files first.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['all', 'runtime', 'dev'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScope(s)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                    scope === s
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search packages…"
                className="w-48 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Package</th>
                <th className="py-2.5 pr-4 font-medium">Version</th>
                <th className="py-2.5 pr-4 font-medium">Source</th>
                <th className="py-2.5 text-right font-medium">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((pkg) => (
                <tr key={pkg.name}>
                  <td className="py-2.5 pr-4 font-mono font-medium text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-2">
                      <Package className="h-3.5 w-3.5 text-slate-400" />
                      {pkg.name}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {pkg.version}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-500">{pkg.source}</td>
                  <td className="py-2.5 text-right capitalize text-slate-600 dark:text-slate-300">
                    {pkg.scope}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. SECURITY & PRIVACY CENTER
 * ========================================================================== */
export function SecurityModule() {
  const [checks, setChecks] = useState<SecurityCheckItem[]>([]);
  const [interfaces, setInterfaces] = useState<NetworkInterfaceSummary[]>([]);

  useEffect(() => {
    void api
      .getSecurity()
      .then((res) => {
        setChecks(res.checks);
        setInterfaces(res.networkInterfaces);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Least-Privilege Runtime Posture · OS Security Bridge · Network Interface Audit
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Security & Privacy Center
        </h1>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Verified Runtime Safeguards & Native Security Contracts
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {checks.map((item) => (
            <div key={item.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      item.status === 'verified'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.status === 'review'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </span>
                </div>
                <p className="pl-6 text-xs text-slate-600 dark:text-slate-300">{item.detail}</p>
                <p className="pl-6 text-[11px] text-slate-500 dark:text-slate-400">
                  Recommendation: {item.recommendation}
                </p>
              </div>
              <span
                className={`shrink-0 text-xs font-medium capitalize ${
                  item.status === 'verified'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : item.status === 'review'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500'
                }`}
              >
                {item.status.replace('-', ' ')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Real Host Network Interfaces */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4 text-slate-500" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Host Network Interfaces (Live)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2 pr-4 font-medium">Interface</th>
                <th className="py-2 pr-4 font-medium">Address</th>
                <th className="py-2 pr-4 font-medium">Family</th>
                <th className="py-2 pr-4 font-medium">MAC</th>
                <th className="py-2 text-right font-medium">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {interfaces.map((iface, idx) => (
                <tr key={`${iface.name}-${iface.address}-${idx}`}>
                  <td className="py-2.5 pr-4 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {iface.name}
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {iface.address}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-500">{iface.family}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-500">{iface.mac}</td>
                  <td className="py-2.5 text-right text-slate-600 dark:text-slate-300">
                    {iface.internal ? 'Loopback' : 'External'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. HARDWARE & POWER MODULE
 * ========================================================================== */
export function HardwareModule({ metrics }: { metrics: SystemMetricsSnapshot | null }) {
  const [battery, setBattery] = useState<{
    supported: boolean;
    level?: number;
    charging?: boolean;
  }>({ supported: false });

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => setBattery({ supported: true, level: Math.round(b.level * 100), charging: b.charging }))
        .catch(() => setBattery({ supported: false }));
    }
  }, []);

  const rows = [
    { label: 'Processor Model', value: metrics?.cpu.model ?? '—' },
    { label: 'Logical CPU Cores', value: metrics ? `${metrics.cpu.cores} cores` : '—' },
    {
      label: 'Base Clock Reported',
      value: metrics && metrics.cpu.speedMhz > 0 ? `${metrics.cpu.speedMhz} MHz` : 'OS-managed scaling',
    },
    { label: 'Architecture & Kernel', value: metrics ? `${metrics.platform} ${metrics.release} (${metrics.arch})` : '—' },
    { label: 'Hostname', value: metrics?.hostname ?? '—' },
    { label: 'System Uptime', value: metrics ? formatUptime(metrics.uptimeSeconds) : '—' },
    { label: 'Total Physical RAM', value: metrics ? formatBytes(metrics.memory.totalBytes, 2) : '—' },
    { label: 'Available RAM', value: metrics ? formatBytes(metrics.memory.availableBytes, 2) : '—' },
    { label: 'Primary Disk Volume', value: metrics ? `${formatBytes(metrics.storage.totalBytes, 1)} (${metrics.storage.mount})` : '—' },
    {
      label: 'Client Display Viewport',
      value: typeof window !== 'undefined' ? `${window.screen.width} × ${window.screen.height} @ ${window.devicePixelRatio}x` : '—',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Verified Host Hardware Inventory · Client Power API · Thermal & SMART Native Bridge
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Hardware & Power Manager
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live System Specifications
            </h2>
          </div>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <div key={r.label} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs text-slate-500 dark:text-slate-400">{r.label}</dt>
                <dd className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {r.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center gap-2">
              <BatteryCharging className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Battery & Power Status
              </h2>
            </div>
            {battery.supported ? (
              <div className="mt-3 space-y-2">
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {battery.level}%
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Status: {battery.charging ? 'Charging / AC Connected' : 'Discharging on Battery'}
                </div>
              </div>
            ) : (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Client browser does not expose the Battery Status API on this device. Native Linux
                (/sys/class/power_supply), Windows WMI, and macOS IOKit battery health and cycle
                counts activate in the Tauri desktop build.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-slate-500" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                SMART Disk & Thermal Sensors
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Hardware temperature sensors, GPU utilization, BIOS/UEFI version, and SMART disk
              diagnostics require direct kernel sensor bindings via the Rust native engine rather
              than simulated web placeholders.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. DEVELOPER MODE MODULE
 * ========================================================================== */
export function DeveloperModule() {
  const [toolchains, setToolchains] = useState<DeveloperToolchainItem[]>([]);

  useEffect(() => {
    void api.getDeveloper().then((res) => setToolchains(res.toolchains)).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Live Toolchain Detection · Build Cache Analysis · Source Code & .git Protection
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Developer Environment Inspector
        </h1>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Protected Engineering Boundaries:
          </span>{' '}
          Project source files, <code className="font-mono">.git</code> history,{' '}
          <code className="font-mono">.env</code> secrets, and local SQLite databases are permanently
          excluded from developer cache cleaners.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {toolchains.map((tc) => (
          <div
            key={tc.id}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-slate-500" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tc.name}
                </h2>
              </div>
              <span
                className={`text-xs font-medium ${
                  tc.status === 'ready'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : tc.status === 'native-required'
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-400'
                }`}
              >
                {tc.status === 'ready'
                  ? 'Detected'
                  : tc.status === 'native-required'
                    ? 'Desktop Runtime'
                    : 'Not Installed'}
              </span>
            </div>

            <div className="mt-2 font-mono text-xs text-slate-700 dark:text-slate-300">
              {tc.version || 'Binary not detected on this container host'}
            </div>

            {tc.cachePath && (
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[11px] text-slate-500 dark:border-slate-800">
                <span className="truncate pr-2">{tc.cachePath}</span>
                <span className="shrink-0 font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {formatBytes(tc.cacheSizeBytes)}
                </span>
              </div>
            )}

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{tc.notes}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. PLATFORMS, CAPABILITY MATRIX & IMPLEMENTATION CHECKLIST
 * ========================================================================== */
function renderSupportText(support: CapabilitySupport) {
  switch (support) {
    case 'live':
      return <span className="font-medium text-emerald-600 dark:text-emerald-400">Live Now</span>;
    case 'native-bridge':
      return <span className="font-medium text-blue-600 dark:text-blue-400">Tauri / Native</span>;
    case 'limited':
      return <span className="text-amber-600 dark:text-amber-400">OS-Limited</span>;
    case 'restricted':
      return <span className="text-red-600/80 dark:text-red-400">OS-Restricted</span>;
    case 'planned':
      return <span className="text-slate-400">Planned</span>;
  }
}

export function DevicesRoadmapModule() {
  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Honest Cross-Platform Contracts · Tauri 2 + Rust Desktop · Kotlin Android Companion
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Platforms, Capabilities & Phase Checklist
        </h1>
      </div>

      {/* Platform Architecture Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          {
            name: 'Linux (Primary Host)',
            stack: 'Node/Express Live · Tauri 2 + procfs/systemd',
            icon: Terminal,
            status: 'Active in Preview',
          },
          {
            name: 'Windows Desktop',
            stack: 'Tauri 2 + Win32 / PowerShell / WinGet / Defender',
            icon: Monitor,
            status: 'Contract Ready',
          },
          {
            name: 'macOS Desktop',
            stack: 'Tauri 2 + Swift helpers / Homebrew / LaunchAgents',
            icon: Laptop,
            status: 'Contract Ready',
          },
          {
            name: 'Android Companion',
            stack: 'Kotlin + Jetpack Compose + ADB / Opt-in Shizuku',
            icon: Smartphone,
            status: 'Phase C Companion',
          },
          {
            name: 'iOS Companion',
            stack: 'SwiftUI + App Sandbox APIs / Widgets / Cloud Sync',
            icon: Smartphone,
            status: 'Sandbox-Scoped',
          },
        ].map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.name}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span className="text-[11px] font-medium text-slate-500">{p.status}</span>
              </div>
              <div className="mt-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {p.name}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{p.stack}</p>
            </div>
          );
        })}
      </div>

      {/* Cross-Platform Feature Compatibility Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cross-Platform Capability Registry
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Feature</th>
                <th className="px-4 py-3 font-medium">Linux</th>
                <th className="px-4 py-3 font-medium">Windows</th>
                <th className="px-4 py-3 font-medium">macOS</th>
                <th className="px-4 py-3 font-medium">Android</th>
                <th className="px-4 py-3 font-medium">iOS</th>
                <th className="px-4 py-3 font-medium">Implementation Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {PLATFORM_CAPABILITIES.map((row) => (
                <tr key={row.feature}>
                  <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap dark:text-slate-100">
                    {row.feature}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{renderSupportText(row.linux)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{renderSupportText(row.windows)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{renderSupportText(row.macos)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{renderSupportText(row.android)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{renderSupportText(row.ios)}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Implementation Checklist (Completed vs Native-Blocked) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="mb-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Implementation Checklist (Phase A → B → C)
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {IMPLEMENTATION_CHECKLIST.map((item) => (
            <div key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      item.status === 'completed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  />
                  <span className="font-mono text-xs text-slate-400">Phase {item.phase}</span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </span>
                </div>
                <p className="mt-0.5 pl-6 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.runtimeNote}
                </p>
              </div>
              <span
                className={`shrink-0 text-xs font-medium ${
                  item.status === 'completed'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {item.status === 'completed' ? 'Completed' : 'Requires Native Build'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Benchmark Synthesis */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="mb-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Architectural Benchmarks Integrated
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {BENCHMARK_REFERENCES.map((b) => (
            <div key={b.name} className="border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{b.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{b.integration}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. SETTINGS & FLOATING ACTION BUTTON PREFERENCES
 * ========================================================================== */
interface SettingsModuleProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateFab: (patch: Partial<FabSettings>) => void;
}

export function SettingsModule({
  settings,
  onUpdateSettings,
  onUpdateFab,
}: SettingsModuleProps) {
  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Persisted in Local SQLite · Appearance · Floating Button · Telemetry & Accessibility
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings & Floating Control Hub
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Floating Button Preferences */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Floating Action Button (FAB)
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <label className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Show Floating Button</div>
                <div className="text-slate-500">Toggle corner overlay visibility anytime</div>
              </div>
              <input
                type="checkbox"
                checked={settings.fab.visible}
                onChange={(e) => onUpdateFab({ visible: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Button Shape</div>
                <div className="text-slate-500">Circular or rounded-square trigger</div>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['circle', 'rounded-square'] as const).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => onUpdateFab({ shape })}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                      settings.fab.shape === shape
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {shape.replace('-', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-900 dark:text-slate-100">Button Opacity</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(settings.fab.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.45}
                max={1}
                step={0.05}
                value={settings.fab.opacity}
                onChange={(e) => onUpdateFab({ opacity: Number(e.target.value) })}
                className="mt-2 w-full accent-blue-600"
              />
            </div>

            <label className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Idle Auto-Fade</div>
                <div className="text-slate-500">Dim floating button when not hovered</div>
              </div>
              <input
                type="checkbox"
                checked={settings.fab.autoHide}
                onChange={(e) => onUpdateFab({ autoHide: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Keyboard Shortcut</div>
                <div className="text-slate-500">Global hotkey to toggle control popup</div>
              </div>
              <select
                value={settings.fab.shortcut}
                onChange={(e) => onUpdateFab({ shortcut: e.target.value })}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="Alt+M">Alt+M</option>
                <option value="Ctrl+Shift+M">Ctrl+Shift+M</option>
                <option value="Alt+Space">Alt+Space</option>
              </select>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="text-slate-500">Dragged somewhere off-corner?</div>
              <button
                type="button"
                onClick={() => onUpdateFab({ position: null })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Bottom-Right
              </button>
            </div>
          </div>
        </div>

        {/* Appearance, Performance & Accessibility */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="mb-4 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance, Polling & Accessibility
          </h2>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Color Theme</div>
                <div className="text-slate-500">Synced across dashboard and floating popup</div>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['light', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, theme: t })}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                      settings.theme === t
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Telemetry Polling Interval
                </div>
                <div className="text-slate-500">Lower frequency saves CPU on low-resource hosts</div>
              </div>
              <select
                value={settings.pollingIntervalMs}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, pollingIntervalMs: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value={2000}>2 seconds</option>
                <option value={3000}>3 seconds</option>
                <option value={5000}>5 seconds</option>
                <option value={10000}>10 seconds</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Reduced Motion</div>
                <div className="text-slate-500">Disables FAB spring & stagger transitions</div>
              </div>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, reducedMotion: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <label className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Always on Top (Desktop Tauri Flag)
                </div>
                <div className="text-slate-500">Persisted for native Window A overlay configuration</div>
              </div>
              <input
                type="checkbox"
                checked={settings.fab.alwaysOnTop}
                onChange={(e) => onUpdateFab({ alwaysOnTop: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <label className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Launch on OS Startup (Desktop Flag)
                </div>
                <div className="text-slate-500">Optional lightweight boot preference</div>
              </div>
              <input
                type="checkbox"
                checked={settings.fab.startupLaunch}
                onChange={(e) => onUpdateFab({ startupLaunch: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
