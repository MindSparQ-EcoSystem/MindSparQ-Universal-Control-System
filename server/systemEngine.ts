import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  CleanupCandidate,
  CleanupPreviewResponse,
  DeveloperToolchainItem,
  DuplicateGroup,
  HostBatteryInfo,
  NetworkInterfaceSummary,
  ProcessInfo,
  SecurityCheckItem,
  SmartNotification,
  StorageAnalysisResponse,
  StorageFileEntry,
  StorageFolderEntry,
  SystemMetricsSnapshot,
} from '../src/shared/types.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const SAFE_SCRATCH_DIR = path.resolve(os.tmpdir(), 'mindsparq-temp-cache');

let previousCpuTotals: { idle: number; total: number } | null = null;

function readCpuUsagePercent(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  if (!previousCpuTotals) {
    previousCpuTotals = { idle, total };
    // Estimate initial load ratio from 1-min load average clamped to 100%
    const load1 = os.loadavg()[0] ?? 0;
    const est = Math.min(100, Math.max(1, Math.round((load1 / Math.max(1, cpus.length)) * 100)));
    return est;
  }
  const idleDelta = idle - previousCpuTotals.idle;
  const totalDelta = total - previousCpuTotals.total;
  previousCpuTotals = { idle, total };
  if (totalDelta <= 0) return 0;
  const pct = (1 - idleDelta / totalDelta) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

function readLinuxAvailableMemoryBytes(): number | null {
  if (process.platform !== 'linux') return null;
  try {
    const content = fs.readFileSync('/proc/meminfo', 'utf8');
    const match = content.match(/^MemAvailable:\s+(\d+)\s+kB/m);
    if (match) {
      return Number(match[1]) * 1024;
    }
  } catch {
    return null;
  }
  return null;
}

function readDiskStats(mountPath: string): SystemMetricsSnapshot['storage'] {
  try {
    const stat = fs.statfsSync(mountPath);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    const usagePercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;
    return {
      mount: mountPath,
      totalBytes,
      usedBytes,
      freeBytes,
      usagePercent,
    };
  } catch {
    return {
      mount: mountPath,
      totalBytes: 0,
      usedBytes: 0,
      freeBytes: 0,
      usagePercent: 0,
    };
  }
}

export function getNetworkInterfaces(): NetworkInterfaceSummary[] {
  const ifaces = os.networkInterfaces();
  const list: NetworkInterfaceSummary[] = [];
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' || entry.family === 'IPv6') {
        list.push({
          name,
          address: entry.address,
          family: String(entry.family),
          internal: entry.internal,
          mac: entry.mac,
        });
      }
    }
  }
  return list;
}

export function getLiveProcesses(limit = 40): ProcessInfo[] {
  if (process.platform !== 'linux') {
    return [
      {
        pid: process.pid,
        name: 'node',
        command: process.argv.join(' '),
        rssBytes: process.memoryUsage().rss,
        state: 'Running',
        scope: 'foreground',
        riskTier: 'critical',
        canTerminateInSandbox: false,
      },
    ];
  }

  const processes: ProcessInfo[] = [];
  try {
    const entries = fs.readdirSync('/proc');
    for (const entry of entries) {
      if (!/^\d+$/.test(entry)) continue;
      const pid = Number(entry);
      try {
        const statusText = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
        const nameMatch = statusText.match(/^Name:\s+(.+)$/m);
        const stateMatch = statusText.match(/^State:\s+([A-Z])\s+\(([^)]+)\)/m);
        const rssMatch = statusText.match(/^VmRSS:\s+(\d+)\s+kB/m);
        let cmdline = '';
        try {
          cmdline = fs
            .readFileSync(`/proc/${pid}/cmdline`, 'utf8')
            .replace(/\0+/g, ' ')
            .trim();
        } catch {
          cmdline = '';
        }

        const name = nameMatch?.[1]?.trim() || 'unknown';
        const state = stateMatch?.[2]?.trim() || 'Running';
        const rssBytes = rssMatch ? Number(rssMatch[1]) * 1024 : 0;

        const isCritical =
          pid <= 2 ||
          pid === process.pid ||
          ['systemd', 'init', 'sh', 'bash', 'sshd', 'containerd-shim'].includes(name);

        const scope: ProcessInfo['scope'] = isCritical
          ? 'system'
          : cmdline.includes('vite') || cmdline.includes('server.ts') || cmdline.includes('tsx')
            ? 'foreground'
            : 'background';

        const riskTier: ProcessInfo['riskTier'] = isCritical
          ? 'critical'
          : rssBytes > 250 * 1024 * 1024
            ? 'review'
            : 'safe';

        processes.push({
          pid,
          name,
          command: cmdline || `[${name}]`,
          rssBytes,
          state,
          scope,
          riskTier,
          canTerminateInSandbox: false,
        });
      } catch {
        // Process exited during read; skip safely
      }
    }
  } catch {
    // /proc unavailable
  }

  processes.sort((a, b) => b.rssBytes - a.rssBytes);
  return processes.slice(0, limit);
}

