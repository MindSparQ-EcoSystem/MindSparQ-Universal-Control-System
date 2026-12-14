import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS } from '../src/shared/registry.ts';
import type { ActivityLogEntry, AppSettings, QuickNote } from '../src/shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'mindsparq.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    module TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    reclaimed_bytes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    details TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS metrics_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    cpu_percent REAL NOT NULL,
    ram_percent REAL NOT NULL,
    disk_percent REAL NOT NULL
  );
`);

export function getStoredSettings(): AppSettings {
  const stmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const row = stmt.get('app_settings') as { value: string } | undefined;
  if (!row) {
    saveStoredSettings(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      power: {
        ...DEFAULT_SETTINGS.power,
        ...(parsed.power ?? {}),
      },
      fab: {
        ...DEFAULT_SETTINGS.fab,
        ...(parsed.fab ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveStoredSettings(next: AppSettings): AppSettings {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  );
  stmt.run('app_settings', JSON.stringify(next), now);
  return next;
}

function sanitizeLogText(text: string): string {
  return text
    .replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .slice(0, 500);
}

export function insertActivityLog(entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>): ActivityLogEntry {
  const timestamp = new Date().toISOString();
  const safeTarget = sanitizeLogText(entry.target);
  const safeDetails = sanitizeLogText(entry.details);
  const stmt = db.prepare(
    'INSERT INTO activity_logs (timestamp, module, action, target, reclaimed_bytes, status, details) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const result = stmt.run(
    timestamp,
    entry.module,
    entry.action,
    safeTarget,
    entry.reclaimedBytes,
    entry.status,
    safeDetails,
  );
  return {
    id: Number(result.lastInsertRowid),
    timestamp,
    ...entry,
    target: safeTarget,
    details: safeDetails,
  };
}

export function listActivityLogs(limit = 50): ActivityLogEntry[] {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const stmt = db.prepare(
    'SELECT id, timestamp, module, action, target, reclaimed_bytes, status, details FROM activity_logs ORDER BY id DESC LIMIT ?',
  );
  const rows = stmt.all(safeLimit) as Array<{
    id: number;
    timestamp: string;
    module: string;
    action: string;
    target: string;
    reclaimed_bytes: number;
    status: 'success' | 'blocked' | 'error';
    details: string;
  }>;
  return rows.map((row) => ({
    id: row.id,
    timestamp: row.timestamp,
    module: row.module,
    action: row.action,
    target: row.target,
    reclaimedBytes: row.reclaimed_bytes,
    status: row.status,
    details: row.details,
  }));
}

export function recordMetricsSample(cpuPercent: number, ramPercent: number, diskPercent: number): void {
  const now = new Date().toISOString();
  const insert = db.prepare(
    'INSERT INTO metrics_history (timestamp, cpu_percent, ram_percent, disk_percent) VALUES (?, ?, ?, ?)',
  );
  insert.run(now, cpuPercent, ramPercent, diskPercent);
  // Keep latest 120 samples in local SQLite to stay lightweight
  db.exec(
    'DELETE FROM metrics_history WHERE id NOT IN (SELECT id FROM metrics_history ORDER BY id DESC LIMIT 120)',
  );
}

export function listMetricsHistory(limit = 30): Array<{
  timestamp: string;
  cpuPercent: number;
  ramPercent: number;
  diskPercent: number;
}> {
  const safeLimit = Math.max(1, Math.min(120, Math.floor(limit)));
  const stmt = db.prepare(
    'SELECT timestamp, cpu_percent, ram_percent, disk_percent FROM metrics_history ORDER BY id DESC LIMIT ?',
  );
  const rows = stmt.all(safeLimit) as Array<{
    timestamp: string;
    cpu_percent: number;
    ram_percent: number;
    disk_percent: number;
  }>;
  return rows.reverse().map((r) => ({
    timestamp: r.timestamp,
    cpuPercent: r.cpu_percent,
    ramPercent: r.ram_percent,
    diskPercent: r.disk_percent,
  }));
}

export function listQuickNotes(): QuickNote[] {
  const stmt = db.prepare('SELECT id, title, content, updated_at FROM notes ORDER BY id DESC LIMIT 50');
  const rows = stmt.all() as Array<{ id: number; title: string; content: string; updated_at: string }>;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    updatedAt: r.updated_at,
  }));
}

export function createQuickNote(title: string, content: string): QuickNote {
  const now = new Date().toISOString();
  const stmt = db.prepare('INSERT INTO notes (title, content, updated_at) VALUES (?, ?, ?)');
  const res = stmt.run(title, content, now);
  return {
    id: Number(res.lastInsertRowid),
    title,
    content,
    updatedAt: now,
  };
}

export function deleteQuickNote(id: number): boolean {
  const stmt = db.prepare('DELETE FROM notes WHERE id = ?');
  const res = stmt.run(id);
  return Number(res.changes) > 0;
}
