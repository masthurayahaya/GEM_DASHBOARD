# Evidence-grounded Policy Insights

Phase 4 adds ten editable assessment sections and follow-up questions to the existing Policy Insights page. The deterministic draft remains available. Reference chips open the exact indicator and reporting year in Trade-offs & Evidence, including the source observations, assumptions and limitations.

Only the built-in illustrative renewable energy example can use the AI Gateway path. The API accepts fixed scenario and indicator indices, known years and a topic enum. It reconstructs the dataset on the server and computes comparisons with the Phase 3 engine. Catalogue records, private uploads, officer data and the question text are excluded from AI requests. Free-text questions are interpreted locally as supported evidence topics. Unsupported questions and unavailable periods produce an evidence-gap response.

The model selects and prioritises evidence IDs for each section. The toolkit validates these IDs against the requested topic and renders the assessment wording, numbers, and references from the underlying records and deterministic calculations. Provider prose and invented references are rejected. Every AI-assisted draft requires human review. Documented assumptions are context, and causal attribution requires technical validation.

The preview branch can use Vercel's server-side OIDC token or a server-side `AI_GATEWAY_API_KEY`. `GEM_ILLUSTRATIVE_AI=enabled` enables the illustrative-only endpoint. No catalogue schema migration is needed. Provider failures leave the editable deterministic assessment available.

Run `npm test` to verify numerical consistency, evidence scope and references, unsupported claims, unavailable information and the fallback. In the preview, load the worked example, select indicators, open Policy Insights, generate a draft and follow a citation. Ask a supported question about assumptions and one about an unavailable year.