function countActiveProcessesFast(): number {
  if (process.platform !== 'linux') return 1;
  try {
    const entries = fs.readdirSync('/proc');
    let count = 0;
    for (const entry of entries) {
      if (/^\d+$/.test(entry)) count += 1;
    }
    return count;
  } catch {
    return 1;
  }
}

function readHostPowerSupply(): HostBatteryInfo {
  if (process.platform !== 'linux') {
    return { present: false, percent: null, status: null, source: 'none' };
  }
  const powerDir = '/sys/class/power_supply';
  try {
    if (!fs.existsSync(powerDir)) {
      return { present: false, percent: null, status: null, source: 'none' };
    }
    const entries = fs.readdirSync(powerDir);
    const bat = entries.find((e) => /^BAT\d+$/i.test(e));
    if (!bat) {
      return { present: false, percent: null, status: null, source: 'none' };
    }
    const capPath = path.join(powerDir, bat, 'capacity');
    const statusPath = path.join(powerDir, bat, 'status');
    const percentRaw = fs.existsSync(capPath) ? Number(fs.readFileSync(capPath, 'utf8').trim()) : NaN;
    const status = fs.existsSync(statusPath) ? fs.readFileSync(statusPath, 'utf8').trim() : null;
    return {
      present: true,
      percent: Number.isFinite(percentRaw) ? Math.max(0, Math.min(100, percentRaw)) : null,
      status,
      source: 'linux-sysfs',
    };
  } catch {
    return { present: false, percent: null, status: null, source: 'none' };
  }
}

export function getSystemMetricsSnapshot(): SystemMetricsSnapshot {
  const cpus = os.cpus();
  const cpuUsage = readCpuUsagePercent();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const availableMem = readLinuxAvailableMemoryBytes() ?? freeMem;
  const usedMem = Math.max(0, totalMem - availableMem);
  const ramPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0;
  const pressure: SystemMetricsSnapshot['memory']['pressure'] =
    ramPercent >= 82 ? 'high' : ramPercent >= 65 ? 'elevated' : 'normal';

  const load = os.loadavg();
  const storage = readDiskStats(WORKSPACE_ROOT);

  return {
    timestamp: new Date().toISOString(),
    hostname: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    uptimeSeconds: Math.floor(os.uptime()),
    cpu: {
      model: cpus[0]?.model?.trim() || 'Unknown CPU',
      cores: cpus.length,
      speedMhz: cpus[0]?.speed || 0,
      usagePercent: cpuUsage,
      loadAvg: [
        Math.round((load[0] ?? 0) * 100) / 100,
        Math.round((load[1] ?? 0) * 100) / 100,
        Math.round((load[2] ?? 0) * 100) / 100,
      ],
    },
    memory: {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      availableBytes: availableMem,
      usagePercent: ramPercent,
      pressure,
    },
    storage,
    processCount: countActiveProcessesFast(),
    battery: readHostPowerSupply(),
    networkInterfaces: getNetworkInterfaces(),
  };
}

function measureDirSafe(
  targetDir: string,
  maxFiles = 4000,
): { sizeBytes: number; fileCount: number } {
  let sizeBytes = 0;
  let fileCount = 0;
  if (!fs.existsSync(targetDir)) return { sizeBytes: 0, fileCount: 0 };

  const stack: string[] = [targetDir];
  while (stack.length > 0 && fileCount < maxFiles) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (fileCount >= maxFiles) break;
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          const st = fs.statSync(full);
          sizeBytes += st.size;
          fileCount += 1;
        } catch {
          // ignore unreadable files
        }
      }
    }
  }
  return { sizeBytes, fileCount };
}

