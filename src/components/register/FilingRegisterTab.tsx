import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/dateUtils';
import { formatMoney } from '../../lib/financialUtils';
import {
  FILING_FORMS,
  type AnomalyRecord,
  type DuplicateAuditEntry,
  type FilingForm,
  type ProcessedDataset,
  type ProcessedFiling,
} from '../../types/filing';
import {
  Card,
  ConfirmationBadge,
  FilingStatusBadge,
  SeverityBadge,
  type RegisterRowStatus,
} from '../ui/Badges';

interface FilingRegisterTabProps {
  dataset: ProcessedDataset;
  focusedFilingId: string | null;
  onClearFocus: () => void;
}

interface RegisterRow {
  rowKey: string;
  id: string;
  form: FilingForm;
  filedIso: string;
  filedRaw: string;
  isFormatInconsistent: boolean;
  financialYear: string | null;
  derivedEventFinancialYear: string | null;
  status: RegisterRowStatus;
  rawIndex: number;
  rawJson: unknown;
  canonicalFiling?: ProcessedFiling;
  duplicateEntry?: DuplicateAuditEntry;
  anomalyCount: number;
  highestSeverity: AnomalyRecord['severity'] | null;
}

const SEVERITY_RANK: Readonly<Record<AnomalyRecord['severity'], number>> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function summarizeNormalizedDetails(filing: ProcessedFiling): Array<[string, string]> {
  const details: Array<[string, string]> = [
    ['Original Filing ID', filing.id],
    ['Raw Array Index', String(filing.rawIndex)],
    ['Raw Date String', filing.filed.raw],
    ['Normalized Date (ISO)', filing.filed.iso],
    [
      'Official Financial Year',
      filing.financialYear ?? `null (derived event FY: ${filing.derivedEventFinancialYear})`,
    ],
  ];

  switch (filing.form) {
    case 'Incorporation':
      details.push(['Directors', filing.directors.join(', ')]);
      details.push(['Recorded Capital', formatMoney(filing.capital.inr, 'inr')]);
      details.push([
        'Partial First Year',
        `${filing.partialYearDays} / ${filing.totalYearDays} days`,
      ]);
      break;
    case 'Accounts':
      details.push(['Raw Unit', filing.revenue.rawUnit]);
      details.push([
        'Revenue (Normalized)',
        `${formatMoney(filing.revenue.inr, 'lakhs')} (${formatMoney(filing.revenue.inr, 'inr')})`,
      ]);
      details.push([
        'Profit (Normalized)',
        `${formatMoney(filing.profit.inr, 'lakhs')} (${formatMoney(filing.profit.inr, 'inr')})`,
      ]);
      if (filing.note) details.push(['Source Note', filing.note]);
      if (filing.revision?.supersedesId) {
        details.push(['Supersedes', filing.revision.supersedesId]);
      }
      if (filing.revision?.supersededById) {
        details.push(['Superseded By', filing.revision.supersededById]);
      }
      break;
    case 'Annual return':
      details.push(['Shareholders', String(filing.shareholders)]);
      break;
    case 'Share allotment':
      details.push(['Shares Issued', filing.shares.toLocaleString('en-IN')]);
      details.push(['Amount Raised', formatMoney(filing.raised.inr, 'inr')]);
      if (filing.impliedPricePerShareInr !== null) {
        details.push([
          'Implied Price / Share',
          `₹${filing.impliedPricePerShareInr.toFixed(2)} (face value vs premium unspecified)`,
        ]);
      }
      break;
    case 'Loan registered':
    case 'Loan repaid':
      details.push(['Lender', filing.lender]);
      details.push(['Amount', formatMoney(filing.amount.inr, 'crores')]);
      break;
    case 'Director left':
    case 'Director joined':
      details.push(['Director Name', filing.name]);
      break;
  }

  return details;
}

