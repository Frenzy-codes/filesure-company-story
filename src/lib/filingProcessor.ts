/**
 * Non-destructive ingestion, validation, deduplication, revision resolution,
 * chronological ordering, and projection pipeline for FileSure filings.json.
 *
 * Non-negotiable guarantees:
 * - Never mutates the original JSON payload.
 * - Never deletes duplicate or superseded records (retained for auditability).
 * - Never silently corrects suspicious figures or invents missing years.
 */

import {
  countAnomaliesByConfirmation,
  countAnomaliesBySeverity,
  detectAnomalies,
} from './anomalyDetector';
import {
  compareFinancialYears,
  deriveIndianFinancialYear,
  diffDays,
  generateFinancialYearRange,
  getAccountsFilingReferenceDate,
  getFinancialYearBounds,
  getFinancialYearStartYear,
  inclusiveDays,
  isValidFinancialYear,
  parseFilingDate,
} from './dateUtils';
import {
  buildHypotheticalCroresScenario,
  computeCagrPct,
  computeNetMarginPct,
  computeSignedDeltaPct,
  computeYoYChangePct,
  isMonetaryUnit,
  normalizeToInr,
} from './financialUtils';
import {
  FILING_FORMS,
  type DirectorTenureRecord,
  type DuplicateAuditEntry,
  type FilingForm,
  type FinancialYearRow,
  type LoanPairSummary,
  type MonetaryUnit,
  type MultiYearSpanMetric,
  type NormalizedDate,
  type ProcessedAccountsFiling,
  type ProcessedAnnualReturnFiling,
  type ProcessedDataset,
  type ProcessedDirectorJoinedFiling,
  type ProcessedDirectorLeftFiling,
  type ProcessedFiling,
  type ProcessedIncorporationFiling,
  type ProcessedLoanRegisteredFiling,
  type ProcessedLoanRepaidFiling,
  type ProcessedShareAllotmentFiling,
  type RawFiling,
  type RawFilingsDataset,
  type RawSequenceEntry,
} from '../types/filing';

const FILING_FORM_SET = new Set<string>(FILING_FORMS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertString(value: unknown, field: string, index: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`filings[${index}].${field} must be a non-empty string`);
  }
  return value;
}

function assertFiniteNumber(value: unknown, field: string, index: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`filings[${index}].${field} must be a finite number`);
  }
  return value;
}

function cloneRawFiling<T extends RawFiling>(filing: T): T {
  if (filing.form === 'Incorporation') {
    return { ...filing, directors: [...filing.directors] };
  }
  return { ...filing };
}

function emptyFormCounts(): Record<FilingForm, number> {
  return {
    Incorporation: 0,
    Accounts: 0,
    'Annual return': 0,
    'Share allotment': 0,
    'Loan registered': 0,
    'Loan repaid': 0,
    'Director left': 0,
    'Director joined': 0,
  };
}

/**
 * Validates raw parsed JSON structure against the 8 supported filing forms.
 * Allows data-quality issues (duplicates, DMY dates, chronology conflicts) so they
 * can be surfaced by the processor and anomaly detector rather than crashing ingestion.
 */