export function scanCleanupCandidates(): CleanupPreviewResponse {
  // Ensure dedicated safe scratch folder exists for real cleanable cache verification
  if (!fs.existsSync(SAFE_SCRATCH_DIR)) {
    fs.mkdirSync(SAFE_SCRATCH_DIR, { recursive: true });
  }

  const viteCachePath = path.join(WORKSPACE_ROOT, 'node_modules', '.vite');
  const distPath = path.join(WORKSPACE_ROOT, 'dist');
  const npmCachePath = path.join(os.homedir(), '.npm');
  const srcPath = path.join(WORKSPACE_ROOT, 'src');
  const dataPath = path.join(WORKSPACE_ROOT, '.data');

  const scratchStats = measureDirSafe(SAFE_SCRATCH_DIR, 1000);
  const viteStats = measureDirSafe(viteCachePath, 2000);
  const distStats = measureDirSafe(distPath, 1500);
  const npmStats = measureDirSafe(npmCachePath, 2500);
  const srcStats = measureDirSafe(srcPath, 1000);
  const dataStats = measureDirSafe(dataPath, 200);

  const candidates: CleanupCandidate[] = [
    {
      id: 'mindsparq-temp-cache',
      name: 'MindSparQ Temporary Diagnostics Cache',
      category: 'junk',
      path: SAFE_SCRATCH_DIR,
      sizeBytes: scratchStats.sizeBytes,
      fileCount: scratchStats.fileCount,
      risk: 'low',
      rebuildImpact: 'Zero impact. Temporary scan artifacts regenerate automatically when needed.',
      cleanable: true,
    },
    {
      id: 'vite-prebundle-cache',
      name: 'Vite Dependency Pre-Bundle Cache (.vite)',
      category: 'developer',
      path: viteCachePath,
      sizeBytes: viteStats.sizeBytes,
      fileCount: viteStats.fileCount,
      risk: 'low',
      rebuildImpact: 'Safe to clear. Vite automatically rebuilds pre-bundled modules on next startup (~1-3s).',
      cleanable: true,
    },
    {
      id: 'dist-build-output',
      name: 'Production Build Output (dist/)',
      category: 'developer',
      path: distPath,
      sizeBytes: distStats.sizeBytes,
      fileCount: distStats.fileCount,
      risk: 'medium',
      rebuildImpact: 'Requires running `npm run build` to regenerate production assets.',
      cleanable: true,
    },
    {
      id: 'npm-global-cache',
      name: 'npm Package Download Cache (~/.npm)',
      category: 'developer',
      path: npmCachePath,
      sizeBytes: npmStats.sizeBytes,
      fileCount: npmStats.fileCount,
      risk: 'medium',
      rebuildImpact: 'Read-only inspection in web sandbox. Clearing offline cache requires re-downloading packages.',
      cleanable: false,
      protectedReason: 'Outside confined workspace cleanup allowlist (inspectable in read-only mode).',
    },
    {
      id: 'protected-source-code',
      name: 'Application Source Directory (src/)',
      category: 'developer',
      path: srcPath,
      sizeBytes: srcStats.sizeBytes,
      fileCount: srcStats.fileCount,
      risk: 'critical',
      rebuildImpact: 'Permanent source code loss. Strictly blocked by Layer 2 safety policy.',
      cleanable: false,
      protectedReason: 'Protected by policy: source code, .git, and .env are never eligible for cleanup.',
    },
    {
      id: 'protected-local-db',
      name: 'Local SQLite Database (.data/)',
      category: 'privacy',
      path: dataPath,
      sizeBytes: dataStats.sizeBytes,
      fileCount: dataStats.fileCount,
      risk: 'high',
      rebuildImpact: 'Contains saved user settings, quick notes, and activity audit history.',
      cleanable: false,
      protectedReason: 'Protected user database — export or clear notes explicitly instead.',
    },
  ];

  const cleanableItems = candidates.filter((c) => c.cleanable);
  const totalBytes = cleanableItems.reduce((sum, c) => sum + c.sizeBytes, 0);
  const totalFiles = cleanableItems.reduce((sum, c) => sum + c.fileCount, 0);
  const safeBytes = cleanableItems
    .filter((c) => c.risk === 'low')
    .reduce((sum, c) => sum + c.sizeBytes, 0);
  const reviewBytes = cleanableItems
    .filter((c) => c.risk === 'medium')
    .reduce((sum, c) => sum + c.sizeBytes, 0);
  const blockedCount = candidates.filter((c) => !c.cleanable).length;

  return {
    candidates,
    totalBytes,
    totalFiles,
    safeBytes,
    reviewBytes,
    blockedCount,
  };
}

