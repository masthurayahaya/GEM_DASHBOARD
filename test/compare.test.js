const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compare, change } = require('../api/compare');

const input = (scenario, year, value, unit = 'RM bn', extra = {}) => ({
  scenario, year: String(year), value, unit, basis: 'absolute', source: 'Illustrative fixture',
  indicator: 'Real GDP', assumptions: 'Test assumptions', ...extra
});
const point = (value, unit = 'RM bn') => ({ value, unit });

test('amount differences and signed relative changes', () => {
  const above = change(point(100), point(125), 'absolute');
  assert.equal(above.difference, 25);
  assert.equal(above.percentChange, 25);
  assert.equal(change(point(200), point(150), 'absolute').percentChange, -25);
});

test('percentage levels use percentage points and retain a zero baseline', () => {
  const value = change(point(0, '%'), point(18, '%'), 'absolute');
  assert.equal(value.percentagePoints, 18);
  assert.equal(value.percentChange, null);
});

test('zero and negative baselines keep the difference without undefined relative growth', () => {
  for (const value of [0, -10]) {
    const result = change(point(value), point(25), 'absolute');
    assert.equal(result.difference, 25 - value);
    assert.equal(result.percentChange, null);
    assert.ok(result.limitation);
  }
});

test('missing values propagate and incompatible units suppress change', () => {
  assert.equal(change(point(null), point(25), 'absolute').difference, null);
  assert.equal(change(point(10), point(null), 'absolute').difference, null);
  assert.equal(change(point(10), point(25, 'RM million'), 'absolute').limitation, 'Incompatible units');
});

test('incompatible comparisons do not invalidate other alternatives', () => {
  const records = [input('Baseline', 2030, 100), input('A', 2030, 115), input('B', 2030, 130, 'RM million')];
  const result = compare({ records, scenarios: ['Baseline', 'A', 'B'], year: 2030, indicators: ['Real GDP'] });
  assert.equal(result.results[0].changes[0].difference, 15);
  assert.equal(result.results[0].changes[1].difference, null);
});

test('reported changes retain the original reference and do not synthesize baseline values', () => {
  const records = [input('A', 2030, -15, '%', { basis: 'percent_change', reference_scenario: 'Baseline' })];
  const request = { records, scenarios: ['Baseline', 'A'], year: 2030, indicators: ['Real GDP'] };
  const result = compare(request).results[0];
  assert.equal(result.rows[0].value, null);
  assert.equal(result.changes[0].reportedChange, -15);
  assert.equal(result.changes[0].percentagePoints, null);
  assert.throws(() => compare({ ...request, scenarios: ['A', 'Baseline'] }), /reported reference/);
});

test('one alternative and a 15-year horizon keep only actual reporting years and source provenance', () => {
  const records = [2020, 2025, 2035].flatMap(year => [input('Baseline', year, 100), input('A', year, year === 2025 ? null : 150)]);
  const request = { records, scenarios: ['Baseline', 'A'], year: 2025, startYear: 2020, endYear: 2035, indicators: ['Real GDP'] };
  const result = compare(request);
  assert.deepEqual(result.trend.map(item => item.year), ['2020', '2025', '2035']);
  assert.equal(result.results[0].rows[1].source, 'Illustrative fixture');
  assert.equal(result.results[0].changes[0].difference, null);
  assert.equal(result.trend.at(-1).results[0].changes[0].difference, 50);
  assert.throws(() => compare({ ...request, endYear: 2040 }), /available assessment period/);
});

test('rejects unsupported selections, repeated scenarios and duplicate observations', () => {
  const records = [input('Baseline', 2030, 100), input('A', 2030, 115)];
  const req = { records, scenarios: ['Baseline', 'A'], year: 2030, indicators: ['Real GDP'] };
  assert.throws(() => compare({ ...req, scenarios: ['Baseline', 'Baseline'] }), /distinct alternative/);
  assert.throws(() => compare({ ...req, scenarios: ['Baseline', 'Unknown'] }), /selected dataset/);
  assert.throws(() => compare({ ...req, indicators: ['Unknown'] }), /selected dataset/);
  assert.throws(() => compare({ ...req, records: [...records, records[0]] }), /duplicate/);
});