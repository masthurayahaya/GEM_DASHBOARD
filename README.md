# Green Economy Policy Support Toolkit

The dashboard attempts to load a validated annual run by calling
`/api/gem-default-run` on startup. The hosting owner can set the server-only
`GEM_DEFAULT_RUN_JSON` variable for the authentication-protected preview branch.
Production additionally supports a separately scoped server-only
`GEM_PROTECTED_PRODUCTION_RUN_JSON` variable, only when the project has Vercel
Authentication set to All Deployments (including production domains).
Without its dedicated environment variable, production returns no default
results. Remove that variable and redeploy before any relaxation of project
protection. Never commit private source observations or configure these variables
for an unprotected deployment.

On the **Data & Sources** page, load the Reference mode workbook and add annual
run JSON files using their separate file inputs. Use **Named model runs** to see
the model series. Additional named runs coexist with the default; only supported
source-compatible pairs produce relative comparisons. Imported run packets are
session-only unless the user explicitly checks **Remember imported runs on this
browser**. Use **Forget saved browser runs** to remove persisted copies.
The Current Policy run includes Additional Green Employment vs BAU when the
saved run file supplies that series. It represents a difference in employment
at the same reporting time.
If the file also provides the underlying Current Policy and saved BAU
values, the employment view verifies the reported difference and shows both
series on the same scale. The saved BAU series is carried in the Current
Policy export and is separate from the reference workbook.

Open **Analyse GEM results** on the overview and choose a **Policy Focus**.
The question guides indicator and scenario recommendations, interpretation
and the editable policy brief. Apply recommendations explicitly to retain
control of selections. The question, chosen indicators, scenario, comparator
and year carry across the analysis tabs and survive a reload in the same
browser tab. Source files are still loaded into each page session.
Current Policy can be compared with its saved BAU for green employment.
Named forest runs from the same workbook can be compared as run versions.
The reference workbook series has its own view. The brief uses rules over
the selected observations and carries their source references into the draft.
**Save brief as PDF** downloads a paginated A4 document. The export preserves
the edited text and appends the source references and gaps from the generated
scope. Changing that scope requires generating the brief again before export.
If the draft uses characters outside the PDF font’s supported range, the
browser print dialog provides a Unicode-capable Save as PDF option.

### Excel input and traceability

The Reference mode importer recognizes GDP Growth and Energy Intensity on
`data`, plus Forest Cover on `data` and `growth of biomass`. Its observation
records carry a stable indicator ID, name, dimension, scenario identity and
type, year, full-precision value, unit, and source file, sheet, cell and
variable. The original cell value and unit are retained. GDP rates are
converted from fractions to percent. Energy Intensity and Forest Cover are
read as supplied.

An updated workbook can extend the year headers while preserving the sheet,
indicator and run-label layout. Headers must be contiguous and unique.
Unlabelled columns are excluded. Missing or erroneous cells inside a series
are retained as nulls with their source location. The carried-forward GDP
rate in the audited workbook is labelled as a workbook projection from 2030.
Review the profile if the source layout or projection method changes.

Use `node --test` for parser and application checks. Synthetic fixtures are
used for regression tests. The toolkit’s GEM entry points load source files
locally.

The MVP helps Malaysian policy officers compare existing Green Economy Model (GEM) results across scenarios, trace findings to their sources and prepare an editable policy brief. It does not run a model or generate forecasts.

- [Project brief, architecture, governance and roadmap](docs/project-brief.md)
- [User guide and demonstration](docs/walkthrough.md)
- [Stakeholder acceptance tests and evaluation](docs/stakeholder-testing.md)
- [Questionnaire](docs/stakeholder-questionnaire.md)
- [Verification and release checklist](docs/verification.md)
- [Phase 5 regression fixture](demo/phase-5-demonstration.csv)

Run `npm install` and `npm test` with the Node version configured in Vercel. Officer testing uses explicitly configured non-production Neon credentials. The GEM workbook and saved-run viewer can be used without an officer account.