export function validateRawDataset(input: unknown): RawFilingsDataset {
  if (!isRecord(input)) {
    throw new Error('Dataset root must be a JSON object');
  }
  if (typeof input.company !== 'string' || input.company.trim().length === 0) {
    throw new Error('Dataset must contain a non-empty "company" string');
  }
  if (input.note !== undefined && typeof input.note !== 'string') {
    throw new Error('Dataset "note" must be a string when present');
  }
  if (!Array.isArray(input.filings)) {
    throw new Error('Dataset must contain a "filings" array');
  }

  const validatedFilings: RawFiling[] = input.filings.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`filings[${index}] must be an object`);
    }

    const id = assertString(item.id, 'id', index);
    const formRaw = assertString(item.form, 'form', index);
    if (!FILING_FORM_SET.has(formRaw)) {
      throw new Error(`filings[${index}].form "${formRaw}" is not a supported filing type`);
    }
    const form = formRaw as FilingForm;

    const filed = assertString(item.filed, 'filed', index);
    // Validate calendar date immediately; preserves raw string.
    parseFilingDate(filed);

    const fyRaw = item.financial_year;
    if (fyRaw !== null && typeof fyRaw !== 'string') {
      throw new Error(`filings[${index}].financial_year must be a string or null`);
    }
    if (typeof fyRaw === 'string' && !isValidFinancialYear(fyRaw)) {
      throw new Error(`filings[${index}].financial_year "${fyRaw}" is not valid (expected YYYY-YY)`);
    }

    switch (form) {
      case 'Incorporation': {
        if (fyRaw !== null) {
          throw new Error(`filings[${index}] (Incorporation) must have financial_year: null`);
        }
        if (
          !Array.isArray(item.directors) ||
          item.directors.length === 0 ||
          item.directors.some((d) => typeof d !== 'string' || d.trim().length === 0)
        ) {
          throw new Error(`filings[${index}].directors must be a non-empty string array`);
        }
        const capital_inr = assertFiniteNumber(item.capital_inr, 'capital_inr', index);
        return { id, form, filed, financial_year: null, directors: [...item.directors], capital_inr };
      }
      case 'Accounts': {
        if (typeof fyRaw !== 'string') {
          throw new Error(`filings[${index}] (Accounts) requires a financial_year string`);
        }
        if (!isMonetaryUnit(item.unit)) {
          throw new Error(`filings[${index}].unit "${String(item.unit)}" must be rupees, lakhs, or crores`);
        }
        const revenue = assertFiniteNumber(item.revenue, 'revenue', index);
        const profit = assertFiniteNumber(item.profit, 'profit', index);
        if (item.note !== undefined && typeof item.note !== 'string') {
          throw new Error(`filings[${index}].note must be a string when present`);
        }
        return item.note !== undefined
          ? { id, form, filed, financial_year: fyRaw, unit: item.unit, revenue, profit, note: item.note }
          : { id, form, filed, financial_year: fyRaw, unit: item.unit, revenue, profit };
      }
      case 'Annual return': {
        if (typeof fyRaw !== 'string') {
          throw new Error(`filings[${index}] (Annual return) requires a financial_year string`);
        }
        const shareholders = assertFiniteNumber(item.shareholders, 'shareholders', index);
        if (!Number.isInteger(shareholders) || shareholders < 0) {
          throw new Error(`filings[${index}].shareholders must be a non-negative integer`);
        }
        return { id, form, filed, financial_year: fyRaw, shareholders };
      }
      case 'Share allotment': {
        if (fyRaw !== null) {
          throw new Error(`filings[${index}] (Share allotment) must have financial_year: null`);
        }
        const shares = assertFiniteNumber(item.shares, 'shares', index);
        if (shares <= 0) {
          throw new Error(`filings[${index}].shares must be > 0`);
        }
        const raised_inr = assertFiniteNumber(item.raised_inr, 'raised_inr', index);
        return { id, form, filed, financial_year: null, shares, raised_inr };
      }
      case 'Loan registered':
      case 'Loan repaid': {
        if (fyRaw !== null) {
          throw new Error(`filings[${index}] (${form}) must have financial_year: null`);
        }
        const lender = assertString(item.lender, 'lender', index);
        const amount_inr = assertFiniteNumber(item.amount_inr, 'amount_inr', index);
        return { id, form, filed, financial_year: null, lender, amount_inr };
      }
      case 'Director left':
      case 'Director joined': {
        if (fyRaw !== null) {
          throw new Error(`filings[${index}] (${form}) must have financial_year: null`);
        }
        const name = assertString(item.name, 'name', index);
        return { id, form, filed, financial_year: null, name };
      }
    }
  });

  return {
    company: input.company,
    ...(input.note !== undefined ? { note: input.note } : {}),
    filings: validatedFilings,
  };
}

/**
 * Builds a deterministic semantic signature using the normalized ISO date so
 * duplicates differing only in date representation (e.g. 29/10/2019 vs 2019-10-29)
 * match reliably.
 */
