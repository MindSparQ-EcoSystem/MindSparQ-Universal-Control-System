export type NavModuleId =
  | 'home'
  | 'cleaner'
  | 'apps'
  | 'performance'
  | 'storage'
  | 'security'
  | 'hardware'
  | 'toolbox'
  | 'developer'
  | 'ai'
  | 'devices'
  | 'settings';

export type PlatformId = 'linux' | 'windows' | 'macos' | 'android' | 'ios';

export type CapabilitySupport = 'live' | 'native-bridge' | 'limited' | 'restricted' | 'planned';

export type PowerProfile = 'power-saver' | 'balanced' | 'performance';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface HostBatteryInfo {
  present: boolean;
  percent: number | null;
  status: string | null;
  source: 'linux-sysfs' | 'none';
}

export interface NetworkInterfaceSummary {
  name: string;
  address: string;
  family: string;
  internal: boolean;
  mac: string;
}

export interface SystemMetricsSnapshot {
  timestamp: string;
  hostname: string;
  platform: string;
  release: string;
  arch: string;
  uptimeSeconds: number;
  cpu: {
    model: string;
    cores: number;
    speedMhz: number;
    usagePercent: number;
    loadAvg: [number, number, number];
  };
  memory: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    availableBytes: number;
    usagePercent: number;
    pressure: 'normal' | 'elevated' | 'high';
  };
  storage: {
    mount: string;
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    usagePercent: number;
  };
  processCount: number;
  battery: HostBatteryInfo;
  networkInterfaces: NetworkInterfaceSummary[];
}

export interface ProcessInfo {
  pid: number;
  name: string;
  command: string;
  rssBytes: number;
  state: string;
  scope: 'foreground' | 'background' | 'system';
  riskTier: 'safe' | 'review' | 'critical';
  canTerminateInSandbox: boolean;
}

export interface CleanupCandidate {
  id: string;
  name: string;
  category: 'junk' | 'privacy' | 'developer';
  path: string;
  sizeBytes: number;
  fileCount: number;
  risk: RiskLevel;
  rebuildImpact: string;
  cleanable: boolean;
  protectedReason?: string;
}

export interface CleanupPreviewResponse {
  candidates: CleanupCandidate[];
  totalBytes: number;
  totalFiles: number;
  safeBytes: number;
  reviewBytes: number;
  blockedCount: number;
}

export interface StorageFolderEntry {
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  category: 'workspace' | 'dependencies' | 'build' | 'cache' | 'assets';
}

export interface StorageFileEntry {
  name: string;
  path: string;
  sizeBytes: number;
  modifiedAt: string;
  extension: string;
}

export interface DuplicateGroup {
  hash: string;
  sizeBytes: number;
  files: string[];
}

export interface StorageAnalysisResponse {
  disk: SystemMetricsSnapshot['storage'];
  folders: StorageFolderEntry[];
  largestFiles: StorageFileEntry[];
  duplicateGroups: DuplicateGroup[];
  scannedRoot: string;
  scannedAt: string;
}

export interface DeveloperToolchainItem {
  id: string;
  name: string;
  installed: boolean;
  version: string | null;
  cachePath: string | null;
  cacheSizeBytes: number;
  status: 'ready' | 'not-installed' | 'native-required';
  notes: string;
}

export interface SecurityCheckItem {
  id: string;
  title: string;
  category: 'runtime' | 'permissions' | 'network' | 'privacy' | 'native';
  status: 'verified' | 'review' | 'native-required';
  detail: string;
  recommendation: string;
}

export interface ActivityLogEntry {
  id: number;
  timestamp: string;
  module: string;
  action: string;
  target: string;
  reclaimedBytes: number;
  status: 'success' | 'blocked' | 'error';
  details: string;
}

export interface SmartNotification {
  id: string;
  priority: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  recommendation: string;
  actionModule: NavModuleId;
  timestamp: string;
  read: boolean;
}

export interface QuickNote {
  id: number;
  title: string;
  content: string;
  updatedAt: string;
}

export interface FabSettings {
  visible: boolean;
  shape: 'circle' | 'rounded-square';
  opacity: number;
  alwaysOnTop: boolean;
  autoHide: boolean;
  startupLaunch: boolean;
  shortcut: string;
  position: { x: number; y: number } | null;
}

export interface PowerSettings {
  batterySaverEnabled: boolean;
  profile: PowerProfile;
  previousPollingMs: number;
  previousReducedMotion: boolean;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  pollingIntervalMs: number;
  reducedMotion: boolean;
  power: PowerSettings;
  fab: FabSettings;
}

export interface DecisionNoulAnswer {
  probability: number;
  confidence: number;
  verdict: boolean;
}

export interface DecisionChoiceAnswer {
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface DecisionScoreAnswer {
  score: number;
  normalized: number;
  maxIndex: number;
  topLevelLabel: string;
  confidence: number;
  probabilities: Record<string, number>;
  legend: Record<string, string>;
}

export interface SystemTriageResponse {
  model: 'gemini-decision-1';
  evaluatedAt: string;
  mode: 'system' | 'cleanup' | 'custom';
  inputSummary: string;
  noul: {
    key: string;
    label: string;
    answer: DecisionNoulAnswer;
  };
  choice: {
    key: string;
    label: string;
    answer: DecisionChoiceAnswer;
  };
  score: {
    key: string;
    label: string;
    answer: DecisionScoreAnswer;
  };
}

export interface DiagnosisRecommendation {
  title: string;
  detail: string;
  risk: 'low' | 'medium' | 'high';
  targetModule: NavModuleId;
}

export interface AiDiagnosisResponse {
  model: string;
  thinkingLevel: string;
  evaluatedAt: string;
  summary: string;
  rootCauses: string[];
  recommendations: DiagnosisRecommendation[];
  safetyNotice: string;
  rawAnalysis: string;
}

export interface PlatformCapabilityRow {
  feature: string;
  moduleId: NavModuleId;
  windows: CapabilitySupport;
  linux: CapabilitySupport;
  macos: CapabilitySupport;
  android: CapabilitySupport;
  ios: CapabilitySupport;
  notes: string;
}

export interface ImplementationChecklistItem {
  id: string;
  phase: 'A' | 'B' | 'C';
  title: string;
  status: 'completed' | 'in-progress' | 'native-blocked';
  runtimeNote: string;
}