let cachedCleanupSnapshot: { data: CleanupPreviewResponse; expiresAt: number } | null = null;

export function getCachedCleanupPreview(ttlMs = 60_000): CleanupPreviewResponse {
  const now = Date.now();
  if (cachedCleanupSnapshot && cachedCleanupSnapshot.expiresAt > now) {
    return cachedCleanupSnapshot.data;
  }
  const fresh = scanCleanupCandidates();
  cachedCleanupSnapshot = { data: fresh, expiresAt: now + ttlMs };
  return fresh;
}

export function invalidateCleanupCache(): void {
  cachedCleanupSnapshot = null;
}

// Explicit static allowlist mapping candidate IDs to strictly confined paths
const ALLOWLISTED_CLEANUP_TARGETS: Record<string, { dir: string; baseBoundary: string }> = {
  'mindsparq-temp-cache': {
    dir: SAFE_SCRATCH_DIR,
    baseBoundary: path.resolve(os.tmpdir()),
  },
  'vite-prebundle-cache': {
    dir: path.resolve(WORKSPACE_ROOT, 'node_modules', '.vite'),
    baseBoundary: path.resolve(WORKSPACE_ROOT, 'node_modules'),
  },
  'dist-build-output': {
    dir: path.resolve(WORKSPACE_ROOT, 'dist'),
    baseBoundary: WORKSPACE_ROOT,
  },
};

export function executeAllowlistedCleanup(
  candidateIds: string[],
): {
  cleaned: Array<{ id: string; reclaimedBytes: number; removedFiles: number }>;
  blocked: Array<{ id: string; reason: string }>;
  totalReclaimedBytes: number;
} {
  const cleaned: Array<{ id: string; reclaimedBytes: number; removedFiles: number }> = [];
  const blocked: Array<{ id: string; reason: string }> = [];
  let totalReclaimedBytes = 0;

  for (const id of candidateIds) {
    const target = ALLOWLISTED_CLEANUP_TARGETS[id];
    if (!target) {
      blocked.push({
        id,
        reason: 'Blocked by Layer 4 safety policy: target is not in the allowlisted safe cleanup registry.',
      });
      continue;
    }

    const resolvedTarget = path.resolve(target.dir);
    const resolvedBase = path.resolve(target.baseBoundary);
    if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
      blocked.push({
        id,
        reason: 'Path confinement validation failed.',
      });
      continue;
    }

    if (!fs.existsSync(resolvedTarget)) {
      cleaned.push({ id, reclaimedBytes: 0, removedFiles: 0 });
      continue;
    }

    // Symlink & canonical realpath verification to guard against traversal or symlink swaps
    const targetStat = fs.lstatSync(resolvedTarget);
    if (targetStat.isSymbolicLink() || !targetStat.isDirectory()) {
      blocked.push({
        id,
        reason: 'Blocked: target is a symbolic link or not a regular directory.',
      });
      continue;
    }

    const canonicalBase = fs.realpathSync(resolvedBase);
    const canonicalTarget = fs.realpathSync(resolvedTarget);
    if (!canonicalTarget.startsWith(canonicalBase + path.sep)) {
      blocked.push({
        id,
        reason: 'Canonical path boundary verification failed.',
      });
      continue;
    }

    const before = measureDirSafe(canonicalTarget, 5000);
    const entries = fs.readdirSync(canonicalTarget);
    for (const entry of entries) {
      const childPath = path.resolve(canonicalTarget, entry);
      if (!childPath.startsWith(canonicalTarget + path.sep)) continue;
      try {
        const childStat = fs.lstatSync(childPath);
        if (childStat.isSymbolicLink()) continue;
        const canonicalChild = fs.realpathSync(childPath);
        if (!canonicalChild.startsWith(canonicalTarget + path.sep)) continue;
        fs.rmSync(canonicalChild, { recursive: true, force: true });
      } catch {
        // Ignore vanished entries during cleanup
      }
    }

    totalReclaimedBytes += before.sizeBytes;
    cleaned.push({
      id,
      reclaimedBytes: before.sizeBytes,
      removedFiles: before.fileCount,
    });
  }

  invalidateCleanupCache();
  return { cleaned, blocked, totalReclaimedBytes };
}

