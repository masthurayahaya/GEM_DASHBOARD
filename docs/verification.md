# Phase 5 verification

## Automated results

21 checks passed. The suite covers CSV and TSV validation, a late-response import regression, framework metadata, amount and percentage changes, percentage points, missing values, zero and negative baselines, incompatible units, observed-year chart data, and evidence-based drafts. It also checks that a trade-off pairs outcomes from the same scenario and year, that unsupported projections stay outside the draft, and that causal questions surface documented assumptions.

A separate local Excel round-trip used the exact SheetJS 0.20.3 browser reader and the 30-row demonstration fixture. The workbook was read back using the same options as the app, converted to CSV, and the validated records matched the CSV fixture including blanks. This was a parser check.

The officer route handlers were exercised against real preview Neon with synthetic technical and policy identities. Checks passed for managed sign-in and sign-out, anonymous rejection, role-based approval, unverified visibility, version persistence, approved framework mappings and audit history. The technical test used illustrative data only. No production database changes were made.

Phase 4 replaced live AI with deterministic drafting. The applicable checks verify numeric consistency, evidence links, documented assumptions and unsupported conclusions. A generative inference test is outside the shipped feature set.

## Browser and release checklist

- Open the Vercel preview for the Phase 5 Git commit and confirm the dashboard and worked example load.
- At desktop and narrow viewport sizes, check navigation, filters, readable values, chart scrolling and keyboard focus.
- Run the CSV, TSV and XLSX file-picking paths and check that the validation preview matches the walkthrough. Run one complete signed-in catalogue workflow.
- Compare chart labels and observations with the fixture. Open a Policy Insights citation and verify the matching year, values and source.
- Record remaining defects separately from stakeholder findings. Use the [stakeholder protocol](stakeholder-testing.md) for actual acceptance testing.
- Keep production on the reviewed release until approval of this preview.

Run the repeatable suite with `npm test`. [Demonstration and answer key](walkthrough.md)
