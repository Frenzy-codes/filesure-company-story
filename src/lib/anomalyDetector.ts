/**
 * Rule-based data quality and anomaly detection engine.
 *
 * Design rules:
 * - Zero hardcoded filing IDs: every detector operates strictly on schema/values.
 * - Never mutates source records or silently corrects values.
 * - Separates confirmed issues, suspected anomalies, and informational notices.
 */

import { getFinancialYearStartYear } from './dateUtils';
import {
  buildHypotheticalCroresScenario,
  computeYoYChangePct,
  formatMoney,
} from './financialUtils';
import type {
  AnomalyConfirmation,
  AnomalyRecord,
  AnomalySeverity,
  DuplicateAuditEntry,
  FinancialYearRow,
  LoanPairSummary,
  MonetaryUnit,
  ProcessedAccountsFiling,
  ProcessedFiling,
  ProcessedIncorporationFiling,
  RawSequenceEntry,
} from '../types/filing';

export interface AnomalyDetectionContext {
  sourceNote: string | null;
  allUniqueFilings: ProcessedFiling[];
  duplicateAudits: DuplicateAuditEntry[];
  rawSequence: RawSequenceEntry[];
  financialYears: FinancialYearRow[];
  loans: LoanPairSummary[];
  incorporation: ProcessedIncorporationFiling | null;
  monetaryUnitsUsed: MonetaryUnit[];
}

export interface AnomalyDetectionResult {
  anomalies: AnomalyRecord[];
  /** Financial years flagged with SUSPECTED_UNIT_ANOMALY (e.g. ['2023-24']). */
  suspectedUnitAnomalyYears: Set<string>;
}

const SYNTHETIC_NOTE_RE = /\b(made up|fictional|synthetic|sample data|dummy)\b/i;

function makeAnomalyId(index: number): string {
  return `ANM-${String(index).padStart(3, '0')}`;
}

export function countAnomaliesBySeverity(
  anomalies: AnomalyRecord[]
): Record<AnomalySeverity, number> {
  const counts: Record<AnomalySeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  for (const anomaly of anomalies) {
    counts[anomaly.severity] += 1;
  }
  return counts;
}

export function countAnomaliesByConfirmation(
  anomalies: AnomalyRecord[]
): Record<AnomalyConfirmation, number> {
  const counts: Record<AnomalyConfirmation, number> = {
    confirmed: 0,
    suspected: 0,
    informational: 0,
  };
  for (const anomaly of anomalies) {
    counts[anomaly.confirmation] += 1;
  }
  return counts;
}

function isAccountsFiling(filing: ProcessedFiling): filing is ProcessedAccountsFiling {
  return filing.form === 'Accounts';
}

