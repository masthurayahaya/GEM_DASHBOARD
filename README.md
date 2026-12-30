# Green Economy Policy Support Toolkit

On the **GEM Reference & Runs** page, load the Reference mode workbook and the
Current Policy annual run JSON using their separate file inputs. Either file
can be loaded on its own. Use **Named model runs** to see the Current Policy
series. Both files are read in the browser session.
The Current Policy run includes Additional Green Employment vs BAU when the
saved run file supplies that series. It represents a difference in employment
at the same reporting time.
If the file also provides the underlying Current Policy and saved BAU
values, the employment view verifies the reported difference and shows both
series on the same scale. The saved BAU series is carried in the Current
Policy export and is separate from the reference workbook.

The MVP helps Malaysian policy officers compare existing Green Economy Model (GEM) results across scenarios, trace findings to their sources and prepare an editable policy brief. It does not run a model or generate forecasts.

- [Project brief, architecture, governance and roadmap](docs/project-brief.md)
- [User guide and demonstration](docs/walkthrough.md)
- [Stakeholder acceptance tests and evaluation](docs/stakeholder-testing.md)
- [Questionnaire](docs/stakeholder-questionnaire.md)
- [Verification and release checklist](docs/verification.md)
- [Demonstration CSV](demo/phase-5-demonstration.csv)

Run `npm install` and `npm test` with the Node version configured in Vercel. Use a Git branch with a Vercel preview and explicitly configured non-production Neon credentials for officer testing. The built-in illustrative example can be used without an officer account.
