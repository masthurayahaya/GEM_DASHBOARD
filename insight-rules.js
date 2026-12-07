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

function validateInsightSelection(output, sections, cards, year) {
 if (!output || typeof output !== 'object' || Array.isArray(output) ||
     Object.keys(output).length !== sections.length) throw Error('Invalid evidence selection');
 const selection = {};
 for (const section of sections) {
  const ids = output[section];
  const allowed = new Set(sectionCandidates(section, cards, year).map(card => card.id));
  if (!Array.isArray(ids) || ids.length > 2 || new Set(ids).size !== ids.length ||
      ids.some(id => typeof id !== 'string' || !allowed.has(id)) ||
      (allowed.size > 0 && ids.length === 0)) throw Error('Invalid evidence selection');
  selection[section] = ids;
 }
 return selection;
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
 insightSections, insightTopics, insightCards, sectionCandidates, validateInsightSelection, questionTopic
};
