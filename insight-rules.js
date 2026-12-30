'use strict';

const insightSections = [
 ['executive','Executive summary'], ['quantitative','Key quantitative findings'],
 ['economic','Economic implications'], ['environmental','Environmental implications'],
 ['social','Social implications'], ['assumptions','Documented drivers and assumptions'],
 ['tradeoffs','Benefits, costs and trade-offs'], ['limits','Uncertainties and limitations'],
 ['policy','Policy considerations'], ['questions','Questions requiring further technical assessment']
];

const insightTopics = ['economic','environmental','social','assumptions','tradeoffs','limits','policy','questions'];

function insightCards(result, metadata) {
 const years = [...new Set([result.year, result.startYear, result.endYear])];
 return years.flatMap(year => result.trend.find(frame => frame.year === year).results.flatMap((item, index) =>
  item.changes.map((change, alternative) => ({
   id: 'E' + (index + 1) + '-' + year + '-' + (alternative + 1), item: index, year,
   metadata: metadata(item.indicator, index), baseline: item.rows[0], projected: item.rows[alternative + 1], change
  }))));
}

function sectionCandidates(section, cards, focusYear) {
 const atFocus = cards.filter(card => card.year === focusYear);
 if (['economic','environmental','social'].includes(section)) {
  return cards.filter(card => card.metadata.group.toLowerCase() === section);
 }
 if (section === 'assumptions') return cards.filter(card => card.projected.assumptions);
 if (section === 'limits') return cards.filter(card => card.change.limitation);
 if (section === 'quantitative') return atFocus.filter(card => card.projected.value !== null);
 return atFocus;
}

function evidenceDirection(card) {
 const value = card.change.reportedChange ?? card.change.percentagePoints ?? card.change.difference;
 return value === null || !card.metadata.direction ? 0 : Math.sign(value) * card.metadata.direction;
}

function competingPair(cards, focusYear) {
 const comparable = cards.filter(card => card.year === focusYear && evidenceDirection(card));
 for (const benefit of comparable.filter(card => evidenceDirection(card) > 0)) {
  const cost = comparable.find(card => evidenceDirection(card) < 0 &&
   card.projected.scenario === benefit.projected.scenario && card.baseline.scenario === benefit.baseline.scenario &&
   card.item !== benefit.item);
  if (cost) return [benefit, cost];
 }
 return [];
}

function selectEvidence(section, cards, focusYear) {
 const candidates = sectionCandidates(section, cards, focusYear);
 if (['executive','tradeoffs'].includes(section)) {
  const pair = competingPair(candidates, focusYear);
  if (pair.length) return pair;
 }
 const selected = candidates.slice(0, 1);
 if (candidates.length > 1) {
  const first = candidates[0];
  const another = candidates.slice(1).find(card => section === 'assumptions' ?
   card.projected.scenario !== first.projected.scenario :
   card.item !== first.item || card.year !== first.year);
  selected.push(another || candidates[1]);
 }
 return selected;
}

function tradeOffBrief(cards, basis, format) {
 if (cards.length !== 2 || competingPair(cards, cards[0].year).length !== 2) return '';
 const [benefit, cost] = cards;
 const effects = cards.map(card => 'the change in ' + card.metadata.label + ' is ' +
  format(card.change, card.projected.unit) + ' [' + card.id + ']');
 const context = basis === 'percent_change' ? 'The source reports that, under ' : 'Under ';
 return context + benefit.projected.scenario + ' in ' + benefit.year + ', ' + effects[0] +
  ' while ' + effects[1] + ', compared with ' + benefit.baseline.scenario + '. ' +
  'This supports the objective associated with ' + benefit.metadata.label +
  ' and works against the objective associated with ' + cost.metadata.label +
  '. Review the assumptions behind both results before weighing the trade-off.';
}

function questionTopic(question) {
 const text = question.trim().toLowerCase();
 if (/\b(predict|forecast|simulate|assume|invent|calculate|rank|optimal)\b/.test(text)) return '';
 if (/\b(why|caus\w*|driver\w*|assumptions?|underpin)\b/.test(text)) return 'assumptions';
 if (/\b(trade.?offs?|costs? and benefits?|competing)\b/.test(text)) return 'tradeoffs';
 if (/\b(economic|gdp|costs?|affordability)\b/.test(text)) return 'economic';
 if (/\b(environment\w*|emissions?|carbon|climate)\b/.test(text)) return 'environmental';
 if (/\b(social|employment|jobs|unemployment)\b/.test(text)) return 'social';
 if (/\b(limitations?|gaps?|uncertain\w*)\b/.test(text)) return 'limits';
 if (/\b(management|policy considerations?)\b/.test(text)) return 'policy';
 return '';
}

if (typeof module !== 'undefined') module.exports = {
 insightSections, insightTopics, insightCards, sectionCandidates, selectEvidence, competingPair, tradeOffBrief, questionTopic
};