export function FilingRegisterTab({
  dataset,
  focusedFilingId,
  onClearFocus,
}: FilingRegisterTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [formFilter, setFormFilter] = useState<'all' | FilingForm>('all');
  const [fyFilter, setFyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'superseded' | 'duplicate'>('all');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const anomalyById = useMemo(() => {
    const map = new Map<string, AnomalyRecord>();
    for (const anomaly of dataset.anomalies) {
      map.set(anomaly.id, anomaly);
    }
    return map;
  }, [dataset.anomalies]);

  // Build unified register including collapsed duplicate audit entries so nothing is hidden.
  const rows = useMemo<RegisterRow[]>(() => {
    const result: RegisterRow[] = [];

    for (const filing of dataset.filings) {
      const relevantAnomalies = filing.anomalyIds
        .map((id) => anomalyById.get(id))
        .filter(
          (a): a is AnomalyRecord =>
            a !== undefined &&
            a.code !== 'MIXED_MONETARY_UNITS' &&
            a.code !== 'MISSING_EVENT_FY_METADATA'
        );

      const highestSeverity = relevantAnomalies.reduce<AnomalyRecord['severity'] | null>(
        (best, cur) =>
          best === null || SEVERITY_RANK[cur.severity] > SEVERITY_RANK[best]
            ? cur.severity
            : best,
        null
      );

      const status: RegisterRowStatus =
        filing.revision?.status === 'revised'
          ? 'revised'
          : filing.revision?.status === 'superseded'
            ? 'superseded'
            : 'active';

      result.push({
        rowKey: `canon-${filing.rawIndex}-${filing.id}`,
        id: filing.id,
        form: filing.form,
        filedIso: filing.filed.iso,
        filedRaw: filing.filed.raw,
        isFormatInconsistent: filing.filed.isFormatInconsistent,
        financialYear: filing.financialYear,
        derivedEventFinancialYear: filing.derivedEventFinancialYear,
        status,
        rawIndex: filing.rawIndex,
        rawJson: filing.raw,
        canonicalFiling: filing,
        anomalyCount: relevantAnomalies.length,
        highestSeverity,
      });

      for (const dup of filing.duplicateAudit) {
        result.push({
          rowKey: `dup-${dup.rawIndex}-${dup.raw.id}`,
          id: dup.raw.id,
          form: dup.raw.form,
          filedIso: dup.normalizedDate.iso,
          filedRaw: dup.normalizedDate.raw,
          isFormatInconsistent: dup.normalizedDate.isFormatInconsistent,
          financialYear: dup.raw.financial_year,
          derivedEventFinancialYear: filing.derivedEventFinancialYear,
          status: 'duplicate',
          rawIndex: dup.rawIndex,
          rawJson: dup.raw,
          duplicateEntry: dup,
          anomalyCount: 1 + (dup.normalizedDate.isFormatInconsistent ? 1 : 0),
          highestSeverity: 'high',
        });
      }
    }

    return result.sort((a, b) => {
      const dateCmp = a.filedIso.localeCompare(b.filedIso);
      if (dateCmp !== 0) return dateCmp;
      return a.rawIndex - b.rawIndex;
    });
  }, [dataset.filings, anomalyById]);

  // Honor navigation from FilingIdChip across tabs.
  useEffect(() => {
    if (!focusedFilingId) return;
    setSearchQuery(focusedFilingId);
    setFormFilter('all');
    setFyFilter('all');
    setStatusFilter('all');
    const matchingKeys = rows.filter((r) => r.id === focusedFilingId).map((r) => r.rowKey);
    if (matchingKeys.length > 0) {
      setExpandedKeys(new Set(matchingKeys));
    }
    onClearFocus();
  }, [focusedFilingId, rows, onClearFocus]);

  const fyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.financialYear) set.add(r.financialYear);
    }
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (query && !row.id.toLowerCase().includes(query) && !row.form.toLowerCase().includes(query)) {
        return false;
      }
      if (formFilter !== 'all' && row.form !== formFilter) {
        return false;
      }
      if (fyFilter === 'null' && row.financialYear !== null) {
        return false;
      }
      if (fyFilter !== 'all' && fyFilter !== 'null' && row.financialYear !== fyFilter) {
        return false;
      }
      if (statusFilter === 'active' && row.status !== 'active' && row.status !== 'revised') {
        return false;
      }
      if (statusFilter === 'superseded' && row.status !== 'superseded') {
        return false;
      }
      if (statusFilter === 'duplicate' && row.status !== 'duplicate') {
        return false;
      }
      return true;
    });
  }, [rows, searchQuery, formFilter, fyFilter, statusFilter]);

  const toggleRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Search & filter controls */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Filing Register & Audit Trail
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Displays all {rows.length} raw JSON records (including superseded and collapsed
              duplicate copies). Click any row to inspect normalized fields and original JSON.
            </p>
          </div>
          <span className="shrink-0 self-start rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums lg:self-center">
            {filteredRows.length} shown
          </span>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Filing ID (e.g. S1239)"
              aria-label="Search filings by ID"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <select
            aria-label="Filter by filing type"
            value={formFilter}
            onChange={(e) => setFormFilter(e.target.value as 'all' | FilingForm)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Filing Types</option>
            {FILING_FORMS.map((form) => (
              <option key={form} value={form}>
                {form}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by financial year"
            value={fyFilter}
            onChange={(e) => setFyFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Financial Years</option>
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
            <option value="null">Event filings (FY: null)</option>
          </select>

          <select
            aria-label="Filter by filing status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'active' | 'superseded' | 'duplicate')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active (incl. Revised)</option>
            <option value="superseded">Superseded</option>
            <option value="duplicate">Duplicate Copy</option>
          </select>
        </div>
      </Card>

      {/* Register Table */}
      <Card className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
              <tr>
                <th className="w-10 px-3 py-3">
                  <span className="sr-only">Expand</span>
                </th>
                <th className="px-3 py-3">Filing ID</th>
                <th className="px-3 py-3">Filing Type</th>
                <th className="px-3 py-3">Filing Date</th>
                <th className="px-3 py-3">Financial Year</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3">Data-Quality Indicator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No filing records match your search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isExpanded = expandedKeys.has(row.rowKey);
                  const linkedAnomalies = row.canonicalFiling
                    ? row.canonicalFiling.anomalyIds
                        .map((id) => anomalyById.get(id))
                        .filter(
                          (a): a is AnomalyRecord =>
                            a !== undefined &&
                            a.code !== 'MIXED_MONETARY_UNITS' &&
                            a.code !== 'MISSING_EVENT_FY_METADATA'
                        )
                    : [];

                  return (
                    <Fragment key={row.rowKey}>
                      <tr
                        onClick={() => toggleRow(row.rowKey)}
                        className={`cursor-pointer transition-colors ${
                          row.status === 'duplicate'
                            ? 'bg-amber-50/40 hover:bg-amber-50/70'
                            : row.status === 'superseded'
                              ? 'bg-slate-50/60 text-slate-600 hover:bg-slate-100/70'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-3 text-slate-400">
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {row.id}
                          </span>
                          <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                            #{row.rawIndex}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-800">{row.form}</td>
                        <td className="px-3 py-3 tabular-nums">
                          <div className="text-slate-800">{formatDisplayDate(row.filedIso)}</div>
                          {row.isFormatInconsistent && (
                            <div className="font-mono text-[10px] text-amber-700">
                              raw: {row.filedRaw}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {row.financialYear ? (
                            <span className="font-medium text-slate-800">
                              FY {row.financialYear}
                            </span>
                          ) : (
                            <span className="text-slate-400" title="Official field is null">
                              —{' '}
                              <span className="text-[10px]">
                                (event FY {row.derivedEventFinancialYear})
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <FilingStatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3">
                          {row.status === 'duplicate' ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Collapsed duplicate
                              {row.isFormatInconsistent ? ' + DMY date' : ''}
                            </span>
                          ) : row.highestSeverity ? (
                            <span className="inline-flex items-center gap-1.5">
                              <SeverityBadge severity={row.highestSeverity} />
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {row.anomalyCount} flag{row.anomalyCount === 1 ? '' : 's'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-emerald-700">No flags</span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={7} className="px-5 py-4">
                            <div className="grid gap-4 lg:grid-cols-2">
                              <div className="space-y-3">
                                <h4 className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                  {row.duplicateEntry
                                    ? 'Duplicate Audit Details'
                                    : 'Normalized Details'}
                                </h4>

                                {row.duplicateEntry ? (
                                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                                    <p className="font-semibold">Why this row was collapsed:</p>
                                    <p className="mt-1">{row.duplicateEntry.reason}</p>
                                    <p className="mt-1.5 text-[11px] text-amber-800">
                                      Raw array index: #{row.duplicateEntry.rawIndex} · Preserved
                                      here for audit traceability; excluded from active financial
                                      totals.
                                    </p>
                                  </div>
                                ) : row.canonicalFiling ? (
                                  <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                                    {summarizeNormalizedDetails(row.canonicalFiling).map(
                                      ([label, value]) => (
                                        <div
                                          key={label}
                                          className="grid grid-cols-1 gap-0.5 px-3 py-2 sm:grid-cols-3 sm:gap-3"
                                        >
                                          <dt className="font-medium text-slate-500">{label}</dt>
                                          <dd className="text-slate-900 tabular-nums sm:col-span-2">
                                            {value}
                                          </dd>
                                        </div>
                                      )
                                    )}
                                  </dl>
                                ) : null}

                                {linkedAnomalies.length > 0 && (
                                  <div>
                                    <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                      Linked Findings
                                    </p>
                                    <div className="space-y-1.5">
                                      {linkedAnomalies.map((anomaly) => (
                                        <div
                                          key={anomaly.id}
                                          className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                                        >
                                          <SeverityBadge severity={anomaly.severity} />
                                          <ConfirmationBadge confirmation={anomaly.confirmation} />
                                          <span className="font-medium text-slate-800">
                                            {anomaly.title}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="space-y-2">
                                <h4 className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                  Original Raw JSON (Unmodified)
                                </h4>
                                <pre className="thin-scroll overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
                                  {JSON.stringify(row.rawJson, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
