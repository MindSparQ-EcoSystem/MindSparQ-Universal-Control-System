import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Cpu,
  HardDrive,
  Home,
  Layers,
  Menu,
  Moon,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark.tsx';
import { FloatingControlHub } from './components/FloatingControlHub.tsx';
import { api } from './lib/api.ts';
import { useBatteryStatus } from './lib/useBatteryStatus.ts';
import { AiAssistantModule } from './modules/AiAssistantModule.tsx';
import { CleanerModule } from './modules/CleanerModule.tsx';
import { OverviewModule } from './modules/OverviewModule.tsx';
import { PerformanceModule } from './modules/PerformanceModule.tsx';
import { StorageModule } from './modules/StorageModule.tsx';
import {
  AppManagerModule,
  DeveloperModule,
  DevicesRoadmapModule,
  HardwareModule,
  SecurityModule,
  SettingsModule,
} from './modules/SystemOpsModules.tsx';
import { ToolboxModule } from './modules/ToolboxModule.tsx';
import { DEFAULT_SETTINGS, NAV_MODULES, POWER_PROFILES } from './shared/registry.ts';
import type {
  AppSettings,
  FabSettings,
  NavModuleId,
  PowerProfile,
  SmartNotification,
  SystemMetricsSnapshot,
} from './shared/types.ts';

const NAV_ICONS: Record<NavModuleId, React.ComponentType<{ className?: string }>> = {
  home: Home,
  cleaner: Trash2,
  apps: Package,
  performance: Activity,
  storage: HardDrive,
  security: ShieldCheck,
  hardware: Cpu,
  toolbox: Wrench,
  developer: Terminal,
  ai: Bot,
  devices: Layers,
  settings: Settings,
};

