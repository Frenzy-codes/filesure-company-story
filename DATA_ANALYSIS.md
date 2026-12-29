# Data Analysis — `public/data/filings.json`

> **Dataset disclaimer (from source JSON line 2):** `"This company and every figure are made up."`
> **Company:** Tarangini Packaging Private Limited
> **Source file:** [`public/data/filings.json`](./public/data/filings.json) (167 lines, 3,164 bytes)
> **Scope:** Read-only forensic audit of every record. No raw records have been modified or deleted, no missing values have been fabricated, and suspected anomalies are explicitly separated from confirmed facts.

---

## Executive Summary

| Metric | Value | Notes |
| --- | --- | --- |
| Total raw records in `filings[]` | **19** | Array indices `0`–`18` |
| Unique filing `id` values | **18** | `S1081` appears twice (indices `6` and `7`) |
| Distinct `form` types | **8** | Across financial, compliance, capital, debt, and governance events |
| Reported `Accounts` financial years | **8** | `2016-17` through `2024-25`, **excluding `2020-21`** |
| Active (non-duplicate, non-superseded) filings | **17** | Excludes duplicate `S1081` copy and superseded `S1166` from headline KPIs while preserving both in audit history |
| Elapsed FYs without `Accounts` | **1** | **FY `2020-21`** |
| Elapsed FYs without `Annual return` | **6** | `2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25` |
| Date range (normalized `filed` dates) | `2016-07-11` to `2025-10-30` | ~9.3 years of filing history |
| Monetary units used in `Accounts` | **3** | `rupees`, `lakhs`, `crores` (event forms use `*_inr`) |
| **Critical** findings | **2** | `S1239` suspected unit anomaly; `S1190`/`S1102` loan chronology conflict |
| **High** findings | **4** | Duplicate `S1081`; mixed units; revision `S1171`/`S1166`; missing FY `2020-21` accounts |
| **Medium** findings | **4** | Date format mismatch; missing annual returns; `S1130`/`S1131` ordering; unusual financial swings |
| **Low / Informational** findings | **5** | `null` FY on events; synthetic note; partial capital/shareholder context; director continuity; `filed` vs `financial_year` axis |

### Issue Register & Severity Matrix

