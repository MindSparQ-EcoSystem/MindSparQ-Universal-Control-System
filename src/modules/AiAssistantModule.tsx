import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Gauge,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ExportReportMenu } from '../components/ExportReportMenu.tsx';
import { api } from '../lib/api.ts';
import type {
  AiDiagnosisResponse,
  NavModuleId,
  SystemMetricsSnapshot,
  SystemTriageResponse,
} from '../shared/types.ts';

interface AiAssistantModuleProps {
  metrics: SystemMetricsSnapshot | null;
  onNavigate: (moduleId: NavModuleId) => void;
}

const PRESET_QUESTIONS = [
  'मेरो कम्प्युटर किन slow भइरहेको छ? Live metrics हेरेर सुरक्षित उपाय बताऊ।',
  'Analyze current CPU, RAM, and top running processes for potential bottlenecks.',
  'Which caches or workspace artifacts can I review safely without risking source code?',
];

const PRESET_TRIAGE_INPUTS = [
  'Gradle daemon and Android Studio consuming 5.2 GB RAM while idle on 12 GB machine',
  'Unknown startup binary /tmp/sync-helper attempting outbound connection on port 4444',
  'Vite pre-bundle cache inside node_modules/.vite grew to 140 MB',
];

export function AiAssistantModule({ metrics, onNavigate }: AiAssistantModuleProps) {
  const [question, setQuestion] = useState(PRESET_QUESTIONS[1]);
  const [thinkingMode, setThinkingMode] = useState<'high-thinking' | 'fast'>('high-thinking');
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagReport, setDiagReport] = useState<AiDiagnosisResponse | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);

  const [triageInput, setTriageInput] = useState(PRESET_TRIAGE_INPUTS[0]);
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageResult, setTriageResult] = useState<SystemTriageResponse | null>(null);
  const [triageError, setTriageError] = useState<string | null>(null);

  const handleRunDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setDiagLoading(true);
    setDiagError(null);
    try {
      const { report } = await api.runDiagnosis({ question: question.trim(), mode: thinkingMode });
      setDiagReport(report);
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : 'Diagnosis request failed.');
    } finally {
      setDiagLoading(false);
    }
  };

  const handleRunCustomTriage = async (mode: 'system' | 'custom') => {
    setTriageLoading(true);
    setTriageError(null);
    try {
      const { triage } = await api.runTriage(
        mode === 'system' ? { mode: 'system' } : { mode: 'custom', customText: triageInput },
      );
      setTriageResult(triage);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Decision triage request failed.');
    } finally {
      setTriageLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Server-Side Gemini Intelligence · Gemini 4 Carbon High Thinking · Gemini Decision 1 Calibrated Triage
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI System Diagnostics & Risk Triage
          </h1>
        </div>
        <ExportReportMenu />
      </div>

      {/* Policy Guardrail Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Zero Autonomous Execution:
          </span>{' '}
          AI analyzes real host telemetry ({metrics ? `CPU ${metrics.cpu.usagePercent}% · RAM ${metrics.memory.usagePercent}% · Disk ${metrics.storage.usagePercent}%` : 'connecting'}) and
          recommends safe steps. It never executes shell commands or modifies files directly.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT: Deep System Diagnosis (Gemini 4 Carbon ThinkingLevel.HIGH) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Root-Cause System Diagnosis
              </h2>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setThinkingMode('high-thinking')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  thinkingMode === 'high-thinking'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                High Thinking (Carbon)
              </button>
              <button
                type="button"
                onClick={() => setThinkingMode('fast')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  thinkingMode === 'fast'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Fast Summary
              </button>
            </div>
          </div>

          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Ask in English or Nepali. Grounded in your live CPU, memory, disk, process list, and scanned caches.
          </p>

          <form onSubmit={handleRunDiagnosis} className="mt-4 space-y-3">
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask why the system is under load, or request a safe maintenance plan…"
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {PRESET_QUESTIONS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setQuestion(preset)}
                    className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500/40"
                  >
                    {idx === 0 ? 'Nepali Slow-PC Check' : idx === 1 ? 'Bottleneck Audit' : 'Safe Cache Plan'}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={diagLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {diagLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {thinkingMode === 'high-thinking' ? 'Run High-Thinking Diagnosis' : 'Run Fast Diagnosis'}
              </button>
            </div>
          </form>

          {diagError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>{diagError}</div>
            </div>
          )}

          {diagReport && !diagLoading && (
            <div className="mt-5 space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                <span>Model: {diagReport.model}</span>
                <span>Thinking: {diagReport.thinkingLevel}</span>
              </div>

              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {diagReport.summary}
              </p>

              {diagReport.rootCauses.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Observed Telemetry Findings
                  </h3>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {diagReport.rootCauses.map((cause, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-slate-400">0{i + 1}.</span>
                        <span>{cause}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {diagReport.recommendations.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Recommended Next Steps
                  </h3>
                  <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {diagReport.recommendations.map((rec, idx) => (
                      <div key={idx} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{rec.title}</span>
                            <span className="font-mono text-[11px] font-normal capitalize text-slate-500">
                              · {rec.risk} risk
                            </span>
                          </div>
                          <p className="mt-0.5 pl-5.5 text-xs text-slate-600 dark:text-slate-300">
                            {rec.detail}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate(rec.targetModule)}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Open {rec.targetModule} <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Safety note: {diagReport.safetyNotice}
              </p>
            </div>
          )}
        </div>

        {/* RIGHT: Fast Calibrated Sort, Score & Decide (Gemini Decision 1) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Calibrated Triage (Decision 1)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">0 output tokens</span>
          </div>

          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Instant yes/no gate, module routing, and severity rubric scoring over live telemetry or any process/path/warning.
          </p>

          <div className="mt-4 space-y-3">
            <textarea
              rows={3}
              value={triageInput}
              onChange={(e) => setTriageInput(e.target.value)}
              placeholder="Paste a warning message, file path, startup item, or symptom to score…"
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />

            <div className="flex flex-wrap gap-1.5">
              {PRESET_TRIAGE_INPUTS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTriageInput(sample)}
                  className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {i === 0 ? 'Heavy Gradle' : i === 1 ? 'Suspicious Binary' : 'Vite Cache'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={triageLoading}
                onClick={() => void handleRunCustomTriage('custom')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {triageLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Score Observation
              </button>
              <button
                type="button"
                disabled={triageLoading}
                onClick={() => void handleRunCustomTriage('system')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Score Live Host
              </button>
            </div>
          </div>

          {triageError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {triageError}
            </div>
          )}

          {triageResult && !triageLoading && (
            <div className="mt-5 space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              {/* 1. Yes/No Gate */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{triageResult.noul.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {triageResult.noul.answer.verdict ? 'Yes' : 'No'} (
                    {(triageResult.noul.answer.probability * 100).toFixed(1)}%)
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${Math.round(triageResult.noul.answer.probability * 100)}%` }}
                  />
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">
                  Calibrated confidence: {(triageResult.noul.answer.confidence * 100).toFixed(1)}%
                </div>
              </div>

              {/* 2. Multi-class Routing */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{triageResult.choice.label}</span>
                  <span className="font-mono font-semibold capitalize text-blue-600 dark:text-blue-400">
                    {triageResult.choice.answer.choice.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  {Object.entries(triageResult.choice.answer.probabilities)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 4)
                    .map(([k, p]) => (
                      <div key={k} className="flex items-center gap-2 text-[11px]">
                        <span className="w-24 truncate capitalize text-slate-600 dark:text-slate-300">
                          {k.replace(/_/g, ' ')}
                        </span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-slate-700 dark:bg-slate-300"
                            style={{ width: `${Math.round(p * 100)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono tabular-nums text-slate-500">
                          {(p * 100).toFixed(0)}%
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {/* 3. Ordered Rubric Score */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{triageResult.score.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {triageResult.score.answer.score.toFixed(2)} / {triageResult.score.answer.maxIndex}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {triageResult.score.answer.topLevelLabel}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
