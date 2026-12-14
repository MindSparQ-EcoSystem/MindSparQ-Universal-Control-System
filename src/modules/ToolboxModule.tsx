import React, { useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  FileCode2,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  StickyNote,
  Trash2,
  Video,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateTime } from '../lib/format.ts';
import type { QuickNote } from '../shared/types.ts';

type ToolboxTab = 'capture' | 'calculator' | 'notes' | 'dev' | 'color' | 'clock';

// Safe recursive-descent arithmetic evaluator (no eval / Function)
function evaluateMathExpression(expr: string): number {
  const tokens = expr.replace(/\s+/g, '').match(/(\d+\.?\d*|\.\d+|[+\-*/()%])/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) {
    throw new Error('Invalid characters');
  }
  let idx = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (idx < tokens.length && (tokens[idx] === '+' || tokens[idx] === '-')) {
      const op = tokens[idx++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (idx < tokens.length && (tokens[idx] === '*' || tokens[idx] === '/' || tokens[idx] === '%')) {
      const op = tokens[idx++];
      const rhs = parseFactor();
      if (op === '*') val *= rhs;
      else if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero');
        val /= rhs;
      } else val %= rhs;
    }
    return val;
  };

  const parseFactor = (): number => {
    if (tokens[idx] === '-') {
      idx++;
      return -parseFactor();
    }
    if (tokens[idx] === '+') {
      idx++;
      return parseFactor();
    }
    if (tokens[idx] === '(') {
      idx++;
      const val = parseExpr();
      if (tokens[idx] !== ')') throw new Error('Missing closing parenthesis');
      idx++;
      return val;
    }
    const raw = tokens[idx++];
    const num = Number(raw);
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  };

  const result = parseExpr();
  if (idx !== tokens.length) throw new Error('Unexpected trailing token');
  return result;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return null;
  return { r, g, b };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function ToolboxModule({ initialTab }: { initialTab?: string }) {
  const mappedInitial: ToolboxTab =
    initialTab === 'calculator' ||
    initialTab === 'notes' ||
    initialTab === 'dev' ||
    initialTab === 'color' ||
    initialTab === 'clock'
      ? initialTab
      : initialTab === 'qr'
        ? 'color'
        : 'capture';

  const [tab, setTab] = useState<ToolboxTab>(mappedInitial);

  useEffect(() => {
    if (initialTab) {
      setTab(mappedInitial);
    }
  }, [initialTab, mappedInitial]);

  // --- Capture & Screen Recorder state ---
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasScreenshot, setHasScreenshot] = useState(false);
  const [captureDelay, setCaptureDelay] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [annotateMode, setAnnotateMode] = useState<'draw' | 'redact'>('draw');
  const [drawing, setDrawing] = useState(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [captureMessage, setCaptureMessage] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [recPaused, setRecPaused] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!recording || recPaused) return;
    const id = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording, recPaused]);

  const captureScreen = async () => {
    setCaptureMessage(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureMessage('Screen capture is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (captureDelay > 0) {
        for (let i = captureDelay; i > 0; i--) {
          setCountdown(i);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdown(null);
      }
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
        setHasScreenshot(true);
      }
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setCountdown(null);
      setCaptureMessage('Screen capture cancelled or permission declined by browser.');
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasScreenshot || !canvasRef.current) return;
    setDrawing(true);
    lastPtRef.current = getCanvasPoint(e);
  };

  const onCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !canvasRef.current || !lastPtRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    if (annotateMode === 'draw') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(3, canvasRef.current.width / 320);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPtRef.current = pt;
    } else {
      ctx.fillStyle = '#0f172a';
      const size = Math.max(24, canvasRef.current.width / 45);
      ctx.fillRect(pt.x - size / 2, pt.y - size / 2, size, size);
      lastPtRef.current = pt;
    }
  };

  const onCanvasUp = () => {
    setDrawing(false);
    lastPtRef.current = null;
  };

  const downloadScreenshot = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `mindsparq-capture-${Date.now()}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const startRecording = async () => {
    setCaptureMessage(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureMessage('Screen recording is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setRecPaused(false);
      };
      mr.start();
      recorderRef.current = mr;
      setRecSeconds(0);
      setRecording(true);
      setRecPaused(false);
    } catch {
      setCaptureMessage('Screen recording cancelled or permission declined by browser.');
    }
  };

  const togglePauseRec = () => {
    const mr = recorderRef.current;
    if (!mr) return;
    if (mr.state === 'recording') {
      mr.pause();
      setRecPaused(true);
    } else if (mr.state === 'paused') {
      mr.resume();
      setRecPaused(false);
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
  };

  // --- Calculator state ---
  const [calcInput, setCalcInput] = useState('1024 * 12 / 8');
  const [calcOutput, setCalcOutput] = useState('1536');
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcHistory, setCalcHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const runCalc = (overrideExpr?: string) => {
    const target = (overrideExpr ?? calcInput).trim();
    if (!target) return;
    try {
      const val = evaluateMathExpression(target);
      const formatted = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
      setCalcOutput(formatted);
      setCalcError(null);
      setCalcHistory((prev) => [{ expr: target, res: formatted }, ...prev].slice(0, 8));
    } catch (e) {
      setCalcError(e instanceof Error ? e.message : 'Invalid expression');
    }
  };

  // --- Persistent SQLite Notes state ---
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [notesLoading, setNotesLoading] = useState(false);

  useEffect(() => {
    if (tab !== 'notes') return;
    setNotesLoading(true);
    void api
      .getNotes()
      .then((res) => setNotes(res.notes))
      .finally(() => setNotesLoading(false));
  }, [tab]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    const { note } = await api.createNote(noteTitle.trim(), noteContent.trim());
    setNotes((prev) => [note, ...prev]);
    setNoteTitle('');
    setNoteContent('');
  };

  const handleDeleteNote = async (id: number) => {
    await api.deleteNote(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  // --- JSON Formatter & Web Crypto SHA-256 Hash ---
  const [jsonText, setJsonText] = useState('{"product":"MindSparQ","platform":["linux","windows","macos","android"]}');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [hashInput, setHashInput] = useState('MindSparQ Universal Control Center');
  const [hashOutput, setHashOutput] = useState('');
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    const compute = async () => {
      if (!hashInput) {
        setHashOutput('');
        return;
      }
      const enc = new TextEncoder().encode(hashInput);
      const digest = await crypto.subtle.digest('SHA-256', enc);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setHashOutput(hex);
    };
    void compute();
  }, [hashInput]);

  const formatJson = (indent: number) => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, indent));
      setJsonError(null);
    } catch (e) {
      setJsonError(e instanceof Error ? e.message : 'Invalid JSON');
    }
  };

  // --- Color Picker & WCAG Contrast ---
  const [fgColor, setFgColor] = useState('#0F172A');
  const [bgColor, setBgColor] = useState('#F8FAFC');
  const fgRgb = hexToRgb(fgColor);
  const bgRgb = hexToRgb(bgColor);
  const contrastRatio =
    fgRgb && bgRgb
      ? (() => {
          const l1 = relativeLuminance(fgRgb.r, fgRgb.g, fgRgb.b);
          const l2 = relativeLuminance(bgRgb.r, bgRgb.g, bgRgb.b);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        })()
      : 1;

  // --- Stopwatch & World Clock ---
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [nowTime, setNowTime] = useState(() => new Date());

  useEffect(() => {
    const clockId = window.setInterval(() => setNowTime(new Date()), 1000);
    return () => window.clearInterval(clockId);
  }, []);

  useEffect(() => {
    if (!swRunning) return;
    const start = Date.now() - swMs;
    const id = window.setInterval(() => setSwMs(Date.now() - start), 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const formatStopwatch = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const centis = Math.floor((ms % 1000) / 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
  };

  const tabs: Array<{ id: ToolboxTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'capture', label: 'Capture & Record', icon: Camera },
    { id: 'calculator', label: 'Calculator', icon: Calculator },
    { id: 'notes', label: 'Notes (SQLite)', icon: StickyNote },
    { id: 'dev', label: 'JSON & SHA-256', icon: FileCode2 },
    { id: 'color', label: 'Color & Contrast', icon: Palette },
    { id: 'clock', label: 'Stopwatch & Clocks', icon: Clock },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Daily Quick Tools · Client-Native Capture · Persistent Local Utilities
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Productivity & Capture Toolbox
        </h1>
      </div>

      {/* Tool Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. SCREENSHOT & SCREEN RECORDER */}
      {tab === 'capture' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Screenshot Capture & Annotation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Capture screen/window, draw callouts or redact sensitive regions, then export PNG.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={captureDelay}
                  onChange={(e) => setCaptureDelay(Number(e.target.value))}
                  aria-label="Capture delay"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value={0}>Instant</option>
                  <option value={3}>3s Delay</option>
                  <option value={5}>5s Delay</option>
                </select>
                <button
                  type="button"
                  onClick={() => void captureScreen()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {countdown ? `Capturing in ${countdown}s…` : 'Capture Screen'}
                </button>
              </div>
            </div>

            {captureMessage && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                {captureMessage}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-2.5 dark:border-slate-800">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setAnnotateMode('draw')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    annotateMode === 'draw'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500'
                  }`}
                >
                  Pen Markup
                </button>
                <button
                  type="button"
                  onClick={() => setAnnotateMode('redact')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    annotateMode === 'redact'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500'
                  }`}
                >
                  Redact Block
                </button>
              </div>
              <button
                type="button"
                disabled={!hasScreenshot}
                onClick={downloadScreenshot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Save PNG
              </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50">
              <canvas
                ref={canvasRef}
                onPointerDown={onCanvasDown}
                onPointerMove={onCanvasMove}
                onPointerUp={onCanvasUp}
                onPointerLeave={onCanvasUp}
                className={`max-h-[380px] w-full cursor-crosshair object-contain ${hasScreenshot ? 'block' : 'hidden'}`}
              />
              {!hasScreenshot && (
                <div className="flex h-56 flex-col items-center justify-center px-4 text-center">
                  <Camera className="h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    No screenshot captured yet
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Click Capture Screen above to pick a window or monitor, then annotate directly on the canvas.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Screen Recorder (WebM)
              </h2>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Record display & optional system/tab audio directly in browser with pause/resume.
            </p>

            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-900/60">
              <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {String(Math.floor(recSeconds / 60)).padStart(2, '0')}:
                {String(recSeconds % 60).padStart(2, '0')}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {recording ? (recPaused ? 'Recording Paused' : 'Recording Active') : 'Ready to record'}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {!recording ? (
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start Recording
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePauseRec}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {recPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {recPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                </>
              )}
            </div>

            {recordedUrl && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <video src={recordedUrl} controls className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />
                <a
                  href={recordedUrl}
                  download={`mindsparq-recording-${Date.now()}.webm`}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download WebM Recording
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. SAFE EXPRESSION CALCULATOR */}
      {tab === 'calculator' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick Expression Calculator
            </h2>
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
              <input
                type="text"
                value={calcInput}
                onChange={(e) => setCalcInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') runCalc();
                }}
                placeholder="Type expression e.g. (2048 + 512) / 4"
                className="w-full bg-transparent font-mono text-sm text-slate-700 focus:outline-none dark:text-slate-200"
              />
              <div className="mt-2 text-right font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {calcError ? <span className="text-sm text-red-500">{calcError}</span> : `= ${calcOutput}`}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '(', ')'].map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCalcInput((prev) => prev + key)}
                    className="rounded-lg border border-slate-200 bg-white py-2.5 font-mono text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {key}
                  </button>
                ),
              )}
              <button
                type="button"
                onClick={() => {
                  setCalcInput('');
                  setCalcOutput('0');
                  setCalcError(null);
                }}
                className="rounded-lg border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setCalcInput((prev) => prev + '+')}
                className="rounded-lg border border-slate-200 py-2.5 font-mono text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => runCalc()}
                className="col-span-2 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Evaluate (=)
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Calculations
            </h2>
            {calcHistory.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">Evaluated expressions appear here for quick reuse.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {calcHistory.map((item, idx) => (
                  <button
                    key={`${item.expr}-${idx}`}
                    type="button"
                    onClick={() => {
                      setCalcInput(item.expr);
                      setCalcOutput(item.res);
                    }}
                    className="flex w-full items-center justify-between py-2.5 text-left font-mono text-xs hover:text-blue-600"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{item.expr}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      = {item.res}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. PERSISTENT LOCAL SQLITE NOTES */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddNote}
            className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#111827]"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              New Local Note (SQLite)
            </h2>
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title…"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={5}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Commands, system checklists, or maintenance reminders…"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Note to SQLite
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Saved Notes ({notes.length})
            </h2>
            {notesLoading ? (
              <p className="mt-3 text-xs text-slate-500">Loading saved notes…</p>
            ) : notes.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No notes saved yet. Add your first system note on the left.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {notes.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {n.title}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                        {n.content}
                      </p>
                      <div className="mt-1 font-mono text-[11px] text-slate-400">
                        {formatDateTime(n.updatedAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${n.title}`}
                      onClick={() => void handleDeleteNote(n.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. JSON VIEWER & SHA-256 HASH TOOL */}
      {tab === 'dev' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                JSON Formatter & Validator
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => formatJson(2)}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Pretty
                </button>
                <button
                  type="button"
                  onClick={() => formatJson(0)}
                  className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Minify
                </button>
              </div>
            </div>
            <textarea
              rows={9}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {jsonError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{jsonError}</p>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              SHA-256 Hash Verifier (Web Crypto)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Compute real cryptographic SHA-256 digests locally without sending data over the network.
            </p>
            <textarea
              rows={4}
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>SHA-256 Hex Digest</span>
                <button
                  type="button"
                  onClick={() => {
                    if (!hashOutput) return;
                    void navigator.clipboard.writeText(hashOutput);
                    setCopiedHash(true);
                    setTimeout(() => setCopiedHash(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                >
                  {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedHash ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="mt-1.5 break-all font-mono text-xs text-slate-900 dark:text-slate-100">
                {hashOutput || '—'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. COLOR PICKER & WCAG CONTRAST CHECKER */}
      {tab === 'color' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Color Picker & WCAG Contrast Inspector
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Foreground Text Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => setFgColor(e.target.value.toUpperCase())}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                    {fgColor}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Background Surface Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value.toUpperCase())}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                    {bgColor}
                  </span>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <span className="text-slate-500">Contrast Ratio: </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {contrastRatio.toFixed(2)}:1
                </span>{' '}
                ·{' '}
                <span
                  className={
                    contrastRatio >= 4.5
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-red-600 dark:text-red-400'
                  }
                >
                  {contrastRatio >= 7
                    ? 'Passes WCAG AAA'
                    : contrastRatio >= 4.5
                      ? 'Passes WCAG AA'
                      : 'Below AA (4.5:1)'}
                </span>
              </div>
            </div>

            <div
              className="flex flex-col justify-center rounded-xl border border-slate-200 p-6 dark:border-slate-700"
              style={{ backgroundColor: bgColor, color: fgColor }}
            >
              <div className="font-display text-lg font-bold">MindSparQ Typography Preview</div>
              <p className="mt-1 text-xs opacity-90">
                Readable interface contrast ensures comfortable system monitoring in light and dark modes.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6. STOPWATCH & WORLD CLOCKS */}
      {tab === 'clock' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Precision Stopwatch
            </h2>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 py-8 text-center font-mono text-4xl font-semibold tabular-nums text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
              {formatStopwatch(swMs)}
            </div>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSwRunning((r) => !r)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {swRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwRunning(false);
                  setSwMs(0);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              World Clocks
            </h2>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {[
                { label: 'Kathmandu (NPT)', tz: 'Asia/Kathmandu' },
                { label: 'UTC (Coordinated Universal)', tz: 'UTC' },
                { label: 'San Francisco (PT)', tz: 'America/Los_Angeles' },
                { label: 'London (GMT/BST)', tz: 'Europe/London' },
                { label: 'Tokyo (JST)', tz: 'Asia/Tokyo' },
              ].map((zone) => (
                <div key={zone.tz} className="flex items-center justify-between py-3">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {zone.label}
                  </span>
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {nowTime.toLocaleTimeString([], {
                      timeZone: zone.tz,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
