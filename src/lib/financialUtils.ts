/**
 * Monetary normalization and formatting utilities for Indian corporate filings.
 *
 * Canonical base unit: exact integer INR (rupees).
 * Every NormalizedMoney object preserves rawValue and rawUnit verbatim.
 */

import type {
  DisplayUnit,
  HypotheticalCroresScenario,
  MonetaryUnit,
  NormalizedMoney,
} from '../types/filing';

export const UNIT_MULTIPLIERS: Readonly<Record<MonetaryUnit, number>> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

const DISPLAY_DIVISORS: Readonly<Record<DisplayUnit, number>> = {
  inr: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

const DISPLAY_SUFFIXES: Readonly<Record<DisplayUnit, string>> = {
  inr: '',
  lakhs: ' L',
  crores: ' Cr',
};

const inrIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/** Type guard checking if a value is a supported MonetaryUnit. */
export function isMonetaryUnit(value: unknown): value is MonetaryUnit {
  return value === 'rupees' || value === 'lakhs' || value === 'crores';
}

/**
 * Normalizes a monetary value in rupees, lakhs, or crores into exact integer INR.
 * Uses Math.round to eliminate IEEE-754 representation drift (e.g. 1.14 * 100000).
 */
export function normalizeToInr(rawValue: number, rawUnit: MonetaryUnit): NormalizedMoney {
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
    throw new Error(`Monetary value must be a finite number, received ${String(rawValue)}`);
  }
  if (!isMonetaryUnit(rawUnit)) {
    throw new Error(`Unsupported monetary unit: "${String(rawUnit)}"`);
  }

  const scaled = rawValue * UNIT_MULTIPLIERS[rawUnit];
  const rounded = Math.round(scaled);
  // Normalize -0 to 0 for clean comparisons and formatting.
  const inr = rounded === 0 ? 0 : rounded;

  if (!Number.isSafeInteger(inr)) {
    throw new Error(`Normalized INR value exceeds safe integer range: ${rawValue} ${rawUnit}`);
  }

  return {
    rawValue,
    rawUnit,
    inr,
  };
}

/** Converts integer INR to the requested display unit. */
export function fromInr(inr: number, displayUnit: DisplayUnit): number {
  if (typeof inr !== 'number' || !Number.isFinite(inr)) {
    throw new Error(`INR value must be a finite number, received ${String(inr)}`);
  }
  return inr / DISPLAY_DIVISORS[displayUnit];
}

export interface FormatMoneyOptions {
  /** Override decimal places for lakhs/crores display. */
  decimals?: number;
  /** Prefix positive non-zero values with "+". */
  showSign?: boolean;
}

/**
 * Formats integer INR into an Indian-locale currency string.
 * Examples:
 * - formatMoney(112460000, 'inr')    => "₹11,24,60,000"
 * - formatMoney(112460000, 'lakhs')  => "₹1,124.60 L"
 * - formatMoney(63800000, 'crores')  => "₹6.38 Cr"
 * - formatMoney(891000, 'crores')    => "₹0.0891 Cr" (adaptive precision preserves detail)
 * - formatMoney(-2260000, 'lakhs')   => "-₹22.60 L"
 */
export function formatMoney(
  inr: number,
  displayUnit: DisplayUnit = 'lakhs',
  options: FormatMoneyOptions = {}
): string {
  if (typeof inr !== 'number' || !Number.isFinite(inr)) {
    return 'N/A';
  }

  const normalized = inr === 0 ? 0 : inr;
  const sign = normalized < 0 ? '-' : options.showSign && normalized > 0 ? '+' : '';
  const absInr = Math.abs(normalized);

  if (displayUnit === 'inr') {
    return `${sign}₹${inrIntegerFormatter.format(Math.round(absInr))}`;
  }

  const scaled = absInr / DISPLAY_DIVISORS[displayUnit];
  let decimals: number;
  if (options.decimals !== undefined) {
    decimals = options.decimals;
  } else if (displayUnit === 'crores' && scaled > 0 && scaled < 0.1) {
    decimals = 4;
  } else {
    decimals = 2;
  }

  const formatter = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return `${sign}₹${formatter.format(scaled)}${DISPLAY_SUFFIXES[displayUnit]}`;
}

/** Formats a percentage value safely; returns "N/A" for null or non-finite inputs. */
export function formatPercentage(
  value: number | null,
  options: { decimals?: number; showSign?: boolean } = {}
): string {
  if (value === null || !Number.isFinite(value)) {
    return 'N/A';
  }
  const decimals = options.decimals ?? 1;
  const normalized = value === 0 ? 0 : value;
  const sign = normalized < 0 ? '-' : options.showSign && normalized > 0 ? '+' : '';
  return `${sign}${Math.abs(normalized).toFixed(decimals)}%`;
}

/**
 * Computes net profit margin percentage (profit / revenue * 100).
 * Unit-invariant: remains valid even when a filing's unit label is suspected wrong.
 */
export function computeNetMarginPct(revenueInr: number, profitInr: number): number | null {
  if (!Number.isFinite(revenueInr) || !Number.isFinite(profitInr) || revenueInr === 0) {
    return null;
  }
  return (profitInr / revenueInr) * 100;
}

/**
 * Computes percentage change from previous to current.
 * Returns null if either value is missing or if previous <= 0 (to avoid misleading % signs).
 */
export function computeYoYChangePct(
  previousInr: number | null,
  currentInr: number | null
): number | null {
  if (
    previousInr === null ||
    currentInr === null ||
    !Number.isFinite(previousInr) ||
    !Number.isFinite(currentInr) ||
    previousInr <= 0
  ) {
    return null;
  }
  return ((currentInr - previousInr) / previousInr) * 100;
}

/**
 * Computes signed delta percentage between two numeric values (e.g. revision diff).
 * Returns null when original === 0. Uses Math.abs(original) as denominator when negative.
 */
export function computeSignedDeltaPct(originalInr: number, revisedInr: number): number | null {
  if (!Number.isFinite(originalInr) || !Number.isFinite(revisedInr) || originalInr === 0) {
    return null;
  }
  return ((revisedInr - originalInr) / Math.abs(originalInr)) * 100;
}

/**
 * Computes compound annual growth rate (CAGR %) over a positive year span.
 * Returns null if start/end are non-positive or years <= 0.
 */
export function computeCagrPct(
  startInr: number,
  endInr: number,
  years: number
): number | null {
  if (
    !Number.isFinite(startInr) ||
    !Number.isFinite(endInr) ||
    !Number.isFinite(years) ||
    startInr <= 0 ||
    endInr <= 0 ||
    years <= 0
  ) {
    return null;
  }
  return (Math.pow(endInr / startInr, 1 / years) - 1) * 100;
}

/**
 * Builds an opt-in hypothetical scenario re-interpreting a suspected mislabeled
 * filing's raw figures in crores. Never replaces canonical normalized values.
 */
export function buildHypotheticalCroresScenario(
  rawRevenue: number,
  rawProfit: number
): HypotheticalCroresScenario {
  return {
    label: 'Hypothetical if reported in crores (unconfirmed)',
    revenueInr: normalizeToInr(rawRevenue, 'crores').inr,
    profitInr: normalizeToInr(rawProfit, 'crores').inr,
    confirmation: 'suspected',
  };
}
