import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Camera,
  Calculator,
  ChevronRight,
  Cpu,
  EyeOff,
  FileCode2,
  HardDrive,
  Leaf,
  Lock,
  Maximize2,
  Package,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  Video,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { BatteryRuntimeView } from '../lib/useBatteryStatus.ts';
import { POWER_PROFILES } from '../shared/registry.ts';
import type {
  FabSettings,
  NavModuleId,
  PowerProfile,
  PowerSettings,
  SystemMetricsSnapshot,
} from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';

interface FloatingControlHubProps {
  metrics: SystemMetricsSnapshot | null;
  fabSettings: FabSettings;
  powerSettings: PowerSettings;
  batteryStatus: BatteryRuntimeView;
  reducedMotion: boolean;
  onToggleBatterySaver: () => void;
  onSelectPowerProfile: (profile: PowerProfile) => void;
  onNavigate: (moduleId: NavModuleId, subTool?: string) => void;
  onUpdateFab: (patch: Partial<FabSettings>) => void;
  onOpenDashboard: () => void;
}

interface QuickMenuItem {
  id: string;
  label: string;
  subtitle: string;
  moduleId: NavModuleId;
  subTool?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CONTROL_ITEMS: QuickMenuItem[] = [
  { id: 'boost', label: 'Smart PC Boost', subtitle: 'Analyze load & memory', moduleId: 'home', icon: Zap },
  { id: 'cleaner', label: 'System Cleaner', subtitle: 'Safe cache & dev cleanup', moduleId: 'cleaner', icon: Trash2 },
  { id: 'apps', label: 'App Manager', subtitle: 'Packages & sources', moduleId: 'apps', icon: Package },
  { id: 'monitor', label: 'System Monitor', subtitle: 'CPU, RAM & processes', moduleId: 'performance', icon: Activity },
  { id: 'storage', label: 'Storage Analyzer', subtitle: 'Disk & duplicate files', moduleId: 'storage', icon: HardDrive },
  { id: 'hardware', label: 'Hardware & Power', subtitle: 'Topology & battery', moduleId: 'hardware', icon: Cpu },
  { id: 'security', label: 'Security Center', subtitle: 'Policies & network', moduleId: 'security', icon: ShieldCheck },
  { id: 'toolbox', label: 'Daily Toolbox', subtitle: 'Capture & utilities', moduleId: 'toolbox', icon: Wrench },
  { id: 'ai', label: 'AI Diagnostics', subtitle: 'Triage & deep thinking', moduleId: 'ai', icon: Bot },
];

const QUICK_TOOL_ITEMS: QuickMenuItem[] = [
  { id: 'qt-shot', label: 'Screenshot Capture', subtitle: 'Capture & annotate screen', moduleId: 'toolbox', subTool: 'capture', icon: Camera },
  { id: 'qt-rec', label: 'Screen Recorder', subtitle: 'Record WebM with timer', moduleId: 'toolbox', subTool: 'capture', icon: Video },
  { id: 'qt-calc', label: 'Quick Calculator', subtitle: 'Expression evaluator', moduleId: 'toolbox', subTool: 'calculator', icon: Calculator },
  { id: 'qt-notes', label: 'Persistent Notes', subtitle: 'Local SQLite scratchpad', moduleId: 'toolbox', subTool: 'notes', icon: StickyNote },
  { id: 'qt-qr', label: 'QR Generator', subtitle: 'Create scannable SVG QR', moduleId: 'toolbox', subTool: 'qr', icon: QrCode },
  { id: 'qt-json', label: 'JSON & SHA-256 Hash', subtitle: 'Format & verify checksums', moduleId: 'toolbox', subTool: 'dev', icon: FileCode2 },
];

const FAB_SIZE = 52;
const MARGIN = 24;

export function FloatingControlHub({
  metrics,
  fabSettings,
  powerSettings,
  batteryStatus,
  reducedMotion,
  onToggleBatterySaver,
  onSelectPowerProfile,
  onNavigate,
  onUpdateFab,
  onOpenDashboard,
}: FloatingControlHubProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [tab, setTab] = useState<'control' | 'tools'>('control');
  const [search, setSearch] = useState('');
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (fabSettings.position) return fabSettings.position;
    if (typeof window === 'undefined') return { x: 1120, y: 640 };
    return {
      x: Math.max(MARGIN, window.innerWidth - FAB_SIZE - MARGIN),
      y: Math.max(MARGIN, window.innerHeight - FAB_SIZE - MARGIN),
    };
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync position if reset externally
  useEffect(() => {
    if (fabSettings.position) {
      setPos(fabSettings.position);
    } else if (typeof window !== 'undefined') {
      setPos({
        x: Math.max(MARGIN, window.innerWidth - FAB_SIZE - MARGIN),
        y: Math.max(MARGIN, window.innerHeight - FAB_SIZE - MARGIN),
      });
    }
  }, [fabSettings.position]);

  // Clamp on window resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => ({
        x: Math.min(Math.max(12, prev.x), Math.max(12, window.innerWidth - FAB_SIZE - 12)),
        y: Math.min(Math.max(12, prev.y), Math.max(12, window.innerHeight - FAB_SIZE - 12)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Outside click & Escape + customizable keyboard shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setContextMenuOpen(false);
      }
      const shortcut = (fabSettings.shortcut || 'Alt+M').toLowerCase();
      const key = e.key.toLowerCase();
      if (
        (shortcut === 'alt+m' && e.altKey && key === 'm') ||
        (shortcut === 'ctrl+shift+m' && e.ctrlKey && e.shiftKey && key === 'm') ||
        (shortcut === 'alt+space' && e.altKey && e.code === 'Space')
      ) {
        e.preventDefault();
        if (!fabSettings.visible) {
          onUpdateFab({ visible: true });
        }
        setIsOpen((prev) => !prev);
        setContextMenuOpen(false);
      }
    };