function buildSemanticSignature(raw: RawFiling, filedIso: string): string {
  const base = `${raw.form}|${raw.id}|${filedIso}|${raw.financial_year ?? 'null'}`;
  switch (raw.form) {
    case 'Incorporation':
      return `${base}|${raw.directors.join(',')}|${raw.capital_inr}`;
    case 'Accounts':
      return `${base}|${raw.unit}|${raw.revenue}|${raw.profit}|${raw.note ?? ''}`;
    case 'Annual return':
      return `${base}|${raw.shareholders}`;
    case 'Share allotment':
      return `${base}|${raw.shares}|${raw.raised_inr}`;
    case 'Loan registered':
    case 'Loan repaid':
      return `${base}|${raw.lender.trim().toLowerCase()}|${raw.amount_inr}`;
    case 'Director left':
    case 'Director joined':
      return `${base}|${raw.name.trim().toLowerCase()}`;
  }
}

interface ParsedEntry {
  rawIndex: number;
  raw: RawFiling;
  filed: NormalizedDate;
}

function buildProcessedFiling(
  canonical: ParsedEntry,
  duplicateAudit: DuplicateAuditEntry[]
): ProcessedFiling {
  const raw = cloneRawFiling(canonical.raw);
  const common = {
    id: raw.id,
    rawIndex: canonical.rawIndex,
    filed: canonical.filed,
    derivedEventFinancialYear: deriveIndianFinancialYear(canonical.filed.iso),
    isActive: true,
    hasCollapsedDuplicates: duplicateAudit.length > 0,
    duplicateAudit,
    anomalyIds: [] as string[],
  };

  switch (raw.form) {
    case 'Incorporation': {
      const fyBounds = getFinancialYearBounds(common.derivedEventFinancialYear);
      const totalYearDays = inclusiveDays(fyBounds.startIso, fyBounds.endIso);
      const partialYearDays = inclusiveDays(canonical.filed.iso, fyBounds.endIso);
      const entry: ProcessedIncorporationFiling = {
        ...common,
        form: 'Incorporation',
        raw,
        financialYear: null,
        directors: [...raw.directors],
        capital: normalizeToInr(raw.capital_inr, 'rupees'),
        partialYearDays,
        totalYearDays,
      };
      return entry;
    }
    case 'Accounts': {
      const revenue = normalizeToInr(raw.revenue, raw.unit);
      const profit = normalizeToInr(raw.profit, raw.unit);
      const refDate = getAccountsFilingReferenceDate(raw.financial_year);
      const daysPastNov30 = diffDays(refDate, canonical.filed.iso);
      const entry: ProcessedAccountsFiling = {
        ...common,
        form: 'Accounts',
        raw,
        financialYear: raw.financial_year,
        revenue,
        profit,
        netMarginPct: computeNetMarginPct(revenue.inr, profit.inr),
        note: raw.note ?? null,
        isLateFiling: daysPastNov30 > 0,
        daysPastNov30: Math.max(0, daysPastNov30),
      };
      return entry;
    }
    case 'Annual return': {
      const entry: ProcessedAnnualReturnFiling = {
        ...common,
        form: 'Annual return',
        raw,
        financialYear: raw.financial_year,
        shareholders: raw.shareholders,
      };
      return entry;
    }
    case 'Share allotment': {
      const raised = normalizeToInr(raw.raised_inr, 'rupees');
      const entry: ProcessedShareAllotmentFiling = {
        ...common,
        form: 'Share allotment',
        raw,
        financialYear: null,
        shares: raw.shares,
        raised,
        impliedPricePerShareInr: raw.shares > 0 ? raised.inr / raw.shares : null,
      };
      return entry;
    }
    case 'Loan registered': {
      const entry: ProcessedLoanRegisteredFiling = {
        ...common,
        form: 'Loan registered',
        raw,
        financialYear: null,
        lender: raw.lender,
        amount: normalizeToInr(raw.amount_inr, 'rupees'),
      };
      return entry;
    }
    case 'Loan repaid': {
      const entry: ProcessedLoanRepaidFiling = {
        ...common,
        form: 'Loan repaid',
        raw,
        financialYear: null,
        lender: raw.lender,
        amount: normalizeToInr(raw.amount_inr, 'rupees'),
      };
      return entry;
    }
    case 'Director left': {
      const entry: ProcessedDirectorLeftFiling = {
        ...common,
        form: 'Director left',
        raw,
        financialYear: null,
        name: raw.name,
      };
      return entry;
    }
    case 'Director joined': {
      const entry: ProcessedDirectorJoinedFiling = {
        ...common,
        form: 'Director joined',
        raw,
        financialYear: null,
        name: raw.name,
      };
      return entry;
    }
  }
}

