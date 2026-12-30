'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { indicators, sources, years, series, compare } = require('../policy-dashboard');

test('dashboard exposes the eight approved slots and never borrows values across sources', () => {
  const point = { year: 2021, value: 10 };
  const available = sources({
    reference: { gdp: [point], forest: [{ year: 2023, value: null }] },
    runs: [{ id: 'Archived BAU version', forest: [{ year: 2050, value: 20 }] }],
  }, { id: 'Current Policy', energy: [{ year: 2030, value: 3 }] });
  assert.deepEqual(Object.fromEntries(['Economic', 'Social', 'Environmental'].map(name =>
    [name, indicators.filter(item => item.dimension === name).length])), { Economic: 2, Social: 2, Environmental: 4 });
  assert.deepEqual(available.map(years), [[2030], [2050], [2021]]);
  assert.deepEqual(series(available[0], indicators[0]).points, []);
  assert.deepEqual(series(available[2], indicators.find(item => item.key === 'jobs')).points, []);
});

test('preserves the green jobs evidence gap and compares the saved employment stocks', () => {
  const point = { year: 2030, value: -8, source: { modelVariable: 'additional green jobs' } };
  const source = sources(undefined, { id: 'Current Policy', employment: [point], employmentComparison: {
    current: [{ year: 2030, value: 72 }], baseline: [{ year: 2030, value: 80 }],
  } })[0];
  const indicator = indicators.find(item => item.key === 'jobs');
  const pair = series(source, indicator);
  assert.equal(indicator.name, 'Green Jobs Created');
  assert.equal(pair.related, 'Green employment stock');
  assert.equal(pair.points[0].source.modelVariable, 'Total green jobs');
  assert.equal(pair.baseline[0].source.modelVariable, 'baseline green jobs');
  assert.deepEqual(compare(indicator, pair.unit, pair.points[0], pair.baseline[0], pair.reportedDifference[0]),
    { raw: -8, scale: 'Persons', relative: -10, outcome: 'unfavourable' });
});

test('uses percentage points for rates and never divides by an unavailable or zero baseline', () => {
  const [gdp] = indicators;
  assert.deepEqual(compare(gdp, '% per year', { value: 5 }, { value: 4 }),
    { raw: 1, scale: 'percentage points', relative: null, outcome: 'favourable' });
  assert.equal(compare(gdp, '% per year', { value: 5 }, { value: null }), null);
  const energy = indicators.find(item => item.key === 'energy');
  assert.equal(compare(energy, energy.unit, { value: 1 }, { value: 2 }).outcome, 'favourable');
  assert.equal(compare(energy, energy.unit, { value: 1 }, { value: 0 }).relative, null);
});
