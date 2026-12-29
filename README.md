# FileSure — Company Story Dashboard

A responsive corporate filing intelligence dashboard that transforms raw Indian company filings into a transparent, auditable company story — without hiding messy real-world data quality issues or inventing missing facts.

> **Live Deployment:** [https://filesure-company-story-lyart.vercel.app](https://filesure-company-story-lyart.vercel.app)  
> **Fictional Dataset Disclaimer:** All company details and financial figures in [`public/data/filings.json`](./public/data/filings.json) are completely fictional (`"This company and every figure are made up."`). This application does **not** independently verify Ministry of Corporate Affairs (MCA) records.

---

## Problem Statement

Raw corporate filings are difficult to read and frequently contain real-world data quality pitfalls: mixed monetary units (`rupees`, `lakhs`, `crores`), inconsistent date formats (`DD/MM/YYYY` vs `YYYY-MM-DD`), duplicate submissions, revised accounts superseding earlier filings, missing financial years, out-of-order sequences, and suspected unit-labeling mistakes.

Most dashboards either silently average/overwrite these quirks or break when encountering them. **FileSure Company Story** takes an audit-first approach: normalize deterministically, preserve every original record verbatim, separate *confirmed* issues from *suspected* anomalies and *informational* context, and present the complete story clearly across desktop and mobile viewports.

---

## Key Features

- **Overview:** Filing-derived company story narrative, core record counts (19 raw → 18 unique → 17 active, 1 superseded, 17 findings), critical review callouts, snapshot cards, and interactive revenue preview chart.
- **Financial Performance (Recharts, ₹ Lakhs):**
  - Revenue trend with explicit `FY 2020–21` missing gap, amber flag on `S1239`, and an **opt-in** hypothetical `crores` overlay (unconfirmed, never replaces literal figures).
  - Profit / Loss trend clearly coloring and labeling negative profits `(Loss)`.
  - Net profit margin (`%`) line chart with `connectNulls={false}` breaking cleanly across `FY 2020–21`.
  - YoY revenue growth (`%`) with visual capping at `±150%` so normal years stay legible while literal values (`-98.6%`, `+12,521.8%`) remain on labels, tooltips, and the table.
  - Revised accounts diff card (`S1166` vs `S1171`) and full financial-year ledger table.
- **Chronological Timeline:** All events sorted strictly by normalized `filed.iso` date (not raw JSON order), filterable by filing category and calendar year, with inline anomaly badges and quick inspection.
- **Data Quality & Anomaly Centre:** Total findings with interactive **Severity** and **Confirmation** filters (`Confirmed: 6`, `Suspected: 1`, `Informational: 10`), expandable evidence tables, and plain-language handling notes.
- **Filing Register & Audit Trail:** Full 19-row searchable/filterable ledger including superseded (`S1166`) and collapsed duplicate (`S1081` raw `29/10/2019`) rows. Expand any row to inspect normalized fields, linked findings, and unmodified raw JSON.
- **Gaps & Governance:** Missing `FY 2020–21` accounts analysis, 9-FY coverage matrix, missing shareholder transition year, unspecified `S1077` face value/premium split, **What Can vs. Cannot Be Concluded** breakdown, director tenure ledger, and `Sample Bank` loan conflict check.
- **Cross-Tab Traceability:** Clicking any filing ID chip (`S1001`, `S1171`, `S1190`, etc.) jumps straight to the Filing Register filtered and expanded on that record.
- **States & Performance:** Dedicated loading, empty-dataset, and HTTP error/retry states; lazy-loaded secondary tabs (`React.lazy` + `Suspense`) and Rolldown vendor chunk splitting (`index.js` entry reduced from **795.87 kB** to **60.25 kB** minified / **17.78 kB** gzip).

---

## Screenshots

### Desktop (`1440 × 900`)

#### Overview
![Desktop Overview](./docs/screenshots/desktop-overview.png)

#### Financials
![Desktop Financials](./docs/screenshots/desktop-financials.png)

#### Financials — Opt-In Hypothetical `S1239` Crores Overlay
![Desktop Financials Hypothetical Overlay](./docs/screenshots/desktop-financials-hypothetical.png)

#### Timeline
![Desktop Timeline](./docs/screenshots/desktop-timeline.png)

#### Data Quality & Anomaly Centre
![Desktop Data Quality Centre](./docs/screenshots/desktop-quality.png)

#### Filing Register & Audit Trail (Duplicate `S1081` Expanded)
![Desktop Filing Register](./docs/screenshots/desktop-register.png)

#### Gaps & Governance
![Desktop Gaps & Governance](./docs/screenshots/desktop-gaps.png)

### Mobile (`390 × 844`)

| Overview | Financials | Filing Register |
| :---: | :---: | :---: |
| ![Mobile Overview](./docs/screenshots/mobile-overview.png) | ![Mobile Financials](./docs/screenshots/mobile-financials.png) | ![Mobile Filing Register](./docs/screenshots/mobile-register.png) |

Additional gallery index: [`docs/qa_screenshots.md`](./docs/qa_screenshots.md).

---

## Technology Stack

- **Frontend:** React 19, TypeScript (strict mode), Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`), Inter typography, tabular numerals
- **Charts & Icons:** Recharts 3, Lucide React
- **Testing:** Vitest 5
- **Data Source:** Runtime client-side fetch of [`public/data/filings.json`](./public/data/filings.json) (no backend)

---

## Architecture

Business logic is strictly isolated from UI components inside `src/lib/` and `src/types/`:

```text
public/data/filings.json         # Unmodified original source dataset (19 raw records)
        │
        ▼
src/lib/dateUtils.ts             # Strict YYYY-MM-DD / DD/MM/YYYY parser + Indian FY (Apr–Mar) helpers
src/lib/financialUtils.ts        # Exact integer INR normalization, en-IN formatting, margin/YoY/CAGR math
        │
        ▼
src/lib/filingProcessor.ts       # Runtime schema validation → clone → semantic dedup → revision resolution
        │                        # → chronological sort → missing-FY placeholders → domain projections
        ▼
src/lib/anomalyDetector.ts       # Rule-based detectors (zero hardcoded filing IDs)
        │                        # Outputs Confirmed / Suspected / Informational findings w/ evidence
        ▼
src/App.tsx + src/components/    # Thin, modular presentation layer with lazy-loaded tabs
```

Full forensic dataset audit: [`DATA_ANALYSIS.md`](./DATA_ANALYSIS.md).

### Project Structure

```text
.
├── ai-chats/                    # Reserved for unedited AI conversation exports
├── docs/
│   ├── qa_screenshots.md        # Screenshot gallery index (relative GitHub links)
│   └── screenshots/             # Desktop & mobile PNG captures
├── public/
│   └── data/
│       └── filings.json         # Original fictional dataset (unmodified)
├── src/
│   ├── components/
│   │   ├── financials/          # Recharts views, custom tooltips, revision diff & FY ledger
│   │   ├── gaps/                # Missing info, coverage matrix, directors & loan conflict
│   │   ├── layout/              # Sticky header, tab bar & disclaimer footer
│   │   ├── overview/            # KPIs, Company Story summary & preview chart
│   │   ├── quality/             # Anomaly centre with severity & confirmation filters
│   │   ├── register/            # Searchable/filterable table w/ expandable raw JSON
│   │   ├── timeline/            # Filterable chronological event stream
│   │   └── ui/                  # Shared Badge, Card & FilingIdChip primitives
│   ├── lib/                     # Pure TS processing, validation, math & anomaly engine
│   ├── tests/                   # 4 Vitest suites (28 unit tests)
│   ├── types/                   # Strict discriminated union types for all 8 filing forms
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── vite-env.d.ts
├── DATA_ANALYSIS.md             # Phase 1 forensic analysis report
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
└── vite.config.ts               # Tailwind v4 + Rolldown vendor code-splitting + Vitest config
```

---

## Local Development

### Prerequisites
- **Node.js** LTS (tested with `v26.15.1`)
- **npm** (tested with `11.21.3`)

### Install & Run

```bash
npm install
npm run dev
```

*(On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm`.)*

