import { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Replace } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDisplayDate } from '../../lib/dateUtils';
import {
  formatMoney,
  formatPercentage,
  fromInr,
} from '../../lib/financialUtils';
import type {
  ProcessedAccountsFiling,
  ProcessedDataset,
} from '../../types/filing';
import { Card, FilingIdChip } from '../ui/Badges';
import { FinancialTooltip, type FinancialChartDatum } from './FinancialTooltips';

interface FinancialsTabProps {
  dataset: ProcessedDataset;
  onInspectFiling: (filingId: string) => void;
}

const YOY_VISUAL_CAP = 150;

function formatCompactAxisLakhs(value: number): string {
  return `₹${value}`;
}

export function FinancialsTab({ dataset, onInspectFiling }: FinancialsTabProps) {
  const [showHypothetical, setShowHypothetical] = useState(false);

  const missingRow = dataset.financialYears.find((r) => r.isMissingAccounts) ?? null;
  const flaggedRow = dataset.financialYears.find((r) => r.hasSuspectedUnitAnomaly) ?? null;

  const chartData: FinancialChartDatum[] = dataset.financialYears.map((row) => {
    const yoy = row.yoyRevenuePct;
    const isCapped = yoy !== null && Math.abs(yoy) > YOY_VISUAL_CAP;
    const yoyDisplayValue =
      yoy === null
        ? null
        : isCapped
          ? Math.sign(yoy) * YOY_VISUAL_CAP
          : yoy;

    return {
      financialYear: row.financialYear,
      accountsFilingId: row.accountsFilingId,
      rawUnit: row.rawUnit,
      rawRevenue: row.rawRevenue,
      rawProfit: row.rawProfit,
      revenueInr: row.revenueInr,
      profitInr: row.profitInr,
      revenueLakhs: row.revenueInr !== null ? fromInr(row.revenueInr, 'lakhs') : null,
      profitLakhs: row.profitInr !== null ? fromInr(row.profitInr, 'lakhs') : null,
      hypotheticalRevenueLakhs:
        row.hypotheticalCroresScenario !== null
          ? fromInr(row.hypotheticalCroresScenario.revenueInr, 'lakhs')
          : null,
      netMarginPct: row.netMarginPct,
      yoyRevenuePct: yoy,
      yoyDisplayValue,
      yoyIsCapped: isCapped,
      yoyBasis: row.yoyBasis,
      isMissingAccounts: row.isMissingAccounts,
      isRevised: row.isRevised,
      isPartialYear: row.isPartialYear,
      hasSuspectedUnitAnomaly: row.hasSuspectedUnitAnomaly,
      hasDuplicateCollapsed: row.hasDuplicateCollapsed,
    };
  });

  const revisedFiling = dataset.filings.find(
    (f): f is ProcessedAccountsFiling =>
      f.form === 'Accounts' && f.revision?.status === 'revised'
  );
  const supersededFiling = revisedFiling?.revision?.supersedesId
    ? dataset.filings.find(
        (f): f is ProcessedAccountsFiling =>
          f.form === 'Accounts' && f.id === revisedFiling.revision?.supersedesId
      )
    : undefined;

  const hasCappedYoY = chartData.some((d) => d.yoyIsCapped);

  return (
    <div className="space-y-6">
      {/* Header & opt-in scenario toggle */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Financial Performance (All figures in ₹ Lakhs)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Source filings mix {dataset.summary.monetaryUnitsUsed.join(', ')}; normalized to exact
            integer INR internally and presented in ₹ lakhs.
          </p>
        </div>
        {flaggedRow && (
          <button
            type="button"
            onClick={() => setShowHypothetical((prev) => !prev)}
            aria-pressed={showHypothetical}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              showHypothetical
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {showHypothetical ? (
              <EyeOff className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>
              {showHypothetical ? 'Hide' : 'Overlay'} hypothetical {flaggedRow.accountsFilingId}{' '}
              crores reading
            </span>
          </button>
        )}
      </div>

      {showHypothetical && flaggedRow && flaggedRow.hypotheticalCroresScenario && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong>Unconfirmed hypothesis overlay enabled:</strong> The outlined dashed bar for FY{' '}
            {flaggedRow.financialYear} ({flaggedRow.accountsFilingId}) illustrates what revenue
            would be if its unit were <code>crores</code> (
            <span className="font-semibold tabular-nums">
              {formatMoney(flaggedRow.hypotheticalCroresScenario.revenueInr, 'lakhs')}
            </span>
            ). The canonical literal value (
            <span className="font-semibold tabular-nums">
              {formatMoney(flaggedRow.revenueInr ?? 0, 'lakhs')}
            </span>
            , unit: <code>{flaggedRow.rawUnit}</code>) remains unchanged everywhere.
          </p>
        </div>
      )}

      {/* Charts 1 & 2: Revenue + Profit/Loss */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Revenue Trend (₹ Lakhs)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                FY {missingRow?.financialYear ?? '—'} is left empty; {flaggedRow?.accountsFilingId}{' '}
                is shown at literal reported scale.
              </p>
            </div>
            {missingRow && (
              <span className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Gap: FY {missingRow.financialYear}
              </span>
            )}
          </div>

          <div className="mt-4 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 18, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="financialYear"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactAxisLakhs}
                />
                <Tooltip
                  content={
                    <FinancialTooltip mode="revenue" showHypothetical={showHypothetical} />
                  }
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
                <Bar
                  dataKey="revenueLakhs"
                  name="Reported Revenue"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.financialYear}
                      fill={
                        entry.hasSuspectedUnitAnomaly
                          ? '#d97706'
                          : entry.isRevised
                            ? '#1d4ed8'
                            : '#1e3a5f'
                      }
                    />
                  ))}
                  <LabelList
                    dataKey="hasSuspectedUnitAnomaly"
                    position="top"
                    formatter={(val) => (val === true ? 'Flag!' : '')}
                    style={{ fontSize: 10, fill: '#b45309', fontWeight: 700 }}
                  />
                </Bar>
                {showHypothetical && (
                  <Bar
                    dataKey="hypotheticalRevenueLakhs"
                    name="Hypothetical (Crores)"
                    fill="#fef3c7"
                    stroke="#b45309"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={38}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Profit / Loss Trend (₹ Lakhs)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Negative profits (losses) are shown in red below ₹0.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-600" aria-hidden="true" />
                Profit
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-rose-600" aria-hidden="true" />
                Loss
              </span>
            </div>
          </div>

          <div className="mt-4 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 18, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="financialYear"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactAxisLakhs}
                />
                <ReferenceLine y={0} stroke="#475569" strokeWidth={1.25} />
                {missingRow && (
                  <ReferenceArea
                    x1={missingRow.financialYear}
                    x2={missingRow.financialYear}
                    fill="#f1f5f9"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                  />
                )}
                <Tooltip
                  content={<FinancialTooltip mode="profit" />}
                  cursor={{ fill: '#f1f5f9', opacity: 0.7 }}
                />
                <Bar dataKey="profitLakhs" name="Profit / Loss" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.financialYear}
                      fill={
                        entry.hasSuspectedUnitAnomaly
                          ? '#d97706'
                          : (entry.profitLakhs ?? 0) < 0
                            ? '#be123c'
                            : '#047857'
                      }
                    />
                  ))}
                  <LabelList
                    dataKey="profitLakhs"
                    position="top"
                    formatter={(val) => {
                      if (typeof val !== 'number') return '';
                      return val < 0 ? `${val.toFixed(1)} (Loss)` : val.toFixed(1);
                    }}
                    style={{ fontSize: 9.5, fill: '#334155', fontWeight: 500 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts 3 & 4: Net Profit Margin + YoY Growth */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Net Profit Margin (%)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Line breaks across missing FY {missingRow?.financialYear ?? '—'} (no interpolation).
              Margin is unit-invariant — notice FY {flaggedRow?.financialYear ?? '—'} stays in line
              with adjacent years.
            </p>
          </div>

          <div className="mt-4 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 18, right: 26, left: -4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="financialYear"
                  padding={{ left: 10, right: 10 }}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}%`}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                {missingRow && (
                  <ReferenceArea
                    x1={missingRow.financialYear}
                    x2={missingRow.financialYear}
                    fill="#f1f5f9"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                  />
                )}
                <Tooltip content={<FinancialTooltip mode="margin" />} />
                <Line
                  type="monotone"
                  dataKey="netMarginPct"
                  stroke="#1e3a5f"
                  strokeWidth={2.5}
                  connectNulls={false}
                  dot={(props) => {
                    const { cx, cy, payload } = props;
                    if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
                      return <g key={`empty-${props.index}`} />;
                    }
                    const point = payload as FinancialChartDatum;
                    if (point.netMarginPct === null) {
                      return <g key={point.financialYear} />;
                    }
                    const fill = point.hasSuspectedUnitAnomaly
                      ? '#d97706'
                      : point.netMarginPct < 0
                        ? '#be123c'
                        : '#047857';
                    return (
                      <circle
                        key={point.financialYear}
                        cx={cx}
                        cy={cy}
                        r={point.hasSuspectedUnitAnomaly ? 6 : 4.5}
                        fill={fill}
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{ r: 6.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                YoY Revenue Growth (%)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Computed only for adjacent FYs with data. FY 2020–21 gap prevents a 1-year YoY for
                FY 2021–22.
              </p>
            </div>
            {hasCappedYoY && (
              <span className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Bar height capped at ±{YOY_VISUAL_CAP}%
              </span>
            )}
          </div>

          <div className="mt-4 h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 20, right: 12, left: -4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="financialYear"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[-120, 175]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}%`}
                />
                <ReferenceLine y={0} stroke="#475569" strokeWidth={1.25} />
                {missingRow && (
                  <ReferenceArea
                    x1={missingRow.financialYear}
                    x2={missingRow.financialYear}
                    fill="#f1f5f9"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                  />
                )}
                <Tooltip
                  content={<FinancialTooltip mode="yoy" />}
                  cursor={{ fill: '#f1f5f9', opacity: 0.7 }}
                />
                <Bar dataKey="yoyDisplayValue" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.financialYear}
                      fill={
                        entry.hasSuspectedUnitAnomaly || entry.yoyIsCapped
                          ? '#d97706'
                          : (entry.yoyRevenuePct ?? 0) < 0
                            ? '#be123c'
                            : '#047857'
                      }
                    />
                  ))}
                  <LabelList
                    dataKey="yoyRevenuePct"
                    position="top"
                    formatter={(val) => {
                      if (typeof val !== 'number') return '';
                      return `${val >= 0 ? '+' : ''}${Math.abs(val) >= 1000 ? Math.round(val).toLocaleString('en-IN') : val.toFixed(1)}%`;
                    }}
                    style={{ fontSize: 9.5, fill: '#334155', fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {hasCappedYoY && (
            <p className="mt-2 text-[11px] text-slate-500">
              All anomalous years remain plotted. Bar heights exceeding ±{YOY_VISUAL_CAP}% are
              visually capped so typical years remain readable; exact literal percentages appear on
              labels, tooltips, and the table below.
            </p>
          )}
        </Card>
      </div>

      {/* Revision diff card */}
      {revisedFiling && supersededFiling && revisedFiling.revision && (
        <Card className="p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Replace className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Revised Accounts Comparison — FY {revisedFiling.financialYear}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  <FilingIdChip id={revisedFiling.id} onClick={onInspectFiling} /> (filed{' '}
                  {formatDisplayDate(revisedFiling.filed.iso)},{' '}
                  {revisedFiling.revision.daysAfterOriginal} days later) supersedes{' '}
                  <FilingIdChip id={supersededFiling.id} onClick={onInspectFiling} muted /> (filed{' '}
                  {formatDisplayDate(supersededFiling.filed.iso)}). Active metrics use{' '}
                  {revisedFiling.id}; {supersededFiling.id} is preserved in history.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-y border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2">Metric</th>
                  <th className="px-3 py-2 text-right">
                    Original ({supersededFiling.id})
                  </th>
                  <th className="px-3 py-2 text-right">
                    Revised ({revisedFiling.id})
                  </th>
                  <th className="px-3 py-2 text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-800">Revenue</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">
                    {formatMoney(supersededFiling.revenue.inr, 'lakhs')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatMoney(revisedFiling.revenue.inr, 'lakhs')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-emerald-700">
                    {formatMoney(revisedFiling.revision.deltaRevenueInr ?? 0, 'lakhs', {
                      showSign: true,
                    })}{' '}
                    ({formatPercentage(revisedFiling.revision.deltaRevenuePct ?? null, {
                      decimals: 2,
                      showSign: true,
                    })}
                    )
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-800">Profit</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">
                    {formatMoney(supersededFiling.profit.inr, 'lakhs')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatMoney(revisedFiling.profit.inr, 'lakhs')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-rose-700">
                    {formatMoney(revisedFiling.revision.deltaProfitInr ?? 0, 'lakhs', {
                      showSign: true,
                    })}{' '}
                    ({formatPercentage(revisedFiling.revision.deltaProfitPct ?? null, {
                      decimals: 2,
                      showSign: true,
                    })}
                    )
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-800">Net Margin</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">
                    {formatPercentage(supersededFiling.netMarginPct, { decimals: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatPercentage(revisedFiling.netMarginPct, { decimals: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">
                    {revisedFiling.netMarginPct !== null &&
                    supersededFiling.netMarginPct !== null
                      ? `${(revisedFiling.netMarginPct - supersededFiling.netMarginPct).toFixed(2)} pp`
                      : 'N/A'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Full Financial Summary Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Financial Year Ledger (Normalized to ₹ Lakhs)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Includes raw source units, explicit missing FY rows, and links to source filings.
          </p>
        </div>
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Financial Year</th>
                <th className="px-3 py-3">Source ID</th>
                <th className="px-3 py-3">Raw Unit & Figures</th>
                <th className="px-3 py-3 text-right">Revenue (₹ L)</th>
                <th className="px-3 py-3 text-right">Profit (₹ L)</th>
                <th className="px-3 py-3 text-right">Margin</th>
                <th className="px-3 py-3 text-right">YoY Rev.</th>
                <th className="px-4 py-3">Notes / Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {dataset.financialYears.map((row) => (
                <tr
                  key={row.financialYear}
                  className={
                    row.isMissingAccounts
                      ? 'bg-slate-50/80 text-slate-500'
                      : row.hasSuspectedUnitAnomaly
                        ? 'bg-amber-50/50'
                        : 'hover:bg-slate-50/60'
                  }
                >
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    FY {row.financialYear}
                  </td>
                  <td className="px-3 py-3">
                    {row.accountsFilingId ? (
                      <FilingIdChip id={row.accountsFilingId} onClick={onInspectFiling} />
                    ) : (
                      <span className="text-slate-400">Missing</span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                    {row.isMissingAccounts
                      ? '—'
                      : `${row.rawRevenue} / ${row.rawProfit} (${row.rawUnit})`}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-slate-900">
                    {row.revenueInr !== null ? formatMoney(row.revenueInr, 'lakhs') : '—'}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-medium ${
                      row.profitInr === null
                        ? 'text-slate-400'
                        : row.profitInr < 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {row.profitInr !== null ? formatMoney(row.profitInr, 'lakhs') : '—'}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700">
                    {formatPercentage(row.netMarginPct, { decimals: 2 })}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-medium ${
                      row.yoyRevenuePct === null
                        ? 'text-slate-400'
                        : row.yoyRevenuePct < 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {row.yoyRevenuePct !== null
                      ? formatPercentage(row.yoyRevenuePct, { decimals: 1, showSign: true })
                      : row.yoyBasis === 'prior_year_missing'
                        ? 'Gap*'
                        : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {row.isMissingAccounts && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          No Accounts Filing
                        </span>
                      )}
                      {row.hasSuspectedUnitAnomaly && (
                        <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          Suspected Unit Anomaly
                        </span>
                      )}
                      {row.isRevised && (
                        <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                          Revised (replaces {row.supersededAccountsFilingIds.join(', ')})
                        </span>
                      )}
                      {row.hasDuplicateCollapsed && (
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          1 Dup Collapsed
                        </span>
                      )}
                      {row.isPartialYear && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Partial Yr
                        </span>
                      )}
                      {row.isLateFiling && !row.isRevised && (
                        <span className="rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
                          Filed {row.accountsFiledIso ? formatDisplayDate(row.accountsFiledIso) : ''}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-[11px] text-slate-500">
          *FY 2021–22 YoY is not computed as a 1-year change because FY 2020–21 Accounts are
          missing.
        </p>
      </Card>
    </div>
  );
}
