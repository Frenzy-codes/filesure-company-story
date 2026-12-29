/**
 * Strict, timezone-safe date parsing and Indian financial-year utilities.
 *
 * Supported input formats:
 * - ISO 8601: YYYY-MM-DD (canonical)
 * - Indian DMY: DD/MM/YYYY (flagged as inconsistent format)
 *
 * Never falls back to ambiguous Date.parse() or MM/DD/YYYY guessing.
 */

import type { NormalizedDate } from '../types/filing';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FY_RE = /^(\d{4})-(\d{2})$/;

const MS_PER_DAY = 86_400_000;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Validates that (year, month, day) represents an actual Gregorian calendar date. */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100) {
    return false;
  }
  if (month < 1 || month > 12) {
    return false;
  }
  if (day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoString(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    throw new Error(`Expected ISO date YYYY-MM-DD, received "${isoDate}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) {
    throw new Error(`Invalid calendar date "${isoDate}"`);
  }
  return { year, month, day };
}

/**
 * Parses a raw filing date string in either YYYY-MM-DD or DD/MM/YYYY format.
 * Preserves the exact raw string and flags non-ISO strings.
 */
export function parseFilingDate(raw: string): NormalizedDate {
  if (typeof raw !== 'string') {
    throw new Error(`Filing date must be a string, received ${typeof raw}`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new Error('Filing date must not be empty');
  }

  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new Error(`Invalid calendar date in ISO format: "${raw}"`);
    }
    return {
      raw,
      iso: toIsoString(year, month, day),
      format: 'iso',
      isFormatInconsistent: raw !== toIsoString(year, month, day),
    };
  }

  const dmyMatch = DMY_DATE_RE.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new Error(`Invalid calendar date in DD/MM/YYYY format: "${raw}"`);
    }
    return {
      raw,
      iso: toIsoString(year, month, day),
      format: 'dmy',
      isFormatInconsistent: true,
    };
  }

  throw new Error(
    `Unsupported date format "${raw}". Expected YYYY-MM-DD or DD/MM/YYYY.`
  );
}

/** Formats an ISO date string (YYYY-MM-DD) for display, e.g. "29 Oct 2019". */
export function formatDisplayDate(isoDate: string): string {
  const { year, month, day } = parseIsoParts(isoDate);
  return `${pad2(day)} ${SHORT_MONTHS[month - 1]} ${year}`;
}

/** Returns exact signed day difference (toIso - fromIso) without timezone drift. */
export function diffDays(fromIso: string, toIso: string): number {
  const from = parseIsoParts(fromIso);
  const to = parseIsoParts(toIso);
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/** Returns inclusive calendar days between two ISO dates (start <= end). */
export function inclusiveDays(startIso: string, endIso: string): number {
  return diffDays(startIso, endIso) + 1;
}

/** Validates an Indian financial year string such as "2016-17" or "2024-25". */
export function isValidFinancialYear(fy: string): boolean {
  const match = FY_RE.exec(fy);
  if (!match) {
    return false;
  }
  const startYear = Number(match[1]);
  const endTwoDigits = Number(match[2]);
  return (startYear + 1) % 100 === endTwoDigits;
}

/** Extracts the 4-digit start year from a validated financial year string. */
export function getFinancialYearStartYear(fy: string): number {
  if (!isValidFinancialYear(fy)) {
    throw new Error(`Invalid Indian financial year "${fy}". Expected format YYYY-YY.`);
  }
  return Number(fy.slice(0, 4));
}

/** Formats a start year (e.g. 2020) as an Indian financial year ("2020-21"). */
export function formatFinancialYear(startYear: number): string {
  if (!Number.isInteger(startYear) || startYear < 1900 || startYear > 2099) {
    throw new Error(`Invalid financial year start year: ${startYear}`);
  }
  return `${startYear}-${pad2((startYear + 1) % 100)}`;
}

/** Derives the Indian April 1 – March 31 financial year for an ISO date. */
export function deriveIndianFinancialYear(isoDate: string): string {
  const { year, month } = parseIsoParts(isoDate);
  const startYear = month >= 4 ? year : year - 1;
  return formatFinancialYear(startYear);
}

/** Returns ISO start/end boundaries for an Indian financial year. */
export function getFinancialYearBounds(fy: string): { startIso: string; endIso: string } {
  const startYear = getFinancialYearStartYear(fy);
  return {
    startIso: `${startYear}-04-01`,
    endIso: `${startYear + 1}-03-31`,
  };
}

/** Comparator for sorting Indian financial year strings ascending. */
export function compareFinancialYears(a: string, b: string): number {
  return getFinancialYearStartYear(a) - getFinancialYearStartYear(b);
}

/** Generates a contiguous inclusive array of Indian financial year strings. */
export function generateFinancialYearRange(startFy: string, endFy: string): string[] {
  const start = getFinancialYearStartYear(startFy);
  const end = getFinancialYearStartYear(endFy);
  if (end < start) {
    throw new Error(`Invalid FY range: ${startFy} is after ${endFy}`);
  }
  const years: string[] = [];
  for (let y = start; y <= end; y += 1) {
    years.push(formatFinancialYear(y));
  }
  return years;
}

/** Returns the standard late-filing threshold date (Nov 30 following FY end). */
export function getAccountsFilingReferenceDate(fy: string): string {
  const startYear = getFinancialYearStartYear(fy);
  return `${startYear + 1}-11-30`;
}