### Verification Commands

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Run all 4 Vitest unit test suites (28 tests)
npm run build       # Type-check + production build to dist/
npm run preview     # Serve dist/ locally
```

---

## Data Integrity Decisions & Limitations

| Case | Filing IDs | Handling |
| --- | --- | --- |
| Exact semantic duplicate | `S1081` (2 raw copies) | Normalized date matching collapses `"29/10/2019"` into canonical `"2019-10-29"`; collapsed copy remains visible in the Register under *Duplicate Copy*. |
| Revised accounts | `S1166` → `S1171` (`FY 2021–22`) | `S1171` drives active metrics (+₹10.00 L revenue, -₹1.70 L profit); `S1166` is preserved as `Superseded` with side-by-side diff lineage. |
| Missing financial year | `FY 2020–21` | Explicit placeholder row with `null` financials (`connectNulls={false}` on charts; no interpolation or zero bars). |
| Suspected unit mislabeling | `S1239` (`FY 2023–24`) | Kept **literally** in `lakhs` (`₹8.91 L` / `₹0.77 L`) and labelled **Suspected (unconfirmed)**. Optional overlay illustrates hypothetical `crores` reading without altering canonical values. |
| Loan chronology conflict | `S1190` vs `S1102` | Repayment (`2019-06-30`) precedes registration (`2020-01-20`) by 204 days for `Sample Bank` (`₹1.20 Cr`). Flagged as a **Confirmed conflict**; duration is never computed as `-204 days`, and no typo cause is assumed. |
| Incomplete source metadata | `S1077`, annual returns, CIN | Face value vs. securities premium split, allottee names, exact year of `2 → 5` shareholder jump, operational cause of `FY 2019–20` loss, and CIN are absent in the dataset and explicitly listed under *What Cannot Be Concluded*. |

---

## AI Development Exports

Original, unedited AI conversation exports belong in [`ai-chats/`](./ai-chats/README.md). See that file for the current export status and checklist before submitting.

---

## Verification Snapshot

- **TypeScript (`tsc --noEmit`):** 0 errors (strict mode, no `any`, no `@ts-ignore`)
- **Unit Tests (`vitest run`):** 4/4 test files passed, 28/28 tests passed
- **Production Build (`vite build`):** Passed with 0 chunk warnings (`index.js`: 60.25 kB / 17.78 kB gzip; `vendor-recharts.js`: 445.17 kB / 124.13 kB gzip)
- **Browser QA (Headless Chrome):** 34/34 assertions passed, 0 console errors, 0 page errors, 0 failed requests, 0 horizontal overflow on `390×844` mobile