| Issue ID | Category | Filing IDs (Evidence) | Severity | Confirmation Status | Recommended Handling |
| --- | --- | --- | --- | --- | --- |
| `DQ-01` | Suspected unit mislabeling (`lakhs` vs probable `crores`) | `S1239` (context: `S1204`, `S1266`) | **Critical** | **Suspected anomaly (unconfirmed)** | Display literal normalized value (₹8.91 L / ₹0.77 L) with prominent warning badge; **never** silently multiply by 100. Optionally provide an explicit, user-toggled *hypothetical scenario* overlay showing `crores` reading (₹891.00 L / ₹77.00 L) clearly labeled as illustrative. |
| `DQ-02` | Loan chronology conflict (repaid before registered) | `S1190` (`2019-06-30`), `S1102` (`2020-01-20`) | **Critical** | **Confirmed conflict** (root cause unknown) | Preserve both records and original dates verbatim. Flag both in timeline & debt summary as a chronological conflict (repayment recorded 204 days before registration). Do **not** assume `2019` is a typo for `2023`. |
| `DQ-03` | Exact semantic duplicate filing with differing date format | `S1081` (lines 56–64 & 65–73) | **High** | **Confirmed duplicate** | Deduplicate in canonical view after date normalization (retain 1 active `S1081`, ISO `2019-10-29`). Retain raw duplicate record in audit/data-quality metadata and never use raw `filing.id` alone as a React key without deduplication. |
| `DQ-04` | Mixed monetary units & schema split | All `Accounts` vs `S1001`, `S1077`, `S1102`, `S1190` | **High** | **Confirmed schema inconsistency** | Normalize all monetary values to exact integer **INR** internally at ingestion. Convert consistently to the user's selected display unit (`INR`, `Lakhs`, or `Crores`) with Indian number formatting (`en-IN`). Preserve raw value + raw unit for audit tooltips. |
| `DQ-05` | Revised financial statement superseding original | `S1166` (original), `S1171` (revised) | **High** | **Confirmed revision** | Use `S1171` as the canonical FY `2021-22` figure in charts and KPIs. Mark `S1166` as `status: "superseded"` (do not delete) and show a revision diff (+₹10.00 L revenue / +2.48%; -₹1.70 L profit / -5.40%) in the timeline/drawer. |
| `DQ-06` | Missing `Accounts` filing | Gap between `S1129` (`2019-20`) and `S1166` (`2021-22`) | **High** | **Confirmed gap** | Explicitly include **FY `2020-21`** as a missing slot on charts (`null` values — no interpolation, no zero bar). Render a dashed connector or broken line with a clear `"No Accounts filing found"` tooltip and marker. |
| `DQ-07` | Non-ISO date format (`DD/MM/YYYY`) | First `S1081` (`"29/10/2019"`, line 59) | **Medium** | **Confirmed format issue** | Implement a strict parser supporting `^\d{4}-\d{2}-\d{2}$` and `^\d{2}/\d{2}/\d{4}$` (explicitly `DD/MM/YYYY`, never `MM/DD/YYYY` fallback). Store `filedRaw` alongside normalized ISO `filedDate`. |
| `DQ-08` | Missing `Annual return` filings | Present only: `S1015`, `S1043`, `S1205` | **Medium** | **Confirmed coverage gap** | Only plot/report shareholder counts for the 3 years with filings (`2`, `2`, `5`). Flag missing returns for the other 6 elapsed FYs and note that the exact year of the `2 -> 5` shareholder jump cannot be determined from this dataset. |
| `DQ-09` | Non-chronological filing ID / array order | `S1130`, `S1131` (`2020-12-02`) vs `S1129` (`2021-01-12`); also `S1190` | **Medium** | **Confirmed ordering difference** | Always sort timelines by parsed ISO `filedDate` (with secondary sort by `id` for same-day ties like `S1130`/`S1131`), never by raw array index or filing ID order. |
| `DQ-10` | Unusual financial swings & delayed filing | `S1014`->`S1042`, `S1129`, `S1239`->`S1266` | **Medium** | **Observed anomalies / context** | Annotate factual patterns (partial first year `2016-17`, FY `2019-20` loss & delayed `2021-01-12` filing, `2023-24` drop if unadjusted). Do **not** fabricate external or operational causes (e.g., do not state FY `2019-20` loss was caused by COVID-19). |
| `DQ-11` | `financial_year: null` on event filings | `S1001`, `S1077`, `S1102`, `S1130`, `S1131`, `S1190` | **Low** | **Expected structural behavior** | Keep `financial_year: null` faithfully. Optionally derive `eventFinancialYear` using Indian Apr–Mar rules (labeled as *derived from filing date*). |
| `DQ-12` | Synthetic data disclaimer | Top-level `note` (line 2) | **Low** | **Confirmed metadata** | Render a clear, unobtrusive notice in the dashboard footer / header info badge stating figures are fictional sample data. |
| `DQ-13` | Incomplete equity issuance & capital details | `S1001`, `S1077`, `S1205` | **Low** | **Limited source scope** | Report observed values only: ₹1.00 L initial capital (`S1001`) + ₹45.00 L raised for 15,000 shares (`S1077`, mathematically ₹300/share implied). Do not label ₹300 as face value vs premium, and do not sum ₹46.00 L as confirmed paid-up capital. |
| `DQ-14` | Director tenure inference limits | `S1001`, `S1130`, `S1131` | **Low** | **Limited source scope** | Show Meera Joshi (appointed `2016-07-11`, no exit filed), Arvind Rao (`2016-07-11` to `2020-12-02`), Farah Khan (appointed `2020-12-02`, no exit filed). Note "active based on filings" rather than asserting current legal status. |
| `DQ-15` | `filed` date vs `financial_year` lag | All `Accounts` and `Annual return` records | **Low** | **Normal reporting behavior** | Plot financial charts strictly by `financial_year` (Apr–Mar). Plot event timelines strictly by normalized `filed` date. Clearly distinguish the two axes. |

---

## 1. Filing Types & Structures

### Top-Level JSON Schema

```json
{
  "note": "string",       // "This company and every figure are made up."
  "company": "string",    // "Tarangini Packaging Private Limited"
  "filings": "Filing[]"   // 19 objects (18 unique ids)
}
```

### Common Fields Across All 19 Records

| Field | Type | Nullability / Behavior | Notes |
| --- | --- | --- | --- |
| `id` | `string` | Always present | **Not unique** in raw data (`S1081` duplicated). Prefix is always `S` followed by 4 digits (`S1001`–`S1266`). |
| `form` | `string` | Always present | Enum of 8 distinct strings (below). |
| `filed` | `string` | Always present | 18 rows use `YYYY-MM-DD`; 1 row (`S1081`, line 59) uses `DD/MM/YYYY`. |
| `financial_year` | `string \| null` | `null` on all 6 event filings | Populated as `"YYYY-YY"` only on `Accounts` and `Annual return`. |

### All 8 Filing Types

| Form Type | Raw Count | Unique IDs | Filing IDs | Specific Fields | Data Types & Units |
| --- | ---: | ---: | --- | --- | --- |
| `Incorporation` | 1 | 1 | `S1001` | `directors`, `capital_inr` | `string[]`, `number` (raw INR) |
| `Accounts` | 10 | 9 | `S1014`, `S1042`, `S1081` (×2), `S1129`, `S1166`, `S1171`, `S1204`, `S1239`, `S1266` | `unit`, `revenue`, `profit`, optional `note` | `"rupees" \| "lakhs" \| "crores"`, `number`, `number`, `string?` (`"Revised"` on `S1171` only) |
| `Annual return` | 3 | 3 | `S1015`, `S1043`, `S1205` | `shareholders` | `number` (integer count) |
| `Share allotment` | 1 | 1 | `S1077` | `shares`, `raised_inr` | `number`, `number` (raw INR) |
| `Loan registered` | 1 | 1 | `S1102` | `lender`, `amount_inr` | `string`, `number` (raw INR) |
| `Loan repaid` | 1 | 1 | `S1190` | `lender`, `amount_inr` | `string`, `number` (raw INR) |
| `Director left` | 1 | 1 | `S1130` | `name` | `string` |
| `Director joined` | 1 | 1 | `S1131` | `name` | `string` |
| **Total** | **19** | **18** | — | — | — |

