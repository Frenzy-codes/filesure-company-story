import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type {
  AnomalyConfirmation,
  AnomalyRecord,
  AnomalySeverity,
  ProcessedDataset,
} from '../../types/filing';
import {
  Card,
  ConfirmationBadge,
  FilingIdChip,
  SeverityBadge,
} from '../ui/Badges';

interface DataQualityTabProps {
  dataset: ProcessedDataset;
  onInspectFiling: (filingId: string) => void;
}

const CONFIRMATION_ORDER: ReadonlyArray<AnomalyConfirmation> = [
  'confirmed',
  'suspected',
  'informational',
];

const SEVERITY_ORDER: ReadonlyArray<AnomalySeverity> = [
  'critical',
  'high',
  'medium',
  'low',
];

function formatEvidenceKey(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (ch) => ch.toUpperCase());
}

function formatEvidenceValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? value.toLocaleString('en-IN')
      : value.toFixed(2);
  }
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'string' || typeof v === 'number')) {
      return value.join(', ');
    }
    return JSON.stringify(value, null, 2);
  }
  return JSON.stringify(value, null, 2);
}

const SECTION_DESCRIPTIONS: Readonly<
  Record<AnomalyConfirmation, { title: string; subtitle: string }>
> = {
  confirmed: {
    title: 'Confirmed Findings',
    subtitle:
      'Verified conflicts, duplicates, missing records, or format issues observable directly in the JSON.',
  },
  suspected: {
    title: 'Suspected Anomalies (Unconfirmed)',
    subtitle:
      'Patterns suggestive of a data-entry or unit error. Never treated as confirmed errors or auto-corrected.',
  },
  informational: {
    title: 'Informational Observations & Normal Context',
    subtitle:
      'Revisions, multi-unit schemas, partial operating years, late filings, and legitimate rapid growth requiring neutral context.',
  },
};

