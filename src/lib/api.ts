import type {
  ActivityLogEntry,
  AiDiagnosisResponse,
  AppSettings,
  CleanupPreviewResponse,
  DeveloperToolchainItem,
  NetworkInterfaceSummary,
  ProcessInfo,
  QuickNote,
  SecurityCheckItem,
  SmartNotification,
  StorageAnalysisResponse,
  SystemMetricsSnapshot,
  SystemTriageResponse,
} from '../shared/types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'MindSparQ-UI',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function downloadDiagnosticsReport(
  format: 'json' | 'csv',
): Promise<{ filename: string; bytes: number }> {
  const res = await fetch(`/api/reports/export?format=${format}`, {
    method: 'GET',
    headers: { 'X-Requested-With': 'MindSparQ-UI' },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || `mindsparq-diagnostics.${format}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { filename, bytes: blob.size };
}

export const api = {
  getMetrics: () =>
    requestJson<{
      metrics: SystemMetricsSnapshot;
      history: Array<{
        timestamp: string;
        cpuPercent: number;
        ramPercent: number;
        diskPercent: number;
      }>;
      notifications: SmartNotification[];
    }>('/api/system/metrics'),

  getProcesses: (limit = 40) =>
    requestJson<{ processes: ProcessInfo[]; platform: string; readOnlyNotice: boolean }>(
      `/api/system/processes?limit=${limit}`,
    ),

  getStorage: () => requestJson<StorageAnalysisResponse>('/api/system/storage'),

  scanCleaner: () => requestJson<CleanupPreviewResponse>('/api/system/cleaner/scan'),

  executeCleaner: (candidateIds: string[]) =>
    requestJson<{
      result: {
        cleaned: Array<{ id: string; reclaimedBytes: number; removedFiles: number }>;
        blocked: Array<{ id: string; reason: string }>;
        totalReclaimedBytes: number;
      };
      refreshed: CleanupPreviewResponse;
    }>('/api/system/cleaner/execute', {
      method: 'POST',
      body: JSON.stringify({ candidateIds, confirmed: true }),
    }),

  getDeveloper: () => requestJson<{ toolchains: DeveloperToolchainItem[] }>('/api/system/developer'),

  getSecurity: () =>
    requestJson<{
      checks: SecurityCheckItem[];
      networkInterfaces: NetworkInterfaceSummary[];
    }>('/api/system/security'),

  getPackages: () =>
    requestJson<{
      packages: Array<{ name: string; version: string; source: string; scope: 'runtime' | 'dev' }>;
    }>('/api/system/packages'),

  getActivity: (limit = 50) =>
    requestJson<{ logs: ActivityLogEntry[] }>(`/api/activity?limit=${limit}`),

  getSettings: () => requestJson<{ settings: AppSettings }>('/api/settings'),

  saveSettings: (settings: AppSettings) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  getNotes: () => requestJson<{ notes: QuickNote[] }>('/api/notes'),

  createNote: (title: string, content: string) =>
    requestJson<{ note: QuickNote }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    }),

  deleteNote: (id: number) =>
    requestJson<{ deleted: boolean }>(`/api/notes/${id}`, {
      method: 'DELETE',
    }),

  runTriage: (payload: {
    mode: 'system' | 'cleanup' | 'custom';
    candidateId?: string;
    customText?: string;
  }) =>
    requestJson<{ triage: SystemTriageResponse }>('/api/ai/triage', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runDiagnosis: (payload: { question: string; mode: 'high-thinking' | 'fast' }) =>
    requestJson<{ report: AiDiagnosisResponse }>('/api/ai/diagnose', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