**Schema observations:**
- No official MCA form codes (e.g., AOC-4, MGT-7, PAS-3, CHG-1, CHG-4, DIR-12) appear in the JSON; only human-readable labels are present.
- Monetary fields follow **two different conventions**: event filings use explicit `*_inr` keys already denominated in rupees (`capital_inr`, `raised_inr`, `amount_inr`), whereas `Accounts` uses generic keys (`revenue`, `profit`) qualified by a separate `unit` string.
- `Accounts` has an optional `note` field present **only** on `S1171` (`"Revised"`). All other 18 filings omit `note`.

---

## 2. Financial Years & Revenue / Profit Figures

Indian financial years run **1 April to 31 March** (e.g., `2016-17` = 1 Apr 2016 – 31 Mar 2017).

### Complete `Accounts` Ledger (Raw + Normalized)

| Raw Idx | Line | ID | FY | Filed Date (Normalized) | Raw Unit | Raw Revenue | Raw Profit | Revenue (INR) | Profit (INR) | Revenue (Lakhs) | Profit (Lakhs) | Revenue (Crores) | Profit (Crores) | Net Margin | Status |
| ---: | ---: | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 17 | `S1014` | `2016-17` | `2017-10-28` | `rupees` | `1840000` | `-310000` | ₹18,40,000 | -₹3,10,000 | 18.40 | -3.10 | 0.1840 | -0.0310 | **-16.85%** | Active *(partial yr)* |
| 3 | 33 | `S1042` | `2017-18` | `2018-10-30` | `lakhs` | `96.4` | `4.1` | ₹96,40,000 | ₹4,10,000 | 96.40 | 4.10 | 0.9640 | 0.0410 | **4.25%** | Active |
| 6 | 57 | `S1081` | `2018-19` | `2019-10-29` *(raw: `29/10/2019`)* | `lakhs` | `214.7` | `18.2` | ₹2,14,70,000 | ₹18,20,000 | 214.70 | 18.20 | 2.1470 | 0.1820 | **8.48%** | Duplicate copy |
| 7 | 66 | `S1081` | `2018-19` | `2019-10-29` | `lakhs` | `214.7` | `18.2` | ₹2,14,70,000 | ₹18,20,000 | 214.70 | 18.20 | 2.1470 | 0.1820 | **8.48%** | Active (canonical) |
| 9 | 83 | `S1129` | `2019-20` | `2021-01-12` | `lakhs` | `198.3` | `-22.6` | ₹1,98,30,000 | -₹22,60,000 | 198.30 | -22.60 | 1.9830 | -0.2260 | **-11.40%** | Active *(late filing)* |
| — | — | *(none)* | **`2020-21`** | — | — | — | — | — | — | — | — | — | — | — | **Missing** |
| 12 | 106 | `S1166` | `2021-22` | `2022-10-27` | `lakhs` | `402.9` | `31.5` | ₹4,02,90,000 | ₹31,50,000 | 402.90 | 31.50 | 4.0290 | 0.3150 | **7.82%** | **Superseded** by `S1171` |
| 13 | 115 | `S1171` | `2021-22` | `2022-12-15` | `lakhs` | `412.9` | `29.8` | ₹4,12,90,000 | ₹29,80,000 | 412.90 | 29.80 | 4.1290 | 0.2980 | **7.22%** | Active (`"Revised"`) |
| 15 | 133 | `S1204` | `2022-23` | `2023-10-29` | `crores` | `6.38` | `0.54` | ₹6,38,00,000 | ₹54,00,000 | 638.00 | 54.00 | 6.3800 | 0.5400 | **8.46%** | Active |
| 17 | 149 | `S1239` | `2023-24` | `2024-10-30` | `lakhs` | `8.91` | `0.77` | ₹8,91,000 | ₹77,000 | 8.91 | 0.77 | 0.0891 | 0.0077 | **8.64%** | **Active (Flagged: suspected unit anomaly)** |
| 18 | 158 | `S1266` | `2024-25` | `2025-10-30` | `lakhs` | `1124.6` | `102.3` | ₹11,24,60,000 | ₹1,02,30,000 | 1,124.60 | 102.30 | 11.2460 | 1.0230 | **9.10%** | Active |

### Long-Horizon Benchmarks (using confirmed endpoints only)

