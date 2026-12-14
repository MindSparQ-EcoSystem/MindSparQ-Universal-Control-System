import type {
  AppSettings,
  ImplementationChecklistItem,
  NavModuleId,
  PlatformCapabilityRow,
} from './types.ts';

export interface NavModuleMeta {
  id: NavModuleId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'System' | 'Workspace' | 'Platform';
  description: string;
  fabQuickAction?: boolean;
}

export const NAV_MODULES: NavModuleMeta[] = [
  {
    id: 'home',
    label: 'Overview & Boost',
    shortLabel: 'Home',
    group: 'Core',
    description: 'Real-time system health, memory pressure, quick boost analysis, and alerts.',
    fabQuickAction: true,
  },
  {
    id: 'cleaner',
    label: 'System Cleaner',
    shortLabel: 'Cleaner',
    group: 'Core',
    description: 'Read-only scan, risk classification, preview before action, and activity audit.',
    fabQuickAction: true,
  },
  {
    id: 'apps',
    label: 'App Manager',
    shortLabel: 'Apps',
    group: 'Core',
    description: 'Cross-platform package contracts for WinGet, APT, Homebrew, and Android.',
    fabQuickAction: true,
  },
  {
    id: 'performance',
    label: 'Performance & Processes',
    shortLabel: 'Monitor',
    group: 'System',
    description: 'Live CPU/RAM trends, active Linux process list, startup and service governance.',
    fabQuickAction: true,
  },
  {
    id: 'storage',
    label: 'Storage Analyzer',
    shortLabel: 'Storage',
    group: 'System',
    description: 'Disk utilization, folder breakdown, largest files, and SHA-256 duplicate detection.',
    fabQuickAction: true,
  },
  {
    id: 'security',
    label: 'Security & Privacy',
    shortLabel: 'Security',
    group: 'System',
    description: 'Runtime safety posture, network interfaces, allowlist policies, and audit log.',
    fabQuickAction: true,
  },
  {
    id: 'hardware',
    label: 'Hardware & Power',
    shortLabel: 'Hardware',
    group: 'System',
    description: 'CPU architecture, core topology, memory bank stats, uptime, and battery API.',
    fabQuickAction: true,
  },
  {
    id: 'toolbox',
    label: 'Daily Quick Tools',
    shortLabel: 'Toolbox',
    group: 'Workspace',
    description: 'Screen capture, screen recorder, calculator, notes, QR generator, hash, JSON tools.',
    fabQuickAction: true,
  },
  {
    id: 'developer',
    label: 'Developer Mode',
    shortLabel: 'Developer',
    group: 'Workspace',
    description: 'Toolchain detection and build-cache impact advisor for Node, Python, Rust, Flutter.',
    fabQuickAction: false,
  },
  {
    id: 'ai',
    label: 'AI Diagnostics',
    shortLabel: 'AI Assistant',
    group: 'Workspace',
    description: 'Calibrated risk triage (Gemini Decision 1) and deep root-cause thinking (Gemini 4 Carbon).',
    fabQuickAction: true,
  },
  {
    id: 'devices',
    label: 'Platforms & Roadmap',
    shortLabel: 'Devices',
    group: 'Platform',
    description: 'Cross-platform capability registry, native adapter contracts, and phase checklist.',
    fabQuickAction: false,
  },
  {
    id: 'settings',
    label: 'Settings & FAB',
    shortLabel: 'Settings',
    group: 'Platform',
    description: 'Theme, floating button geometry, opacity, shortcuts, polling rate, and motion.',
    fabQuickAction: false,
  },
];

export interface PowerProfileMeta {
  id: 'power-saver' | 'balanced' | 'performance';
  label: string;
  shortLabel: string;
  pollingIntervalMs: number;
  runtimeMultiplier: number;
  estimatedBaselineHours: number;
  description: string;
}

