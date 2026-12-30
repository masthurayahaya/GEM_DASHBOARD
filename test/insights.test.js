const { test } = require('node:test');
const assert = require('node:assert/strict');
const { exampleRecords, names, sampleIndicators } = require('../gem-example');
const { compare } = require('../api/compare');
const { insightCards, sectionCandidates, selectEvidence, tradeOffBrief, questionTopic } = require('../insight-rules');

const result = compare({ records: exampleRecords(), scenarios: names, indicators: sampleIndicators.map(item => item[0]), year: '2035', startYear: '2030', endYear: '2035' });
const metadata = {
 'GHG emissions': { label: 'GHG emissions', group: 'Environmental', direction: -1 },
 'System energy cost': { label: 'System energy cost', group: 'Economic', direction: -1 },
 'Real GDP': { label: 'Real GDP', group: 'Economic', direction: 1 },
 Employment: { label: 'Employment', group: 'Social', direction: 1 }
};
const cards = insightCards(result, name => metadata[name]);

test('draft evidence preserves deterministic values and provenance', () => {
 const emission = cards.find(card => card.id === 'E1-2035-1');
 assert.equal(emission.baseline.value, 96);
 assert.equal(emission.projected.value, 72);
 assert.equal(emission.change.difference, -24);
 assert.equal(emission.change.percentChange, -25);
 assert.equal(emission.projected.source, 'Illustrative GEM scenario workbook');
 assert.match(emission.projected.assumptions, /solar deployment/);
 const missing = cards.find(card => card.id === 'E4-2035-2');
 assert.equal(missing.projected.value, null);
 assert.equal(missing.change.difference, null);
});

test('brief pairs contrasting objectives for the same scenario and cites both figures', () => {
 const pair = selectEvidence('tradeoffs', cards, '2035');
 assert.deepEqual(pair.map(card => card.id), ['E1-2035-1','E2-2035-1']);
 const text = tradeOffBrief(pair, 'absolute', (change, unit) => change.difference + ' ' + unit);
 assert.match(text, /Solar expansion in 2035/);
 assert.match(text, /-24 MtCO₂e \[E1-2035-1\]/);
 assert.match(text, /3 RM bn \[E2-2035-1\]/);
 assert.match(text, /compared with Baseline/);
});

test('no trade-off is claimed across scenarios, years, or missing observations', () => {
 const ids = ['E1-2035-1','E2-2035-2','E2-2030-1','E4-2035-2'];
 const [benefit, otherScenario, otherYear, missing] = ids.map(id => cards.find(card => card.id === id));
 for (const other of [otherScenario, otherYear, missing]) {
  assert.equal(tradeOffBrief([benefit, other], 'absolute', () => ''), '');
 }
});

test('unavailable evidence stays unavailable and causal questions resolve to documented assumptions', () => {
 assert.deepEqual(sectionCandidates('social', cards.filter(x => x.item === 0), '2035'), []);
 assert.equal(questionTopic('Why are emissions projected to decline?'), 'assumptions');
 assert.equal(questionTopic('What trade-offs should management consider?'), 'tradeoffs');
 assert.equal(questionTopic('Predict employment under a new strategy'), '');
});