- **FY `2016-17` → FY `2024-25` (8-yr span, partial start year):** Revenue grew from ₹18.40 L to ₹1,124.60 L (**61.1×**); Profit moved from -₹3.10 L to +₹102.30 L.
- **FY `2017-18` → FY `2024-25` (7-yr span, first full year):** Revenue grew from ₹96.40 L to ₹1,124.60 L (**11.7×**, CAGR **42.0%**).
- **FY `2022-23` → FY `2024-25` (2-yr span bypassing flagged `S1239`):** Revenue grew from ₹638.00 L to ₹1,124.60 L (**+76.3%**, CAGR **32.8%**).
- **FY `2019-20` → FY `2021-22` (2-yr span across missing `2020-21`):** Revenue grew from ₹198.30 L to ₹412.90 L (**+108.2%**, CAGR **44.3%**).

---

## 3. Financial Unit Inconsistencies

### A. Legitimate Multi-Unit Reporting Across Years
Across the 10 `Accounts` records, three different units appear:
- `rupees` (`× 1`): **1** record — `S1014` (`2016-17`)
- `lakhs` (`× 100,000`): **8** records (7 unique IDs) — `S1042`, `S1081` (×2), `S1129`, `S1166`, `S1171`, `S1239`, `S1266`
- `crores` (`× 10,000,000`): **1** record — `S1204` (`2022-23`)

Meanwhile, event filings never use `unit` and instead express raw rupees directly via `capital_inr` (`S1001`: ₹1,00,000), `raised_inr` (`S1077`: ₹45,00,000), and `amount_inr` (`S1102`, `S1190`: ₹1,20,00,000).

**Impact if unhandled:** Plotting raw `revenue` values makes FY `2016-17` (`1,840,000`) dwarf every other year by ~1,600×, and makes FY `2022-23` (`6.38`) collapse below FY `2017-18` (`96.4`).

### B. Suspected Unit Mislabeling — `S1239` (FY `2023-24`) — **CRITICAL (Unconfirmed)**

| Evidence | As-Reported (`unit: "lakhs"`) | Hypothetical If `crores` *(Not Confirmed)* | Neighboring Years for Context |
| --- | ---: | ---: | --- |
| Revenue | **₹8.91 L** (₹8,91,000) | ₹891.00 L (₹8.91 Cr) | `2022-23`: ₹638.00 L · `2024-25`: ₹1,124.60 L |
| Profit | **₹0.77 L** (₹77,000) | ₹77.00 L (₹0.77 Cr) | `2022-23`: ₹54.00 L · `2024-25`: ₹102.30 L |
| YoY Revenue vs `2022-23` | **-98.6%** | +39.7% | — |
| YoY Revenue to `2024-25` | **+12,521.8%** | +26.2% | — |
| Net Profit Margin | **8.64%** | 8.64% | `2022-23`: **8.46%** · `2024-25`: **9.10%** |

**Why it is flagged as a *suspected* unit anomaly (and NOT silently corrected):**
1. The preceding filing (`S1204`, FY `2022-23`) was the **first** filing in `crores`. `S1239` (`2023-24`) lists `"lakhs"` again while its numeric magnitudes (`8.91` and `0.77`) are exactly **100×** smaller than the surrounding growth curve (`638.00 L` → `1,124.60 L`).
2. Despite the apparent 98.6% crash, the net margin (**8.64%**) sits cleanly between FY `2022-23` (**8.46%**) and FY `2024-25` (**9.10%**), consistent with a pure scale/unit shift rather than an operational collapse (though a severe real contraction with constant margins cannot be ruled out without the source PDF/filing).
3. **Strict policy:** Never auto-correct `S1239` to `crores` in the primary data model. Keep raw and normalized INR values faithful to `"lakhs"`, flag prominently with an anomaly banner/tooltip, and optionally offer an explicit user-activated comparison mode labeled *"What if `S1239` were reported in crores? (Hypothetical — unconfirmed)"*.

---

## 4. Duplicate Filings

### Exact Semantic Duplicate — `S1081` (FY `2018-19` Accounts) — **HIGH**

| Attribute | Copy A (Index `6`, Lines 56–64) | Copy B (Index `7`, Lines 65–73) | Match? |
| --- | --- | --- | --- |
| `id` | `"S1081"` | `"S1081"` | Identical |
| `form` | `"Accounts"` | `"Accounts"` | Identical |
| `filed` (raw) | **`"29/10/2019"`** (`DD/MM/YYYY`) | **`"2019-10-29"`** (`YYYY-MM-DD`) | **Differs in format only** |
| `filed` (normalized ISO) | `2019-10-29` | `2019-10-29` | Identical |
| `financial_year` | `"2018-19"` | `"2018-19"` | Identical |
| `unit` | `"lakhs"` | `"lakhs"` | Identical |
| `revenue` | `214.7` | `214.7` | Identical |
| `profit` | `18.2` | `18.2` | Identical |

**Why this matters:**
- Naive string/object equality deduplication fails because `"29/10/2019" !== "2019-10-29"`.
- Summing without deduplication double-counts FY `2018-19` (+₹214.70 L revenue, +₹18.20 L profit).
- Using `filing.id` as a React `key` causes duplicate key collisions.