function buildDirectorTenures(filings: ProcessedFiling[]): DirectorTenureRecord[] {
  const byName = new Map<string, DirectorTenureRecord>();

  for (const filing of filings) {
    if (filing.form === 'Incorporation') {
      for (const name of filing.directors) {
        if (!byName.has(name)) {
          byName.set(name, {
            name,
            startIso: filing.filed.iso,
            endIso: null,
            status: 'active_per_filings',
            joinFilingId: filing.id,
            exitFilingId: null,
            recordedTenureDays: null,
          });
        }
      }
    } else if (filing.form === 'Director joined') {
      if (!byName.has(filing.name)) {
        byName.set(filing.name, {
          name: filing.name,
          startIso: filing.filed.iso,
          endIso: null,
          status: 'active_per_filings',
          joinFilingId: filing.id,
          exitFilingId: null,
          recordedTenureDays: null,
        });
      }
    } else if (filing.form === 'Director left') {
      const existing = byName.get(filing.name);
      if (existing) {
        existing.endIso = filing.filed.iso;
        existing.status = 'exited';
        existing.exitFilingId = filing.id;
        const delta = diffDays(existing.startIso, filing.filed.iso);
        existing.recordedTenureDays = delta >= 0 ? delta : null;
      }
    }
  }

  return Array.from(byName.values());
}

function buildLoanPairs(filings: ProcessedFiling[]): LoanPairSummary[] {
  const map = new Map<string, LoanPairSummary>();

  for (const filing of filings) {
    if (filing.form !== 'Loan registered' && filing.form !== 'Loan repaid') {
      continue;
    }
    const key = `${filing.lender.trim().toLowerCase()}|${filing.amount.inr}`;
    let pair = map.get(key);
    if (!pair) {
      pair = {
        lender: filing.lender,
        amount: filing.amount,
        registeredFilingId: null,
        registeredIso: null,
        repaidFilingId: null,
        repaidIso: null,
        hasChronologyConflict: false,
        conflictDaysBeforeRegistration: null,
        durationDays: null,
      };
      map.set(key, pair);
    }

    if (filing.form === 'Loan registered') {
      pair.registeredFilingId = filing.id;
      pair.registeredIso = filing.filed.iso;
    } else {
      pair.repaidFilingId = filing.id;
      pair.repaidIso = filing.filed.iso;
    }
  }

  for (const pair of map.values()) {
    if (pair.registeredIso && pair.repaidIso) {
      const delta = diffDays(pair.registeredIso, pair.repaidIso);
      if (delta < 0) {
        pair.hasChronologyConflict = true;
        pair.conflictDaysBeforeRegistration = Math.abs(delta);
        pair.durationDays = null;
      } else {
        pair.hasChronologyConflict = false;
        pair.conflictDaysBeforeRegistration = null;
        pair.durationDays = delta;
      }
    }
  }

  return Array.from(map.values());
}

