# Updated capstone brief

Policy officers need to interpret existing GEM results for policy options and impact assessments. The MVP supports a workflow from scenario selection and framework mapping through comparison, evidence review and a cited draft. Technical officers manage the controlled catalogue and verify modelling inputs. Success is measured against the study report and Excel workflow using the [stakeholder protocol](stakeholder-testing.md).

## Architecture

GitHub stores the dashboard, tests, examples and SQL. Vercel serves the static interface and Node API routes for validation, framework entries, calculations and officer actions. Neon stores catalogue records and managed identities. The app verifies the session against Neon Auth and resolves the application role server-side for each protected request. Policy Insights applies evidence-selection rules to the comparison results in the browser.

## Database and governance

The additive migration creates the `gem_catalogue` schema. `officer` maps managed user IDs to policy or technical roles. `dataset` identifies a series and `version` holds immutable observations, scenario and indicator definitions, units, sources, assumptions, framework mappings and validation status. `audit` records validation and approval events. New submissions create versions. Approval changes only status and approval metadata. Policy officers see Approved and Illustrative versions. Technical officers can also see Unverified central submissions.

Use separate production and preview environments. Store credentials in server-side environment settings and keep the runtime role unable to grant officer access. Personal uploads are session-only and are processed by validation and comparison APIs. Only an explicit technical-officer submission enters the central catalogue. Use illustrative data for stakeholder testing until release of real data is authorised. [Migration and officer setup](phase-2-neon.md)

## MVP scope and limitations

The toolkit compares available observations against a baseline. The horizon is constrained by reported years and does not fill gaps. Incompatible units suppress affected comparisons. The system distinguishes percentage-point differences and percentage changes, and avoids ranking options. Drafts require human review and remain in the active session. Policy Insights is deterministic and uses no live generative AI. The rules describe documented assumptions and flag causal gaps for technical validation. The catalogue requires enrolled accounts, and the worked example is illustrative. [Calculation guide](phase-3-impact.md) · [Evidence-based drafting](phase-4-policy-insights.md)

## Roadmap

First run the structured stakeholder evaluation and address accuracy failures before any release. Next improve onboarding and capture field-tested indicator definitions and source metadata. Then evaluate version comparison, downloadable briefs and reporting only where stakeholder evidence supports them. Consider any later AI research separately, with explicit governance approval and an evidence-based benchmark.
