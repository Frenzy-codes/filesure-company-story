import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Coins,
  FileBarChart2,
  FileCheck,
  Filter,
  Landmark,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/dateUtils';
import { formatMoney, formatPercentage } from '../../lib/financialUtils';
import type {
  AnomalyRecord,
  FilingForm,
  ProcessedDataset,
  ProcessedFiling,
} from '../../types/filing';
import { Card, FilingIdChip, FilingStatusBadge } from '../ui/Badges';

interface TimelineTabProps {
  dataset: ProcessedDataset;
  onInspectFiling: (filingId: string) => void;
}

type TimelineCategory =
  | 'all'
  | 'incorporation'
  | 'accounts'
  | 'annual_return'
  | 'capital'
  | 'debt'
  | 'directors';

const CATEGORY_OPTIONS: ReadonlyArray<{ id: TimelineCategory; label: string }> = [
  { id: 'all', label: 'All Events' },
  { id: 'incorporation', label: 'Incorporation' },
  { id: 'accounts', label: 'Accounts & Revisions' },
  { id: 'annual_return', label: 'Annual Returns' },
  { id: 'capital', label: 'Share Allotments' },
  { id: 'debt', label: 'Loans' },
  { id: 'directors', label: 'Directors' },
];

function getCategory(form: FilingForm): Exclude<TimelineCategory, 'all'> {
  switch (form) {
    case 'Incorporation':
      return 'incorporation';
    case 'Accounts':
      return 'accounts';
    case 'Annual return':
      return 'annual_return';
    case 'Share allotment':
      return 'capital';
    case 'Loan registered':
    case 'Loan repaid':
      return 'debt';
    case 'Director left':
    case 'Director joined':
      return 'directors';
  }
}

function getCategoryLabel(form: FilingForm): string {
  switch (form) {
    case 'Incorporation':
      return 'Registration';
    case 'Accounts':
      return 'Financials';
    case 'Annual return':
      return 'Compliance';
    case 'Share allotment':
      return 'Capital';
    case 'Loan registered':
    case 'Loan repaid':
      return 'Debt';
    case 'Director left':
    case 'Director joined':
      return 'Governance';
  }
}

function describeFiling(filing: ProcessedFiling): { title: string; summary: string } {
  switch (filing.form) {
    case 'Incorporation':
      return {
        title: 'Company incorporated',
        summary: `Registered with initial directors ${filing.directors.join(' & ')} and recorded capital of ${formatMoney(filing.capital.inr, 'lakhs')}.`,
      };
    case 'Accounts':
      return {
        title:
          filing.revision?.status === 'revised'
            ? `Revised accounts filed (FY ${filing.financialYear})`
            : filing.revision?.status === 'superseded'
              ? `Original accounts filed (FY ${filing.financialYear}, superseded)`
              : `Annual accounts filed (FY ${filing.financialYear})`,
        summary: `Revenue ${formatMoney(filing.revenue.inr, 'lakhs')}, profit ${formatMoney(filing.profit.inr, 'lakhs')} (${formatPercentage(filing.netMarginPct, { decimals: 2 })} margin). Source unit: ${filing.revenue.rawUnit}.${filing.revision?.status === 'revised' && filing.revision.supersedesId ? ` Supersedes ${filing.revision.supersedesId}.` : ''}${filing.hasCollapsedDuplicates ? ' 1 semantic duplicate collapsed.' : ''}`,
      };
    case 'Annual return':
      return {
        title: `Annual return filed (FY ${filing.financialYear})`,
        summary: `Reported ${filing.shareholders} shareholder${filing.shareholders === 1 ? '' : 's'} at year end.`,
      };
    case 'Share allotment':
      return {
        title: `Share allotment (${filing.shares.toLocaleString('en-IN')} shares)`,
        summary: `Raised ${formatMoney(filing.raised.inr, 'lakhs')}${filing.impliedPricePerShareInr !== null ? ` (implied ₹${filing.impliedPricePerShareInr.toFixed(2)}/share; face value vs premium unspecified)` : ''}.`,
      };
    case 'Loan registered':
      return {
        title: `Loan registered — ${filing.lender}`,
        summary: `Registered debt facility of ${formatMoney(filing.amount.inr, 'crores')}.`,
      };
    case 'Loan repaid':
      return {
        title: `Loan repaid — ${filing.lender}`,
        summary: `Recorded satisfaction/repayment of ${formatMoney(filing.amount.inr, 'crores')}.`,
      };
    case 'Director left':
      return {
        title: `Director resigned — ${filing.name}`,
        summary: `${filing.name} stepped down from the board.`,
      };
    case 'Director joined':
      return {
        title: `Director appointed — ${filing.name}`,
        summary: `${filing.name} joined the board.`,
      };
  }
}

function getEventIcon(form: FilingForm) {
  switch (form) {
    case 'Incorporation':
      return Building2;
    case 'Accounts':
      return FileBarChart2;
    case 'Annual return':
      return FileCheck;
    case 'Share allotment':
      return Coins;
    case 'Loan registered':
    case 'Loan repaid':
      return Landmark;
    case 'Director left':
      return UserMinus;
    case 'Director joined':
      return UserPlus;
  }
}

