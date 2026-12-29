import {
  AlertOctagon,
  ArrowRight,
  Building2,
  FileCheck2,
  HelpCircle,
  Scale,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDisplayDate } from '../../lib/dateUtils';
import { formatMoney, formatPercentage, fromInr } from '../../lib/financialUtils';
import type { ProcessedDataset } from '../../types/filing';
import type { DashboardTab } from '../layout/Header';
import { Card, FilingIdChip } from '../ui/Badges';

interface OverviewTabProps {
  dataset: ProcessedDataset;
  onNavigateTab: (tab: DashboardTab) => void;
  onInspectFiling: (filingId: string) => void;
}

interface PreviewPoint {
  fy: string;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  filingId: string | null;
  isMissing: boolean;
  isFlagged: boolean;
  isRevised: boolean;
}

interface PreviewTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: PreviewPoint }>;
}

function PreviewTooltip({ active, payload }: PreviewTooltipProps) {
  const datum = active ? payload?.[0]?.payload : undefined;
  if (!datum) {
    return null;
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 font-semibold text-slate-900">
        <span>FY {datum.fy}</span>
        {datum.filingId && (
          <span className="font-mono text-[11px] font-medium text-slate-500">
            {datum.filingId}
          </span>
        )}
      </div>
      {datum.isMissing ? (
        <p className="mt-1 text-slate-500">No Accounts filing available</p>
      ) : (
        <div className="mt-1.5 space-y-0.5 tabular-nums">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Revenue:</span>
            <span className="font-semibold text-slate-900">
              {formatMoney((datum.revenueLakhs ?? 0) * 100_000, 'lakhs')}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Profit:</span>
            <span
              className={`font-semibold ${
                (datum.profitLakhs ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {formatMoney((datum.profitLakhs ?? 0) * 100_000, 'lakhs')}
            </span>
          </div>
          {datum.isFlagged && (
            <p className="pt-1 font-medium text-amber-800">
              Flagged: suspected unit anomaly (unconfirmed)
            </p>
          )}
          {datum.isRevised && (
            <p className="pt-0.5 font-medium text-blue-700">Revised filing figure</p>
          )}
        </div>
      )}
    </div>
  );
}

export function OverviewTab({
  dataset,
  onNavigateTab,
  onInspectFiling,
}: OverviewTabProps) {
  const { summary, financialYears, directors, loans, incorporation, multiYearSpans } = dataset;

  const reportedRows = financialYears.filter((r) => !r.isMissingAccounts);
  const firstReported = reportedRows[0] ?? null;
  const latestReported = reportedRows[reportedRows.length - 1] ?? null;
  const lossRows = reportedRows.filter((r) => (r.profitInr ?? 0) < 0);
  const missingRow = financialYears.find((r) => r.isMissingAccounts) ?? null;
  const flaggedRow = financialYears.find((r) => r.hasSuspectedUnitAnomaly) ?? null;
  const conflictLoan = loans.find((l) => l.hasChronologyConflict) ?? null;
  const activeDirectors = directors.filter((d) => d.status === 'active_per_filings');
  const exitedDirector = directors.find((d) => d.status === 'exited') ?? null;

  const latestShareholdersRow = [...financialYears]
    .reverse()
    .find((r) => r.shareholders !== null) ?? null;
  const earliestShareholdersRow =
    financialYears.find((r) => r.shareholders !== null) ?? null;

  const cleanTwoYrSpan = multiYearSpans.find((s) => s.excludesFlaggedYears) ?? null;

  const previewData: PreviewPoint[] = financialYears.map((row) => ({
    fy: row.financialYear,
    revenueLakhs: row.revenueInr !== null ? fromInr(row.revenueInr, 'lakhs') : null,
    profitLakhs: row.profitInr !== null ? fromInr(row.profitInr, 'lakhs') : null,
    filingId: row.accountsFilingId,
    isMissing: row.isMissingAccounts,
    isFlagged: row.hasSuspectedUnitAnomaly,
    isRevised: row.isRevised,
  }));

  const kpis = [
    {
      label: 'Total Raw Filings',
      value: summary.rawRecordCount,
      hint: `${Object.values(summary.formCountsRaw).filter((c) => c > 0).length} filing types`,
    },
    {
      label: 'Unique Filings',
      value: summary.uniqueFilingCount,
      hint:
        summary.duplicateRowsCollapsed > 0
          ? `${summary.duplicateRowsCollapsed} duplicate collapsed`
          : 'No duplicates detected',
    },
    {
      label: 'Active Filings',
      value: summary.activeFilingCount,
      hint: 'Used in headline metrics',
    },
    {
      label: 'Superseded Filings',
      value: summary.supersededFilingCount,
      hint: 'Retained for revision history',
    },
    {
      label: 'Data-Quality Findings',
      value: dataset.anomalies.length,
      hint: `${summary.anomaliesByConfirmation.confirmed} confirmed · ${summary.anomaliesByConfirmation.suspected} suspected · ${summary.anomaliesByConfirmation.informational} info`,
      accent: true,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Core dataset KPIs */}
      <section aria-label="Dataset summary metrics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map((kpi) => (
            <Card
              key={kpi.label}
              className={`p-4 ${kpi.accent ? 'col-span-2 border-amber-200 bg-amber-50/40 sm:col-span-1' : ''}`}
            >
              <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-600">{kpi.hint}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Critical attention banner derived strictly from detected anomalies */}
      {(flaggedRow || conflictLoan) && (
        <section
          aria-label="Key review items"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 sm:px-5"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <AlertOctagon
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="space-y-1 text-sm text-amber-950">
                <p className="font-semibold">
                  {summary.anomaliesBySeverity.critical} critical review item
                  {summary.anomaliesBySeverity.critical === 1 ? '' : 's'} require context before
                  interpreting trends
                </p>
                <p className="text-xs leading-relaxed text-amber-900">
                  {conflictLoan && (
                    <>
                      <strong>Confirmed conflict:</strong> Loan repayment ({conflictLoan.repaidFilingId})
                      is dated {conflictLoan.conflictDaysBeforeRegistration} days before registration (
                      {conflictLoan.registeredFilingId}) for {conflictLoan.lender}.{' '}
                    </>
                  )}
                  {flaggedRow && flaggedRow.accountsFilingId && (
                    <>
                      <strong>Suspected anomaly (unconfirmed):</strong> FY {flaggedRow.financialYear}{' '}
                      ({flaggedRow.accountsFilingId}) is reported in <code>{flaggedRow.rawUnit}</code> at{' '}
                      {formatMoney(flaggedRow.revenueInr ?? 0, 'lakhs')} despite steady margins —
                      literal values are preserved.
                    </>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('quality')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 md:self-center"
            >
              Open Data Quality Centre
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Company Story narrative + Revenue preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#1e3a5f]" aria-hidden="true" />
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">
              Company Story (Filing-Based Summary)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Generated strictly from available filing records — no external facts assumed.
          </p>

          <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
            {incorporation && (
              <p>
                <strong className="font-semibold text-slate-900">{dataset.company}</strong> was
                incorporated on{' '}
                <span className="tabular-nums font-medium text-slate-900">
                  {formatDisplayDate(incorporation.filed.iso)}
                </span>{' '}
                with initial recorded capital of{' '}
                <span className="tabular-nums font-medium text-slate-900">
                  {formatMoney(incorporation.capital.inr, 'lakhs')}
                </span>{' '}
                and founding directors {incorporation.directors.join(' and ')}{' '}
                <FilingIdChip id={incorporation.id} onClick={onInspectFiling} />.
              </p>
            )}

            {firstReported && latestReported && (
              <p>
                Across the{' '}
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {summary.reportedAccountsYears.length}
                </strong>{' '}
                years with reported accounts (FY {firstReported.financialYear} to FY{' '}
                {latestReported.financialYear}), recorded revenue grew from{' '}
                <span className="tabular-nums font-medium text-slate-900">
                  {formatMoney(firstReported.revenueInr ?? 0, 'lakhs')}
                </span>{' '}
                in its partial opening year to{' '}
                <span className="tabular-nums font-medium text-slate-900">
                  {formatMoney(latestReported.revenueInr ?? 0, 'lakhs')}
                </span>{' '}
                with net profit of{' '}
                <span
                  className={`tabular-nums font-medium ${
                    (latestReported.profitInr ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatMoney(latestReported.profitInr ?? 0, 'lakhs')}
                </span>{' '}
                ({formatPercentage(latestReported.netMarginPct, { decimals: 2 })} margin) in FY{' '}
                {latestReported.financialYear}{' '}
                {latestReported.accountsFilingId && (
                  <FilingIdChip id={latestReported.accountsFilingId} onClick={onInspectFiling} />
                )}
                .
                {cleanTwoYrSpan && cleanTwoYrSpan.totalRevenueChangePct !== null && (
                  <>
                    {' '}
                    Bypassing the flagged FY {flaggedRow?.financialYear} filing, revenue grew{' '}
                    <span className="tabular-nums font-medium text-emerald-700">
                      {formatPercentage(cleanTwoYrSpan.totalRevenueChangePct, {
                        decimals: 1,
                        showSign: true,
                      })}
                    </span>{' '}
                    ({formatPercentage(cleanTwoYrSpan.revenueCagrPct, { decimals: 1 })} CAGR) from
                    FY {cleanTwoYrSpan.fromFinancialYear} to FY {cleanTwoYrSpan.toFinancialYear}.
                  </>
                )}
              </p>
            )}

            <p>
              {lossRows.length > 0 && (
                <>
                  Reported accounts show losses in{' '}
                  {lossRows.map((r) => `FY ${r.financialYear}`).join(' and ')} (causes are not
                  stated in the dataset).{' '}
                </>
              )}
              {missingRow && (
                <>
                  Accounts for{' '}
                  <strong className="font-semibold text-slate-900">
                    FY {missingRow.financialYear} are missing
                  </strong>
                  , though filing activity continued during that period.{' '}
                </>
              )}
              {exitedDirector && activeDirectors.length > 0 && (
                <>
                  Board records show {exitedDirector.name} exited on{' '}
                  <span className="tabular-nums">
                    {exitedDirector.endIso ? formatDisplayDate(exitedDirector.endIso) : 'unknown'}
                  </span>
                  , keeping {activeDirectors.length} recorded directors active per filings.
                </>
              )}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onNavigateTab('timeline')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              View Chronological Timeline
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('gaps')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Inspect Missing Information
            </button>
          </div>
        </Card>

        <Card className="flex flex-col p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                Revenue Trajectory (₹ Lakhs)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Literal reported values normalized to INR. FY {missingRow?.financialYear ?? '—'} is
                shown as an explicit gap; amber bar marks suspected unit anomaly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('financials')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-semibold text-[#1e3a5f] hover:text-blue-700"
            >
              Full Financials
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 h-64 w-full min-w-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={previewData} margin={{ top: 10, right: 8, left: -4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="fy"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `₹${v}`}
                />
                <Tooltip
                  content={<PreviewTooltip />}
                  cursor={{ fill: '#f1f5f9', opacity: 0.7 }}
                />
                {missingRow && (
                  <ReferenceArea
                    x1={missingRow.financialYear}
                    x2={missingRow.financialYear}
                    fill="#f1f5f9"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                  />
                )}
                <Bar dataKey="revenueLakhs" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {previewData.map((entry) => (
                    <Cell
                      key={entry.fy}
                      fill={
                        entry.isFlagged
                          ? '#d97706'
                          : entry.isRevised
                            ? '#1d4ed8'
                            : '#1e3a5f'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1e3a5f]" aria-hidden="true" />
              Reported Accounts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1d4ed8]" aria-hidden="true" />
              Revised (S1171 active)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" aria-hidden="true" />
              Suspected unit anomaly (unconfirmed)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-400 bg-slate-100"
                aria-hidden="true"
              />
              Missing FY {missingRow?.financialYear ?? '—'}
            </span>
          </div>
        </Card>
      </div>

      {/* Snapshot cards */}
      <section aria-label="Company snapshots" className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <FileCheck2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Latest Reported FY ({latestReported?.financialYear ?? '—'})
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
            {latestReported?.revenueInr !== null && latestReported?.revenueInr !== undefined
              ? formatMoney(latestReported.revenueInr, 'lakhs')
              : 'N/A'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            Profit:{' '}
            <span
              className={
                (latestReported?.profitInr ?? 0) >= 0
                  ? 'font-medium text-emerald-700'
                  : 'font-medium text-rose-700'
              }
            >
              {latestReported?.profitInr !== null && latestReported?.profitInr !== undefined
                ? formatMoney(latestReported.profitInr, 'lakhs')
                : 'N/A'}
            </span>{' '}
            ({formatPercentage(latestReported?.netMarginPct ?? null, { decimals: 2 })})
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="h-4 w-4 text-[#1e3a5f]" aria-hidden="true" />
            Recorded Directors
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
            {activeDirectors.length} Active
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-600">
            {activeDirectors.map((d) => d.name).join(', ')}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Scale className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Latest Shareholder Count
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
            {latestShareholdersRow?.shareholders ?? 'Unknown'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            As of FY {latestShareholdersRow?.financialYear ?? '—'} (was{' '}
            {earliestShareholdersRow?.shareholders ?? '—'} in FY{' '}
            {earliestShareholdersRow?.financialYear ?? '—'})
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <HelpCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Annual Return Coverage
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
            {summary.reportedAnnualReturnYears.length} / {financialYears.length} FYs
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {summary.missingAnnualReturnYears.length} years missing returns
          </p>
        </Card>
      </section>
    </div>
  );
}
