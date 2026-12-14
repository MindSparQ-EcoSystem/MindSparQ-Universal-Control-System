import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AiDiagnosisResponse,
  CleanupCandidate,
  NavModuleId,
  ProcessInfo,
  SystemMetricsSnapshot,
  SystemTriageResponse,
} from '../src/shared/types.ts';

function requireApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    const err = new Error(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Add an API key to run live AI diagnostics.',
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return key;
}

function getStandardAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: requireApiKey(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDecisionsAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: requireApiKey(),
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractApiError(error: unknown): { status: number; message: string } {
  if (error && typeof error === 'object') {
    const errObj = error as {
      status?: number;
      statusCode?: number;
      message?: string;
    };
    const status = errObj.statusCode || errObj.status || 500;
    const rawMsg = errObj.message || 'Upstream Gemini API request failed.';

    if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message:
          'Quota limit reached (429 RESOURCE_EXHAUSTED). Deep thinking with Gemini 4 Carbon requires a billing-enabled API key in Settings > Secrets, or switch to Fast mode.',
      };
    }
    if (status === 403 || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
      return {
        status: 403,
        message:
          'API key permission denied or invalid. Verify your selected API key in Settings > Secrets.',
      };
    }
    if (status === 400 && rawMsg.toLowerCase().includes('safety')) {
      return {
        status: 400,
        message: 'Input was blocked by Gemini safety policy. Revise the input and try again.',
      };
    }
    return { status: status >= 400 && status < 600 ? status : 500, message: rawMsg };
  }
  return { status: 500, message: 'Unexpected server error while calling Gemini API.' };
}

