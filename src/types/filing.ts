/**
 * Core TypeScript definitions for FileSure company filings ingestion,
 * normalization, validation, and anomaly auditing.
 *
 * Design principles:
 * - Every raw record is preserved verbatim without mutation or deletion.
 * - Monetary values normalize to exact integer INR while retaining raw units.
 * - Confirmed data errors and suspected anomalies are explicitly separated.
 */

export const FILING_FORMS = [
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director left',
  'Director joined',
] as const;

export type FilingForm = (typeof FILING_FORMS)[number];

export const MONETARY_UNITS = ['rupees', 'lakhs', 'crores'] as const;
export type MonetaryUnit = (typeof MONETARY_UNITS)[number];

/** Display unit selector for presentation layers. */
export type DisplayUnit = 'inr' | 'lakhs' | 'crores';

/** Base fields shared by all raw filing objects in public/data/filings.json. */
interface BaseRawFiling {
  id: string;
  form: FilingForm;
  filed: string;
  financial_year: string | null;
}

export interface IncorporationFiling extends BaseRawFiling {
  form: 'Incorporation';
  financial_year: null;
  directors: string[];
  capital_inr: number;
}

export interface AccountsFiling extends BaseRawFiling {
  form: 'Accounts';
  financial_year: string;
  unit: MonetaryUnit;
  revenue: number;
  profit: number;
  note?: string;
}

export interface AnnualReturnFiling extends BaseRawFiling {
  form: 'Annual return';
  financial_year: string;
  shareholders: number;
}

export interface ShareAllotmentFiling extends BaseRawFiling {
  form: 'Share allotment';
  financial_year: null;
  shares: number;
  raised_inr: number;
}

export interface LoanRegisteredFiling extends BaseRawFiling {
  form: 'Loan registered';
  financial_year: null;
  lender: string;
  amount_inr: number;
}

export interface LoanRepaidFiling extends BaseRawFiling {
  form: 'Loan repaid';
  financial_year: null;
  lender: string;
  amount_inr: number;
}

export interface DirectorLeftFiling extends BaseRawFiling {
  form: 'Director left';
  financial_year: null;
  name: string;
}

export interface DirectorJoinedFiling extends BaseRawFiling {
  form: 'Director joined';
  financial_year: null;
  name: string;
}

export type RawFiling =
  | IncorporationFiling
  | AccountsFiling
  | AnnualReturnFiling
  | ShareAllotmentFiling
  | LoanRegisteredFiling
  | LoanRepaidFiling
  | DirectorLeftFiling
  | DirectorJoinedFiling;

export interface RawFilingsDataset {
  note?: string;
  company: string;
  filings: RawFiling[];
}

export type DateFormatKind = 'iso' | 'dmy';

export interface NormalizedDate {
  /** Exact date string as found in the original JSON. */
  raw: string;
  /** Canonical ISO-8601 calendar date string (YYYY-MM-DD). */
  iso: string;
  /** Detected source format. */
  format: DateFormatKind;
  /** True when the raw string does not follow canonical YYYY-MM-DD format. */
  isFormatInconsistent: boolean;
}

export interface NormalizedMoney {
  /** Original numeric value from source JSON. */
  rawValue: number;
  /** Original monetary unit from source JSON (event *_inr fields use 'rupees'). */
  rawUnit: MonetaryUnit;
  /** Exact value normalized to integer INR (rupees). */
  inr: number;
}

export interface DuplicateAuditEntry {
  /** 0-based index in the original JSON filings[] array. */
  rawIndex: number;
  /** Original unaltered filing object. */
  raw: RawFiling;
  /** Parsed filing date for the duplicate record. */
  normalizedDate: NormalizedDate;
  /** Explanation of why this record was collapsed into the canonical entry. */
  reason: string;
}

export type RevisionStatus = 'original' | 'superseded' | 'revised';

export interface RevisionMetadata {
  status: RevisionStatus;
  /** ID of the prior filing superseded by this filing (present on revised entries). */
  supersedesId?: string;
  /** ID of the later filing that superseded this filing (present on superseded entries). */
  supersededById?: string;
  deltaRevenueInr?: number;
  deltaRevenuePct?: number | null;
  deltaProfitInr?: number;
  deltaProfitPct?: number | null;
  daysAfterOriginal?: number;
}

interface BaseProcessedFiling<TRaw extends RawFiling> {
  /** Original filing ID (preserved verbatim). */
  id: string;
  form: TRaw['form'];
  /** 0-based index of the canonical row in the original JSON filings[] array. */
  rawIndex: number;
  /** Deep-copied unaltered raw filing record for full audit traceability. */
  raw: TRaw;
  /** Parsed filing date with original string preserved. */
  filed: NormalizedDate;
  /** Official financial_year field from source JSON (null on event filings). */
  financialYear: string | null;
  /** Indian Apr-Mar FY derived from filed.iso (clearly separated from official field). */
  derivedEventFinancialYear: string;
  /** True when this filing contributes to active headline KPIs/charts. */
  isActive: boolean;
  /** True when this filing was retained as the canonical record among duplicate rows. */
  hasCollapsedDuplicates: boolean;
  /** Collapsed duplicate source rows preserved for auditability. */
  duplicateAudit: DuplicateAuditEntry[];
  /** Revision lineage metadata for Accounts filings that have multiple versions. */
  revision?: RevisionMetadata;
  /** IDs of AnomalyRecord entries linked to this filing. */
  anomalyIds: string[];
}