export const POWER_PROFILES: PowerProfileMeta[] = [
  {
    id: 'power-saver',
    label: 'Battery Saver',
    shortLabel: 'Saver',
    pollingIntervalMs: 10000,
    runtimeMultiplier: 1.28,
    estimatedBaselineHours: 7.5,
    description: '10s telemetry polling and reduced UI motion to minimize background CPU wakeups.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    shortLabel: 'Balanced',
    pollingIntervalMs: 3000,
    runtimeMultiplier: 1.0,
    estimatedBaselineHours: 5.8,
    description: '3s telemetry polling with smooth transitions for everyday efficiency.',
  },
  {
    id: 'performance',
    label: 'Performance',
    shortLabel: 'Perf',
    pollingIntervalMs: 2000,
    runtimeMultiplier: 0.82,
    estimatedBaselineHours: 4.5,
    description: '2s rapid telemetry sampling for real-time troubleshooting and load profiling.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  pollingIntervalMs: 3000,
  reducedMotion: false,
  power: {
    batterySaverEnabled: false,
    profile: 'balanced',
    previousPollingMs: 3000,
    previousReducedMotion: false,
  },
  fab: {
    visible: true,
    shape: 'circle',
    opacity: 0.96,
    alwaysOnTop: true,
    autoHide: false,
    startupLaunch: false,
    shortcut: 'Alt+M',
    position: null,
  },
};

export const PLATFORM_CAPABILITIES: PlatformCapabilityRow[] = [
  {
    feature: 'Floating Control Button (FAB)',
    moduleId: 'settings',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'limited',
    ios: 'restricted',
    notes: 'Live FAB in web/desktop; Android requires overlay permission; iOS uses supported widgets/shortcuts.',
  },
  {
    feature: 'CPU & RAM Live Monitor',
    moduleId: 'performance',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'limited',
    ios: 'limited',
    notes: 'Live Linux host telemetry via Node os & /proc; Rust sysinfo crate for desktop builds.',
  },
  {
    feature: 'Process Inspector',
    moduleId: 'performance',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'restricted',
    ios: 'restricted',
    notes: 'Read-only /proc inspection active on Linux; mobile OS sandboxes restrict cross-app process control.',
  },
  {
    feature: 'Storage & Duplicate Analyzer',
    moduleId: 'storage',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'limited',
    ios: 'restricted',
    notes: 'Live fs.statfs + SHA-256 duplicate scanning on allowed directories; mobile scoped to user-selected folders.',
  },
  {
    feature: '5-Layer Safe Cleaner',
    moduleId: 'cleaner',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'restricted',
    ios: 'restricted',
    notes: 'Read-only scan, symlink-safe allowlisted cleanup, and SQLite audit active; mobile OS blocks global cache wipes.',
  },
  {
    feature: 'Unified Package Manager',
    moduleId: 'apps',
    windows: 'native-bridge',
    linux: 'native-bridge',
    macos: 'native-bridge',
    android: 'limited',
    ios: 'restricted',
    notes: 'Contracts defined for WinGet, APT/DNF/Flatpak, Homebrew, and Android PackageManager/ADB.',
  },
  {
    feature: 'Startup & Service Governance',
    moduleId: 'performance',
    windows: 'native-bridge',
    linux: 'native-bridge',
    macos: 'native-bridge',
    android: 'restricted',
    ios: 'restricted',
    notes: 'Requires systemd / Windows Registry / LaunchAgents permissions in native Tauri runtime.',
  },
  {
    feature: 'Screenshot & Screen Recorder',
    moduleId: 'toolbox',
    windows: 'live',
    linux: 'live',
    macos: 'live',
    android: 'native-bridge',
    ios: 'limited',
    notes: 'Browser display capture & WebM recording active; iOS uses ReplayKit where permitted.',
  },
  {
    feature: 'Battery & Power Profiles',
    moduleId: 'hardware',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'native-bridge',
    ios: 'limited',
    notes: 'Live power-profile polling throttling + client Battery API & Linux sysfs sensor reader.',
  },
  {
    feature: 'Security & Antivirus Bridge',
    moduleId: 'security',
    windows: 'native-bridge',
    linux: 'live',
    macos: 'native-bridge',
    android: 'limited',
    ios: 'limited',
    notes: 'Runtime workspace security & network audit active; Windows Defender / UFW status via native adapter.',
  },
  {
    feature: 'AI Triage & Deep Diagnosis',
    moduleId: 'ai',
    windows: 'live',
    linux: 'live',
    macos: 'live',
    android: 'live',
    ios: 'live',
    notes: 'Server-side Gemini Decision 1 calibrated scoring and Gemini 4 Carbon high-thinking diagnosis.',
  },
];

export const IMPLEMENTATION_CHECKLIST: ImplementationChecklistItem[] = [
  {
    id: 'A1',
    phase: 'A',
    title: 'Shared Contracts, Feature Registry & Capability Matrix',
    status: 'completed',
    runtimeNote: 'Typed interfaces in src/shared/types.ts and src/shared/registry.ts.',
  },
  {
    id: 'A2',
    phase: 'A',
    title: 'Design System & Dual Light/Dark Theme Engine',
    status: 'completed',
    runtimeNote: 'Plus Jakarta Sans + Public Sans + JetBrains Mono with Tailwind v4 dark mode.',
  },
  {
    id: 'A3',
    phase: 'A',
    title: 'Draggable Floating Action Button (FAB) & Context Menu',
    status: 'completed',
    runtimeNote: 'Supports hover preview, click, double-click, right-click, drag, Escape, and keyboard shortcut.',
  },
  {
    id: 'A4',
    phase: 'A',
    title: 'Animated Compact Control Popup with Quick Search',
    status: 'completed',
    runtimeNote: 'Motion scale/fade/slide transitions, staggered items, live metrics, and reduced-motion mode.',
  },
  {
    id: 'A5',
    phase: 'A',
    title: 'Full 12-Module Dashboard & Local SQLite Persistence',
    status: 'completed',
    runtimeNote: 'Backed by Node built-in SQLite (node:sqlite) for settings, notes, history, and activity logs.',
  },
  {
    id: 'B1',
    phase: 'B',
    title: 'Live Linux Host Telemetry & Process Inspector',
    status: 'completed',
    runtimeNote: 'Reads real CPU, RAM, disk, network interfaces, and /proc processes with zero shell execution.',
  },
  {
    id: 'B2',
    phase: 'B',
    title: '5-Layer Safe Cleaner & SHA-256 Storage Analyzer',
    status: 'completed',
    runtimeNote: 'Confined read-only scan, preview confirmation, hard blocklist, and SQLite audit trail.',
  },
  {
    id: 'B3',
    phase: 'B',
    title: 'Browser-Native Toolbox (Capture, Recorder, Calc, Notes, QR, JSON)',
    status: 'completed',
    runtimeNote: 'Fully functional client tools plus live host network/hash utilities.',
  },
  {
    id: 'B4',
    phase: 'B',
    title: 'Native OS Package Managers (WinGet / APT / Homebrew) & Services',
    status: 'native-blocked',
    runtimeNote: 'Typed contracts ready; requires Tauri 2 + Rust desktop runtime with OS elevation prompts.',
  },
  {
    id: 'C1',
    phase: 'C',
    title: 'Gemini Decision 1 Calibrated Risk & Bottleneck Triage',
    status: 'completed',
    runtimeNote: 'Server-side Decisions API (v1beta) scoring noul, choice, and rubric severity.',
  },
  {
    id: 'C2',
    phase: 'C',
    title: 'Gemini 4 Carbon High-Thinking System Diagnostics',
    status: 'completed',
    runtimeNote: 'Server-side deep root-cause reasoning with ThinkingLevel.HIGH grounded in live metrics.',
  },
  {
    id: 'C3',
    phase: 'C',
    title: 'Android Companion (Kotlin + Jetpack Compose + ADB/Shizuku)',
    status: 'native-blocked',
    runtimeNote: 'Planned Phase C companion sharing contracts and design tokens outside web sandbox.',
  },
];

export const BENCHMARK_REFERENCES = [
  {
    name: 'Microsoft PC Manager',
    strength: 'PC Boost, health overview, storage sense, quick toolbox',
    integration: 'Primary dashboard workflow & quick actions',
  },
  {
    name: 'BleachBit',
    strength: 'Categorized cache, temp files, privacy trace cleaning',
    integration: '5-layer read-only scanner & preview cleanup engine',
  },
  {
    name: 'TMOP',
    strength: 'Cross-platform CPU, RAM, process & service telemetry',
    integration: 'Unified live performance monitor & process inspector',
  },
  {
    name: 'UniGetUI & Pearcleaner',
    strength: 'Multi-source package management & leftover file audit',
    integration: 'App Manager contracts & safe uninstall confirmation flow',
  },
  {
    name: 'Czkawka & SD Maid SE',
    strength: 'Duplicate detection, large files, mobile storage analysis',
    integration: 'SHA-256 duplicate finder & storage breakdown',
  },
];
