import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { extractApiError, runDecisionTriage, runDeepSystemDiagnosis } from './server/aiEngine.ts';
import {
  createQuickNote,
  deleteQuickNote,
  getStoredSettings,
  insertActivityLog,
  listActivityLogs,
  listMetricsHistory,
  listQuickNotes,
  recordMetricsSample,
  saveStoredSettings,
} from './server/db.ts';
import {
  analyzeWorkspaceStorage,
  deriveSmartNotifications,
  executeAllowlistedCleanup,
  getCachedCleanupPreview,
  getLiveProcesses,
  getSecurityPosture,
  getSystemMetricsSnapshot,
  inspectDeveloperEnvironment,
  listWorkspacePackages,
  scanCleanupCandidates,
} from './server/systemEngine.ts';
import { DEFAULT_SETTINGS } from './src/shared/registry.ts';
import type { AppSettings, PowerProfile } from './src/shared/types.ts';

function csvEscapeCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function validateSettingsPayload(raw: unknown): AppSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const theme = obj.theme === 'dark' ? 'dark' : obj.theme === 'light' ? 'light' : null;
  const pollingIntervalMs = Number(obj.pollingIntervalMs);
  const reducedMotion = typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : null;
  if (!theme || !Number.isFinite(pollingIntervalMs) || reducedMotion === null) return null;

  const clampedPolling = Math.max(1500, Math.min(60000, Math.round(pollingIntervalMs)));

  const fabRaw = (obj.fab && typeof obj.fab === 'object' ? obj.fab : {}) as Record<string, unknown>;
  const shape = fabRaw.shape === 'rounded-square' ? 'rounded-square' : 'circle';
  const rawOpacity = Number(fabRaw.opacity);
  const opacity = Number.isFinite(rawOpacity) ? Math.max(0.35, Math.min(1, rawOpacity)) : 0.96;
  const allowedShortcuts = new Set(['Alt+M', 'Ctrl+Shift+M', 'Alt+Space']);
  const shortcut =
    typeof fabRaw.shortcut === 'string' && allowedShortcuts.has(fabRaw.shortcut)
      ? fabRaw.shortcut
      : 'Alt+M';

  let position: { x: number; y: number } | null = null;
  if (fabRaw.position && typeof fabRaw.position === 'object') {
    const p = fabRaw.position as Record<string, unknown>;
    const x = Number(p.x);
    const y = Number(p.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      position = {
        x: Math.max(0, Math.min(10000, Math.round(x))),
        y: Math.max(0, Math.min(10000, Math.round(y))),
      };
    }
  }

  const powerRaw = (obj.power && typeof obj.power === 'object' ? obj.power : {}) as Record<string, unknown>;
  const validProfiles = new Set<PowerProfile>(['power-saver', 'balanced', 'performance']);
  const profile: PowerProfile =
    typeof powerRaw.profile === 'string' && validProfiles.has(powerRaw.profile as PowerProfile)
      ? (powerRaw.profile as PowerProfile)
      : DEFAULT_SETTINGS.power.profile;

  const prevPoll = Number(powerRaw.previousPollingMs);

  return {
    theme,
    pollingIntervalMs: clampedPolling,
    reducedMotion,
    power: {
      batterySaverEnabled: Boolean(powerRaw.batterySaverEnabled),
      profile,
      previousPollingMs: Number.isFinite(prevPoll)
        ? Math.max(1500, Math.min(60000, Math.round(prevPoll)))
        : DEFAULT_SETTINGS.power.previousPollingMs,
      previousReducedMotion: Boolean(powerRaw.previousReducedMotion),
    },
    fab: {
      visible: typeof fabRaw.visible === 'boolean' ? fabRaw.visible : true,
      shape,
      opacity,
      alwaysOnTop: Boolean(fabRaw.alwaysOnTop),
      autoHide: Boolean(fabRaw.autoHide),
      startupLaunch: Boolean(fabRaw.startupLaunch),
      shortcut,
      position,
    },
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Same-origin / explicit UI header guard for state-mutating API endpoints
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const requestedWith = req.get('x-requested-with');
    const origin = req.get('origin');
    const host = req.get('x-forwarded-host') || req.get('host');
    if (requestedWith === 'MindSparQ-UI') {
      next();
      return;
    }
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost === host) {
          next();
          return;
        }
      } catch {
        // invalid origin header
      }
    }
    res.status(403).json({ error: 'Cross-origin mutation blocked by MindSparQ security policy.' });
  });

  // Live telemetry + local SQLite history + derived alerts (decoupled from heavy filesystem scans)
  app.get('/api/system/metrics', (_req, res) => {
    try {
      const metrics = getSystemMetricsSnapshot();
      recordMetricsSample(
        metrics.cpu.usagePercent,
        metrics.memory.usagePercent,
        metrics.storage.usagePercent,
      );
      const history = listMetricsHistory(24);
      const cleanup = getCachedCleanupPreview(60_000);
      const notifications = deriveSmartNotifications(metrics, cleanup);
      res.json({ metrics, history, notifications });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Metrics error' });
    }
  });

  // Export formatted JSON or CSV system telemetry history + diagnostics/activity logs
  app.get('/api/reports/export', (req, res) => {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const metrics = getSystemMetricsSnapshot();
      const settings = getStoredSettings();
      const history = listMetricsHistory(120);
      const logs = listActivityLogs(200);
      const generatedAt = new Date().toISOString();
      const dateStamp = generatedAt.slice(0, 19).replace(/[:T]/g, '-');

      insertActivityLog({
        module: 'Diagnostics Export',
        action: `Exported ${format.toUpperCase()} Report`,
        target: `${history.length} telemetry samples, ${logs.length} logs`,
        reclaimedBytes: 0,
        status: 'success',
        details: `Generated formatted ${format.toUpperCase()} telemetry & diagnostics bundle.`,
      });

      if (format === 'json') {
        const payload = {
          reportTitle: 'MindSparQ Universal Control Center — Telemetry & Diagnostics Report',
          generatedAt,
          powerProfile: settings.power.profile,
          batterySaverEnabled: settings.power.batterySaverEnabled,
          hostSnapshot: metrics,
          telemetryHistory: history,
          diagnosticsAndActivityLogs: logs,
        };
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="mindsparq-diagnostics-${dateStamp}.json"`,
        );
        res.send(JSON.stringify(payload, null, 2));
        return;
      }

      const lines: string[] = [];
      lines.push('# MindSparQ Universal Control Center — Telemetry & Diagnostics Report');
      lines.push(`Generated At,${csvEscapeCell(generatedAt)}`);
      lines.push(`Hostname,${csvEscapeCell(metrics.hostname)}`);
      lines.push(`Platform,${csvEscapeCell(`${metrics.platform} ${metrics.release} (${metrics.arch})`)}`);
      lines.push(`Power Profile,${csvEscapeCell(settings.power.profile)}`);
      lines.push(`Battery Saver,${csvEscapeCell(settings.power.batterySaverEnabled ? 'Enabled' : 'Disabled')}`);
      lines.push('');
      lines.push('SECTION,TELEMETRY_HISTORY');
      lines.push('Timestamp,CPU_Percent,RAM_Percent,Disk_Percent');
      for (const sample of history) {
        lines.push(
          [
            csvEscapeCell(sample.timestamp),
            csvEscapeCell(sample.cpuPercent),
            csvEscapeCell(sample.ramPercent),
            csvEscapeCell(sample.diskPercent),
          ].join(','),
        );
      }
      lines.push('');
      lines.push('SECTION,DIAGNOSTICS_AND_ACTIVITY_LOGS');
      lines.push('ID,Timestamp,Module,Action,Target,Status,Reclaimed_Bytes,Details');
      for (const log of logs) {
        lines.push(
          [
            csvEscapeCell(log.id),
            csvEscapeCell(log.timestamp),
            csvEscapeCell(log.module),
            csvEscapeCell(log.action),
            csvEscapeCell(log.target),
            csvEscapeCell(log.status),
            csvEscapeCell(log.reclaimedBytes),
            csvEscapeCell(log.details),
          ].join(','),
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mindsparq-diagnostics-${dateStamp}.csv"`,
      );
      res.send(lines.join('\n'));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Report export failed' });
    }
  });

  // Live read-only process list from /proc
  app.get('/api/system/processes', (req, res) => {
    try {
      const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 40));
      const processes = getLiveProcesses(limit);
      res.json({ processes, platform: process.platform, readOnlyNotice: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Process inspection error' });
    }
  });

  // Live storage & SHA-256 duplicate analyzer
  app.get('/api/system/storage', (_req, res) => {
    try {
      const analysis = analyzeWorkspaceStorage();
      res.json(analysis);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Storage analysis error' });
    }
  });

  // Layer 1 & 2: Read-only cleaner scan & risk classification
  app.get('/api/system/cleaner/scan', (_req, res) => {
    try {
      const preview = scanCleanupCandidates();
      res.json(preview);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Cleanup scan error' });
    }
  });

  // Layer 4 & 5: Confirmed allowlisted cleanup execution + SQLite audit log
  app.post('/api/system/cleaner/execute', (req, res) => {
    try {
      const body = req.body as { candidateIds?: unknown; confirmed?: unknown };
      if (body.confirmed !== true) {
        res.status(400).json({
          error: 'Explicit user confirmation is required before executing any cleanup action.',
        });
        return;
      }
      if (!Array.isArray(body.candidateIds) || body.candidateIds.length === 0) {
        res.status(400).json({ error: 'Select at least one cleanup candidate.' });
        return;
      }
      const ids = body.candidateIds.filter((id): id is string => typeof id === 'string');
      const result = executeAllowlistedCleanup(ids);

      for (const item of result.cleaned) {
        insertActivityLog({
          module: 'System Cleaner',
          action: 'Safe Cache Cleanup',
          target: item.id,
          reclaimedBytes: item.reclaimedBytes,
          status: 'success',
          details: `Removed ${item.removedFiles} file(s) from allowlisted target.`,
        });
      }
      for (const blockedItem of result.blocked) {
        insertActivityLog({
          module: 'System Cleaner',
          action: 'Cleanup Blocked',
          target: blockedItem.id,
          reclaimedBytes: 0,
          status: 'blocked',
          details: blockedItem.reason,
        });
      }

      const refreshed = scanCleanupCandidates();
      res.json({ result, refreshed });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Cleanup execution error' });
    }
  });

  // Developer toolchains & caches
  app.get('/api/system/developer', (_req, res) => {
    try {
      const toolchains = inspectDeveloperEnvironment();
      res.json({ toolchains });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Developer probe error' });
    }
  });

  // Security posture
  app.get('/api/system/security', (_req, res) => {
    try {
      const metrics = getSystemMetricsSnapshot();
      const checks = getSecurityPosture(metrics);
      res.json({ checks, networkInterfaces: metrics.networkInterfaces });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Security audit error' });
    }
  });

  // Workspace packages (honest inventory alongside native OS package manager contracts)
  app.get('/api/system/packages', (_req, res) => {
    try {
      const packages = listWorkspacePackages();
      res.json({ packages });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Package read error' });
    }
  });

  // Activity audit history (SQLite)
  app.get('/api/activity', (req, res) => {
    try {
      const limit = Number(req.query.limit) || 50;
      res.json({ logs: listActivityLogs(limit) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Activity log error' });
    }
  });

  // Settings persistence (SQLite)
  app.get('/api/settings', (_req, res) => {
    try {
      res.json({ settings: getStoredSettings() });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Settings load error' });
    }
  });

  app.put('/api/settings', (req, res) => {
    try {
      const validated = validateSettingsPayload(req.body);
      if (!validated) {
        res.status(400).json({ error: 'Invalid settings schema or out-of-range parameters.' });
        return;
      }
      const saved = saveStoredSettings(validated);
      res.json({ settings: saved });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Settings save error' });
    }
  });

  // Quick Notes persistence (SQLite)
  app.get('/api/notes', (_req, res) => {
    try {
      res.json({ notes: listQuickNotes() });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Notes load error' });
    }
  });

  app.post('/api/notes', (req, res) => {
    try {
      const body = req.body as { title?: unknown; content?: unknown };
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 4000) : '';
      if (!title || !content) {
        res.status(400).json({ error: 'Both title and note content are required.' });
        return;
      }
      const note = createQuickNote(title, content);
      res.status(201).json({ note });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Note creation error' });
    }
  });

  app.delete('/api/notes/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid note ID.' });
        return;
      }
      const deleted = deleteQuickNote(id);
      res.json({ deleted });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Note delete error' });
    }
  });

  // Gemini Decision 1 calibrated triage endpoint (noul + choice + score)
  app.post('/api/ai/triage', async (req, res) => {
    try {
      const body = req.body as {
        mode?: 'system' | 'cleanup' | 'custom';
        candidateId?: string;
        customText?: string;
      };
      const mode = body.mode === 'cleanup' || body.mode === 'custom' ? body.mode : 'system';

      if (mode === 'cleanup') {
        const preview = scanCleanupCandidates();
        const candidate = preview.candidates.find((c) => c.id === body.candidateId);
        if (!candidate) {
          res.status(404).json({ error: 'Cleanup candidate not found.' });
          return;
        }
        const triage = await runDecisionTriage({ mode: 'cleanup', candidate });
        insertActivityLog({
          module: 'AI Triage',
          action: 'Decision 1 Candidate Risk Check',
          target: candidate.name,
          reclaimedBytes: 0,
          status: 'success',
          details: `Safe P=${Math.round(triage.noul.answer.probability * 100)}% · Category=${triage.choice.answer.choice}`,
        });
        res.json({ triage });
        return;
      }

      if (mode === 'custom') {
        const triage = await runDecisionTriage({ mode: 'custom', customText: body.customText });
        insertActivityLog({
          module: 'AI Triage',
          action: 'Decision 1 Custom Triage',
          target: triage.choice.answer.choice,
          reclaimedBytes: 0,
          status: 'success',
          details: `Urgency=${triage.score.answer.score.toFixed(2)}/${triage.score.answer.maxIndex}`,
        });
        res.json({ triage });
        return;
      }

      const metrics = getSystemMetricsSnapshot();
      const processes = getLiveProcesses(15);
      const triage = await runDecisionTriage({ mode: 'system', metrics, processes });
      insertActivityLog({
        module: 'AI Triage',
        action: 'Decision 1 System Health Triage',
        target: triage.choice.answer.choice,
        reclaimedBytes: 0,
        status: 'success',
        details: `Pressure=${triage.score.answer.score.toFixed(2)}/${triage.score.answer.maxIndex}`,
      });
      res.json({ triage });
    } catch (error) {
      const mapped = extractApiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Gemini 4 Carbon High-Thinking (ThinkingLevel.HIGH) deep system diagnosis endpoint
  app.post('/api/ai/diagnose', async (req, res) => {
    try {
      const body = req.body as { question?: string; mode?: 'high-thinking' | 'fast' };
      const metrics = getSystemMetricsSnapshot();
      const processes = getLiveProcesses(15);
      const cleanup = scanCleanupCandidates();

      const report = await runDeepSystemDiagnosis({
        question: typeof body.question === 'string' ? body.question : '',
        mode: body.mode === 'fast' ? 'fast' : 'high-thinking',
        metrics,
        processes,
        cleanupSummary: {
          totalBytes: cleanup.totalBytes,
          safeBytes: cleanup.safeBytes,
          candidateCount: cleanup.candidates.length,
        },
      });

      insertActivityLog({
        module: 'AI Assistant',
        action: report.thinkingLevel === 'HIGH' ? 'Deep Thinking Diagnosis' : 'Fast System Diagnosis',
        target: report.model,
        reclaimedBytes: 0,
        status: 'success',
        details: report.summary.slice(0, 140),
      });

      res.json({ report });
    } catch (error) {
      const mapped = extractApiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MindSparQ Universal Control Center listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MindSparQ server:', err);
  process.exit(1);
});
