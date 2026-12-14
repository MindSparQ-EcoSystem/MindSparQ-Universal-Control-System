import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Download, FileJson, FileSpreadsheet, Loader2 } from 'lucide-react';
import { downloadDiagnosticsReport } from '../lib/api.ts';

interface ExportReportMenuProps {
  compact?: boolean;
}

export function ExportReportMenu({ compact = false }: ExportReportMenuProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);
  const [doneLabel, setDoneLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleExport = async (format: 'json' | 'csv') => {
    setExporting(format);
    setError(null);
    setOpen(false);
    try {
      await downloadDiagnosticsReport(format);
      setDoneLabel(`Exported ${format.toUpperCase()}`);
      window.setTimeout(() => setDoneLabel(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
      window.setTimeout(() => setError(null), 3500);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={exporting !== null}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
      >
        {exporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
        ) : doneLabel ? (
          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
        )}
        <span>{error ? 'Export Error' : doneLabel || 'Export Report'}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleExport('json')}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Formatted JSON (.json)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Host snapshot, telemetry history & logs
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleExport('csv')}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Spreadsheet CSV (.csv)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Telemetry series & audit log tables
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
