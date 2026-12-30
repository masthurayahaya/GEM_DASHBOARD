function change(baseline, alternative, basis) {
  const result = { difference: null, percentChange: null, percentagePoints: null, reportedChange: null, limitation: '' };
  if (baseline.unit && alternative.unit && baseline.unit !== alternative.unit) {
    return { ...result, limitation: 'Incompatible units' };
  }
  if (alternative.value === null) return { ...result, limitation: 'Alternative has no data' };
  if (basis === 'percent_change') {
    return { ...result, reportedChange: alternative.value, limitation: 'Source reports change from the reference only' };
  }
  if (baseline.value === null) return { ...result, limitation: 'Baseline has no data' };
  const difference = alternative.value - baseline.value;
  if (!Number.isFinite(difference)) return { ...result, limitation: 'Difference exceeds numeric range' };
  if (/^(?:%|percent|percentage)$/i.test(alternative.unit.trim())) {
    return { ...result, percentagePoints: difference };
  }
  if (baseline.value <= 0) {
    return { ...result, difference, limitation: baseline.value === 0 ?
      'Percentage change is undefined at a zero baseline' : 'Relative change is omitted for a negative baseline' };
  }
  const percentChange = difference / baseline.value * 100;
  return Number.isFinite(percentChange) ? { ...result, difference, percentChange } :
    { ...result, difference, limitation: 'Percentage change exceeds numeric range' };
}

function compare({ records, scenarios, year, indicators, startYear, endYear }) {
  if (!Array.isArray(records) || !records.length || records.length > 20000 ||
      !Array.isArray(scenarios) || scenarios.length < 2 || scenarios.length > 100 ||
      scenarios.some(s => typeof s !== 'string' || !s) || new Set(scenarios).size !== scenarios.length ||
      !Array.isArray(indicators) || !indicators.length || indicators.length > 150 ||
      indicators.some(i => typeof i !== 'string' || !i) || new Set(indicators).size !== indicators.length ||
      !/^\d{4}$/.test(String(year))) {
    throw Error('Select a reporting year, indicators, a baseline and at least one distinct alternative.');
  }
  const basis = records[0]?.basis;
  const byObservation = new Map(), knownScenarios = new Set(), knownIndicators = new Set(), knownYears = new Set();
  for (const record of records) {
    if (!record || typeof record.scenario !== 'string' || typeof record.indicator !== 'string' ||
        typeof record.unit !== 'string' || typeof record.source !== 'string' ||
        !/^\d{4}$/.test(String(record.year)) || !['absolute', 'percent_change'].includes(record.basis) ||
        !(record.value === null || typeof record.value === 'number' && Number.isFinite(record.value))) {
      throw Error('Dataset contains invalid records.');
    }
    if (record.basis !== basis) throw Error('Dataset contains mixed bases.');
    if (basis === 'percent_change' && (record.reference_scenario !== scenarios[0] || record.unit !== '%')) {
      throw Error('Select the reported reference as the baseline.');
    }
    const observation = JSON.stringify([record.scenario, String(record.year), record.indicator]);
    if (byObservation.has(observation)) throw Error('Dataset contains duplicate observations.');
    byObservation.set(observation, record);
    knownScenarios.add(record.scenario);
    knownIndicators.add(record.indicator);
    knownYears.add(String(record.year));
  }
  if (basis === 'percent_change') knownScenarios.add(scenarios[0]);
  if (!scenarios.every(s => knownScenarios.has(s)) || !indicators.every(i => knownIndicators.has(i))) {
    throw Error('Use scenarios and indicators from the selected dataset.');
  }
  const focus = String(year), first = String(startYear ?? year), last = String(endYear ?? year);
  if (![focus, first, last].every(item => knownYears.has(item)) || first > focus || focus > last) {
    throw Error('Choose a reporting year inside an available assessment period.');
  }
  const years = [...knownYears].sort().filter(item => first <= item && item <= last);
  if (years.length * indicators.length * scenarios.length > 100000) {
    throw Error('Narrow the assessment period or select fewer scenarios and indicators.');
  }
  const trend = years.map(reportingYear => ({
    year: reportingYear,
    results: indicators.map(indicator => {
      const rows = scenarios.map(scenario => byObservation.get(JSON.stringify([scenario, reportingYear, indicator])) ||
        { scenario, indicator, year: reportingYear, value: null, unit: null, source: null, assumptions: '' });
      const [baseline, ...alternatives] = rows;
      const changes = alternatives.map(alternative => change(baseline, alternative, basis));
      return { indicator, rows, changes };
    })
  }));
  return { basis, scenarios, year: focus, startYear: first, endYear: last, trend,
    results: trend.find(item => item.year === focus).results };
}

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  try { return res.status(200).json(compare(req.body || {})); }
  catch (error) { return res.status(400).json({ error: error.message }); }
};
module.exports.compare = compare;
module.exports.change = change;
