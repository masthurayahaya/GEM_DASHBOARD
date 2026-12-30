# Impact assessment and trade-offs

The assessment uses the selected dataset's reported years. Change the reporting year independently of the horizon endpoints. Trend charts break where a scenario has no value in a reporting year. Long dashes connect observations separated by unsampled years. The data table and evidence show original observations. Horizon endpoints are compared with their corresponding baseline for each year. The toolkit does not estimate intermediate observations or add annual results into totals.

For compatible amount units, change is alternative minus baseline. Relative change is that difference divided by a strictly positive baseline and multiplied by 100. Negative or zero baselines show the amount difference only. Percentage levels use percentage-point differences. Data already supplied as percentage changes are labelled as reported changes, with the original reference locked and any missing source baseline left blank. Incompatible units and missing observations prevent calculation for the affected pair.

The analytical groups are an interpretation layer alongside the official Green Economy Framework mapping. Explicit indicator rules and their policy objectives are in `impact.js`. Unknown direction is shown as Context needed. Unclassified indicators remain visible. Favourability is specific to each indicator and objective. No overall ranking, weighting, or net-benefit estimate is calculated. Annual and cumulative labels rely on supplied definitions or documented example metadata. Other values carry an unspecified time-basis label.

Run `npm test` to check calculations, reporting-year boundaries, evidence provenance and Phase 2 catalogue validation. Phase 3 uses the existing isolated preview catalogue and requires no schema migration.
