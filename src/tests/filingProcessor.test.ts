import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { processFilingsDataset, validateRawDataset } from '../lib/filingProcessor';
import type { ProcessedAccountsFiling, RawFilingsDataset } from '../types/filing';

function loadSourceDataset(): RawFilingsDataset {
  const filePath = resolve(process.cwd(), 'public/data/filings.json');
  return JSON.parse(readFileSync(filePath, 'utf-8')) as RawFilingsDataset;
}

describe('filingProcessor', () => {
  it('does not mutate the original JSON dataset', () => {
    const raw = loadSourceDataset();
    const snapshot = JSON.stringify(raw);
    processFilingsDataset(raw);
    expect(JSON.stringify(raw)).toBe(snapshot);
  });

  it('counts raw, unique, active, duplicate, and superseded records accurately', () => {
    const result = processFilingsDataset(loadSourceDataset());

    expect(result.company).toBe('Tarangini Packaging Private Limited');
    expect(result.sourceNote).toBe('This company and every figure are made up.');
    expect(result.summary.rawRecordCount).toBe(19);
    expect(result.summary.uniqueFilingCount).toBe(18);
    expect(result.summary.activeFilingCount).toBe(17);
    expect(result.summary.duplicateRowsCollapsed).toBe(1);
    expect(result.summary.supersededFilingCount).toBe(1);
    expect(result.summary.reportedAccountsYears).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);
    expect(result.summary.missingAccountsYears).toEqual(['2020-21']);
    expect(result.summary.missingAnnualReturnYears).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);
  });

  it('collapses semantic duplicate S1081 while retaining ISO canonical and raw DMY audit copy', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const matches = result.filings.filter((f) => f.id === 'S1081');

    expect(matches).toHaveLength(1);
    expect(matches[0].filed.raw).toBe('2019-10-29');
    expect(matches[0].filed.iso).toBe('2019-10-29');
    expect(matches[0].hasCollapsedDuplicates).toBe(true);
    expect(matches[0].duplicateAudit).toHaveLength(1);
    expect(matches[0].duplicateAudit[0].raw.filed).toBe('29/10/2019');
    expect(matches[0].duplicateAudit[0].normalizedDate.iso).toBe('2019-10-29');
    expect(matches[0].duplicateAudit[0].normalizedDate.isFormatInconsistent).toBe(true);
  });

  it('resolves revised FY 2021-22 filing S1171 over S1166 without deleting S1166', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const s1166 = result.filings.find((f) => f.id === 'S1166') as ProcessedAccountsFiling;
    const s1171 = result.filings.find((f) => f.id === 'S1171') as ProcessedAccountsFiling;
    const fy2122 = result.financialYears.find((r) => r.financialYear === '2021-22')!;

    expect(s1166).toBeDefined();
    expect(s1166.isActive).toBe(false);
    expect(s1166.revision?.status).toBe('superseded');
    expect(s1166.revision?.supersededById).toBe('S1171');

    expect(s1171.isActive).toBe(true);
    expect(s1171.revision?.status).toBe('revised');
    expect(s1171.revision?.supersedesId).toBe('S1166');
    expect(s1171.revision?.deltaRevenueInr).toBe(1_000_000);
    expect(s1171.revision?.deltaProfitInr).toBe(-170_000);
    expect(s1171.revision?.daysAfterOriginal).toBe(49);

    expect(fy2122.accountsFilingId).toBe('S1171');
    expect(fy2122.supersededAccountsFilingIds).toEqual(['S1166']);
    expect(fy2122.revenueInr).toBe(41_290_000);
    expect(fy2122.profitInr).toBe(2_980_000);
    expect(fy2122.isRevised).toBe(true);
  });

  it('inserts explicit missing FY 2020-21 placeholder with null metrics and no interpolation', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const fy2021 = result.financialYears.find((r) => r.financialYear === '2020-21')!;
    const fy2122 = result.financialYears.find((r) => r.financialYear === '2021-22')!;

    expect(fy2021.isMissingAccounts).toBe(true);
    expect(fy2021.revenueInr).toBeNull();
    expect(fy2021.profitInr).toBeNull();
    expect(fy2021.netMarginPct).toBeNull();
    expect(fy2021.yoyRevenuePct).toBeNull();
    expect(fy2021.yoyBasis).toBe('missing_year');
    expect(fy2021.eventFilingIds).toEqual(['S1130', 'S1131']);

    // FY 2021-22 must NOT calculate a fake 1-year YoY against FY 2019-20.
    expect(fy2122.yoyBasis).toBe('prior_year_missing');
    expect(fy2122.yoyRevenuePct).toBeNull();
  });

  it('preserves literal S1239 lakhs values without silently converting to crores', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const fy2324 = result.financialYears.find((r) => r.financialYear === '2023-24')!;

    expect(fy2324.accountsFilingId).toBe('S1239');
    expect(fy2324.rawUnit).toBe('lakhs');
    expect(fy2324.revenueInr).toBe(891_000);
    expect(fy2324.profitInr).toBe(77_000);
    expect(fy2324.hasSuspectedUnitAnomaly).toBe(true);
    expect(fy2324.hypotheticalCroresScenario?.revenueInr).toBe(89_100_000);
    expect(fy2324.hypotheticalCroresScenario?.profitInr).toBe(7_700_000);
    expect(fy2324.hypotheticalCroresScenario?.confirmation).toBe('suspected');
  });

  it('sorts filings strictly chronologically and tracks loan conflicts without negative tenure', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const ids = result.filings.map((f) => f.id);

    expect(ids.indexOf('S1190')).toBeLessThan(ids.indexOf('S1102'));
    expect(ids.indexOf('S1130')).toBeLessThan(ids.indexOf('S1129'));
    expect(ids.indexOf('S1131')).toBeLessThan(ids.indexOf('S1129'));

    expect(result.loans).toHaveLength(1);
    expect(result.loans[0].hasChronologyConflict).toBe(true);
    expect(result.loans[0].conflictDaysBeforeRegistration).toBe(204);
    expect(result.loans[0].durationDays).toBeNull();
  });

  it('tracks director tenure and share allotment math accurately', () => {
    const result = processFilingsDataset(loadSourceDataset());
    const meera = result.directors.find((d) => d.name === 'Meera Joshi')!;
    const arvind = result.directors.find((d) => d.name === 'Arvind Rao')!;
    const farah = result.directors.find((d) => d.name === 'Farah Khan')!;

    expect(meera.status).toBe('active_per_filings');
    expect(meera.startIso).toBe('2016-07-11');
    expect(arvind.status).toBe('exited');
    expect(arvind.endIso).toBe('2020-12-02');
    expect(farah.status).toBe('active_per_filings');
    expect(farah.startIso).toBe('2020-12-02');

    expect(result.shareAllotments).toHaveLength(1);
    expect(result.shareAllotments[0].impliedPricePerShareInr).toBe(300);
  });

  it('rejects malformed datasets in runtime schema validation', () => {
    expect(() => validateRawDataset(null)).toThrow(/JSON object/);
    expect(() => validateRawDataset({ company: '', filings: [] })).toThrow(/company/);
    expect(() =>
      validateRawDataset({
        company: 'Test Co',
        filings: [{ id: 'X1', form: 'Unknown form', filed: '2020-01-01', financial_year: null }],
      })
    ).toThrow(/not a supported filing type/);
    expect(() =>
      validateRawDataset({
        company: 'Test Co',
        filings: [
          {
            id: 'X2',
            form: 'Accounts',
            filed: '2020-01-01',
            financial_year: '2019-20',
            unit: 'billions',
            revenue: 10,
            profit: 1,
          },
        ],
      })
    ).toThrow(/unit/);
  });
});
