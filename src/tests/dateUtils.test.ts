import { describe, expect, it } from 'vitest';
import {
  compareFinancialYears,
  deriveIndianFinancialYear,
  diffDays,
  formatDisplayDate,
  generateFinancialYearRange,
  getFinancialYearBounds,
  inclusiveDays,
  isValidCalendarDate,
  isValidFinancialYear,
  parseFilingDate,
} from '../lib/dateUtils';

describe('dateUtils', () => {
  it('parses canonical ISO dates without flagging inconsistency', () => {
    const parsed = parseFilingDate('2019-10-29');
    expect(parsed).toEqual({
      raw: '2019-10-29',
      iso: '2019-10-29',
      format: 'iso',
      isFormatInconsistent: false,
    });
  });

  it('parses DD/MM/YYYY dates, preserves raw string, and flags format inconsistency', () => {
    const parsed = parseFilingDate('29/10/2019');
    expect(parsed).toEqual({
      raw: '29/10/2019',
      iso: '2019-10-29',
      format: 'dmy',
      isFormatInconsistent: true,
    });
  });

  it('validates real Gregorian calendar dates including leap years', () => {
    expect(isValidCalendarDate(2020, 2, 29)).toBe(true);
    expect(isValidCalendarDate(2021, 2, 29)).toBe(false);
    expect(isValidCalendarDate(2020, 4, 31)).toBe(false);
    expect(isValidCalendarDate(2020, 13, 1)).toBe(false);
    expect(() => parseFilingDate('29/02/2021')).toThrow(/Invalid calendar date/);
    expect(() => parseFilingDate('31/04/2020')).toThrow(/Invalid calendar date/);
  });

  it('rejects ambiguous US MM/DD/YYYY dates where day > 12 falls in month slot', () => {
    expect(() => parseFilingDate('10/29/2019')).toThrow(/Invalid calendar date/);
    expect(() => parseFilingDate('2019/10/29')).toThrow(/Unsupported date format/);
    expect(() => parseFilingDate('')).toThrow(/empty/);
  });

  it('formats display dates and computes timezone-safe day differences', () => {
    expect(formatDisplayDate('2019-10-29')).toBe('29 Oct 2019');
    expect(diffDays('2019-06-30', '2020-01-20')).toBe(204);
    expect(diffDays('2020-01-20', '2019-06-30')).toBe(-204);
    expect(diffDays('2022-10-27', '2022-12-15')).toBe(49);
    expect(inclusiveDays('2016-07-11', '2017-03-31')).toBe(264);
  });

  it('derives and validates Indian Apr–Mar financial years', () => {
    expect(deriveIndianFinancialYear('2019-03-31')).toBe('2018-19');
    expect(deriveIndianFinancialYear('2019-04-01')).toBe('2019-20');
    expect(deriveIndianFinancialYear('2016-07-11')).toBe('2016-17');
    expect(deriveIndianFinancialYear('2020-12-02')).toBe('2020-21');
    expect(deriveIndianFinancialYear('2021-01-12')).toBe('2020-21');

    expect(isValidFinancialYear('2016-17')).toBe(true);
    expect(isValidFinancialYear('1999-00')).toBe(true);
    expect(isValidFinancialYear('2016-18')).toBe(false);
    expect(isValidFinancialYear('2016-2017')).toBe(false);

    expect(getFinancialYearBounds('2016-17')).toEqual({
      startIso: '2016-04-01',
      endIso: '2017-03-31',
    });
    expect(compareFinancialYears('2019-20', '2021-22')).toBeLessThan(0);
    expect(generateFinancialYearRange('2019-20', '2021-22')).toEqual([
      '2019-20',
      '2020-21',
      '2021-22',
    ]);
  });
});
