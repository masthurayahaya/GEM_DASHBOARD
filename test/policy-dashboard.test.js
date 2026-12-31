'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { indicators, sources, years, series, compare, comparisonRows, insightFor } = require('../policy-dashboard');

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

test('compares only the saved Current Policy pair and leaves unverified BAU cells empty', () => {
  const point = { year: 2030, value: 7, source: {} };
  const [current, workbookRun, reference] = sources({
    reference: { gdp: [{ year: 2030, value: 9 }] },
    runs: [{ id: 'Workbook BAU', forest: [{ year: 2030, value: 25 }] }],
  }, { id: 'Current Policy', gdp: [{ year: 2030, value: 5 }], employment: [point], employmentComparison: {
    current: [{ year: 2030, value: 37 }], baseline: [{ year: 2030, value: 30 }],
  } });
  const rows = comparisonRows(current, 2030);
  assert.equal(rows.filter(row => !row.relatedRow).length, 8);
  assert.equal(rows.find(row => row.name === 'GDP Growth').baselinePoint, undefined);
  assert.equal(rows.find(row => row.name === 'Green Jobs Created').selected, undefined);
  const jobs = rows.find(row => row.relatedRow);
  assert.deepEqual([jobs.selected.value, jobs.baselinePoint.value, jobs.delta.raw], [37, 30, 7]);
  assert.equal(comparisonRows(current, 2031).find(row => row.relatedRow).delta, null);
  assert.deepEqual(comparisonRows(workbookRun, 2030), []);
  assert.deepEqual(comparisonRows(reference, 2030), []);
});

test('summarises only paired values in the selected year and flags missing evidence', () => {
  const selected = { year: 2030, value: 0, source: {} };
  const [current, reference] = sources({ reference: { gdp: [{ year: 2030, value: 9 }] }, runs: [] },
    { id: 'Current Policy', gdp: [{ year: 2030, value: 5 }], employment: [selected],
      employmentComparison: { current: [{ value: 30 }], baseline: [{ value: 30 }] } });
  const insight = insightFor(comparisonRows(current, 2030));
  assert.deepEqual(insight.verified.map(row => [row.name, row.delta.raw]), [['Green employment stock', 0]]);
  assert.deepEqual(insight.withoutBaseline.map(row => row.name), ['GDP Growth']);
  assert.ok(insight.withoutCurrent.some(row => row.name === 'Green Jobs Created'));
  assert.equal(insightFor(comparisonRows(current, 2031)).verified.length, 0);
  assert.deepEqual(insightFor(comparisonRows(reference, 2030)), {
    verified: [], withoutBaseline: [], withoutCurrent: [],
  });
});


test('trend axis keeps actual endpoints and readable calendar ticks', () => {
  const { trendYearTicks } = require('../policy-dashboard');
  assert.deepEqual(trendYearTicks(2001, 2051), [2001, 2010, 2020, 2030, 2040, 2051]);
  assert.deepEqual(trendYearTicks(2029, 2030), [2029, 2030]);
  assert.deepEqual(trendYearTicks(2030, 2030), [2030]);
  assert.deepEqual(trendYearTicks(2020, 2025), [2020, 2021, 2022, 2023, 2024, 2025]);
});
