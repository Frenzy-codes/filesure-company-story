import { formatMoney, formatPercentage } from '../../lib/financialUtils';
import type { YoYBasis } from '../../types/filing';

export interface FinancialChartDatum {
  financialYear: string;
  accountsFilingId: string | null;
  rawUnit: string | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  hypotheticalRevenueLakhs: number | null;
  netMarginPct: number | null;
  yoyRevenuePct: number | null;
  /** Visually capped YoY value for legible bars; tooltip & label always display literal yoyRevenuePct. */
  yoyDisplayValue: number | null;
  yoyIsCapped: boolean;
  yoyBasis: YoYBasis;
  isMissingAccounts: boolean;
  isRevised: boolean;
  isPartialYear: boolean;
  hasSuspectedUnitAnomaly: boolean;
  hasDuplicateCollapsed: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: FinancialChartDatum }>;
  mode: 'revenue' | 'profit' | 'margin' | 'yoy';
  showHypothetical?: boolean;
}

function getYoYLabel(basis: YoYBasis): string {
  switch (basis) {
    case 'first_year':
      return 'N/A (first year)';
    case 'missing_year':
      return 'Missing FY';
    case 'prior_year_missing':
      return 'N/A (prior FY missing)';
    case 'non_positive_base':
      return 'N/A (non-positive base)';
    case 'yoy':
      return 'N/A';
  }
}

export function FinancialTooltip({
  active,
  payload,
  mode,
  showHypothetical = false,
}: CustomTooltipProps) {
  const datum = active ? payload?.[0]?.payload : undefined;
  if (!datum) {
    return null;
  }

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5">
        <span className="font-semibold text-slate-900">FY {datum.financialYear}</span>
        {datum.accountsFilingId ? (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
            {datum.accountsFilingId}
          </span>
        ) : (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
            No filing
          </span>
        )}
      </div>

      {datum.isMissingAccounts ? (
        <p className="mt-2 text-slate-600">
          No Accounts filing exists for FY {datum.financialYear}. No value has been interpolated.
        </p>
      ) : (
        <div className="mt-2 space-y-1 tabular-nums">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Revenue</span>
            <span
              className={`font-semibold ${mode === 'revenue' ? 'text-[#1e3a5f]' : 'text-slate-900'}`}
            >
              {datum.revenueInr !== null ? formatMoney(datum.revenueInr, 'lakhs') : 'N/A'}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Profit / Loss</span>
            <span
              className={`font-semibold ${
                (datum.profitInr ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {datum.profitInr !== null ? formatMoney(datum.profitInr, 'lakhs') : 'N/A'}
              {(datum.profitInr ?? 0) < 0 ? ' (Loss)' : ''}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Net Margin</span>
            <span
              className={`font-medium ${
                mode === 'margin' ? 'text-[#1e3a5f]' : 'text-slate-800'
              }`}
            >
              {formatPercentage(datum.netMarginPct, { decimals: 2 })}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-slate-500">YoY Revenue</span>
            <span
              className={`font-medium ${
                mode === 'yoy' ? 'text-[#1e3a5f]' : 'text-slate-800'
              }`}
            >
              {datum.yoyRevenuePct !== null
                ? formatPercentage(datum.yoyRevenuePct, { decimals: 1, showSign: true })
                : getYoYLabel(datum.yoyBasis)}
            </span>
          </div>

          {datum.rawUnit && datum.rawRevenue !== null && datum.rawProfit !== null && (
            <div className="border-t border-slate-100 pt-1 text-[11px] text-slate-500">
              Source raw: {datum.rawRevenue} / {datum.rawProfit} ({datum.rawUnit})
            </div>
          )}

          {showHypothetical && datum.hypotheticalRevenueLakhs !== null && (
            <div className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
              Hypothetical crores reading:{' '}
              <strong>
                {formatMoney(datum.hypotheticalRevenueLakhs * 100_000, 'lakhs')}
              </strong>{' '}
              (unconfirmed)
            </div>
          )}

          {datum.hasSuspectedUnitAnomaly && (
            <p className="pt-0.5 text-[11px] font-medium text-amber-800">
              Suspected unit anomaly — literal value shown.
            </p>
          )}
          {datum.isRevised && (
            <p className="text-[11px] font-medium text-blue-700">
              Active revised filing figure.
            </p>
          )}
          {datum.isPartialYear && (
            <p className="text-[11px] text-slate-500">Partial first operating year.</p>
          )}
        </div>
      )}
    </div>
  );
}
