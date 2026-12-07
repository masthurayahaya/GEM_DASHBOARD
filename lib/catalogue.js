const framework = require('../data/annex-e.json');
const { validate } = require('../api/validate-import');

const keyPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const versionIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const entries = new Map(framework.entries.map(entry => [entry.id, entry]));

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function required(value, label, max = 500) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    fail(400, `${label} is required and must be at most ${max} characters.`);
  }
  return value.trim();
}

function inspect(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 2_000_000) {
    fail(400, 'Supply CSV or TSV text under 2 MB.');
  }
  const result = validate(text);
  const records = result.records;
  const reference = records[0]?.reference_scenario;
  const scenarioNames = [...new Set([reference, ...records.map(row => row.scenario)].filter(Boolean))];
  const indicatorNames = [...new Set(records.map(row => row.indicator))];
  const years = records.map(row => Number(row.year));
  if (scenarioNames.length < 3) result.errors.push('Provide a reference and at least two alternatives.');
  if (!records.some(row => row.value !== null)) result.errors.push('Provide at least one modelled value.');
  if (records.length > 20000 || indicatorNames.length > 150 || scenarioNames.length > 100) {
    result.errors.push('Use at most 20,000 results, 150 indicators, and 100 scenarios.');
  }
  const baseline = reference || scenarioNames[0];
  for (const row of records) {
    if (row.value !== null && !Number.isFinite(row.value)) result.errors.push('All reported values must be finite.');
  }
  const suggested = indicatorNames.map(name => {
    const matches = framework.entries.filter(entry => entry.name.toLowerCase() === name.toLowerCase());
    return { name, frameworkId: matches.length === 1 ? matches[0].id : '' };
  });
  return {
    records, result: { errors: [...new Set(result.errors)], warnings: result.warnings.slice(0, 50),
      warningCount: result.warnings.length, recordCount: records.length, baseline, scenarios: scenarioNames, indicators: suggested },
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null
  };
}

function draft(body) {
  const validated = inspect(body.text);
  if (validated.result.errors.length) fail(422, validated.result.errors.join(' '));
  if (!keyPattern.test(body.key || '')) fail(400, 'Use a lowercase dataset key containing letters, digits or hyphens.');
  const { scenarios: names, indicators: detected, baseline } = validated.result;
  if (!Array.isArray(body.scenarios) || !Array.isArray(body.indicators) ||
      body.scenarios.length !== names.length || body.indicators.length !== detected.length) {
    fail(400, 'Review every scenario and indicator.');
  }
  const inputScenarios = new Map(body.scenarios.map(item => [item?.name, item]));
  const inputIndicators = new Map(body.indicators.map(item => [item?.name, item]));
  if (!names.includes(body.reference) || (validated.records[0].basis === 'percent_change' && body.reference !== baseline)) {
    fail(400, 'Select a valid reference scenario. Reported percentage changes must use their original reference.');
  }
  const scenarios = names.map(name => ({
    name, reference: name === body.reference,
    definition: required(inputScenarios.get(name)?.definition, 'Scenario definition', 1000)
  })).sort((a, b) => Number(b.reference) - Number(a.reference));
  const mappings = Object.create(null);
  const seen = new Set();
  const indicators = detected.map(({name}) => {
    const input = inputIndicators.get(name);
    const definition = required(input?.definition, 'Indicator definition', 1000);
    const frameworkId = input.frameworkId || '';
    if (frameworkId) {
      if (!entries.has(frameworkId) || seen.has(frameworkId)) fail(400, 'Select a distinct official framework indicator for each mapping.');
      seen.add(frameworkId);
      mappings[name] = frameworkId;
    }
    return { name, definition, units: [...new Set(validated.records.filter(row => row.indicator === name).map(row => row.unit))] };
  });
  return {
    key: body.key, name: required(body.name, 'Dataset name', 160), source: required(body.source, 'Source', 1000),
    firstYear: validated.firstYear, lastYear: validated.lastYear, scenarios, indicators, mappings,
    records: validated.records, validation: { ...validated.result, baseline: body.reference }
  };
}

function requireOfficer(role, technical = false) {
  if (!role) fail(403, 'This account has no toolkit access.');
  if (technical && role !== 'technical') fail(403, 'A technical officer is required.');
}

module.exports = { draft, inspect, requireOfficer, fail, versionIdPattern };