export interface ProcessedIncorporationFiling
  extends BaseProcessedFiling<IncorporationFiling> {
  form: 'Incorporation';
  directors: string[];
  capital: NormalizedMoney;
  partialYearDays: number;
  totalYearDays: number;
}

export interface ProcessedAccountsFiling
  extends BaseProcessedFiling<AccountsFiling> {
  form: 'Accounts';
  financialYear: string;
  revenue: NormalizedMoney;
  profit: NormalizedMoney;
  netMarginPct: number | null;
  note: string | null;
  isLateFiling: boolean;
  daysPastNov30: number;
}

export interface ProcessedAnnualReturnFiling
  extends BaseProcessedFiling<AnnualReturnFiling> {
  form: 'Annual return';
  financialYear: string;
  shareholders: number;
}

export interface ProcessedShareAllotmentFiling
  extends BaseProcessedFiling<ShareAllotmentFiling> {
  form: 'Share allotment';
  shares: number;
  raised: NormalizedMoney;
  /** Mathematically derived raised_inr / shares (does not distinguish face value vs premium). */
  impliedPricePerShareInr: number | null;
}

export interface ProcessedLoanRegisteredFiling
  extends BaseProcessedFiling<LoanRegisteredFiling> {
  form: 'Loan registered';
  lender: string;
  amount: NormalizedMoney;
}

export interface ProcessedLoanRepaidFiling
  extends BaseProcessedFiling<LoanRepaidFiling> {
  form: 'Loan repaid';
  lender: string;
  amount: NormalizedMoney;
}

export interface ProcessedDirectorLeftFiling
  extends BaseProcessedFiling<DirectorLeftFiling> {
  form: 'Director left';
  name: string;
}

export interface ProcessedDirectorJoinedFiling
  extends BaseProcessedFiling<DirectorJoinedFiling> {
  form: 'Director joined';
  name: string;
}

export type ProcessedFiling =
  | ProcessedIncorporationFiling
  | ProcessedAccountsFiling
  | ProcessedAnnualReturnFiling
  | ProcessedShareAllotmentFiling
  | ProcessedLoanRegisteredFiling
  | ProcessedLoanRepaidFiling
  | ProcessedDirectorLeftFiling
  | ProcessedDirectorJoinedFiling;

export type YoYBasis =
  | 'yoy'
  | 'first_year'
  | 'missing_year'
  | 'prior_year_missing'
  | 'non_positive_base';

export interface HypotheticalCroresScenario {
  label: string;
  revenueInr: number;
  profitInr: number;
  confirmation: 'suspected';
}

/**
 * Contiguous FY ledger entry spanning the company's first to latest FY.
 * Missing years are represented explicitly with null financial values (never imputed).
 */
export interface FinancialYearRow {
  financialYear: string;
  startIso: string;
  endIso: string;
  /** Active Accounts filing ID for this FY, or null when missing. */
  accountsFilingId: string | null;
  /** Superseded Accounts filing IDs for this FY (e.g. ['S1166']). */
  supersededAccountsFilingIds: string[];
  /** Filing date of the active Accounts filing (null if missing). */
  accountsFiledIso: string | null;
  /** Raw reported unit from the active Accounts filing (null if missing). */
  rawUnit: MonetaryUnit | null;
  /** Active normalized revenue in exact integer INR (null if missing). */
  revenueInr: number | null;
  /** Active normalized profit in exact integer INR (null if missing). */
  profitInr: number | null;
  /** Original raw revenue value from source JSON (null if missing). */
  rawRevenue: number | null;
  /** Original raw profit value from source JSON (null if missing). */
  rawProfit: number | null;
  /** Net profit margin % (unit-invariant; null when missing or revenue is 0). */
  netMarginPct: number | null;
  /** YoY revenue change % vs immediately preceding calendar FY only. */
  yoyRevenuePct: number | null;
  /** YoY profit change in INR vs immediately preceding calendar FY only. */
  yoyProfitDeltaInr: number | null;
  /** Explains whether yoyRevenuePct is a true 1-year comparison or unavailable. */
  yoyBasis: YoYBasis;
  isMissingAccounts: boolean;
  isRevised: boolean;
  isPartialYear: boolean;
  isLateFiling: boolean;
  hasDuplicateCollapsed: boolean;
  hasSuspectedUnitAnomaly: boolean;
  /** Opt-in hypothetical reading only; never replaces revenueInr / profitInr. */
  hypotheticalCroresScenario: HypotheticalCroresScenario | null;
  annualReturnFilingId: string | null;
  shareholders: number | null;
  isMissingAnnualReturn: boolean;
  /** Event filing IDs whose filed.iso falls inside this Indian FY. */
  eventFilingIds: string[];
  anomalyIds: string[];
}