export default function App() {
  const [activeModule, setActiveModule] = useState<NavModuleId>('home');
  const [toolboxSubTab, setToolboxSubTab] = useState<string | undefined>(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [metrics, setMetrics] = useState<SystemMetricsSnapshot | null>(null);
  const [history, setHistory] = useState<
    Array<{ timestamp: string; cpuPercent: number; ramPercent: number; diskPercent: number }>
  >([]);
  const [notifications, setNotifications] = useState<SmartNotification[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(true);

  // Load persisted SQLite settings on boot
  useEffect(() => {
    void api
      .getSettings()
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, []);

  // Sync Tailwind v4 .dark class & reduced-motion class on root <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (settings.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }
  }, [settings.theme, settings.reducedMotion]);

  const fetchMetrics = useCallback(async () => {
    setMetricsLoading(true);
    try {
      const data = await api.getMetrics();
      setMetrics(data.metrics);
      setHistory(data.history);
      setNotifications(data.notifications);
    } catch {
      // Keep last known metrics on transient poll error
    } finally {
      setMetricsLoading(false);
    }
  }, []);

  // Poll live telemetry at user-configured interval
  useEffect(() => {
    void fetchMetrics();
    const interval = window.setInterval(
      () => void fetchMetrics(),
      Math.max(1500, settings.pollingIntervalMs || 3000),
    );
    return () => window.clearInterval(interval);
  }, [fetchMetrics, settings.pollingIntervalMs]);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    void api.saveSettings(next).catch(() => {});
  }, []);

  const handleUpdateFab = useCallback(
    (patch: Partial<FabSettings>) => {
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          fab: { ...prev.fab, ...patch },
        };
        void api.saveSettings(next).catch(() => {});
        return next;
      });
    },
    [],
  );

  const handleSelectPowerProfile = useCallback((profile: PowerProfile) => {
    const meta = POWER_PROFILES.find((p) => p.id === profile) ?? POWER_PROFILES[1];
    setSettings((prev) => {
      const enablingSaver = profile === 'power-saver';
      const next: AppSettings = {
        ...prev,
        pollingIntervalMs: meta.pollingIntervalMs,
        reducedMotion: enablingSaver ? true : prev.power.previousReducedMotion,
        power: {
          ...prev.power,
          batterySaverEnabled: enablingSaver,
          profile,
          previousPollingMs: enablingSaver ? prev.pollingIntervalMs : meta.pollingIntervalMs,
          previousReducedMotion: enablingSaver ? prev.reducedMotion : prev.power.previousReducedMotion,
        },
      };
      void api.saveSettings(next).catch(() => {});
      return next;
    });
  }, []);

  const handleToggleBatterySaver = useCallback(() => {
    setSettings((prev) => {
      const nextEnabled = !prev.power.batterySaverEnabled;
      const saverMeta = POWER_PROFILES[0];
      const next: AppSettings = nextEnabled
        ? {
            ...prev,
            pollingIntervalMs: saverMeta.pollingIntervalMs,
            reducedMotion: true,
            power: {
              batterySaverEnabled: true,
              profile: 'power-saver',
              previousPollingMs: prev.pollingIntervalMs,
              previousReducedMotion: prev.reducedMotion,
            },
          }
        : {
            ...prev,
            pollingIntervalMs: prev.power.previousPollingMs || 3000,
            reducedMotion: prev.power.previousReducedMotion,
            power: {
              ...prev.power,
              batterySaverEnabled: false,
              profile: prev.power.previousPollingMs <= 2000 ? 'performance' : 'balanced',
            },
          };
      void api.saveSettings(next).catch(() => {});
      return next;
    });
  }, []);

  const batteryStatus = useBatteryStatus(settings.power.profile, metrics?.battery);

  const handleNavigate = useCallback((moduleId: NavModuleId, subTool?: string) => {
    setActiveModule(moduleId);
    if (moduleId === 'toolbox') {
      setToolboxSubTab(subTool);
    }
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const currentMeta = NAV_MODULES.find((m) => m.id === activeModule) ?? NAV_MODULES[0];
  const navGroups: Array<'Core' | 'System' | 'Workspace' | 'Platform'> = [
    'Core',
    'System',
    'Workspace',
    'Platform',
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-blue-600">
            <BrandMark className="h-4 w-4" />
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
            MindSparQ
          </span>
        </button>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav aria-label="Control Center Modules" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group}>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {group}
            </div>
            <div className="space-y-0.5">
              {NAV_MODULES.filter((m) => m.group === group).map((mod) => {
                const Icon = NAV_ICONS[mod.id];
                const active = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => handleNavigate(mod.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet Compact Footer Action */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Floating Hub</span>
          <span className="font-mono">{settings.fab.shortcut}</span>
        </div>
        {!settings.fab.visible && (
          <button
            type="button"
            onClick={() => handleUpdateFab({ visible: true })}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Restore Floating Button
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B111A] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-[#0F1622]">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-xl dark:bg-[#0F1622]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean 3-Zone Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-[#0F1622]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="hidden sm:inline">Control Center</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-display font-semibold text-slate-900 dark:text-slate-100">
                {currentMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label={settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() =>
                persistSettings({
                  ...settings,
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('ai')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <Bot className="h-3.5 w-3.5" />
              AI Diagnostics
            </button>
          </div>
        </header>

        {/* Active Module Container */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeModule === 'home' && (
            <OverviewModule
              metrics={metrics}
              history={history}
              notifications={notifications}
              loading={metricsLoading}
              powerSettings={settings.power}
              batteryStatus={batteryStatus}
              onToggleBatterySaver={handleToggleBatterySaver}
              onSelectPowerProfile={handleSelectPowerProfile}
              onRefresh={() => void fetchMetrics()}
              onNavigate={handleNavigate}
            />
          )}
          {activeModule === 'cleaner' && <CleanerModule />}
          {activeModule === 'apps' && <AppManagerModule />}
          {activeModule === 'performance' && (
            <PerformanceModule metrics={metrics} history={history} />
          )}
          {activeModule === 'storage' && <StorageModule />}
          {activeModule === 'security' && <SecurityModule />}
          {activeModule === 'hardware' && <HardwareModule metrics={metrics} />}
          {activeModule === 'toolbox' && <ToolboxModule initialTab={toolboxSubTab} />}
          {activeModule === 'developer' && <DeveloperModule />}
          {activeModule === 'ai' && (
            <AiAssistantModule metrics={metrics} onNavigate={handleNavigate} />
          )}
          {activeModule === 'devices' && <DevicesRoadmapModule />}
          {activeModule === 'settings' && (
            <SettingsModule
              settings={settings}
              onUpdateSettings={persistSettings}
              onUpdateFab={handleUpdateFab}
            />
          )}
        </main>
      </div>

      {/* Movable Floating Action Button & Animated Compact Control Panel */}
      <FloatingControlHub
        metrics={metrics}
        fabSettings={settings.fab}
        powerSettings={settings.power}
        batteryStatus={batteryStatus}
        reducedMotion={settings.reducedMotion}
        onToggleBatterySaver={handleToggleBatterySaver}
        onSelectPowerProfile={handleSelectPowerProfile}
        onNavigate={handleNavigate}
        onUpdateFab={handleUpdateFab}
        onOpenDashboard={() => {
          setActiveModule('home');
          void fetchMetrics();
        }}
      />
    </div>
  );
}