export function DataQualityTab({ dataset, onInspectFiling }: DataQualityTabProps) {
  const [confirmationFilter, setConfirmationFilter] = useState<'all' | AnomalyConfirmation>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AnomalySeverity>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    // Expand critical findings by default so key nuances are immediately visible.
    return new Set(
      dataset.anomalies.filter((a) => a.severity === 'critical').map((a) => a.id)
    );
  });

  const { anomaliesBySeverity, anomaliesByConfirmation } = dataset.summary;

  const filtered = useMemo(() => {
    return dataset.anomalies.filter((anomaly) => {
      if (confirmationFilter !== 'all' && anomaly.confirmation !== confirmationFilter) {
        return false;
      }
      if (severityFilter !== 'all' && anomaly.severity !== severityFilter) {
        return false;
      }
      return true;
    });
  }, [dataset.anomalies, confirmationFilter, severityFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const renderCard = (anomaly: AnomalyRecord) => {
    const isExpanded = expandedIds.has(anomaly.id);
    const evidenceEntries = Object.entries(anomaly.evidence);

    return (
      <Card
        key={anomaly.id}
        className={`overflow-hidden transition-colors ${
          anomaly.confirmation === 'suspected'
            ? 'border-amber-300'
            : anomaly.severity === 'critical'
              ? 'border-rose-200'
              : ''
        }`}
      >
        <button
          type="button"
          onClick={() => toggleExpand(anomaly.id)}
          aria-expanded={isExpanded}
          className="flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-slate-400">
                {anomaly.id}
              </span>
              <SeverityBadge severity={anomaly.severity} />
              <ConfirmationBadge confirmation={anomaly.confirmation} />
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {anomaly.code}
              </span>
            </div>
            <h4 className="text-sm font-semibold text-slate-900">{anomaly.title}</h4>
            <p className="text-xs leading-relaxed text-slate-600">{anomaly.description}</p>
          </div>
          <span className="mt-1 shrink-0 rounded-md border border-slate-200 p-1 text-slate-500">
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {isExpanded && (
          <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-xs">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  How the Dashboard Handles This
                </p>
                <p className="mt-1 leading-relaxed text-slate-700">
                  {anomaly.recommendedHandling}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Source Evidence Filing IDs
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {anomaly.filingIds.length > 0 ? (
                    anomaly.filingIds.map((id) => (
                      <FilingIdChip key={id} id={id} onClick={onInspectFiling} />
                    ))
                  ) : (
                    <span className="text-slate-500">Dataset-level finding (no single filing)</span>
                  )}
                </div>
                {anomaly.financialYears.length > 0 && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Financial years: {anomaly.financialYears.map((fy) => `FY ${fy}`).join(', ')}
                  </p>
                )}
              </div>
            </div>

            {evidenceEntries.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Recorded Evidence / Values
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <dl className="divide-y divide-slate-100">
                    {evidenceEntries.map(([key, value]) => {
                      const formatted = formatEvidenceValue(value);
                      const isMultiline = formatted.includes('\n');
                      return (
                        <div
                          key={key}
                          className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-3 sm:gap-4"
                        >
                          <dt className="font-medium text-slate-600">
                            {formatEvidenceKey(key)}
                          </dt>
                          <dd
                            className={`font-mono text-[11px] text-slate-900 sm:col-span-2 ${
                              isMultiline ? 'whitespace-pre-wrap break-all' : 'tabular-nums'
                            }`}
                          >
                            {formatted}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* Summary metrics */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Total Findings</p>
          <p className="mt-1 text-3xl font-bold text-slate-900 tabular-nums">
            {dataset.anomalies.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Generated deterministically by rule-based detectors
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Confirmation Breakdown</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {CONFIRMATION_ORDER.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() =>
                  setConfirmationFilter((prev) => (prev === kind ? 'all' : kind))
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  confirmationFilter === kind
                    ? 'border-[#1e3a5f] bg-blue-50 text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="capitalize">{kind}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-900 tabular-nums">
                  {anomaliesByConfirmation[kind]}
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Severity Breakdown</p>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
            {SEVERITY_ORDER.map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter((prev) => (prev === sev ? 'all' : sev))}
                className={`cursor-pointer rounded-lg border py-1.5 transition-colors ${
                  severityFilter === sev
                    ? 'border-[#1e3a5f] bg-blue-50'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  {anomaliesBySeverity[sev]}
                </div>
                <div className="text-[10px] font-medium text-slate-600 capitalize">{sev}</div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Integrity explainer */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs leading-relaxed text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong>Why suspected anomalies stay unedited:</strong> Filing <code>S1239</code> lists
            unit <code>lakhs</code> (₹8.91 L revenue) while maintaining an 8.64% net margin matching
            adjacent years. Without the signed MCA PDF, we cannot confirm whether it is a unit
            mislabelling or a real contraction — so it is flagged as <em>Suspected</em>, never
            rewritten.
          </p>
        </div>
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs leading-relaxed text-blue-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          <p>
            <strong>Growth vs. data-quality issues:</strong> Rapid YoY jumps such as FY 2017–18 →
            2018–19 (+122.7%) and partial-year ramp-ups are labelled <em>Informational</em> because
            they reflect possible legitimate growth rather than filing conflicts or missing data.
          </p>
        </div>
      </div>

      {/* Filter reset strip */}
      {(confirmationFilter !== 'all' || severityFilter !== 'all') && (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs">
          <span className="text-slate-600">
            Showing <strong className="text-slate-900">{filtered.length}</strong> of{' '}
            {dataset.anomalies.length} findings
            {confirmationFilter !== 'all' ? ` · ${confirmationFilter}` : ''}
            {severityFilter !== 'all' ? ` · ${severityFilter}` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmationFilter('all');
              setSeverityFilter('all');
            }}
            className="cursor-pointer font-semibold text-[#1e3a5f] hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Grouped sections: Confirmed / Suspected / Informational */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-600">
          No findings match the current filter combination.
        </Card>
      ) : (
        <div className="space-y-8">
          {CONFIRMATION_ORDER.map((kind) => {
            const items = filtered.filter((a) => a.confirmation === kind);
            if (items.length === 0) return null;
            const meta = SECTION_DESCRIPTIONS[kind];

            return (
              <section key={kind} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {meta.title}{' '}
                      <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                        {items.length}
                      </span>
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">{meta.subtitle}</p>
                  </div>
                </div>
                <div className="space-y-2.5">{items.map(renderCard)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
