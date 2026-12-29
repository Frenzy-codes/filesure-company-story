import {
  AlertOctagon,
  CheckCircle2,
  HelpCircle,
  Landmark,
  Users,
  XCircle,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/dateUtils';
import { formatMoney } from '../../lib/financialUtils';
import type { ProcessedDataset } from '../../types/filing';
import { Card, FilingIdChip } from '../ui/Badges';

interface GapsTabProps {
  dataset: ProcessedDataset;
  onInspectFiling: (filingId: string) => void;
}

export function GapsTab({ dataset, onInspectFiling }: GapsTabProps) {
  const missingAccountsRow = dataset.financialYears.find((r) => r.isMissingAccounts) ?? null;
  const missingReturns = dataset.summary.missingAnnualReturnYears;
  const shareAllotment = dataset.shareAllotments[0] ?? null;
  const shareholderRows = dataset.financialYears.filter((r) => r.shareholders !== null);
  const firstSh = shareholderRows[0] ?? null;
  const lastSh = shareholderRows[shareholderRows.length - 1] ?? null;
  const flaggedUnitRow = dataset.financialYears.find((r) => r.hasSuspectedUnitAnomaly) ?? null;

  const canConclude: string[] = [
    `The company was incorporated on ${dataset.incorporation ? formatDisplayDate(dataset.incorporation.filed.iso) : 'unknown date'} with ₹${dataset.incorporation ? (dataset.incorporation.capital.inr / 100_000).toFixed(2) : '—'} L initial recorded capital.`,
    `Reported accounts show revenue increased from ${formatMoney(dataset.financialYears.find((r) => !r.isMissingAccounts)?.revenueInr ?? 0, 'lakhs')} (FY 2016–17 partial year) to ${formatMoney([...dataset.financialYears].reverse().find((r) => !r.isMissingAccounts)?.revenueInr ?? 0, 'lakhs')} (FY 2024–25).`,
    `Two revised/original FY 2021–22 accounts exist (S1166 superseded by S1171, +₹10.00 L revenue, -₹1.70 L profit).`,
    `Director filings continued during FY 2020–21 (${missingAccountsRow?.eventFilingIds.join(', ') ?? 'none'}), showing the company was not completely inactive despite missing FY 2020–21 accounts.`,
    `Shareholder count rose from ${firstSh?.shareholders ?? '—'} (FY ${firstSh?.financialYear ?? '—'}) to ${lastSh?.shareholders ?? '—'} (FY ${lastSh?.financialYear ?? '—'}).`,
  ];

  const cannotConclude: string[] = [
    `Revenue, profit, or margin for FY ${missingAccountsRow?.financialYear ?? '—'} (no Accounts filing exists in the dataset).`,
    `The exact financial year or transaction that caused shareholder count to move from ${firstSh?.shareholders ?? '—'} to ${lastSh?.shareholders ?? '—'} (intervening annual returns are absent).`,
    shareAllotment
      ? `The face value vs. securities premium split, or allottee count/names, for share allotment ${shareAllotment.id} (only ${shareAllotment.shares.toLocaleString('en-IN')} shares and ${formatMoney(shareAllotment.raised.inr, 'lakhs')} raised are specified).`
      : 'Equity issuance terms (face value vs. premium).',
    flaggedUnitRow
      ? `Whether FY ${flaggedUnitRow.financialYear} (${flaggedUnitRow.accountsFilingId}) reflects a real contraction or a unit-mislabelling error — requires the signed filing PDF.`
      : 'Whether any outlier units represent data-entry errors.',
    'The root cause of the S1190/S1102 loan date conflict (cannot assume a year typo without external verification).',
    'Operational causes behind the FY 2019–20 loss (-₹22.60 L) or the delayed filing date (12 Jan 2021).',
  ];

  return (
    <div className="space-y-6">
      {/* Key gaps grid */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start gap-2.5">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Missing FY {missingAccountsRow?.financialYear ?? '—'} Accounts
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                No <code>Accounts</code> filing exists between FY 2019–20 and FY 2021–22. However,{' '}
                {missingAccountsRow?.eventFilingIds.map((id, idx) => (
                  <span key={id}>
                    {idx > 0 ? ' and ' : ''}
                    <FilingIdChip id={id} onClick={onInspectFiling} />
                  </span>
                ))}{' '}
                were filed on 02 Dec 2020 (inside FY 2020–21), so missing accounts do not imply
                dormancy. Charts leave this year blank with no interpolation.
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start gap-2.5">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Missing Shareholder Transition Year
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Annual returns report{' '}
                <strong>
                  {firstSh?.shareholders ?? '—'} shareholders
                </strong>{' '}
                in FY {firstSh?.financialYear} and FY 2017–18, then{' '}
                <strong>{lastSh?.shareholders ?? '—'} shareholders</strong> in FY{' '}
                {lastSh?.financialYear}. Because FY 2018–19 through FY 2021–22 annual returns are
                missing, the exact year and cause of the change cannot be confirmed.
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-5 md:col-span-2">
          <div className="flex items-start gap-2.5">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Unspecified Face Value / Premium Split
                </h3>
                {shareAllotment && (
                  <FilingIdChip id={shareAllotment.id} onClick={onInspectFiling} />
                )}
              </div>
              {shareAllotment ? (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Filed on {formatDisplayDate(shareAllotment.filed.iso)}:{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {shareAllotment.shares.toLocaleString('en-IN')} shares
                  </strong>{' '}
                  allotted raising{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {formatMoney(shareAllotment.raised.inr, 'lakhs')}
                  </strong>{' '}
                  (mathematically implies{' '}
                  <strong className="text-slate-900 tabular-nums">
                    ₹{shareAllotment.impliedPricePerShareInr?.toFixed(2)}/share
                  </strong>
                  ). The source JSON does not disclose face value, securities premium, allottee
                  names, or whether total paid-up capital equals initial capital plus proceeds.
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">No share allotment filings present.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* 9-FY Coverage Matrix */}
      <Card className="p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          Filing Coverage Matrix (FY 2016–17 to FY 2024–25)
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {missingReturns.length} of {dataset.financialYears.length} financial years lack Annual
          return filings; {dataset.summary.missingAccountsYears.length} lacks Accounts.
        </p>

        <div className="thin-scroll mt-4 overflow-x-auto">
          <div className="grid min-w-[680px] grid-cols-9 gap-2">
            {dataset.financialYears.map((row) => (
              <div
                key={row.financialYear}
                className={`rounded-lg border p-2.5 text-center ${
                  row.isMissingAccounts
                    ? 'border-dashed border-amber-300 bg-amber-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="text-[11px] font-bold text-slate-800 tabular-nums">
                  {row.financialYear}
                </div>
                <div className="mt-2 space-y-1.5 text-[10px] font-medium">
                  <div
                    className={`rounded px-1.5 py-0.5 ${
                      row.isMissingAccounts
                        ? 'bg-rose-100 text-rose-800'
                        : row.hasSuspectedUnitAnomaly
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {row.isMissingAccounts
                      ? 'Acct: Missing'
                      : row.hasSuspectedUnitAnomaly
                        ? 'Acct: Flagged'
                        : row.isRevised
                          ? 'Acct: Rev.'
                          : 'Acct: OK'}
                  </div>
                  <div
                    className={`rounded px-1.5 py-0.5 ${
                      row.isMissingAnnualReturn
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-blue-50 text-blue-800'
                    }`}
                  >
                    {row.isMissingAnnualReturn
                      ? 'AR: Missing'
                      : `AR: ${row.shareholders} SH`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* What can vs cannot be concluded */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              What Can Be Concluded
            </h3>
          </div>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
            {canConclude.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              What Cannot Be Concluded
            </h3>
          </div>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
            {cannotConclude.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Directors & Loans */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1e3a5f]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Director Tenure (Derived Strictly from Filings)
            </h3>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2">Director</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Sources</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {dataset.directors.map((d) => (
                  <tr key={d.name}>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{d.name}</td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {formatDisplayDate(d.startIso)} –{' '}
                      {d.endIso ? formatDisplayDate(d.endIso) : 'Present'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          d.status === 'active_per_filings'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {d.status === 'active_per_filings' ? 'Active (per filings)' : 'Exited'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <FilingIdChip id={d.joinFilingId} onClick={onInspectFiling} />
                        {d.exitFilingId && (
                          <FilingIdChip id={d.exitFilingId} onClick={onInspectFiling} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-[11px] text-slate-500">
            Status reflects recorded filings only and does not independently verify current MCA
            directorships.
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[#1e3a5f]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Recorded Loan Events & Conflict Check
            </h3>
          </div>
          <div className="mt-3 space-y-3">
            {dataset.loans.map((loan) => (
              <div
                key={`${loan.lender}-${loan.amount.inr}`}
                className={`rounded-lg border p-3.5 text-xs ${
                  loan.hasChronologyConflict
                    ? 'border-rose-200 bg-rose-50/50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{loan.lender}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(loan.amount.inr, 'crores')}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-slate-700 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Registered:</span>
                    <span className="inline-flex items-center gap-1.5">
                      {loan.registeredIso ? formatDisplayDate(loan.registeredIso) : '—'}
                      {loan.registeredFilingId && (
                        <FilingIdChip id={loan.registeredFilingId} onClick={onInspectFiling} />
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Repaid:</span>
                    <span className="inline-flex items-center gap-1.5">
                      {loan.repaidIso ? formatDisplayDate(loan.repaidIso) : '—'}
                      {loan.repaidFilingId && (
                        <FilingIdChip id={loan.repaidFilingId} onClick={onInspectFiling} />
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-200/70 pt-1.5">
                    <span>Computed Duration:</span>
                    <span className="font-semibold text-rose-800">
                      {loan.durationDays !== null
                        ? `${loan.durationDays} days`
                        : 'Conflict (not computed)'}
                    </span>
                  </div>
                </div>
                {loan.hasChronologyConflict && (
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-rose-900">
                    <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Confirmed conflict: repayment date precedes registration date by{' '}
                      <strong>{loan.conflictDaysBeforeRegistration} days</strong>. Original dates
                      are preserved and no negative tenure or typo correction is assumed.
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
