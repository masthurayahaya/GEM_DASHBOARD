const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validate } = require('../api/validate-import');
const { compare } = require('../api/compare');
const { insightCards, selectEvidence, tradeOffBrief, questionTopic } = require('../insight-rules');

const csv = fs.readFileSync(path.join(__dirname, '../demo/phase-5-demonstration.csv'), 'utf8');
const scenarios = ['Baseline', 'Solar expansion', 'Mixed renewables'];
const indicators = ['GHG emissions', 'System energy cost', 'Real GDP', 'Employment', 'Renewable energy share'];
const context = (name) => ({ label: name, group: name === 'GHG emissions' ? 'Environmental' : 'Economic',
  direction: name === 'GHG emissions' || name === 'System energy cost' ? -1 : 1 });

test('the demonstration imports equivalently as CSV and TSV without replacing blanks with zero', () => {
 const parsed = validate(csv);
 assert.deepEqual(parsed.errors, []);
 assert.deepEqual(parsed.warnings, []);
 assert.equal(parsed.records.length, 30);
 assert.equal(parsed.records.filter(r => r.value === null).length, 2);
 assert.deepEqual(validate(csv.replaceAll(',', '\t')), parsed);
});

test('known reported values, calculations, chart series, and assumptions agree end to end', () => {
 const { records } = validate(csv);
 const result = compare({ records, scenarios, indicators, year: '2030', startYear: '2030', endYear: '2035' });
 assert.equal(result.results[0].changes[0].percentChange, -18);
 assert.equal(result.results[1].changes[0].percentChange, 8);
 assert.equal(result.results[3].rows[2].value, null);
 assert.equal(result.results[4].changes[0].percentagePoints, 8);
 assert.equal(result.results[4].changes[0].percentChange, null);
 assert.deepEqual(result.trend.map(frame => frame.results[0].rows.map(row => row.value)), [[100,82,89],[96,72,81]]);
 const cards = insightCards(result, context);
 const pair = selectEvidence('tradeoffs', cards, result.year);
 assert.deepEqual(pair.map(card => card.id), ['E1-2030-1', 'E2-2030-1']);
 assert.equal(pair[0].projected.assumptions, 'Faster utility-scale solar deployment.');
 assert.match(tradeOffBrief(pair, 'absolute', c => c.percentChange + '%'), /-18% \[E1-2030-1\].*\+?8% \[E2-2030-1\]/);
 assert.equal(questionTopic('Why did emissions decline?'), 'assumptions');
 assert.equal(questionTopic('Predict emissions in 2050'), '');
});