export function TimelineTab({ dataset, onInspectFiling }: TimelineTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategory>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');

  const anomalyById = useMemo(() => {
    const map = new Map<string, AnomalyRecord>();
    for (const anomaly of dataset.anomalies) {
      map.set(anomaly.id, anomaly);
    }
    return map;
  }, [dataset.anomalies]);

  const calendarYears = useMemo(() => {
    const set = new Set<string>();
    for (const filing of dataset.filings) {
      set.add(filing.filed.iso.slice(0, 4));
    }
    return Array.from(set).sort();
  }, [dataset.filings]);

  const filteredFilings = useMemo(() => {
    return dataset.filings.filter((filing) => {
      if (categoryFilter !== 'all' && getCategory(filing.form) !== categoryFilter) {
        return false;
      }
      if (yearFilter !== 'all' && !filing.filed.iso.startsWith(yearFilter)) {
        return false;
      }
      return true;
    });
  }, [dataset.filings, categoryFilter, yearFilter]);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              Chronological Filing Timeline
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
              {filteredFilings.length} / {dataset.filings.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="timeline-category">
              Filter by category
            </label>
            <select
              id="timeline-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as TimelineCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="timeline-year">
              Filter by calendar year
            </label>
            <select
              id="timeline-year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">All Years</option>
              {calendarYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            {(categoryFilter !== 'all' || yearFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setYearFilter('all');
                }}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Sorted strictly by normalized filing date (not raw JSON array order). Includes superseded
          records for lineage transparency.
        </p>
      </Card>

      {/* Empty state */}
      {filteredFilings.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No filings match the selected filters.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try choosing another category or clearing the year filter.
          </p>
        </Card>
      ) : (
        <div className="relative space-y-3 pl-5 sm:pl-7">
          {/* Vertical spine */}
          <div
            className="absolute top-2 bottom-2 left-2 w-px bg-slate-200 sm:left-3"
            aria-hidden="true"
          />

          {filteredFilings.map((filing) => {
            const Icon = getEventIcon(filing.form);
            const { title, summary } = describeFiling(filing);
            const linkedAnomalies = filing.anomalyIds
              .map((id) => anomalyById.get(id))
              .filter(
                (a): a is AnomalyRecord =>
                  a !== undefined &&
                  a.code !== 'MIXED_MONETARY_UNITS' &&
                  a.code !== 'MISSING_EVENT_FY_METADATA'
              );
            const hasCritical = linkedAnomalies.some((a) => a.severity === 'critical');
            const isSuperseded = filing.revision?.status === 'superseded';
            const status =
              filing.revision?.status === 'revised'
                ? 'revised'
                : filing.revision?.status === 'superseded'
                  ? 'superseded'
                  : 'active';

            return (
              <div key={`${filing.id}-${filing.rawIndex}`} className="relative">
                {/* Node dot */}
                <span
                  aria-hidden="true"
                  className={`absolute top-4 -left-[19px] flex h-5 w-5 items-center justify-center rounded-full border sm:-left-[25px] ${
                    hasCritical
                      ? 'border-amber-400 bg-amber-100 text-amber-800'
                      : isSuperseded
                        ? 'border-slate-300 bg-slate-100 text-slate-500'
                        : 'border-slate-300 bg-white text-[#1e3a5f]'
                  }`}
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>

                <Card
                  className={`p-4 transition-colors ${
                    hasCritical
                      ? 'border-amber-200 bg-amber-50/30'
                      : isSuperseded
                        ? 'border-dashed border-slate-300 bg-slate-50/70'
                        : 'hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          {formatDisplayDate(filing.filed.iso)}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
                          {getCategoryLabel(filing.form)}
                        </span>
                        <FilingIdChip
                          id={filing.id}
                          onClick={onInspectFiling}
                          muted={isSuperseded}
                        />
                        {status !== 'active' && <FilingStatusBadge status={status} />}
                      </div>

                      <h3
                        className={`text-sm font-semibold ${
                          isSuperseded ? 'text-slate-600' : 'text-slate-900'
                        }`}
                      >
                        {title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600">{summary}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onInspectFiling(filing.id)}
                      className="shrink-0 cursor-pointer self-start rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Inspect
                    </button>
                  </div>

                  {linkedAnomalies.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                      {linkedAnomalies.map((anomaly) => (
                        <span
                          key={anomaly.id}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            anomaly.severity === 'critical'
                              ? anomaly.confirmation === 'suspected'
                                ? 'border-amber-300 bg-amber-100 text-amber-900'
                                : 'border-rose-200 bg-rose-50 text-rose-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {anomaly.confirmation === 'suspected'
                            ? 'Suspected: '
                            : anomaly.confirmation === 'confirmed'
                              ? 'Confirmed: '
                              : ''}
                          {anomaly.title}
                        </span>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