**Recommended handling:**
- Parse dates *before* computing the deduplication signature: `(id, form, normalizedFiledDate, financial_year, unit, revenue, profit)`.
- Retain **Copy B** (`2019-10-29`, already ISO) as the canonical display record; preserve Copy A in `mergedDuplicates[]` metadata on the canonical record and report `"1 duplicate row collapsed"` in the Data Quality panel. Never delete it silently.

---

## 5. Revised Filings & Correct Treatment

### FY `2021-22` Accounts — `S1166` (Original) vs `S1171` (Revised) — **HIGH**

| Attribute | Original (`S1166`, Lines 105–113) | Revised (`S1171`, Lines 114–123) | Delta (Revised − Original) | % Change |
| --- | --- | --- | ---: | ---: |
| `filed` | `2022-10-27` | `2022-12-15` (+49 days) | +49 days | — |
| `financial_year` | `2021-22` | `2021-22` | — | — |
| `unit` | `lakhs` | `lakhs` | — | — |
| `revenue` | ₹402.90 L (₹4,02,90,000) | **₹412.90 L** (₹4,12,90,000) | **+₹10.00 L** | **+2.48%** |
| `profit` | ₹31.50 L (₹31,50,000) | **₹29.80 L** (₹29,80,000) | **-₹1.70 L** | **-5.40%** |
| Net Margin | 7.82% | **7.22%** | -0.60 pp | — |
| `note` | *(absent)* | **`"Revised"`** | — | — |

**Correct treatment:**
1. **Different from duplicate `S1081`:** `S1166` and `S1171` are two distinct legal filings with different IDs, dates, and financial figures.
2. **Active KPIs & Charts:** Use **`S1171`** exclusively for FY `2021-22`.
3. **History & Lineage:** Keep **`S1166`** visible in the filing ledger and timeline with a `"Superseded by S1171"` badge and muted styling. Link `S1171.supersedes = "S1166"` and expose a clear side-by-side revision diff (revenue +₹10.00 L, profit -₹1.70 L).
4. **Never sum** `S1166` + `S1171` (which would erroneously show ₹815.80 L revenue for FY `2021-22`).
5. **No invented reason:** The dataset only states `"Revised"`; do not speculate why revenue rose while profit fell.

---

## 6. Missing Financial Years

### Complete Fiscal Year Matrix (`2016-17` to `2024-25`)

| Financial Year | `Accounts` Filing | `Annual return` Filing | Event Filings (by Filing Date) | Notes |
| --- | --- | --- | --- | --- |
| `2016-17` | `S1014` | `S1015` (2 shareholders) | `S1001` (Incorporation, `2016-07-11`) | Partial year (~264/365 days) |
| `2017-18` | `S1042` | `S1043` (2 shareholders) | — | First full operating year |
| `2018-19` | `S1081` *(×2 raw)* | **Missing** | `S1077` (Share allotment, `2019-02-15`) | Duplicate `Accounts` row |
| `2019-20` | `S1129` *(late: `2021-01-12`)* | **Missing** | `S1102` (`2020-01-20`), `S1190`* (`2019-06-30`) | `S1190` date conflicts with `S1102` |
| **`2020-21`** | **Missing** | **Missing** | `S1130` & `S1131` (Directors, `2020-12-02`) | **Complete financial gap** |
| `2021-22` | `S1166` → `S1171` *(Revised)* | **Missing** | — | Superseded + revised pair |
| `2022-23` | `S1204` *(in crores)* | `S1205` (5 shareholders) | — | Shareholder jump since `2017-18` |
| `2023-24` | `S1239` *(flagged `lakhs`)* | **Missing** | — | Suspected unit mislabeling |
| `2024-25` | `S1266` | **Missing** | — | Latest filing in dataset |

*\*`S1190` is placed in `2019-20` strictly by its literal `filed` date (`2019-06-30`), which is flagged under Chronological Conflicts.*

**Key missing-year insights:**
- **Missing FY `2020-21` `Accounts` (High):** The company clearly remained active during FY `2020-21` because two director filings (`S1130`, `S1131`) occurred on `2020-12-02` and FY `2019-20` accounts (`S1129`) were filed on `2021-01-12`. Do **not** assume non-filing means dormancy or business closure — it is simply absent from the dataset.
- **Missing `Annual return` filings (Medium):** Present for only **3 of 9** elapsed FYs (`2016-17`, `2017-18`, `2022-23`). Because `2018-19` through `2021-22` are absent, we cannot confirm whether shareholders rose from `2` to `5` directly via `S1077` (`2019-02-15`) or through later share transfers.
- **Chart treatment:** Include FY `2020-21` explicitly on the X-axis with `revenue: null`, `profit: null`, `connectNulls={false}` (or a distinct dashed gap segment), never imputing averages or drawing zeros.

---

## 7. Inconsistent Date Formats