export function analyzeWorkspaceStorage(): StorageAnalysisResponse {
  const disk = readDiskStats(WORKSPACE_ROOT);
  const topEntries = fs.readdirSync(WORKSPACE_ROOT, { withFileTypes: true });
  const folders: StorageFolderEntry[] = [];

  for (const entry of topEntries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === '.git') continue;
    const full = path.join(WORKSPACE_ROOT, entry.name);
    const stats = measureDirSafe(full, entry.name === 'node_modules' ? 3500 : 1500);
    const category: StorageFolderEntry['category'] =
      entry.name === 'node_modules'
        ? 'dependencies'
        : entry.name === 'dist'
          ? 'build'
          : entry.name === '.data'
            ? 'cache'
            : entry.name === 'public'
              ? 'assets'
              : 'workspace';
    folders.push({
      name: entry.name,
      path: full,
      sizeBytes: stats.sizeBytes,
      fileCount: stats.fileCount,
      category,
    });
  }

  folders.sort((a, b) => b.sizeBytes - a.sizeBytes);

  // Scan project workspace files (excluding node_modules and .git) for largest files & real SHA-256 duplicates
  const files: StorageFileEntry[] = [];
  const sizeBuckets = new Map<number, string[]>();

  const walk = (dir: string, depth = 0) => {
    if (depth > 5 || files.length > 600) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.data') {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        try {
          const st = fs.statSync(full);
          const relPath = path.relative(WORKSPACE_ROOT, full);
          files.push({
            name: entry.name,
            path: relPath,
            sizeBytes: st.size,
            modifiedAt: st.mtime.toISOString(),
            extension: path.extname(entry.name) || 'file',
          });
          if (st.size > 0 && st.size <= 5 * 1024 * 1024) {
            const existing = sizeBuckets.get(st.size) ?? [];
            existing.push(full);
            sizeBuckets.set(st.size, existing);
          }
        } catch {
          // ignore
        }
      }
    }
  };

  walk(WORKSPACE_ROOT);

  const largestFiles = [...files].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 12);

  // Compute real SHA-256 hashes only for files sharing identical byte lengths
  const hashMap = new Map<string, { sizeBytes: number; files: string[] }>();
  for (const [sizeBytes, paths] of sizeBuckets.entries()) {
    if (paths.length < 2) continue;
    for (const p of paths) {
      try {
        const buf = fs.readFileSync(p);
        const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
        const entry = hashMap.get(hash) ?? { sizeBytes, files: [] };
        entry.files.push(path.relative(WORKSPACE_ROOT, p));
        hashMap.set(hash, entry);
      } catch {
        // ignore
      }
    }
  }

  const duplicateGroups: DuplicateGroup[] = [];
  for (const [hash, data] of hashMap.entries()) {
    if (data.files.length >= 2) {
      duplicateGroups.push({
        hash,
        sizeBytes: data.sizeBytes,
        files: data.files,
      });
    }
  }

  return {
    disk,
    folders,
    largestFiles,
    duplicateGroups,
    scannedRoot: WORKSPACE_ROOT,
    scannedAt: new Date().toISOString(),
  };
}