export function detectAnomalies(context: AnomalyDetectionContext): AnomalyDetectionResult {
  const anomalies: AnomalyRecord[] = [];
  const suspectedUnitAnomalyYears = new Set<string>();
  let nextIndex = 1;

  const push = (entry: Omit<AnomalyRecord, 'id'>): void => {
    anomalies.push({ id: makeAnomalyId(nextIndex), ...entry });
    nextIndex += 1;
  };

  // 1. Loan chronology conflicts (Critical, Confirmed)
  for (const loan of context.loans) {
    if (
      loan.hasChronologyConflict &&
      loan.registeredFilingId &&
      loan.repaidFilingId &&
      loan.registeredIso &&
      loan.repaidIso
    ) {
      push({
        code: 'LOAN_CHRONOLOGY_CONFLICT',
        severity: 'critical',
        confirmation: 'confirmed',
        title: `Loan repaid before registration (${loan.lender})`,
        description:
          `Filing ${loan.repaidFilingId} (Loan repaid, ${loan.repaidIso}) precedes ` +
          `${loan.registeredFilingId} (Loan registered, ${loan.registeredIso}) by ` +
          `${loan.conflictDaysBeforeRegistration} days for the same lender and amount ` +
          `(${formatMoney(loan.amount.inr, 'crores')}). Root cause is unconfirmed.`,
        filingIds: [loan.registeredFilingId, loan.repaidFilingId],
        financialYears: [],
        evidence: {
          lender: loan.lender,
          amountInr: loan.amount.inr,
          registeredFilingId: loan.registeredFilingId,
          registeredIso: loan.registeredIso,
          repaidFilingId: loan.repaidFilingId,
          repaidIso: loan.repaidIso,
          daysBeforeRegistration: loan.conflictDaysBeforeRegistration,
        },
        recommendedHandling:
          'Preserve both original dates verbatim, flag as a chronological conflict, ' +
          'and avoid computing a negative loan duration or assuming a typo.',
      });
    }
  }

  // 2. Suspected unit mislabeling on Accounts (Critical, Suspected — NEVER auto-corrected)
  const reportedRows = context.financialYears.filter((row) => !row.isMissingAccounts);
  for (let i = 1; i < reportedRows.length; i += 1) {
    const prev = reportedRows[i - 1];
    const curr = reportedRows[i];
    const next = i + 1 < reportedRows.length ? reportedRows[i + 1] : null;

    if (
      prev.revenueInr === null ||
      curr.revenueInr === null ||
      prev.netMarginPct === null ||
      curr.netMarginPct === null ||
      curr.rawRevenue === null ||
      curr.rawProfit === null ||
      curr.rawUnit === null ||
      curr.accountsFilingId === null ||
      suspectedUnitAnomalyYears.has(prev.financialYear)
    ) {
      continue;
    }

    const revChangePct = computeYoYChangePct(prev.revenueInr, curr.revenueInr);
    const marginDeltaPp = Math.abs(curr.netMarginPct - prev.netMarginPct);
    const isExtremeChange = revChangePct !== null && Math.abs(revChangePct) >= 80;
    const isMarginStable = marginDeltaPp <= 3.0;

    if (!isExtremeChange || !isMarginStable || curr.rawUnit === 'crores') {
      continue;
    }

    const hypothetical = buildHypotheticalCroresScenario(curr.rawRevenue, curr.rawProfit);
    const fitsNeighborScale =
      next !== null && next.revenueInr !== null
        ? hypothetical.revenueInr >= Math.min(prev.revenueInr, next.revenueInr) * 0.5 &&
          hypothetical.revenueInr <= Math.max(prev.revenueInr, next.revenueInr) * 1.5
        : true;

    if (fitsNeighborScale) {
      suspectedUnitAnomalyYears.add(curr.financialYear);
      const relatedIds = [prev.accountsFilingId, curr.accountsFilingId, next?.accountsFilingId].filter(
        (id): id is string => Boolean(id)
      );

      push({
        code: 'SUSPECTED_UNIT_ANOMALY',
        severity: 'critical',
        confirmation: 'suspected',
        title: `Suspected unit mislabeling in FY ${curr.financialYear} (${curr.accountsFilingId})`,
        description:
          `Filing ${curr.accountsFilingId} reports revenue of ${formatMoney(curr.revenueInr, 'lakhs')} ` +
          `and profit of ${formatMoney(curr.profitInr ?? 0, 'lakhs')} using unit "${curr.rawUnit}", ` +
          `an apparent ${revChangePct?.toFixed(1)}% shift from FY ${prev.financialYear}. ` +
          `However, net margin stayed at ${curr.netMarginPct.toFixed(2)}% (vs ${prev.netMarginPct.toFixed(2)}% ` +
          `prior year), consistent with a possible unit mismatch (e.g. crores labeled as lakhs). ` +
          `This is unconfirmed and must not be silently corrected.`,
        filingIds: relatedIds,
        financialYears: [
          prev.financialYear,
          curr.financialYear,
          ...(next ? [next.financialYear] : []),
        ],
        evidence: {
          reportedUnit: curr.rawUnit,
          rawRevenue: curr.rawRevenue,
          rawProfit: curr.rawProfit,
          reportedRevenueInr: curr.revenueInr,
          reportedProfitInr: curr.profitInr,
          yoyRevenuePctAsReported: revChangePct,
          netMarginPct: curr.netMarginPct,
          previousNetMarginPct: prev.netMarginPct,
          marginDeltaPp,
          hypotheticalCroresRevenueInr: hypothetical.revenueInr,
          hypotheticalCroresProfitInr: hypothetical.profitInr,
        },
        recommendedHandling:
          'Display the literal reported INR value with a prominent warning badge. ' +
          'Offer any crores re-interpretation strictly as an opt-in, labeled hypothetical scenario.',
      });
    }
  }

  // 3. Duplicate filings (High, Confirmed)
  for (const filing of context.allUniqueFilings) {
    if (filing.duplicateAudit.length > 0) {
      push({
        code: 'DUPLICATE_FILING',
        severity: 'high',
        confirmation: 'confirmed',
        title: `Duplicate filing collapsed (${filing.id})`,
        description:
          `${filing.id} (${filing.form}${filing.financialYear ? `, FY ${filing.financialYear}` : ''}) ` +
          `appears ${filing.duplicateAudit.length + 1} times in the raw dataset with identical ` +
          `normalized data. Collapsed to 1 canonical record while retaining duplicate audit entries.`,
        filingIds: [filing.id],
        financialYears: filing.financialYear ? [filing.financialYear] : [],
        evidence: {
          canonicalRawIndex: filing.rawIndex,
          canonicalDateRaw: filing.filed.raw,
          duplicateCopies: filing.duplicateAudit.map((d) => ({
            rawIndex: d.rawIndex,
            filedRaw: d.raw.filed,
            reason: d.reason,
          })),
        },
        recommendedHandling:
          'Include only the canonical record in totals and charts; surface collapsed copies in the audit view.',
      });
    }
  }

  // 4. Mixed monetary units across Accounts (High, Informational)
  if (context.monetaryUnitsUsed.length > 1) {
    const accountsFilings = context.allUniqueFilings.filter(isAccountsFiling);
    push({
      code: 'MIXED_MONETARY_UNITS',
      severity: 'high',
      confirmation: 'informational',
      title: `Mixed monetary units across Accounts (${context.monetaryUnitsUsed.join(', ')})`,
      description:
        `Accounts filings mix ${context.monetaryUnitsUsed.length} different units ` +
        `(${context.monetaryUnitsUsed.join(', ')}), while event filings use raw *_inr fields. ` +
        `All values are normalized to exact integer INR internally.`,
      filingIds: accountsFilings.map((f) => f.id),
      financialYears: Array.from(new Set(accountsFilings.map((f) => f.financialYear))),
      evidence: {
        unitsUsed: context.monetaryUnitsUsed,
      },
      recommendedHandling:
        'Normalize all monetary figures to integer INR before calculation and convert consistently for display.',
    });
  }

  // 5. Revised Accounts filings (High, Informational)
  for (const filing of context.allUniqueFilings) {
    if (isAccountsFiling(filing) && filing.revision?.status === 'revised' && filing.revision.supersedesId) {
      push({
        code: 'REVISED_FILING',
        severity: 'high',
        confirmation: 'informational',
        title: `Revised Accounts for FY ${filing.financialYear} (${filing.revision.supersedesId} → ${filing.id})`,
        description:
          `${filing.id} (filed ${filing.filed.iso}) supersedes ${filing.revision.supersedesId} ` +
          `(${filing.revision.daysAfterOriginal} days later). Revenue changed by ` +
          `${formatMoney(filing.revision.deltaRevenueInr ?? 0, 'lakhs', { showSign: true })} and ` +
          `profit changed by ${formatMoney(filing.revision.deltaProfitInr ?? 0, 'lakhs', { showSign: true })}.`,
        filingIds: [filing.revision.supersedesId, filing.id],
        financialYears: [filing.financialYear],
        evidence: {
          supersedesId: filing.revision.supersedesId,
          revisedId: filing.id,
          daysAfterOriginal: filing.revision.daysAfterOriginal,
          deltaRevenueInr: filing.revision.deltaRevenueInr,
          deltaRevenuePct: filing.revision.deltaRevenuePct,
          deltaProfitInr: filing.revision.deltaProfitInr,
          deltaProfitPct: filing.revision.deltaProfitPct,
        },
        recommendedHandling:
          `Use ${filing.id} in active KPIs and charts. Keep ${filing.revision.supersedesId} as superseded history with diff lineage.`,
      });
    }
  }

  // 6. Missing Accounts financial years (High, Confirmed)
  for (const row of context.financialYears) {
    if (row.isMissingAccounts) {
      push({
        code: 'MISSING_ACCOUNTS_FY',
        severity: 'high',
        confirmation: 'confirmed',
        title: `Missing Accounts filing for FY ${row.financialYear}`,
        description:
          `No Accounts filing exists for FY ${row.financialYear}. ` +
          (row.eventFilingIds.length > 0
            ? `Other filings (${row.eventFilingIds.join(', ')}) occurred during this period, so absence of Accounts does not imply inactivity.`
            : `No filings of any kind were recorded during this financial year.`),
        filingIds: row.eventFilingIds,
        financialYears: [row.financialYear],
        evidence: {
          eventsDuringYear: row.eventFilingIds,
        },
        recommendedHandling:
          'Render an explicit gap placeholder on financial charts; never interpolate or substitute zeros.',
      });
    }
  }

  // 7. Inconsistent date formats across raw rows & canonical entries (Medium, Confirmed)
  const inconsistentEntries: Array<{ id: string; rawIndex: number; filedRaw: string; filedIso: string }> = [];
  for (const filing of context.allUniqueFilings) {
    if (filing.filed.isFormatInconsistent) {
      inconsistentEntries.push({
        id: filing.id,
        rawIndex: filing.rawIndex,
        filedRaw: filing.filed.raw,
        filedIso: filing.filed.iso,
      });
    }
  }
  for (const dup of context.duplicateAudits) {
    if (dup.normalizedDate.isFormatInconsistent) {
      inconsistentEntries.push({
        id: dup.raw.id,
        rawIndex: dup.rawIndex,
        filedRaw: dup.normalizedDate.raw,
        filedIso: dup.normalizedDate.iso,
      });
    }
  }
  if (inconsistentEntries.length > 0) {
    push({
      code: 'INCONSISTENT_DATE_FORMAT',
      severity: 'medium',
      confirmation: 'confirmed',
      title: `Non-ISO date format detected (${inconsistentEntries.length} record${inconsistentEntries.length === 1 ? '' : 's'})`,
      description:
        `${inconsistentEntries.map((e) => `${e.id} [index ${e.rawIndex}]: "${e.filedRaw}" → ${e.filedIso}`).join('; ')}. ` +
        `Non-ISO DD/MM/YYYY strings fail naive JavaScript Date parsing.`,
      filingIds: Array.from(new Set(inconsistentEntries.map((e) => e.id))),
      financialYears: [],
      evidence: { entries: inconsistentEntries },
      recommendedHandling:
        'Normalize via strict YYYY-MM-DD / DD/MM/YYYY parser and retain the original raw string for audit inspection.',
    });
  }

  // 8. Missing Annual return filings (Medium, Confirmed)
  const missingAnnualReturns = context.financialYears
    .filter((row) => row.isMissingAnnualReturn)
    .map((row) => row.financialYear);
  if (missingAnnualReturns.length > 0) {
    push({
      code: 'MISSING_ANNUAL_RETURN',
      severity: 'medium',
      confirmation: 'confirmed',
      title: `Missing Annual return filings (${missingAnnualReturns.length} of ${context.financialYears.length} FYs)`,
      description:
        `No Annual return filing is present for FY ${missingAnnualReturns.join(', ')}. ` +
        `Shareholder count changes between reported years cannot be pinned to a specific missing year.`,
      filingIds: [],
      financialYears: missingAnnualReturns,
      evidence: {
        missingFinancialYears: missingAnnualReturns,
        totalFinancialYears: context.financialYears.length,
      },
      recommendedHandling:
        'Display shareholder counts strictly for years with Annual return filings and leave missing years blank.',
    });
  }

  // 9. Out-of-order raw filing sequence (Medium, Confirmed ordering difference)
  const outOfOrderRows = context.rawSequence.filter((entry) => entry.isOutOfOrder);
  if (outOfOrderRows.length > 0) {
    push({
      code: 'OUT_OF_ORDER_SEQUENCE',
      severity: 'medium',
      confirmation: 'confirmed',
      title: `Raw filing sequence differs from chronological date order (${outOfOrderRows.length} transition${outOfOrderRows.length === 1 ? '' : 's'})`,
      description:
        outOfOrderRows
          .map(
            (e) =>
              `${e.id} (${e.form}, ${e.filedIso}) appears after index ${e.previousRawIndex} (${e.previousFiledIso}, ${e.daysDeltaFromPrevious} days)`
          )
          .join('; ') +
        '. Sorting strictly by normalized filed date prevents timeline misordering.',
      filingIds: Array.from(new Set(outOfOrderRows.map((e) => e.id))),
      financialYears: [],
      evidence: {
        outOfOrderEntries: outOfOrderRows,
      },
      recommendedHandling:
        'Always sort timelines by normalized filed.iso ascending, never by raw array index or filing ID.',
    });
  }

  // 10. Late Accounts filings (Medium, Informational)
  for (const filing of context.allUniqueFilings) {
    if (isAccountsFiling(filing) && filing.isActive && filing.isLateFiling && filing.revision?.status !== 'revised') {
      push({
        code: 'LATE_ACCOUNTS_FILING',
        severity: 'medium',
        confirmation: 'informational',
        title: `Later-than-usual Accounts filing for FY ${filing.financialYear} (${filing.id})`,
        description:
          `${filing.id} was filed on ${filing.filed.iso}, ${filing.daysPastNov30} days after ` +
          `Nov 30 of the following year. This observation does not establish a cause or non-compliance.`,
        filingIds: [filing.id],
        financialYears: [filing.financialYear],
        evidence: {
          filedIso: filing.filed.iso,
          daysPastNov30: filing.daysPastNov30,
        },
        recommendedHandling: 'Annotate neutrally as a delayed filing date without speculating on the cause.',
      });
    }
  }

  // 11. Unusual financial swings (Medium, Informational)
  for (let i = 1; i < reportedRows.length; i += 1) {
    const prev = reportedRows[i - 1];
    const curr = reportedRows[i];
    if (
      prev.revenueInr === null ||
      curr.revenueInr === null ||
      prev.profitInr === null ||
      curr.profitInr === null ||
      prev.accountsFilingId === null ||
      curr.accountsFilingId === null
    ) {
      continue;
    }

    const consecutive =
      getFinancialYearStartYear(curr.financialYear) -
        getFinancialYearStartYear(prev.financialYear) ===
      1;
    if (!consecutive) {
      continue;
    }

    const profitSignFlipped =
      (prev.profitInr < 0 && curr.profitInr > 0) ||
      (prev.profitInr > 0 && curr.profitInr < 0);
    const revChangePct = computeYoYChangePct(prev.revenueInr, curr.revenueInr);
    const largeRevSwing = revChangePct !== null && Math.abs(revChangePct) >= 100;

    // Avoid duplicating the suspected unit anomaly itself; do note rebound artifacts.
    if (suspectedUnitAnomalyYears.has(curr.financialYear)) {
      continue;
    }

    if (profitSignFlipped || largeRevSwing) {
      const priorFlagged = suspectedUnitAnomalyYears.has(prev.financialYear);
      const partialStart = prev.isPartialYear;
      const contextNote = priorFlagged
        ? ` Likely an artifact of the flagged FY ${prev.financialYear} unit anomaly (${prev.accountsFilingId}).`
        : partialStart
          ? ` Note that FY ${prev.financialYear} was a partial operating year following incorporation.`
          : ' Cause is not stated in the dataset.';

      push({
        code: 'UNUSUAL_FINANCIAL_SWING',
        severity: 'medium',
        confirmation: 'informational',
        title: `Notable financial shift: FY ${prev.financialYear} → FY ${curr.financialYear}`,
        description:
          `Revenue moved ${formatMoney(prev.revenueInr, 'lakhs')} → ${formatMoney(curr.revenueInr, 'lakhs')} ` +
          `(${revChangePct !== null ? `${revChangePct >= 0 ? '+' : ''}${revChangePct.toFixed(1)}%` : 'N/A'}); ` +
          `profit moved ${formatMoney(prev.profitInr, 'lakhs')} → ${formatMoney(curr.profitInr, 'lakhs')}.` +
          contextNote,
        filingIds: [prev.accountsFilingId, curr.accountsFilingId],
        financialYears: [prev.financialYear, curr.financialYear],
        evidence: {
          previousRevenueInr: prev.revenueInr,
          currentRevenueInr: curr.revenueInr,
          yoyRevenuePct: revChangePct,
          previousProfitInr: prev.profitInr,
          currentProfitInr: curr.profitInr,
          profitSignFlipped,
          priorYearSuspectedUnitAnomaly: priorFlagged,
          priorYearPartial: partialStart,
        },
        recommendedHandling:
          'Present factually with surrounding context (partial year, flagged prior year, or unstated cause).',
      });
    }
  }

  // 12. Partial first financial year (Low, Informational)
  if (context.incorporation && context.incorporation.partialYearDays < context.incorporation.totalYearDays) {
    const firstFy = context.incorporation.derivedEventFinancialYear;
    push({
      code: 'PARTIAL_FIRST_YEAR',
      severity: 'low',
      confirmation: 'informational',
      title: `Partial first operating year (FY ${firstFy})`,
      description:
        `Incorporated on ${context.incorporation.filed.iso}, covering ` +
        `${context.incorporation.partialYearDays} of ${context.incorporation.totalYearDays} calendar days in FY ${firstFy}.`,
      filingIds: [context.incorporation.id],
      financialYears: [firstFy],
      evidence: {
        incorporationIso: context.incorporation.filed.iso,
        partialYearDays: context.incorporation.partialYearDays,
        totalYearDays: context.incorporation.totalYearDays,
      },
      recommendedHandling: 'Caveat YoY growth comparisons starting from FY ' + firstFy + '.',
    });
  }

  // 13. Event filings with null financial_year (Low, Informational)
  const nullFyEvents = context.allUniqueFilings.filter((f) => f.financialYear === null);
  if (nullFyEvents.length > 0) {
    push({
      code: 'MISSING_EVENT_FY_METADATA',
      severity: 'low',
      confirmation: 'informational',
      title: `${nullFyEvents.length} event filings have financial_year: null`,
      description:
        `Event filings (${nullFyEvents.map((f) => f.id).join(', ')}) omit financial_year by design. ` +
        `An Indian Apr–Mar event FY is derived separately without overwriting the source null.`,
      filingIds: nullFyEvents.map((f) => f.id),
      financialYears: [],
      evidence: {
        eventIds: nullFyEvents.map((f) => f.id),
      },
      recommendedHandling: 'Keep official financial_year as null and label any derived FY clearly.',
    });
  }

  // 14. Synthetic / sample data disclaimer (Low, Informational)
  if (context.sourceNote && SYNTHETIC_NOTE_RE.test(context.sourceNote)) {
    push({
      code: 'SYNTHETIC_DATA_NOTICE',
      severity: 'low',
      confirmation: 'informational',
      title: 'Dataset contains synthetic sample figures',
      description: `Source JSON note states: "${context.sourceNote}"`,
      filingIds: [],
      financialYears: [],
      evidence: { note: context.sourceNote },
      recommendedHandling: 'Display a clear sample-data notice in the dashboard footer or header.',
    });
  }

  return { anomalies, suspectedUnitAnomalyYears };
}
