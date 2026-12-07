'use strict';

let insightScope = null;

function clearInsights() {
 insightScope = null;
 el('insight-sections').replaceChildren();
 el('insight-answer').replaceChildren();
 el('insight-question').value = '';
}

function initialiseInsights() {
 if (insightScope?.key === draftKey) return;
 clearInsights();
 const result = comparison;
 const cards = insightCards(result, (_, index) => impactMetadata(index));
 insightScope = { key: draftKey, result, cards };
 renderStructured(insightScope);
}

function insightReference(card) {
 const button = node('button', '[' + card.id + '] ' + card.metadata.label + ' · ' + card.projected.scenario + ' · ' + card.year);
 button.type = 'button';
 button.addEventListener('click', () => {
  openEvidence();
  const block = el('evidence-' + card.item + '-' + card.year);
  if (block) {
   block.open = true;
   block.querySelector('summary').focus();
  }
 });
 return button;
}

function insightLine(card, scope, section) {
 const meta = card.metadata;
 const baseline = formatObservation(card.baseline, scope.result.basis);
 const projected = formatObservation(card.projected, scope.result.basis);
 const change = formatChange(card.change, card.projected.unit);
 const cite = ' [' + card.id + ']';
 if (section === 'assumptions') {
  return card.projected.scenario + ' · Documented assumption: ' + card.projected.assumptions + cite +
   ' Further technical validation is required to establish whether this assumption explains the modelled change.';
 }
 if (section === 'limits') return 'Evidence limitation · ' + meta.label + ' · ' + card.projected.scenario + ' · ' + card.change.limitation + cite + '.';
 if (section === 'questions') return 'Can the modelling team verify the inputs, comparability and drivers for ' + meta.label + ' under ' + card.projected.scenario + '?' + cite;
 if (section === 'policy') return 'For discussion · What weight should the policy team give to ' + meta.label +
  ' given the reported results and assumptions for ' + card.projected.scenario + '?' + cite;
 const basis = scope.result.basis === 'percent_change' ? 'Source-reported change' : 'Calculated comparison';
 const context = ['tradeoffs','economic','environmental','social'].includes(section) && meta.rule ?
  ' Objective-specific interpretation: ' + directionFor(meta, card.change) + '. ' + meta.rule : '';
 return meta.label + ' · ' + card.year + ' · ' +
  'Direct modelling results: ' + card.baseline.scenario + ' ' + baseline + '; ' + card.projected.scenario + ' ' + projected +
  '. ' + basis + ': ' + change + '.' + context + cite + (card.change.limitation ? ' Limitation: ' + card.change.limitation + '.' : '');
}

function unavailable(section) {
 return section === 'assumptions' ? 'Documented drivers are unavailable for this selection. Further technical validation is required.' :
  section === 'limits' ? 'No calculation-level limitations were flagged for the selected evidence. Check model assumptions and data coverage.' :
  'Supporting evidence is unavailable for this selection. Further technical validation is required.';
}

function renderStructured(scope) {
 const target = el('insight-sections');
 target.replaceChildren();
 const label = 'Evidence-based draft · human review required';
 target.append(node('p', label + ' · ' + el('dataset-label').textContent, 'quiet'));
 if (centralDataset?.status === 'Unverified' || (!centralDataset && !sampleLoaded)) {
  target.append(node('p', 'Unverified information · review the source and assumptions before relying on these results.', 'quiet'));
 }
 for (const [key, title] of insightSections) {
  const block = node('section', '', 'insight-section');
  const cards = selectEvidence(key, scope.cards, scope.result.year);
  const input = document.createElement('textarea');
  const field = node('label', title);
  const cites = node('div', '', 'insight-citations');
  const brief = ['executive','tradeoffs'].includes(key) ? tradeOffBrief(cards, scope.result.basis, formatChange) : '';
  input.defaultValue = brief || (cards.length ? cards.map(card => insightLine(card, scope, key)).join('\n\n') : unavailable(key));
  input.value = input.defaultValue;
  field.append(input);
  cites.append(...cards.map(insightReference));
  block.append(field, cites);
  target.append(block);
 }
}

el('insight-question-form').addEventListener('submit', event => {
 event.preventDefault();
 const scope = insightScope;
 if (!scope) return;
 const text = el('insight-question').value;
 const topic = questionTopic(text);
 const years = [...new Set(text.match(/\b(?:19|20|21)\d{2}\b/g) || [])];
 const answer = el('insight-answer');
 answer.replaceChildren();
 if (!topic || years.some(year => !scope.cards.some(card => card.year === year))) {
  answer.append(node('p', 'The selected evidence does not support this question. Further technical assessment is required.'));
  return;
 }
 const year = years[0] || scope.result.year;
 const subject = [...new Set(scope.cards.map(card => card.metadata.name))]
  .find(name => text.toLowerCase().includes(name.toLowerCase()) ||
   (name.includes('GHG emissions') && /\bemissions?\b/i.test(text)));
 const candidates = scope.cards.filter(card => (!years.length || years.includes(card.year)) &&
  (!subject || card.metadata.name === subject));
 const cards = selectEvidence(topic, candidates, year);
 answer.append(node('p', 'Evidence-based answer · human review required', 'quiet'));
 if (!cards.length) answer.append(node('p', unavailable(topic)));
 const brief = topic === 'tradeoffs' ? tradeOffBrief(cards, scope.result.basis, formatChange) : '';
 if (brief) answer.append(node('p', brief), ...cards.map(insightReference));
 else for (const card of cards) answer.append(node('p', insightLine(card, scope, topic)), insightReference(card));
});