    const onPointerDownOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setContextMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDownOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDownOutside);
    };
  }, [fabSettings.shortcut, fabSettings.visible, onUpdateFab]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;
    const nextX = Math.min(
      Math.max(12, dragRef.current.origX + dx),
      Math.max(12, window.innerWidth - FAB_SIZE - 12),
    );
    const nextY = Math.min(
      Math.max(12, dragRef.current.origY + dy),
      Math.max(12, window.innerHeight - FAB_SIZE - 12),
    );
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) {
      onUpdateFab({ position: pos });
    }
  };

  const handleClick = () => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    setContextMenuOpen(false);
    setIsOpen((prev) => !prev);
  };

  const handleDoubleClick = () => {
    setIsOpen(false);
    setContextMenuOpen(false);
    onOpenDashboard();
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsOpen(false);
    setContextMenuOpen((prev) => !prev);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = q ? [...CONTROL_ITEMS, ...QUICK_TOOL_ITEMS] : tab === 'control' ? CONTROL_ITEMS : QUICK_TOOL_ITEMS;
    if (!q) return pool;
    return pool.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q),
    );
  }, [search, tab]);

  if (!fabSettings.visible) {
    return null;
  }

  // Compute smart popup anchor so it never clips off viewport
  const openLeft = typeof window !== 'undefined' ? pos.x > window.innerWidth / 2 : true;
  const openUp = typeof window !== 'undefined' ? pos.y > window.innerHeight / 2 : true;

  const cpuPct = metrics?.cpu.usagePercent ?? 0;
  const ramPct = metrics?.memory.usagePercent ?? 0;
  const diskPct = metrics?.storage.usagePercent ?? 0;
  const healthLabel =
    metrics?.memory.pressure === 'high'
      ? 'High Memory Pressure'
      : metrics?.memory.pressure === 'elevated'
        ? 'Moderate Load'
        : 'System Nominal';

  const transitionFast = reducedMotion
    ? { duration: 0.01 }
    : { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <div
      ref={containerRef}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 select-none"
    >
      {/* Compact Hover Preview Tooltip (non-intrusive) */}
      <AnimatePresence>
        {isHovered && !isOpen && !contextMenuOpen && (
          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: openUp ? 6 : -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: openUp ? 4 : -4, scale: 0.96 }}
            transition={transitionFast}
            className={`pointer-events-none absolute w-56 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95 ${
              openLeft ? 'right-0' : 'left-0'
            } ${openUp ? 'bottom-[62px]' : 'top-[62px]'}`}
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-900 dark:text-slate-100">
              <span className="font-display">MindSparQ Control</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {fabSettings.shortcut}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {healthLabel} · Click to open
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">CPU</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {cpuPct}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">RAM</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {ramPct}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Disk</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {diskPct}%
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right-Click Context Menu */}
      <AnimatePresence>
        {contextMenuOpen && (
          <motion.div
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            transition={transitionFast}
            className={`absolute w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
              openLeft ? 'right-0' : 'left-0'
            } ${openUp ? 'bottom-[62px]' : 'top-[62px]'}`}
          >
            <button
              type="button"
              onClick={() => {
                setContextMenuOpen(false);
                setIsOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Open Control Panel
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenuOpen(false);
                onOpenDashboard();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
              Focus Full Dashboard
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenuOpen(false);
                onUpdateFab({ position: null });
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              Reset Corner Position
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenuOpen(false);
                onNavigate('settings');
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 text-slate-500" />
              FAB Preferences
            </button>
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            <button
              type="button"
              onClick={() => {
                setContextMenuOpen(false);
                onUpdateFab({ visible: false });
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <EyeOff className="h-3.5 w-3.5" />
              Hide Floating Button
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Animated Compact Control Panel (Window B equivalent: 360px × max 560px) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="MindSparQ Floating Control Panel"
            initial={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 0, scale: 0.94, y: openUp ? 12 : -12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: openUp ? 10 : -10 }
            }
            transition={transitionFast}
            className={`absolute flex max-h-[560px] w-[352px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#111827]/95 ${
              openLeft ? 'right-0' : 'left-0'
            } ${openUp ? 'bottom-[64px]' : 'top-[64px]'}`}
          >
            {/* Popup Header */}
            <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <BrandMark className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="font-display text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100">
                    MindSparQ Control
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {healthLabel} · {metrics?.hostname ?? 'Host'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close control panel"
                onClick={() => setIsOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Compact Metrics Strip */}
            <div className="grid grid-cols-3 gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              {[
                { label: 'CPU', value: cpuPct, bar: 'bg-blue-600' },
                {
                  label: 'RAM',
                  value: ramPct,
                  bar: ramPct >= 80 ? 'bg-red-600' : ramPct >= 65 ? 'bg-amber-500' : 'bg-blue-600',
                },
                {
                  label: 'Storage',
                  value: diskPct,
                  bar: diskPct >= 85 ? 'bg-red-600' : 'bg-slate-700 dark:bg-slate-300',
                },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {stat.value}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${stat.bar}`}
                      style={{ width: `${Math.min(100, Math.max(2, stat.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Compact Battery Saver & Power Profile Control */}
            <div className="border-b border-slate-200/80 px-3.5 py-2.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={powerSettings.batterySaverEnabled}
                  onClick={onToggleBatterySaver}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    powerSettings.batterySaverEnabled
                      ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <Leaf className="h-3 w-3" />
                  <span>{powerSettings.batterySaverEnabled ? 'Saver On' : 'Battery Saver'}</span>
                </button>
                <span className="truncate font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                  {batteryStatus.remainingLabel}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/80">
                {POWER_PROFILES.map((prof) => {
                  const active = powerSettings.profile === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => onSelectPowerProfile(prof.id)}
                      className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {prof.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search + Mode Tabs */}
            <div className="space-y-2 border-b border-slate-200/80 px-3.5 py-2.5 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search modules or quick tools..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              {!search.trim() && (
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setTab('control')}
                    className={`rounded-md py-1 text-xs font-medium transition-colors ${
                      tab === 'control'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Control Modules
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('tools')}
                    className={`rounded-md py-1 text-xs font-medium transition-colors ${
                      tab === 'tools'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    Quick Tools
                  </button>
                </div>
              )}
            </div>

            {/* Staggered Scrollable Action List */}
            <div className="flex-1 overflow-y-auto p-2">
              {filteredItems.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching controls found for "{search}".
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filteredItems.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        initial={reducedMotion ? false : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={
                          reducedMotion
                            ? { duration: 0.01 }
                            : { duration: 0.14, delay: Math.min(idx * 0.02, 0.14) }
                        }
                        onClick={() => {
                          onNavigate(item.moduleId, item.subTool);
                          setIsOpen(false);
                        }}
                        className="group flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-700 transition-colors group-hover:border-blue-200 group-hover:text-blue-600 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:group-hover:border-blue-500/40 dark:group-hover:text-blue-400">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Popup Footer */}
            <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={() => {
                  onOpenDashboard();
                  setIsOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Open Full Dashboard
              </button>
              <div className="flex items-center gap-1">
                <span className="flex items-center gap-1 px-1.5 text-[11px] text-slate-400">
                  <Lock className="h-3 w-3" /> Safe
                </span>
                <button
                  type="button"
                  aria-label="Open FAB and application settings"
                  onClick={() => {
                    onNavigate('settings');
                    setIsOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Window A Equivalent: Draggable 52x52 Floating Control Button */}
      <motion.button
        type="button"
        aria-label="MindSparQ Floating Control Button — click for menu, double-click for dashboard, right-click for options, drag to reposition"
        aria-expanded={isOpen}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        whileHover={reducedMotion ? undefined : { scale: 1.04 }}
        whileTap={reducedMotion ? undefined : { scale: 0.96 }}
        style={{
          width: FAB_SIZE,
          height: FAB_SIZE,
          opacity: fabSettings.autoHide && !isHovered && !isOpen ? Math.min(0.45, fabSettings.opacity) : fabSettings.opacity,
        }}
        className={`flex cursor-grab items-center justify-center border border-slate-900/10 bg-slate-900 text-white shadow-lg transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:cursor-grabbing dark:border-white/15 dark:bg-blue-600 dark:focus-visible:ring-offset-slate-950 ${
          fabSettings.shape === 'circle' ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        <BrandMark className="h-6 w-6" />
      </motion.button>
    </div>
  );
}
