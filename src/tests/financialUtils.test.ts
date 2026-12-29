import { describe, expect, it } from 'vitest';
import {
  buildHypotheticalCroresScenario,
  computeCagrPct,
  computeNetMarginPct,
  computeSignedDeltaPct,
  computeYoYChangePct,
  formatMoney,
  formatPercentage,
  fromInr,
  normalizeToInr,
} from '../lib/financialUtils';

describe('financialUtils', () => {
  it('normalizes rupees, lakhs, and crores into exact integer INR while preserving raw inputs', () => {
    expect(normalizeToInr(1840000, 'rupees')).toEqual({
      rawValue: 1840000,
      rawUnit: 'rupees',
      inr: 1_840_000,
    });
    expect(normalizeToInr(-310000, 'rupees').inr).toBe(-310_000);
    expect(normalizeToInr(198.3, 'lakhs')).toEqual({
      rawValue: 198.3,
      rawUnit: 'lakhs',
      inr: 19_830_000,
    });
    expect(normalizeToInr(6.38, 'crores')).toEqual({
      rawValue: 6.38,
      rawUnit: 'crores',
      inr: 63_800_000,
    });
    expect(normalizeToInr(1124.6, 'lakhs').inr).toBe(112_460_000);
    expect(normalizeToInr(8.91, 'lakhs').inr).toBe(891_000);
    expect(normalizeToInr(0.77, 'lakhs').inr).toBe(77_000);
  });

  it('rounds floating-point multiplication noise cleanly to integer INR', () => {
    // 1.14 * 100000 === 113999.99999999999 in IEEE-754
    expect(normalizeToInr(1.14, 'lakhs').inr).toBe(114_000);
    expect(normalizeToInr(-0, 'rupees').inr).toBe(0);
    expect(Object.is(normalizeToInr(-0, 'rupees').inr, 0)).toBe(true);
  });

  it('rejects non-finite numbers and unsupported units', () => {
    expect(() => normalizeToInr(Number.NaN, 'lakhs')).toThrow(/finite number/);
    expect(() => normalizeToInr(Number.POSITIVE_INFINITY, 'crores')).toThrow(/finite number/);
    // @ts-expect-error testing invalid runtime unit
    expect(() => normalizeToInr(10, 'millions')).toThrow(/Unsupported monetary unit/);
  });

  it('formats money using Indian grouping, signs, and adaptive Crore precision', () => {
    expect(fromInr(63_800_000, 'lakhs')).toBe(638);
    expect(fromInr(63_800_000, 'crores')).toBe(6.38);

    expect(formatMoney(112_460_000, 'inr')).toBe('₹11,24,60,000');
    expect(formatMoney(112_460_000, 'lakhs')).toBe('₹1,124.60 L');
    expect(formatMoney(63_800_000, 'crores')).toBe('₹6.38 Cr');
    expect(formatMoney(891_000, 'crores')).toBe('₹0.0891 Cr');
    expect(formatMoney(-2_260_000, 'lakhs')).toBe('-₹22.60 L');
    expect(formatMoney(1_000_000, 'lakhs', { showSign: true })).toBe('+₹10.00 L');
    expect(formatMoney(0, 'lakhs')).toBe('₹0.00 L');
  });

  it('computes net margin, YoY, revision deltas, and CAGR with safe null guardrails', () => {
    expect(computeNetMarginPct(891_000, 77_000)).toBeCloseTo(8.642, 2);
    expect(computeNetMarginPct(0, 100)).toBeNull();

    expect(computeYoYChangePct(63_800_000, 891_000)).toBeCloseTo(-98.603, 2);
    expect(computeYoYChangePct(null, 41_290_000)).toBeNull();
    expect(computeYoYChangePct(-100, 200)).toBeNull();

    expect(computeSignedDeltaPct(40_290_000, 41_290_000)).toBeCloseTo(2.482, 2);
    expect(computeSignedDeltaPct(3_150_000, 2_980_000)).toBeCloseTo(-5.397, 2);
    expect(computeSignedDeltaPct(0, 100)).toBeNull();

    expect(computeCagrPct(63_800_000, 112_460_000, 2)).toBeCloseTo(32.766, 2);
    expect(computeCagrPct(19_830_000, 41_290_000, 2)).toBeCloseTo(44.294, 2);
    expect(computeCagrPct(0, 100, 2)).toBeNull();

    expect(formatPercentage(8.642, { decimals: 2 })).toBe('8.64%');
    expect(formatPercentage(-5.397, { decimals: 1, showSign: true })).toBe('-5.4%');
    expect(formatPercentage(null)).toBe('N/A');
  });

  it('builds opt-in hypothetical crores scenario without mutating canonical data', () => {
    const scenario = buildHypotheticalCroresScenario(8.91, 0.77);
    expect(scenario.revenueInr).toBe(89_100_000);
    expect(scenario.profitInr).toBe(7_700_000);
    expect(scenario.confirmation).toBe('suspected');
  });
});