| Pattern | Regex | Count | Filings | JS `new Date()` Risk |
| --- | --- | ---: | --- | --- |
| ISO 8601 (`YYYY-MM-DD`) | `^\d{4}-\d{2}-\d{2}$` | 18 | All filings except Copy A of `S1081` | Safe (parse as local date components to avoid UTC shift) |
| Slash DMY (`DD/MM/YYYY`) | `^\d{2}/\d{2}/\d{4}$` | 1 | `S1081` Copy A (`"29/10/2019"`, line 59) | **Fails:** `new Date("29/10/2019")` returns `Invalid Date` in V8/Chrome |

**Recommended handling:**
- Write a deterministic `parseFilingDate(raw: string)` utility supporting `YYYY-MM-DD` and `DD/MM/YYYY` only, rejecting invalid calendar dates (e.g., month > 12 or Feb 30).
- Store `filedRaw` (original string), `filedDate` (normalized ISO `"YYYY-MM-DD"`), and `dateFormatAnomaly: boolean`.
- Display dates uniformly in Indian-friendly format (e.g., `29 Oct 2019`) with the raw string available on inspection.

---

## 8. Chronological Conflicts

### A. Loan Repaid Before Registered — `S1190` vs `S1102` — **CRITICAL**

| Filing ID | Array Idx | Form | Literal `filed` Date | Lender | Amount (INR) |
| --- | ---: | --- | --- | --- | ---: |
| `S1102` | `8` | `Loan registered` | **`2020-01-20`** | Sample Bank | ₹1,20,00,000 (₹1.20 Cr) |
| `S1190` | `14` | `Loan repaid` | **`2019-06-30`** | Sample Bank | ₹1,20,00,000 (₹1.20 Cr) |

**Observed conflicts (two independent signals):**
1. **Logical impossibility:** Both filings match the exact same lender (`"Sample Bank"`) and exact same amount (`12,000,000` INR), yet the repayment (`2019-06-30`) precedes the loan registration (`2020-01-20`) by **204 days**.
2. **ID & array sequence anomaly:** `S1190` has filing ID `1190` and sits in the raw JSON between `S1171` (`2022-12-15`) and `S1204` (`2023-10-29`) — **~3.5 years** later than its `2019-06-30` date string.

**Important discipline:**
- A year typo (e.g., `2019` instead of `2023`) is only a **hypothesis**, because the file contains no external verification or loan account number. Another possibility is a separate unrecorded loan, a backdated/late satisfaction filing, or a synthetic error injected into the dataset.
- **Recommended handling:** Keep the original dates unchanged. Flag both `S1102` and `S1190` visually in the timeline and in a dedicated Loan/Debt card stating: *"Conflict: repayment dated 204 days before registration (matching lender and ₹1.20 Cr amount)."* Do not compute a negative loan tenure (e.g., `-204 days`) as a real duration.

### B. Filing ID / Array Order vs Actual Filing Date — `S1130`, `S1131` vs `S1129` — **MEDIUM**

| Array Idx | ID | Form | `filed` Date | Delta vs Previous Row |
| ---: | --- | --- | --- | --- |
| `9` | `S1129` | `Accounts` (`2019-20`) | `2021-01-12` | — |
| `10` | `S1130` | `Director left` (Arvind Rao) | **`2020-12-02`** | **-41 days** |
| `11` | `S1131` | `Director joined` (Farah Khan) | **`2020-12-02`** | 0 days vs `S1130`, **-41 days** vs `S1129` |

**Interpretation:** Unlike `S1190`, `S1130`/`S1131` are **not** logically impossible — director changes on `2020-12-02` simply preceded the delayed FY `2019-20` accounts filing (`2021-01-12`). However, sorting by array order or filing ID would misplace them chronologically. Always sort timelines by normalized `filedDate` ascending (breaking same-day ties cleanly).

### C. `Accounts` Filing Date Pattern (Normal Timing vs Delayed FY `2019-20`)

Every reported `Accounts` filing occurs between **Oct 27 and Oct 30** of the following calendar year, **except**:
- **`S1129` (FY `2019-20`)**: filed `2021-01-12` — **74 days later** than Oct 30 (worth noting neutrally as a delayed filing without assuming a company-specific reason).
- **`S1171` (FY `2021-22`, Revised)**: filed `2022-12-15` — **49 days after** original `S1166` (`2022-10-27`).

Where `Annual return` filings exist, each follows `Accounts` by **29–30 days**:
- `2016-17`: `S1014` (`2017-10-28`) → `S1015` (`2017-11-26`, +29 days)
- `2017-18`: `S1042` (`2018-10-30`) → `S1043` (`2018-11-29`, +30 days)
- `2022-23`: `S1204` (`2023-10-29`) → `S1205` (`2023-11-28`, +30 days)

---

## 9. Unusual Financial Changes

### Year-over-Year Changes (Canonical Series, As-Reported)