function probeBinaryVersion(bin: string, args: string[]): string | null {
  try {
    const out = execFileSync(bin, args, {
      encoding: 'utf8',
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return out.split('\n')[0]?.trim() || null;
  } catch {
    return null;
  }
}

export function inspectDeveloperEnvironment(): DeveloperToolchainItem[] {
  const npmCachePath = path.join(os.homedir(), '.npm');
  const pipCachePath = path.join(os.homedir(), '.cache', 'pip');
  const cargoCachePath = path.join(os.homedir(), '.cargo');
  const gradleCachePath = path.join(os.homedir(), '.gradle', 'caches');
  const pubCachePath = path.join(os.homedir(), '.pub-cache');

  const nodeVersion = process.version;
  const npmVersion = probeBinaryVersion('npm', ['--version']);
  const gitVersion = probeBinaryVersion('git', ['--version']);
  const pythonVersion = probeBinaryVersion('python3', ['--version']);
  const cargoVersion = probeBinaryVersion('cargo', ['--version']);
  const flutterVersion = probeBinaryVersion('flutter', ['--version']);
  const dockerVersion = probeBinaryVersion('docker', ['--version']);

  return [
    {
      id: 'nodejs',
      name: 'Node.js & npm',
      installed: true,
      version: npmVersion ? `${nodeVersion} · npm ${npmVersion}` : nodeVersion,
      cachePath: npmCachePath,
      cacheSizeBytes: measureDirSafe(npmCachePath, 1500).sizeBytes,
      status: 'ready',
      notes: 'Active workspace runtime. Inspect .vite cache in System Cleaner before clearing.',
    },
    {
      id: 'git',
      name: 'Git Repository Toolchain',
      installed: Boolean(gitVersion),
      version: gitVersion,
      cachePath: null,
      cacheSizeBytes: 0,
      status: gitVersion ? 'ready' : 'not-installed',
      notes: 'Repository metadata (.git) is strictly protected from cleanup routines.',
    },
    {
      id: 'python',
      name: 'Python & pip',
      installed: Boolean(pythonVersion),
      version: pythonVersion,
      cachePath: fs.existsSync(pipCachePath) ? pipCachePath : null,
      cacheSizeBytes: measureDirSafe(pipCachePath, 1000).sizeBytes,
      status: pythonVersion ? 'ready' : 'not-installed',
      notes: 'Checks local pip wheel cache without touching virtual environments.',
    },
    {
      id: 'rust',
      name: 'Rust & Cargo',
      installed: Boolean(cargoVersion),
      version: cargoVersion,
      cachePath: fs.existsSync(cargoCachePath) ? cargoCachePath : null,
      cacheSizeBytes: measureDirSafe(cargoCachePath, 1000).sizeBytes,
      status: cargoVersion ? 'ready' : 'not-installed',
      notes: 'Core language for MindSparQ Tauri 2 native desktop engine.',
    },
    {
      id: 'flutter-gradle',
      name: 'Flutter, Dart & Gradle',
      installed: Boolean(flutterVersion),
      version: flutterVersion,
      cachePath: fs.existsSync(gradleCachePath)
        ? gradleCachePath
        : fs.existsSync(pubCachePath)
          ? pubCachePath
          : null,
      cacheSizeBytes:
        measureDirSafe(gradleCachePath, 500).sizeBytes +
        measureDirSafe(pubCachePath, 500).sizeBytes,
      status: flutterVersion ? 'ready' : 'native-required',
      notes: 'Full Android SDK / Gradle / ADB device inspection activates in local desktop runtime.',
    },
    {
      id: 'docker',
      name: 'Docker Engine',
      installed: Boolean(dockerVersion),
      version: dockerVersion,
      cachePath: null,
      cacheSizeBytes: 0,
      status: dockerVersion ? 'ready' : 'native-required',
      notes: 'Container & dangling image pruning requires local Docker daemon socket access.',
    },
  ];
}

export function getSecurityPosture(metrics: SystemMetricsSnapshot): SecurityCheckItem[] {
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  const nonInternalIfaces = metrics.networkInterfaces.filter((n) => !n.internal);

  return [
    {
      id: 'command-allowlist',
      title: 'Strict Command Allowlist & Zero Arbitrary Shell Execution',
      category: 'runtime',
      status: 'verified',
      detail: 'All system telemetry reads /proc and Node OS APIs directly without shell interpolation.',
      recommendation: 'Keep privileged native operations behind explicit OS elevation dialogs in Tauri.',
    },
    {
      id: 'path-confinement',
      title: 'Cleanup Path Confinement & Source Protection',
      category: 'permissions',
      status: 'verified',
      detail: 'Only allowlisted cache directories pass path.resolve boundary checks; src/, .git, and .data are blocked.',
      recommendation: 'Always inspect the Layer 3 Cleanup Preview before authorizing file removal.',
    },
    {
      id: 'server-api-boundary',
      title: 'Server-Side AI Secret Boundary',
      category: 'privacy',
      status: hasGeminiKey ? 'verified' : 'review',
      detail: hasGeminiKey
        ? 'Gemini API credentials are isolated exclusively in server process memory.'
        : 'Server-side boundary is active, though GEMINI_API_KEY is not currently configured in runtime secrets.',
      recommendation: 'Manage AI keys exclusively in host environment secrets — never in browser storage.',
    },
    {
      id: 'network-exposure',
      title: 'Active Host Network Interfaces',
      category: 'network',
      status: 'verified',
      detail: `${nonInternalIfaces.length} external interface address(es) detected across ${metrics.networkInterfaces.length} total bindings.`,
      recommendation: 'Audit open listening ports regularly via the Developer & Security modules.',
    },
    {
      id: 'os-defender-bridge',
      title: 'Native Firewall & Antivirus Status Bridge',
      category: 'native',
      status: 'native-required',
      detail: 'Windows Defender, Linux UFW/AppArmor, and macOS Gatekeeper status require local native permissions.',
      recommendation: 'Connect MindSparQ Desktop (Tauri 2) to read real OS firewall and antivirus states.',
    },
  ];
}

export function deriveSmartNotifications(
  metrics: SystemMetricsSnapshot,
  cleanup: CleanupPreviewResponse,
): SmartNotification[] {
  const now = metrics.timestamp;
  const list: SmartNotification[] = [];

  if (metrics.memory.usagePercent >= 80) {
    list.push({
      id: 'ram-high',
      priority: 'critical',
      title: 'Elevated Memory Pressure Detected',
      message: `RAM utilization is currently at ${metrics.memory.usagePercent}% (${(metrics.memory.usedBytes / 1024 ** 3).toFixed(1)} GB used).`,
      recommendation: 'Review top memory-consuming processes in Performance Monitor.',
      actionModule: 'performance',
      timestamp: now,
      read: false,
    });
  } else if (metrics.memory.usagePercent >= 65) {
    list.push({
      id: 'ram-moderate',
      priority: 'warning',
      title: 'Moderate Memory Utilization',
      message: `Memory usage reached ${metrics.memory.usagePercent}%.`,
      recommendation: 'Run a Smart Boost analysis or inspect active background processes.',
      actionModule: 'home',
      timestamp: now,
      read: false,
    });
  }

  if (metrics.storage.usagePercent >= 85) {
    list.push({
      id: 'disk-low',
      priority: 'critical',
      title: 'Low Free Disk Capacity',
      message: `Primary volume (${metrics.storage.mount}) is ${metrics.storage.usagePercent}% full.`,
      recommendation: 'Open Storage Analyzer to inspect large files and duplicate groups.',
      actionModule: 'storage',
      timestamp: now,
      read: false,
    });
  }

  if (cleanup.totalBytes > 1024 * 1024) {
    list.push({
      id: 'cleanup-ready',
      priority: 'info',
      title: 'Reclaimable Cache Detected',
      message: `${(cleanup.totalBytes / 1024 ** 2).toFixed(1)} MB of allowlisted cache files are available for review.`,
      recommendation: 'Preview candidates in System Cleaner before confirming removal.',
      actionModule: 'cleaner',
      timestamp: now,
      read: false,
    });
  }

  if (list.length === 0) {
    list.push({
      id: 'system-nominal',
      priority: 'info',
      title: 'Host Telemetry Nominal',
      message: `CPU at ${metrics.cpu.usagePercent}%, RAM at ${metrics.memory.usagePercent}%, Storage at ${metrics.storage.usagePercent}%.`,
      recommendation: 'Use AI Diagnostics for calibrated risk triage or deep root-cause checks anytime.',
      actionModule: 'ai',
      timestamp: now,
      read: false,
    });
  }

  return list;
}

export function listWorkspacePackages(): Array<{
  name: string;
  version: string;
  source: string;
  scope: 'runtime' | 'dev';
}> {
  try {
    const pkgPath = path.join(WORKSPACE_ROOT, 'package.json');
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const items: Array<{ name: string; version: string; source: string; scope: 'runtime' | 'dev' }> = [];
    for (const [name, version] of Object.entries(raw.dependencies ?? {})) {
      items.push({ name, version, source: 'npm (workspace)', scope: 'runtime' });
    }
    for (const [name, version] of Object.entries(raw.devDependencies ?? {})) {
      items.push({ name, version, source: 'npm (workspace)', scope: 'dev' });
    }
    return items.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}
