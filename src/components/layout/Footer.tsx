import { Info } from 'lucide-react';
import { formatDisplayDate } from '../../lib/dateUtils';
import type { ProcessedDataset } from '../../types/filing';

export function Footer({ dataset }: { dataset: ProcessedDataset }) {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex max-w-3xl items-start gap-2.5 text-xs leading-relaxed text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <p>
              <strong className="font-semibold text-slate-800">Dataset disclaimer:</strong>{' '}
              {dataset.sourceNote ? `"${dataset.sourceNote}" ` : ''}
              This dashboard analyzes a fictional filing dataset stored at{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
                /data/filings.json
              </code>{' '}
              and does <strong>not</strong> independently verify Ministry of Corporate Affairs
              (MCA) records. Suspected anomalies are flagged for human review and are never
              silently modified.
            </p>
          </div>
          {dataset.summary.dateRange && (
            <div className="shrink-0 text-xs text-slate-500 tabular-nums">
              Coverage: {formatDisplayDate(dataset.summary.dateRange.earliestIso)} –{' '}
              {formatDisplayDate(dataset.summary.dateRange.latestIso)}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