export type AnomalySeverity = 'critical' | 'high' | 'medium' | 'low';

/**
 * Strict distinction between verified issues, unconfirmed hypotheses,
 * and neutral structural observations.
 */
export type AnomalyConfirmation = 'confirmed' | 'suspected' | 'informational';

export type AnomalyCode =
  | 'SUSPECTED_UNIT_ANOMALY'
  | 'LOAN_CHRONOLOGY_CONFLICT'
  | 'DUPLICATE_FILING'
  | 'REVISED_FILING'
  | 'MISSING_ACCOUNTS_FY'
  | 'MISSING_ANNUAL_RETURN'
  | 'INCONSISTENT_DATE_FORMAT'
  | 'OUT_OF_ORDER_SEQUENCE'
  | 'UNUSUAL_FINANCIAL_SWING'
  | 'LATE_ACCOUNTS_FILING'
  | 'MIXED_MONETARY_UNITS'
  | 'PARTIAL_FIRST_YEAR'
  | 'MISSING_EVENT_FY_METADATA'
  | 'SYNTHETIC_DATA_NOTICE';

export interface AnomalyRecord {
  id: string;
  code: AnomalyCode;
  severity: AnomalySeverity;
  confirmation: AnomalyConfirmation;
  title: string;
  description: string;
  /** Original filing IDs serving as direct evidence. */
  filingIds: string[];
  financialYears: string[];
  evidence: Record<string, unknown>;
  recommendedHandling: string;
}

export interface DirectorTenureRecord {
  name: string;
  startIso: string;
  endIso: string | null;
  status: 'active_per_filings' | 'exited';
  joinFilingId: string;
  exitFilingId: string | null;
  recordedTenureDays: number | null;
}

export interface LoanPairSummary {
  lender: string;
  amount: NormalizedMoney;
  registeredFilingId: string | null;
  registeredIso: string | null;
  repaidFilingId: string | null;
  repaidIso: string | null;
  hasChronologyConflict: boolean;
  /** Positive count of days repayment precedes registration when conflicted. */
  conflictDaysBeforeRegistration: number | null;
  /** Null whenever a conflict exists or either event is missing (never negative). */
  durationDays: number | null;
}

export interface RawSequenceEntry {
  rawIndex: number;
  id: string;
  form: FilingForm;
  filedRaw: string;
  filedIso: string;
  isOutOfOrder: boolean;
  previousRawIndex: number | null;
  previousFiledIso: string | null;
  daysDeltaFromPrevious: number | null;
}

export interface MultiYearSpanMetric {
  fromFinancialYear: string;
  toFinancialYear: string;
  yearsSpan: number;
  startRevenueInr: number;
  endRevenueInr: number;
  totalRevenueChangePct: number | null;
  revenueCagrPct: number | null;
  excludesFlaggedYears: boolean;
  spansMissingYear: boolean;
}

export interface ProcessingSummary {
  rawRecordCount: number;
  uniqueFilingCount: number;
  activeFilingCount: number;
  duplicateRowsCollapsed: number;
  supersededFilingCount: number;
  formCountsRaw: Record<FilingForm, number>;
  formCountsUnique: Record<FilingForm, number>;
  reportedAccountsYears: string[];
  missingAccountsYears: string[];
  reportedAnnualReturnYears: string[];
  missingAnnualReturnYears: string[];
  monetaryUnitsUsed: MonetaryUnit[];
  dateRange: { earliestIso: string; latestIso: string } | null;
  anomaliesBySeverity: Record<AnomalySeverity, number>;
  anomaliesByConfirmation: Record<AnomalyConfirmation, number>;
}

export interface ProcessedDataset {
  company: string;
  sourceNote: string | null;
  /** All unique filings sorted chronologically by normalized filed.iso (includes superseded). */
  filings: ProcessedFiling[];
  /** Active filings only (excludes superseded revisions), sorted chronologically. */
  activeFilings: ProcessedFiling[];
  /** Preserved raw array order with out-of-order checks. */
  rawSequence: RawSequenceEntry[];
  /** All collapsed duplicate audit entries across the dataset. */
  duplicateAudits: DuplicateAuditEntry[];
  /** Contiguous FY rows from min FY to max FY including explicit missing-year placeholders. */
  financialYears: FinancialYearRow[];
  /** Derived director tenure ledger strictly from filings. */
  directors: DirectorTenureRecord[];
  /** Paired loan events with chronology conflict detection. */
  loans: LoanPairSummary[];
  /** Share allotment filings summarized with implied price per share. */
  shareAllotments: ProcessedShareAllotmentFiling[];
  /** Incorporation filing if present. */
  incorporation: ProcessedIncorporationFiling | null;
  /** Clean multi-year growth spans (e.g. across missing 2020-21 or bypassing flagged S1239). */
  multiYearSpans: MultiYearSpanMetric[];
  /** All detected anomalies separated by severity and confirmation status. */
  anomalies: AnomalyRecord[];
  summary: ProcessingSummary;
}