function computeMultiYearSpan(
  rowsByFy: Map<string, FinancialYearRow>,
  fromFy: string,
  toFy: string,
  excludesFlaggedYears: boolean
): MultiYearSpanMetric | null {
  const start = rowsByFy.get(fromFy);
  const end = rowsByFy.get(toFy);
  if (!start || !end || start.revenueInr === null || end.revenueInr === null) {
    return null;
  }
  const yearsSpan = getFinancialYearStartYear(toFy) - getFinancialYearStartYear(fromFy);
  if (yearsSpan <= 0) {
    return null;
  }
  const range = generateFinancialYearRange(fromFy, toFy);
  const spansMissingYear = range.some((fy) => rowsByFy.get(fy)?.isMissingAccounts === true);
  return {
    fromFinancialYear: fromFy,
    toFinancialYear: toFy,
    yearsSpan,
    startRevenueInr: start.revenueInr,
    endRevenueInr: end.revenueInr,
    totalRevenueChangePct: computeYoYChangePct(start.revenueInr, end.revenueInr),
    revenueCagrPct: computeCagrPct(start.revenueInr, end.revenueInr, yearsSpan),
    excludesFlaggedYears,
    spansMissingYear,
  };
}

/**
 * Main synchronous transformation pipeline.
 * Accepts raw JSON object and produces a fully audited ProcessedDataset.
 */