| Transition | Revenue Change (Lakhs) | Revenue YoY % | Profit Change (Lakhs) | Margin Shift | Assessment |
| --- | ---: | ---: | ---: | ---: | --- |
| `2016-17` → `2017-18` | 18.40 → 96.40 (+78.00) | **+423.9%** | -3.10 → +4.10 (+7.20) | -16.85% → +4.25% | **Explainable / partial-year effect:** `S1001` incorporated `2016-07-11` (~264/365 days ≈ 72% of year). Rough annualized run-rate (~₹25.44 L) still implies rapid ~3.8× ramp-up from a small base. |
| `2017-18` → `2018-19` | 96.40 → 214.70 (+118.30) | **+122.7%** | +4.10 → +18.20 (+14.10) | +4.25% → +8.48% | Strong expansion; doubling revenue and nearly doubling net margin. |
| `2018-19` → `2019-20` | 214.70 → 198.30 (-16.40) | **-7.6%** | **+18.20 → -22.60 (-40.80)** | **+8.48% → -11.40%** | **Notable profitability reversal:** Revenue dipped modestly (-7.6%), yet profit plunged ₹40.80 L into the company's **only loss since its founding year**. Cause is **not stated** in the dataset (note: ₹1.20 Cr loan `S1102` was also filed on `2020-01-20` and `S1129` was filed late on `2021-01-12`). |
| `2019-20` → `2021-22` *(2-yr gap)* | 198.30 → 412.90 (+214.60) | +108.2% *(44.3% CAGR)* | -22.60 → +29.80 (+52.40) | -11.40% → +7.22% | Return to profitability across the **missing `2020-21` gap** (using revised `S1171`). Do not treat as a 1-year YoY jump. |
| `2021-22` → `2022-23` | 412.90 → 638.00 (+225.10) | **+54.5%** | +29.80 → +54.00 (+24.20) | +7.22% → +8.46% | Consistent scaling and margin expansion (`S1204` switches unit to `crores`). |
| `2022-23` → `2023-24` | 638.00 → **8.91** (-629.09) | **-98.6%** | +54.00 → **+0.77** (-53.23) | +8.46% → +8.64% | **Extreme outlier — suspected unit error (`DQ-01`).** If hypothetically `crores` (₹891.00 L), YoY would be **+39.7%**. |
| `2023-24` → `2024-25` | **8.91** → 1,124.60 (+1,115.69) | **+12,521.8%** | **+0.77** → +102.30 (+101.53) | +8.64% → +9.10% | **Artifact of `S1239`.** Over the clean 2-year window (`2022-23` → `2024-25`), revenue grew **+76.3%** (32.8% CAGR). If `S1239` were `crores`, YoY would be **+26.2%**. |

---

## 10. Director & Company-Related Events

### Chronological Event Log (Sorted by Normalized `filedDate`)

| Date (ISO) | ID | Form | Event Summary | Monetary Impact | Flags / Caveats |
| --- | --- | --- | --- | --- | --- |
| `2016-07-11` | `S1001` | `Incorporation` | Incorporated with initial directors **Meera Joshi** and **Arvind Rao** | `capital_inr`: ₹1,00,000 (₹1.00 L) | FY `null` (event FY `2016-17`) |
| `2019-02-15` | `S1077` | `Share allotment` | Issued **15,000 shares** | `raised_inr`: ₹45,00,000 (₹45.00 L) | Implied ₹300/share (`raised_inr / shares`). Face value, premium, and allottee count/names **not specified**. |
| `2019-06-30` | `S1190` | `Loan repaid` | Loan repaid to **Sample Bank** | `amount_inr`: ₹1,20,00,000 (₹1.20 Cr) | **CRITICAL conflict (`DQ-02`):** dated 204 days *before* `S1102`. |
| `2020-01-20` | `S1102` | `Loan registered` | Loan registered with **Sample Bank** | `amount_inr`: ₹1,20,00,000 (₹1.20 Cr) | **CRITICAL conflict (`DQ-02`):** dated 204 days *after* `S1190`. |
| `2020-12-02` | `S1130` | `Director left` | **Arvind Rao** stepped down | — | Out of array/ID order vs `S1129` (`2021-01-12`). |
| `2020-12-02` | `S1131` | `Director joined` | **Farah Khan** appointed | — | Same-day board replacement for Arvind Rao; board size stays **2**. |

### Director Tenure Ledger (Derived Strictly from Filings)

| Director | Role Event(s) | Start Date | End Date | Status (Per Filings) | Notes |
| --- | --- | --- | --- | --- | --- |
| **Meera Joshi** | `S1001` | `2016-07-11` | — | Active *(no exit filed)* | Co-founder / original director |
| **Arvind Rao** | `S1001`, `S1130` | `2016-07-11` | `2020-12-02` | Exited | ~4.4 years recorded tenure |
| **Farah Khan** | `S1131` | `2020-12-02` | — | Active *(no exit filed)* | Joined same day Arvind Rao left |

### Shareholder Count Snapshot (from `Annual return`)

