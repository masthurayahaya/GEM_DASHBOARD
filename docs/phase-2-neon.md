# Phase 2 · Hybrid dataset management

The central catalogue uses PostgreSQL on Neon and Managed Neon Auth. The static dashboard and its existing comparison and file validation endpoints remain in place. Personal Excel, CSV and TSV imports use the existing session workflow. The browser sends records to the validation and comparison endpoints for processing. Personal uploads are kept in memory and are persisted only if a technical officer explicitly completes the separate central submission.

## Preview database and Vercel

1. Use a dedicated Neon preview branch. Check for existing app tables before applying the additive migration. If production data must stay out of the test environment, use a schema-only branch.
2. Run `psql "$GEM_CATALOGUE_DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f migrations/002-catalogue.sql` against the direct preview connection. The migration adds only `gem_catalogue` objects and may be reapplied. Set the environment variable in a local secure shell, without committing it.
3. Optionally load `migrations/preview-example.sql` using the same command with that filename. It adds the original illustrative renewable-energy data. The migration does not depend on the fixture.
4. Provision Managed Neon Auth on the preview branch. Configure `GEM_NEON_AUTH_URL` and `GEM_CATALOGUE_DATABASE_URL` as server-only Vercel Preview variables scoped to the matching Git branch. Use an application database role restricted to the catalogue where available. Confirm the configured URL is the preview endpoint before deploying.
5. Enrol approved officers with the preview branch's identity service. Grant roles by inserting the managed identity's immutable user ID into `gem_catalogue.officer(user_id,role)` with `policy` or `technical`. Remove the corresponding role row to revoke catalogue access. A valid session by itself grants no app data access.

## Version and privacy rules

- A technical officer validates imported data and reviews its scenarios, reference, definitions and official mappings before saving. A new submission always allocates the next version of its dataset key. Approval must be explicitly confirmed and is written together with its audit event.
- Policy officers see Approved and Illustrative versions. Unverified central submissions are visible to technical officers, separately from personal imports. Existing approved versions remain browsable and immutable.
- Scenario definitions, measurement units, value basis, assumptions and sources are versioned with the original rows. Official mapping IDs are reused on selection. A catalogue version with no saved mapping opens the framework selection page.
- All timestamps are stored in PostgreSQL. The catalogue displays dates in Kuala Lumpur time. Sign-in requires HTTPS.

Run `npm test` for validation, metadata, access control and origin checks. In a preview acceptance test, sign in with separate technical and policy users, submit an illustrative version, verify it is hidden from the policy user, approve it, verify it appears with its saved mapping, and confirm a later draft leaves the approved version intact. Use the existing file import separately to verify a personal upload does not appear in the catalogue.
