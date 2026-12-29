import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { processFilingsDataset } from '../lib/filingProcessor';
import type { RawFilingsDataset } from '../types/filing';

function loadSourceDataset(): RawFilingsDataset {
  const filePath = resolve(process.cwd(), 'public/data/filings.json');
  return JSON.parse(readFileSync(filePath, 'utf-8')) as RawFilingsDataset;
}

describe('anomalyDetector', () => {
  it('flags S1239 as critical suspected anomaly (never confirmed error)', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const unitAnomalies = result.anomalies.filter((a) => a.code === 'SUSPECTED_UNIT_ANOMALY');

    expect(unitAnomalies).toHaveLength(1);
    expect(unitAnomalies[0].severity).toBe('critical');
    expect(unitAnomalies[0].confirmation).toBe('suspected');
    expect(unitAnomalies[0].filingIds).toContain('S1239');
    expect(unitAnomalies[0].financialYears).toContain('2023-24');
  });

  it('flags S1190/S1102 loan chronology conflict as critical confirmed conflict', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const conflicts = result.anomalies.filter((a) => a.code === 'LOAN_CHRONOLOGY_CONFLICT');

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].severity).toBe('critical');
    expect(conflicts[0].confirmation).toBe('confirmed');
    expect(conflicts[0].filingIds).toEqual(['S1102', 'S1190']);
    expect(conflicts[0].evidence.daysBeforeRegistration).toBe(204);
  });

  it('flags duplicate S1081, inconsistent DMY date format, and revised S1171', () => {
    const result = processFilingsDataset(loadSourceDataset());

    const dup = result.anomalies.filter((a) => a.code === 'DUPLICATE_FILING');
    expect(dup).toHaveLength(1);
    expect(dup[0].filingIds).toEqual(['S1081']);
    expect(dup[0].confirmation).toBe('confirmed');

    const dates = result.anomalies.filter((a) => a.code === 'INCONSISTENT_DATE_FORMAT');
    expect(dates).toHaveLength(1);
    expect(dates[0].filingIds).toEqual(['S1081']);
    expect(dates[0].confirmation).toBe('confirmed');

    const rev = result.anomalies.filter((a) => a.code === 'REVISED_FILING');
    expect(rev).toHaveLength(1);
    expect(rev[0].filingIds).toEqual(['S1166', 'S1171']);
  });

  it('flags missing FY 2020-21 accounts and 6 missing annual returns', () => {
    const result = processFilingsDataset(loadSourceDataset());

    const missingAcc = result.anomalies.filter((a) => a.code === 'MISSING_ACCOUNTS_FY');
    expect(missingAcc).toHaveLength(1);
    expect(missingAcc[0].financialYears).toEqual(['2020-21']);
    expect(missingAcc[0].severity).toBe('high');

    const missingAr = result.anomalies.filter((a) => a.code === 'MISSING_ANNUAL_RETURN');
    expect(missingAr).toHaveLength(1);
    expect(missingAr[0].financialYears).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);
  });

  it('detects out-of-order raw sequence, late FY 2019-20 filing, and notable financial swings', () => {
    const result = processFilingsDataset(loadSourceDataset());

    const seq = result.anomalies.find((a) => a.code === 'OUT_OF_ORDER_SEQUENCE')!;
    expect(seq.filingIds).toEqual(expect.arrayContaining(['S1130', 'S1190']));

    const late = result.anomalies.filter((a) => a.code === 'LATE_ACCOUNTS_FILING');
    expect(late.map((a) => a.filingIds[0])).toEqual(['S1129']);

    const swings = result.anomalies.filter((a) => a.code === 'UNUSUAL_FINANCIAL_SWING');
    const swingPairs = swings.map((a) => a.financialYears.join('->'));
    expect(swingPairs).toContain('2016-17->2017-18');
    expect(swingPairs).toContain('2018-19->2019-20');
    expect(swingPairs).toContain('2023-24->2024-25');
  });

  it('separates confirmed issues, suspected anomalies, and informational notices in summary', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const { anomaliesByConfirmation } = result.summary;

    expect(anomaliesByConfirmation.suspected).toBe(1);
    expect(anomaliesByConfirmation.confirmed).toBeGreaterThanOrEqual(5);
    expect(anomaliesByConfirmation.informational).toBeGreaterThanOrEqual(4);
    expect(
      anomaliesByConfirmation.confirmed +
        anomaliesByConfirmation.suspected +
        anomaliesByConfirmation.informational
    ).toBe(result.anomalies.length);
  });

  it('does not falsely flag a clean dataset without anomalies', () => {
    const cleanDataset: RawFilingsDataset = {
      company: 'Clean Packaging Private Limited',
      filings: [
        {
          id: 'C1001',
          form: 'Incorporation',
          filed: '2020-04-01',
          financial_year: null,
          directors: ['Asha Verma'],
          capital_inr: 100000,
        },
        {
          id: 'C1010',
          form: 'Accounts',
          filed: '2021-10-20',
          financial_year: '2020-21',
          unit: 'lakhs',
          revenue: 100,
          profit: 10,
        },
        {
          id: 'C1011',
          form: 'Annual return',
          filed: '2021-11-15',
          financial_year: '2020-21',
          shareholders: 1,
        },
        {
          id: 'C1020',
          form: 'Accounts',
          filed: '2022-10-22',
          financial_year: '2021-22',
          unit: 'lakhs',
          revenue: 125,
          profit: 12.5,
        },
        {
          id: 'C1021',
          form: 'Annual return',
          filed: '2022-11-18',
          financial_year: '2021-22',
          shareholders: 1,
        },
      ],
    };

    const result = processFilingsDataset(cleanDataset);
    expect(result.summary.anomaliesBySeverity.critical).toBe(0);
    expect(result.summary.anomaliesBySeverity.high).toBe(0);
    expect(result.summary.anomaliesBySeverity.medium).toBe(0);
    expect(result.summary.anomaliesByConfirmation.confirmed).toBe(0);
    expect(result.summary.anomaliesByConfirmation.suspected).toBe(0);
  });
});