| Financial Year | Filing ID | Shareholders | Note |
| --- | --- | ---: | --- |
| `2016-17` | `S1015` | **2** | Matches 2 founding directors (co-ownership not explicitly stated in JSON) |
| `2017-18` | `S1043` | **2** | Unchanged |
| `2018-19` – `2021-22` | *(missing)* | *Unknown* | 4 consecutive missing annual returns |
| `2022-23` | `S1205` | **5** | +3 shareholders since `2017-18`; exact timing/cause unconfirmed |
| `2023-24` – `2024-25` | *(missing)* | *Unknown* | Latest known count remains `5` (as of `2022-23`) |

---

## Financial Normalization Rules (Canonical Spec)

To prevent rounding drift, unit bugs, and accidental mutation of source truth, the ingestion layer should apply these exact deterministic rules:

1. **Preserve Raw Source Fields (Immutability):**
   Every normalized record keeps `raw: RawFiling` verbatim. No raw record is deleted or overwritten.
2. **Canonical Base Unit = Exact Integer INR (Rupees):**
   ```ts
   const UNIT_MULTIPLIER = {
     rupees: 1,
     lakhs: 100_000,
     crores: 10_000_000,
   } as const;
   // Use Math.round(value * UNIT_MULTIPLIER[unit]) to eliminate IEEE-754 float noise
   // e.g. 198.3 * 100_000 => 19830000; 6.38 * 10_000_000 => 63800000
   ```
   - Event fields (`capital_inr`, `raised_inr`, `amount_inr`) already have multiplier `1` (`unit = "rupees"`).
3. **Display Conversion (Pure Presentation Layer):**
   - `INR`: `en-IN` grouping (e.g., `₹11,24,60,000`, via `Intl.NumberFormat('en-IN')`).
   - `Lakhs` (recommended **default**): `inr / 100_000`, 2 decimals (`₹1,124.60 L` or `₹11.25 Cr` when auto-formatting compact callouts).
   - `Crores`: `inr / 10_000_000`, 2–4 decimals depending on magnitude (avoid rounding ₹0.0891 Cr to `₹0.09 Cr` silently without tooltip precision).
4. **Strict Date Normalization:**
   - Accept only `YYYY-MM-DD` and `DD/MM/YYYY`.
   - Store `filedDate` as ISO `"YYYY-MM-DD"` string (safe lexicographical sorting, zero timezone shift bugs) and flag `dateFormatAnomaly = raw.filed !== filedDate`.
5. **Deduplication Before Revision Resolution:**
   - **Step A (Dedup):** Group by `(id, form, filedDate, financial_year, unit, revenue, profit)` (or full normalized payload). Collapse exact duplicates (`S1081`) into one canonical record with `duplicateSources[]` retained.
   - **Step B (Revisions):** Among distinct `Accounts` filings sharing a `financial_year`, sort by `filedDate` ascending and treat `note === "Revised"` (or latest filing date if multiple) as active (`isActive = true`, `supersedes = priorId`). Mark earlier record `status = "superseded"` (`isActive = false`, `supersededBy = latestId`).
   - **Step C (Gap Insertion):** For the financial series spanning `minFY` (`2016-17`) to `maxFY` (`2024-25`), insert an explicit placeholder entry for any missing FY (`2020-21`) with `revenueInr: null, profitInr: null, isMissing: true`.
6. **Non-Destructive Anomaly Tagging:**
   - Run automated, rule-based detectors (never hardcode silent data edits):
     - **Suspected unit anomaly:** YoY revenue drops/spikes by `> 80%` *while* net profit margin stays within `±3 pp` of the prior reported year's margin (catches `S1239` cleanly and generically!).
     - **Chronological conflict:** Matching `(lender, amount_inr)` where `Loan repaid.filedDate < Loan registered.filedDate` (catches `S1190` vs `S1102` generically!).
     - **Out-of-order filing sequence:** `filedDate < previous row's filedDate` in raw order (catches `S1130`, `S1131`, `S1190`).
     - **Format anomaly:** `raw.filed` does not match ISO `YYYY-MM-DD` (catches `S1081` Copy A).
     - **Late filing pattern:** `Accounts` filed after Nov 30 of the following calendar year (catches `S1129` on `2021-01-12` and flags `S1171` revision timing).
7. **Derived Metrics Guardrails:**
   - **Net Margin (%):** `profitInr / revenueInr * 100` (valid even under unit anomaly because units cancel!).
   - **YoY %:** Only compute when **both** consecutive financial years exist, neither is missing (`2020-21`), and denominator `> 0`. Never compute YoY across the `2019-20 → 2021-22` gap as a single year; label it `"2-yr change (CAGR)"`. Flag any YoY involving `S1239` with an anomaly caveat.
   - **Loan Tenure:** Do **not** compute duration when `repaid.filedDate < registered.filedDate`. Display `"Conflict"` instead of `-204 days`.
   - **Hypothetical `S1239` Scenario:** Strictly opt-in toggle in UI, computed dynamically as `rawValue * 10_000_000`, never saved into or confused with canonical source values.
