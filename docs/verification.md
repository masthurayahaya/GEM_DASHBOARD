# Phase 5 verification

## Automated results

21 checks passed. The suite covers CSV and TSV validation, a late-response import regression, framework metadata, amount and percentage changes, percentage points, missing values, zero and negative baselines, incompatible units, observed-year chart data, and evidence-based drafts. It also checks that a trade-off pairs outcomes from the same scenario and year, that unsupported projections stay outside the draft, and that causal questions surface documented assumptions.

A separate local Excel round-trip used the exact SheetJS 0.20.3 browser reader and the 30-row demonstration fixture. The workbook was read back using the same options as the app, converted to CSV, and the validated records matched the CSV fixture including blanks. This was a parser check.

The officer route handlers were exercised against real preview Neon with synthetic technical and policy identities. Checks passed for managed sign-in and sign-out, anonymous rejection, role-based approval, unverified visibility, version persistence, approved framework mappings and audit history. The technical test used illustrative data only. No production database changes were made.

Phase 4 replaced live AI with deterministic drafting. The applicable checks verify numeric consistency, evidence links, documented assumptions and unsupported conclusions. A generative inference test is outside the shipped feature set.

## Preview browser check

Chrome opened the Phase 5 deployment. The CSV file-picker path returned 30 valid rows with no errors or notices. The worked example rendered the emissions chart and showed the 2030 Solar expansion value of 82 MtCO₂e and a change of −18% against baseline. Its draft citation opened the 2030 source observation and assumptions. Desktop and narrower Chrome navigation layouts were checked. The native file picker did not complete the TSV path, so TSV and Excel browser picker checks and a signed-in browser walkthrough remain open. TSV and Excel data were checked separately as described above.

## Release checklist

- At desktop and narrow viewport sizes, check navigation, filters, readable values, chart scrolling and keyboard focus.
- Complete the TSV and XLSX file-picking paths and one signed-in catalogue walkthrough.
- Record remaining defects separately from stakeholder findings. Use the [stakeholder protocol](stakeholder-testing.md) for actual acceptance testing.
- Keep production on the reviewed release until approval of this preview.

Run the repeatable suite with `npm test`. [Demonstration and answer key](walkthrough.md)