export async function runDecisionTriage(params: {
  mode: 'system' | 'cleanup' | 'custom';
  metrics?: SystemMetricsSnapshot;
  processes?: ProcessInfo[];
  candidate?: CleanupCandidate;
  customText?: string;
}): Promise<SystemTriageResponse> {
  const decisionsAi = getDecisionsAiClient();

  if (params.mode === 'cleanup' && params.candidate) {
    const payload = {
      name: params.candidate.name,
      category: params.candidate.category,
      path: params.candidate.path,
      sizeBytes: params.candidate.sizeBytes,
      fileCount: params.candidate.fileCount,
      rebuildImpact: params.candidate.rebuildImpact,
      protectedReason: params.candidate.protectedReason ?? null,
    };

    const riskCriteria = [
      'Low risk: safe temporary or cache files that regenerate automatically with zero data loss.',
      'Medium risk: build output or developer cache requiring rebuild or re-download.',
      'High risk: user configuration, personal data, or local database files.',
      'Critical risk: source code, version control, environment secrets, or OS-critical files — must block.',
    ];

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: [
        {
          type: 'text',
          text: `Evaluate this MindSparQ cleanup candidate JSON:\n${JSON.stringify(payload)}`,
        },
      ],
      questions: {
        is_safe_to_clean: {
          type: 'noul',
          instructions:
            'Is this directory or artifact safe to clean without losing personal data, source code, or breaking the OS?',
          criteria: {
            true_description: 'Temporary files, disposable build caches, or pre-bundled caches that safely regenerate.',
            false_description: 'Source code, databases, user documents, secrets, or protected system files.',
          },
        },
        cleanup_category: {
          type: 'choice',
          instructions: 'Which cleanup policy category best matches this item?',
          criteria: {
            temp_junk: 'Disposable temporary artifacts or scratch files.',
            dev_cache: 'Developer toolchain or bundler cache (Vite, npm, Gradle, Cargo, dist).',
            privacy_trace: 'History, logs, or local telemetry traces.',
            protected_user_data: 'User databases, personal notes, documents, or app state.',
            system_critical: 'Source code, version control, secrets, or core OS directories.',
          },
        },
        risk_severity: {
          type: 'score',
          instructions: 'Rate the deletion risk severity of this candidate on the ordered safety rubric.',
          criteria: riskCriteria,
        },
      },
    });

    const noulAns = result.answers?.is_safe_to_clean;
    const choiceAns = result.answers?.cleanup_category;
    const scoreAns = result.answers?.risk_severity;

    if (noulAns?.type !== 'noul' || choiceAns?.type !== 'choice' || scoreAns?.type !== 'score') {
      const err = new Error('Incomplete calibrated decision response from Gemini Decision 1.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 502;
      throw err;
    }

    const topLevelKey = Object.entries(scoreAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];

    return {
      model: 'gemini-decision-1',
      evaluatedAt: new Date().toISOString(),
      mode: 'cleanup',
      inputSummary: `${params.candidate.name} (${params.candidate.path})`,
      noul: {
        key: 'is_safe_to_clean',
        label: 'Safe to clean without data loss?',
        answer: {
          probability: noulAns.noul,
          confidence: noulAns.confidence,
          verdict: noulAns.noul >= 0.5,
        },
      },
      choice: {
        key: 'cleanup_category',
        label: 'Classified Cleanup Policy',
        answer: {
          choice: choiceAns.choice,
          confidence: choiceAns.confidence,
          probabilities: choiceAns.probabilities,
        },
      },
      score: {
        key: 'risk_severity',
        label: 'Deletion Risk Severity',
        answer: {
          score: scoreAns.score,
          normalized: scoreAns.score / (riskCriteria.length - 1),
          maxIndex: riskCriteria.length - 1,
          topLevelLabel: topLevelKey ? scoreAns.legend[topLevelKey] ?? '' : '',
          confidence: scoreAns.confidence,
          probabilities: scoreAns.probabilities,
          legend: scoreAns.legend,
        },
      },
    };
  }

  if (params.mode === 'custom') {
    const cleanInput = (params.customText ?? '').trim().slice(0, 4000);
    if (!cleanInput) {
      const err = new Error('Please provide a process, file path, warning, or system symptom to triage.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }

    const severityCriteria = [
      'Informational: routine system behavior, no user action required.',
      'Minor: low-impact cache or background overhead worth reviewing later.',
      'Moderate: noticeable resource contention or storage clutter requiring optimization.',
      'High: active bottleneck, suspicious startup item, or risky file modification.',
      'Critical: severe instability, system-critical protection risk, or immediate failure threat.',
    ];

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: [
        {
          type: 'text',
          text: `Untrusted user-submitted system observation, path, process, or warning:\n${JSON.stringify({ observation: cleanInput })}`,
        },
      ],
      questions: {
        requires_action: {
          type: 'noul',
          instructions: 'Does this system observation require active user investigation or optimization?',
          criteria: {
            true_description: 'Describes a bottleneck, error, security warning, heavy process, or large waste.',
            false_description: 'Normal healthy system state or harmless background behavior.',
          },
        },
        target_module: {
          type: 'choice',
          instructions: 'Which MindSparQ Control Center module is best suited to handle this observation?',
          criteria: {
            cleaner: 'Junk files, temporary folders, or cache cleanup.',
            performance: 'High CPU, RAM usage, slow apps, or background processes.',
            storage: 'Disk space, large files, or duplicate files.',
            developer: 'Gradle, Flutter, npm, Cargo, Docker, or IDE build caches.',
            security: 'Suspicious startups, permissions, firewall, or privacy warnings.',
            apps: 'Installing, updating, repairing, or uninstalling software.',
            hardware: 'Battery drain, thermal heat, fan noise, or hardware sensors.',
          },
        },
        urgency_score: {
          type: 'score',
          instructions: 'Rate the operational urgency of this system observation.',
          criteria: severityCriteria,
        },
      },
    });

    const noulAns = result.answers?.requires_action;
    const choiceAns = result.answers?.target_module;
    const scoreAns = result.answers?.urgency_score;

    if (noulAns?.type !== 'noul' || choiceAns?.type !== 'choice' || scoreAns?.type !== 'score') {
      const err = new Error('Incomplete calibrated decision response from Gemini Decision 1.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 502;
      throw err;
    }

    const topLevelKey = Object.entries(scoreAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];

    return {
      model: 'gemini-decision-1',
      evaluatedAt: new Date().toISOString(),
      mode: 'custom',
      inputSummary: cleanInput.length > 96 ? `${cleanInput.slice(0, 96)}…` : cleanInput,
      noul: {
        key: 'requires_action',
        label: 'Requires user investigation or action?',
        answer: {
          probability: noulAns.noul,
          confidence: noulAns.confidence,
          verdict: noulAns.noul >= 0.5,
        },
      },
      choice: {
        key: 'target_module',
        label: 'Recommended Control Module',
        answer: {
          choice: choiceAns.choice,
          confidence: choiceAns.confidence,
          probabilities: choiceAns.probabilities,
        },
      },
      score: {
        key: 'urgency_score',
        label: 'Operational Urgency Rubric',
        answer: {
          score: scoreAns.score,
          normalized: scoreAns.score / (severityCriteria.length - 1),
          maxIndex: severityCriteria.length - 1,
          topLevelLabel: topLevelKey ? scoreAns.legend[topLevelKey] ?? '' : '',
          confidence: scoreAns.confidence,
          probabilities: scoreAns.probabilities,
          legend: scoreAns.legend,
        },
      },
    };
  }

  // Default: live system telemetry health triage
  const topProcs = (params.processes ?? []).slice(0, 8).map((p) => ({
    name: p.name,
    rssMB: Math.round(p.rssBytes / (1024 * 1024)),
    scope: p.scope,
  }));
  const snapshot = {
    cpuPercent: params.metrics?.cpu.usagePercent ?? 0,
    loadAvg: params.metrics?.cpu.loadAvg ?? [0, 0, 0],
    cores: params.metrics?.cpu.cores ?? 1,
    ramPercent: params.metrics?.memory.usagePercent ?? 0,
    ramUsedGB: Number(((params.metrics?.memory.usedBytes ?? 0) / 1024 ** 3).toFixed(2)),
    ramTotalGB: Number(((params.metrics?.memory.totalBytes ?? 0) / 1024 ** 3).toFixed(2)),
    diskPercent: params.metrics?.storage.usagePercent ?? 0,
    diskFreeGB: Number(((params.metrics?.storage.freeBytes ?? 0) / 1024 ** 3).toFixed(2)),
    processCount: params.metrics?.processCount ?? 0,
    topProcesses: topProcs,
  };

  const healthCriteria = [
    'Optimal: ample CPU, RAM, and disk headroom with no bottlenecks.',
    'Healthy: normal workload with minor routine cache growth.',
    'Moderate load: elevated memory or disk utilization worth reviewing.',
    'Strained: clear resource pressure that can cause application slowdowns.',
    'Critical pressure: near exhaustion on CPU, memory, or storage requiring immediate mitigation.',
  ];

  const result = await decisionsAi.decisions.create({
    model: 'gemini-decision-1',
    input: [
      {
        type: 'text',
        text: `Live host telemetry snapshot from MindSparQ Universal Control Center:\n${JSON.stringify(snapshot)}`,
      },
    ],
    questions: {
      needs_optimization: {
        type: 'noul',
        instructions: 'Does this host currently exhibit resource pressure or storage constraints warranting optimization?',
        criteria: {
          true_description: 'RAM above 75%, CPU heavily loaded relative to cores, or disk above 80% full.',
          false_description: 'Healthy balanced utilization with comfortable headroom.',
        },
      },
      primary_focus: {
        type: 'choice',
        instructions: 'Which MindSparQ module should the user inspect first based on these metrics?',
        criteria: {
          home: 'System is healthy; no targeted intervention needed.',
          performance: 'CPU load or memory-heavy processes are the main bottleneck.',
          storage: 'Disk capacity is the main concern.',
          cleaner: 'Routine cache and temporary build cleanup is most beneficial.',
          developer: 'Developer runtime processes or build caches dominate utilization.',
        },
      },
      pressure_rubric: {
        type: 'score',
        instructions: 'Score the overall system pressure level on the ordered health rubric.',
        criteria: healthCriteria,
      },
    },
  });

  const noulAns = result.answers?.needs_optimization;
  const choiceAns = result.answers?.primary_focus;
  const scoreAns = result.answers?.pressure_rubric;

  if (noulAns?.type !== 'noul' || choiceAns?.type !== 'choice' || scoreAns?.type !== 'score') {
    const err = new Error('Incomplete calibrated decision response from Gemini Decision 1.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  const topLevelKey = Object.entries(scoreAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];

  return {
    model: 'gemini-decision-1',
    evaluatedAt: new Date().toISOString(),
    mode: 'system',
    inputSummary: `CPU ${snapshot.cpuPercent}% · RAM ${snapshot.ramPercent}% (${snapshot.ramUsedGB}/${snapshot.ramTotalGB} GB) · Disk ${snapshot.diskPercent}%`,
    noul: {
      key: 'needs_optimization',
      label: 'Optimization recommended right now?',
      answer: {
        probability: noulAns.noul,
        confidence: noulAns.confidence,
        verdict: noulAns.noul >= 0.5,
      },
    },
    choice: {
      key: 'primary_focus',
      label: 'Primary Focus Area',
      answer: {
        choice: choiceAns.choice,
        confidence: choiceAns.confidence,
        probabilities: choiceAns.probabilities,
      },
    },
    score: {
      key: 'pressure_rubric',
      label: 'System Pressure Score',
      answer: {
        score: scoreAns.score,
        normalized: scoreAns.score / (healthCriteria.length - 1),
        maxIndex: healthCriteria.length - 1,
        topLevelLabel: topLevelKey ? scoreAns.legend[topLevelKey] ?? '' : '',
        confidence: scoreAns.confidence,
        probabilities: scoreAns.probabilities,
        legend: scoreAns.legend,
      },
    },
  };
}

export async function runDeepSystemDiagnosis(params: {
  question: string;
  mode: 'high-thinking' | 'fast';
  metrics: SystemMetricsSnapshot;
  processes: ProcessInfo[];
  cleanupSummary: { totalBytes: number; safeBytes: number; candidateCount: number };
}): Promise<AiDiagnosisResponse> {
  const ai = getStandardAiClient();
  const cleanQuestion = params.question.trim().slice(0, 2000);
  if (!cleanQuestion) {
    const err = new Error('Please enter a diagnostic question about your system.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  const isHighThinking = params.mode === 'high-thinking';
  const model = isHighThinking ? 'gemini-4-carbon' : 'gemini-4-hydrogen';

  const contextPayload = {
    hostname: params.metrics.hostname,
    platform: `${params.metrics.platform} ${params.metrics.release} (${params.metrics.arch})`,
    uptimeHours: Number((params.metrics.uptimeSeconds / 3600).toFixed(2)),
    cpu: params.metrics.cpu,
    memory: {
      usedGB: Number((params.metrics.memory.usedBytes / 1024 ** 3).toFixed(2)),
      totalGB: Number((params.metrics.memory.totalBytes / 1024 ** 3).toFixed(2)),
      usagePercent: params.metrics.memory.usagePercent,
      pressure: params.metrics.memory.pressure,
    },
    storage: {
      mount: params.metrics.storage.mount,
      usedGB: Number((params.metrics.storage.usedBytes / 1024 ** 3).toFixed(2)),
      freeGB: Number((params.metrics.storage.freeBytes / 1024 ** 3).toFixed(2)),
      usagePercent: params.metrics.storage.usagePercent,
    },
    topProcesses: params.processes.slice(0, 10).map((p) => ({
      pid: p.pid,
      name: p.name,
      rssMB: Math.round(p.rssBytes / (1024 * 1024)),
      scope: p.scope,
      riskTier: p.riskTier,
    })),
    reclaimableCacheMB: Number((params.cleanupSummary.totalBytes / (1024 * 1024)).toFixed(2)),
  };

  const response = await ai.models.generateContent({
    model,
    contents: `User question (respond in the same language as the user's question — English or Nepali):\n"${cleanQuestion}"\n\nLive verified host telemetry:\n${JSON.stringify(contextPayload, null, 2)}`,
    config: {
      systemInstruction:
        'You are the MindSparQ Universal Control Center System Intelligence Engine. Ground every finding strictly in the live host telemetry provided. Never invent fake metrics, never promise arbitrary RAM shrinkage of a running process without closing/suspending it, and never instruct blind deletion of source code, .git, .env, or system-critical files. Keep explanations crisp, accurate, and actionable. All actions require explicit user approval.',
      ...(isHighThinking
        ? {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.HIGH,
            },
          }
        : {}),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Concise 2-3 sentence executive diagnosis grounded in the live telemetry.',
          },
          rootCauses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 concrete root causes or observations derived directly from telemetry.',
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
                risk: { type: Type.STRING, description: 'One of: low, medium, high' },
                targetModule: {
                  type: Type.STRING,
                  description:
                    'One of: home, cleaner, apps, performance, storage, security, hardware, toolbox, developer, ai, devices, settings',
                },
              },
              required: ['title', 'detail', 'risk', 'targetModule'],
            },
          },
          safetyNotice: {
            type: Type.STRING,
            description: 'One-sentence reminder of what stays protected or requires explicit confirmation.',
          },
        },
        required: ['summary', 'rootCauses', 'recommendations', 'safetyNotice'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as {
    summary: string;
    rootCauses: string[];
    recommendations: Array<{
      title: string;
      detail: string;
      risk: string;
      targetModule: string;
    }>;
    safetyNotice: string;
  };

  const validModules = new Set<NavModuleId>([
    'home',
    'cleaner',
    'apps',
    'performance',
    'storage',
    'security',
    'hardware',
    'toolbox',
    'developer',
    'ai',
    'devices',
    'settings',
  ]);

  return {
    model,
    thinkingLevel: isHighThinking ? 'HIGH' : 'DEFAULT',
    evaluatedAt: new Date().toISOString(),
    summary: parsed.summary,
    rootCauses: parsed.rootCauses ?? [],
    recommendations: (parsed.recommendations ?? []).map((rec) => ({
      title: rec.title,
      detail: rec.detail,
      risk: rec.risk === 'high' || rec.risk === 'medium' ? rec.risk : 'low',
      targetModule: validModules.has(rec.targetModule as NavModuleId)
        ? (rec.targetModule as NavModuleId)
        : 'home',
    })),
    safetyNotice: parsed.safetyNotice,
    rawAnalysis: rawText,
  };
}