export function processFilingsDataset(rawInput: unknown): ProcessedDataset {
  const validated = validateRawDataset(rawInput);

  // 1. Parse dates while preserving raw array sequence and checking ordering.
  const rawCounts = emptyFormCounts();
  const parsedEntries: ParsedEntry[] = [];
  const rawSequence: RawSequenceEntry[] = [];

  for (let i = 0; i < validated.filings.length; i += 1) {
    const raw = cloneRawFiling(validated.filings[i]);
    rawCounts[raw.form] += 1;
    const filed = parseFilingDate(raw.filed);
    parsedEntries.push({ rawIndex: i, raw, filed });

    const prev = i > 0 ? parsedEntries[i - 1] : null;
    const daysDelta = prev ? diffDays(prev.filed.iso, filed.iso) : null;
    rawSequence.push({
      rawIndex: i,
      id: raw.id,
      form: raw.form,
      filedRaw: raw.filed,
      filedIso: filed.iso,
      isOutOfOrder: daysDelta !== null && daysDelta < 0,
      previousRawIndex: prev ? prev.rawIndex : null,
      previousFiledIso: prev ? prev.filed.iso : null,
      daysDeltaFromPrevious: daysDelta,
    });
  }

  // 2. Semantic deduplication (prefer canonical ISO-formatted entry when collapsing).
  const groupedBySig = new Map<string, ParsedEntry[]>();
  for (const entry of parsedEntries) {
    const sig = buildSemanticSignature(entry.raw, entry.filed.iso);
    const list = groupedBySig.get(sig);
    if (list) {
      list.push(entry);
    } else {
      groupedBySig.set(sig, [entry]);
    }
  }

  const uniqueFilings: ProcessedFiling[] = [];
  const allDuplicateAudits: DuplicateAuditEntry[] = [];

  for (const group of groupedBySig.values()) {
    // Prefer ISO-formatted copy over non-ISO copy; preserve earliest index on tie.
    const sortedGroup = [...group].sort((a, b) => {
      if (a.filed.isFormatInconsistent !== b.filed.isFormatInconsistent) {
        return a.filed.isFormatInconsistent ? 1 : -1;
      }
      return a.rawIndex - b.rawIndex;
    });

    const canonical = sortedGroup[0];
    const duplicates: DuplicateAuditEntry[] = sortedGroup.slice(1).map((dup) => ({
      rawIndex: dup.rawIndex,
      raw: cloneRawFiling(dup.raw),
      normalizedDate: dup.filed,
      reason:
        dup.raw.filed !== canonical.raw.filed
          ? `Exact semantic duplicate after date normalization ("${dup.raw.filed}" === "${canonical.raw.filed}").`
          : 'Exact semantic duplicate record.',
    }));

    allDuplicateAudits.push(...duplicates);
    uniqueFilings.push(buildProcessedFiling(canonical, duplicates));
  }

  // 3. Resolve revised Accounts filings per financial year (never deleting originals).
  const accountsByFy = new Map<string, ProcessedAccountsFiling[]>();
  for (const filing of uniqueFilings) {
    if (filing.form === 'Accounts') {
      const list = accountsByFy.get(filing.financialYear);
      if (list) {
        list.push(filing);
      } else {
        accountsByFy.set(filing.financialYear, [filing]);
      }
    }
  }

  for (const group of accountsByFy.values()) {
    if (group.length <= 1) {
      continue;
    }
    group.sort((a, b) => {
      const dateCmp = a.filed.iso.localeCompare(b.filed.iso);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      const aRevised = a.note?.toLowerCase() === 'revised' ? 1 : 0;
      const bRevised = b.note?.toLowerCase() === 'revised' ? 1 : 0;
      if (aRevised !== bRevised) {
        return aRevised - bRevised;
      }
      return a.id.localeCompare(b.id);
    });

    const latest = group[group.length - 1];
    const prior = group[group.length - 2];

    for (let i = 0; i < group.length - 1; i += 1) {
      const old = group[i];
      old.isActive = false;
      old.revision = {
        status: 'superseded',
        supersededById: latest.id,
      };
    }

    latest.isActive = true;
    latest.revision = {
      status: 'revised',
      supersedesId: prior.id,
      deltaRevenueInr: latest.revenue.inr - prior.revenue.inr,
      deltaRevenuePct: computeSignedDeltaPct(prior.revenue.inr, latest.revenue.inr),
      deltaProfitInr: latest.profit.inr - prior.profit.inr,
      deltaProfitPct: computeSignedDeltaPct(prior.profit.inr, latest.profit.inr),
      daysAfterOriginal: diffDays(prior.filed.iso, latest.filed.iso),
    };
  }

  // 4. Sort chronologically by normalized filed.iso ascending (tie-break by ID).
  uniqueFilings.sort((a, b) => {
    const dateCmp = a.filed.iso.localeCompare(b.filed.iso);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    return a.id.localeCompare(b.id);
  });

  const activeFilings = uniqueFilings.filter((f) => f.isActive);
  const incorporation =
    uniqueFilings.find((f): f is ProcessedIncorporationFiling => f.form === 'Incorporation') ??
    null;
  const shareAllotments = uniqueFilings.filter(
    (f): f is ProcessedShareAllotmentFiling => f.form === 'Share allotment'
  );

  // 5. Build contiguous financial-year table including explicit missing-year placeholders.
  const fyCandidates = uniqueFilings
    .map((f) => f.financialYear ?? f.derivedEventFinancialYear)
    .sort(compareFinancialYears);

  const financialYears: FinancialYearRow[] = [];
  if (fyCandidates.length > 0) {
    const fyRange = generateFinancialYearRange(
      fyCandidates[0],
      fyCandidates[fyCandidates.length - 1]
    );

    const annualReturnsByFy = new Map<string, ProcessedAnnualReturnFiling>();
    for (const filing of uniqueFilings) {
      if (filing.form === 'Annual return') {
        annualReturnsByFy.set(filing.financialYear, filing);
      }
    }

    const eventsByFy = new Map<string, string[]>();
    for (const filing of uniqueFilings) {
      if (filing.financialYear === null) {
        const list = eventsByFy.get(filing.derivedEventFinancialYear);
        if (list) {
          list.push(filing.id);
        } else {
          eventsByFy.set(filing.derivedEventFinancialYear, [filing.id]);
        }
      }
    }

    for (const fy of fyRange) {
      const bounds = getFinancialYearBounds(fy);
      const fyAccounts = accountsByFy.get(fy) ?? [];
      const activeAcc = fyAccounts.find((a) => a.isActive) ?? null;
      const supersededIds = fyAccounts.filter((a) => !a.isActive).map((a) => a.id);
      const annualReturn = annualReturnsByFy.get(fy) ?? null;

      financialYears.push({
        financialYear: fy,
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        accountsFilingId: activeAcc?.id ?? null,
        supersededAccountsFilingIds: supersededIds,
        accountsFiledIso: activeAcc?.filed.iso ?? null,
        rawUnit: activeAcc?.revenue.rawUnit ?? null,
        revenueInr: activeAcc?.revenue.inr ?? null,
        profitInr: activeAcc?.profit.inr ?? null,
        rawRevenue: activeAcc?.revenue.rawValue ?? null,
        rawProfit: activeAcc?.profit.rawValue ?? null,
        netMarginPct: activeAcc?.netMarginPct ?? null,
        yoyRevenuePct: null,
        yoyProfitDeltaInr: null,
        yoyBasis: activeAcc ? 'first_year' : 'missing_year',
        isMissingAccounts: activeAcc === null,
        isRevised: activeAcc?.revision?.status === 'revised',
        isPartialYear:
          incorporation !== null &&
          incorporation.derivedEventFinancialYear === fy &&
          incorporation.partialYearDays < incorporation.totalYearDays,
        isLateFiling: activeAcc?.isLateFiling ?? false,
        hasDuplicateCollapsed: activeAcc?.hasCollapsedDuplicates ?? false,
        hasSuspectedUnitAnomaly: false,
        hypotheticalCroresScenario: null,
        annualReturnFilingId: annualReturn?.id ?? null,
        shareholders: annualReturn?.shareholders ?? null,
        isMissingAnnualReturn: annualReturn === null,
        eventFilingIds: eventsByFy.get(fy) ?? [],
        anomalyIds: [],
      });
    }

    // Compute YoY metrics strictly against the immediately preceding calendar FY.
    for (let i = 1; i < financialYears.length; i += 1) {
      const prev = financialYears[i - 1];
      const curr = financialYears[i];
      if (curr.isMissingAccounts) {
        curr.yoyBasis = 'missing_year';
      } else if (prev.isMissingAccounts) {
        curr.yoyBasis = 'prior_year_missing';
      } else if (prev.revenueInr !== null && prev.revenueInr <= 0) {
        curr.yoyBasis = 'non_positive_base';
      } else {
        curr.yoyBasis = 'yoy';
        curr.yoyRevenuePct = computeYoYChangePct(prev.revenueInr, curr.revenueInr);
        curr.yoyProfitDeltaInr =
          prev.profitInr !== null && curr.profitInr !== null
            ? curr.profitInr - prev.profitInr
            : null;
      }
    }
  }

  // 6. Build domain projections.
  const directors = buildDirectorTenures(uniqueFilings);
  const loans = buildLoanPairs(uniqueFilings);

  const uniqueCounts = emptyFormCounts();
  const unitSet = new Set<MonetaryUnit>();
  for (const filing of uniqueFilings) {
    uniqueCounts[filing.form] += 1;
    if (filing.form === 'Accounts') {
      unitSet.add(filing.revenue.rawUnit);
    }
  }
  const monetaryUnitsUsed = Array.from(unitSet);

  // 7. Run rule-based anomaly detection and cross-link IDs back to records/FYs.
  const { anomalies, suspectedUnitAnomalyYears } = detectAnomalies({
    sourceNote: validated.note ?? null,
    allUniqueFilings: uniqueFilings,
    duplicateAudits: allDuplicateAudits,
    rawSequence,
    financialYears,
    loans,
    incorporation,
    monetaryUnitsUsed,
  });

  const filingById = new Map<string, ProcessedFiling[]>();
  for (const filing of uniqueFilings) {
    const existing = filingById.get(filing.id);
    if (existing) {
      existing.push(filing);
    } else {
      filingById.set(filing.id, [filing]);
    }
  }

  const fyRowMap = new Map<string, FinancialYearRow>();
  for (const row of financialYears) {
    fyRowMap.set(row.financialYear, row);
    if (
      suspectedUnitAnomalyYears.has(row.financialYear) &&
      row.rawRevenue !== null &&
      row.rawProfit !== null
    ) {
      row.hasSuspectedUnitAnomaly = true;
      row.hypotheticalCroresScenario = buildHypotheticalCroresScenario(
        row.rawRevenue,
        row.rawProfit
      );
    }
  }

  for (const anomaly of anomalies) {
    for (const id of anomaly.filingIds) {
      const targets = filingById.get(id);
      if (targets) {
        for (const target of targets) {
          if (!target.anomalyIds.includes(anomaly.id)) {
            target.anomalyIds.push(anomaly.id);
          }
        }
      }
    }
    for (const fy of anomaly.financialYears) {
      const row = fyRowMap.get(fy);
      if (row && !row.anomalyIds.includes(anomaly.id)) {
        row.anomalyIds.push(anomaly.id);
      }
    }
  }

  // 8. Compute useful multi-year span benchmarks bypassing gaps/flagged years.
  const multiYearSpans: MultiYearSpanMetric[] = [];
  const reportedFys = financialYears
    .filter((r) => !r.isMissingAccounts)
    .map((r) => r.financialYear);

  if (reportedFys.length >= 2) {
    const latestFy = reportedFys[reportedFys.length - 1];
    const firstFullFy =
      incorporation && reportedFys[0] === incorporation.derivedEventFinancialYear && reportedFys[1]
        ? reportedFys[1]
        : reportedFys[0];

    const spanSpecs: Array<[string, string, boolean]> = [
      [firstFullFy, latestFy, false],
    ];

    // Add span immediately bypassing any suspected unit anomaly year before latest.
    for (const flaggedFy of suspectedUnitAnomalyYears) {
      const idx = reportedFys.indexOf(flaggedFy);
      if (idx > 0 && idx < reportedFys.length - 1) {
        spanSpecs.push([reportedFys[idx - 1], reportedFys[idx + 1], true]);
      }
    }

    // Add span bridging any missing FY gap.
    for (let i = 0; i < financialYears.length; i += 1) {
      if (financialYears[i].isMissingAccounts && i > 0 && i + 1 < financialYears.length) {
        const before = financialYears[i - 1];
        const after = financialYears[i + 1];
        if (!before.isMissingAccounts && !after.isMissingAccounts) {
          spanSpecs.push([before.financialYear, after.financialYear, false]);
        }
      }
    }

    const seenSpans = new Set<string>();
    for (const [fromFy, toFy, excludesFlagged] of spanSpecs) {
      const key = `${fromFy}->${toFy}`;
      if (seenSpans.has(key)) {
        continue;
      }
      seenSpans.add(key);
      const metric = computeMultiYearSpan(fyRowMap, fromFy, toFy, excludesFlagged);
      if (metric) {
        multiYearSpans.push(metric);
      }
    }
  }

  return {
    company: validated.company,
    sourceNote: validated.note ?? null,
    filings: uniqueFilings,
    activeFilings,
    rawSequence,
    duplicateAudits: allDuplicateAudits,
    financialYears,
    directors,
    loans,
    shareAllotments,
    incorporation,
    multiYearSpans,
    anomalies,
    summary: {
      rawRecordCount: validated.filings.length,
      uniqueFilingCount: uniqueFilings.length,
      activeFilingCount: activeFilings.length,
      duplicateRowsCollapsed: allDuplicateAudits.length,
      supersededFilingCount: uniqueFilings.filter((f) => !f.isActive).length,
      formCountsRaw: rawCounts,
      formCountsUnique: uniqueCounts,
      reportedAccountsYears: financialYears
        .filter((r) => !r.isMissingAccounts)
        .map((r) => r.financialYear),
      missingAccountsYears: financialYears
        .filter((r) => r.isMissingAccounts)
        .map((r) => r.financialYear),
      reportedAnnualReturnYears: financialYears
        .filter((r) => !r.isMissingAnnualReturn)
        .map((r) => r.financialYear),
      missingAnnualReturnYears: financialYears
        .filter((r) => r.isMissingAnnualReturn)
        .map((r) => r.financialYear),
      monetaryUnitsUsed,
      dateRange:
        uniqueFilings.length > 0
          ? {
              earliestIso: uniqueFilings[0].filed.iso,
              latestIso: uniqueFilings[uniqueFilings.length - 1].filed.iso,
            }
          : null,
      anomaliesBySeverity: countAnomaliesBySeverity(anomalies),
      anomaliesByConfirmation: countAnomaliesByConfirmation(anomalies),
    },
  };
}

/** Fetches filings.json from public/data/ and runs the complete processing pipeline. */
export async function loadAndProcessFilings(
  url = '/data/filings.json'
): Promise<ProcessedDataset> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load filings dataset from "${url}" (HTTP ${response.status})`);
  }
  const json: unknown = await response.json();
  return processFilingsDataset(json);
}
