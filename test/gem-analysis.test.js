'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const dashboard = require('../policy-dashboard');
const analysis = require('../gem-analysis');
const { needsBriefPrint } = require('../gem-brief-print');

const point = (year, value, name) => ({
  year, value, type: 'Saved run',
  source: { file: 'fixture.vdf', savedTime: year, modelVariable: name },
});
const workbook = {
  reference: { gdp: [point(2030, 8, 'reference GDP')] },
  runs: [
    { id: 'V12', forest: [point(2030, 15, 'forest')] },
    { id: 'V13', forest: [point(2030, 16, 'forest')] },
  ],
};
const available = dashboard.sources(workbook, {
  id: 'Current Policy', model: 'fixture.mdl',
  gdp: [point(2030, 5, 'real gdp')], energy: [point(2029, 2, 'energy demand')],
  employment: [point(2030, 7, 'additional green jobs')],
  employmentComparison: { current: [{ value: 37 }], baseline: [{ value: 30 }] },
});

test('only offers source-compatible pairs and preserves missing values', () => {
  const [current, v12, v13, reference] = available;
  const [bau] = analysis.comparators(current, available);
  assert.equal(bau.id, 'saved-bau');
  assert.deepEqual(analysis.comparators(v12, available), [v13]);
  assert.deepEqual(analysis.comparators(reference, available), []);
  const rows = analysis.results(current, bau, analysis.indicators, 2030);
  assert.equal(rows.find(row => row.indicator.key === 'gdp').delta, null);
  assert.equal(rows.find(row => row.indicator.key === 'energy').actual, undefined);
  const employment = rows.find(row => row.indicator.key === 'green-employment');
  assert.deepEqual([employment.actual.value, employment.reference.value, employment.delta.raw], [37, 30, 7]);
  assert.equal(rows.find(row => row.indicator.key === 'additional-employment').delta, null);
  assert.match(analysis.crossOutcome(rows, bau), /Fewer than two comparable indicators/);
});

test('brief cites exact evidence and keeps findings, interpretation and policy considerations apart', () => {
  const [run] = available;
  const [bau] = analysis.comparators(run, available);
  const selected = analysis.indicators.filter(item => item.key !== 'additional-employment');
  const rows = analysis.results(run, bau, selected, 2030);
  const draft = analysis.brief(run, bau, rows, 2030);
  for (const section of ['Key model findings', 'Economic implications', 'Social implications',
    'Environmental implications', 'Potential trade-offs and synergies', 'Policy considerations', 'Limitations and assumptions']) {
    assert.ok(draft.includes('\n\n' + section + '\n'), section);
  }
  assert.match(draft, /Green employment stock: 37 Persons.*30 Persons.*\+7 persons/);
  assert.match(draft, /fixture\.vdf · saved time 2030 · baseline green jobs/);
  assert.match(draft, /Energy Intensity: selected value unavailable/);
  assert.doesNotMatch(draft, /reference GDP|8 % per year|Additional Green Employment vs BAU:/);
  assert.match(draft, /do not establish a causal relationship/);
});

test('labels same-workbook comparisons as run versions', () => {
  const v12 = available[1];
  const [v13] = analysis.comparators(v12, available);
  const rows = analysis.results(v12, v13, analysis.indicators, 2030);
  assert.equal(rows.find(row => row.indicator.key === 'forest').delta.raw, -1);
  assert.match(analysis.crossOutcome(rows, v13), /workbook run versions/);
});

test('export captures scenario, reporting year, source references and unmatched evidence', () => {
  const [current] = available;
  const [bau] = analysis.comparators(current, available);
  const rows = analysis.results(current, bau, analysis.indicators, 2030);
  const evidence = analysis.exportEvidence(current, bau, rows, 2030);
  assert.deepEqual([evidence.scenario, evidence.year, evidence.comparator],
    ['Current Policy', 2030, 'BAU saved in Current Policy']);
  assert.deepEqual(evidence.sources.filter(entry => entry.indicator === 'Green employment stock').map(entry => entry.reference),
    ['fixture.vdf · saved time 2030 · Total green jobs', 'fixture.vdf · saved time 2030 · baseline green jobs']);
  assert.ok(evidence.gaps.some(entry => entry.indicator === 'Energy Intensity' && entry.series === 'Current Policy'));
  assert.ok(evidence.gaps.some(entry => entry.indicator === 'GDP Growth' && entry.series === bau.name));
  assert.equal(evidence.sources.some(entry => entry.indicator === 'Energy Intensity'), false);
  assert.equal(needsBriefPrint(evidence, 'GDP growth — annual. See 2029 → 2030.'), false);
  assert.equal(needsBriefPrint(evidence, 'Review note 中文'), true);
});

test('policy focus recommends only available aligned comparison pairs', () => {
  const employment = analysis.focusFor('employment');
  const suggested = analysis.recommendComparison(employment, available);
  assert.equal(suggested.selected.id, 'current-policy');
  assert.equal(suggested.comparator.id, 'saved-bau');
  const forest = analysis.recommendComparison(analysis.focusFor('forest'), available);
  assert.equal(forest.selected.id, 'workbook-run:V12');
  assert.equal(forest.comparator.id, 'workbook-run:V13');
  assert.equal(analysis.recommendComparison(analysis.focusFor('forest'), [available[0]]), null);
  assert.equal(analysis.recommendComparison(analysis.focusFor('social'), available), null);
  assert.equal(analysis.recommendComparison(analysis.focusFor('growth'), [available[3]]).selected.kind, 'reference');
  assert.deepEqual(analysis.priorityOrder(analysis.indicators, analysis.focusFor('energy')).slice(0, 2)
    .map(item => item.key), ['energy', 'gdp']);
});

test('uses the focus in interpretation, brief and structured export evidence', () => {
  const [current] = available;
  const [baseline] = analysis.comparators(current, available);
  const focus = analysis.focusFor('custom', 'How does saved green employment compare in 2030?', 'employment');
  const rows = analysis.results(current, baseline, analysis.indicators, 2030);
  const draft = analysis.brief(current, baseline, rows, 2030, focus);
  assert.match(draft, /Policy question\n• How does saved green employment compare in 2030\?/);
  assert.ok(draft.indexOf('Green employment stock: 37') < draft.indexOf('GDP Growth: 5'));
  assert.match(draft, /Interpretation for the policy focus\n• Green employment stock: \+7 persons/);
  assert.match(analysis.focusInterpretation(analysis.focusFor('social'), rows), /no verified bottom-decile/);
  assert.equal(analysis.exportEvidence(current, baseline, rows, 2030, focus).policyQuestion, focus.question);
  assert.equal(analysis.focusFor('custom', '  ', 'employment'), null);
});
