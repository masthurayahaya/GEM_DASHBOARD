'use strict';

let insightScope = null;

function clearInsights() {
 insightScope = null;
 el('insight-sections').replaceChildren();
 el('insight-answer').replaceChildren();
 el('insight-question').value = '';
 el('insight-status').textContent = '';
 el('insight-answer-status').textContent = '';
}

function initialiseInsights() {
 if (insightScope?.key === draftKey) return;
 clearInsights();
 const result = comparison;
 const cards = insightCards(result, (_, index) => impactMetadata(index));
 insightScope = { key: draftKey, result, cards, illustrative: sampleLoaded && !centralDataset };
 el('generate-insights').disabled = !insightScope.illustrative;
 el('insight-privacy').textContent = insightScope.illustrative ?
  'AI can prioritise evidence from this built-in illustrative dataset. Figures and references come from toolkit calculations.' :
  'This dataset uses the deterministic assessment. Its results are excluded from external AI processing.';
 renderStructured(insightScope, defaultSelection(insightSections.map(([key]) => key), insightScope), false);
}

function defaultSelection(sections, scope) {
 return Object.fromEntries(sections.map(key => [
  key, sectionCandidates(key, scope.cards, scope.result.year).slice(0, 2).map(card => card.id)
 ]));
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

function renderStructured(scope, selection, assisted) {
 const target = el('insight-sections');
 target.replaceChildren();
 const label = assisted ? 'AI-assisted draft · human review required' : 'Deterministic assessment · human review required';
 target.append(node('p', label + ' · ' + el('dataset-label').textContent, 'quiet'));
 if (centralDataset?.status === 'Unverified' || (!centralDataset && !sampleLoaded)) {
  target.append(node('p', 'Unverified information · review the source and assumptions before relying on these results.', 'quiet'));
 }
 for (const [key, title] of insightSections) {
  const block = node('section', '', 'insight-section');
  const cards = selection[key].map(id => scope.cards.find(card => card.id === id));
  const input = document.createElement('textarea');
  const field = node('label', title);
  const cites = node('div', '', 'insight-citations');
  input.defaultValue = cards.length ? cards.map(card => insightLine(card, scope, key)).join('\n\n') : unavailable(key);
  input.value = input.defaultValue;
  field.append(input);
  cites.append(...cards.map(insightReference));
  block.append(field, cites);
  target.append(block);
 }
}

async function requestInsight(scope, topic) {
 const { result } = scope;
 const payload = {
  scenarioIds: result.scenarios.map(name => names.indexOf(name)),
  indicatorIds: result.results.map(item => sampleIndicators.findIndex(indicator => indicator[0] === item.indicator)),
  year: result.year, startYear: result.startYear, endYear: result.endYear, ...(topic ? { topic } : {})
 };
 const response = await fetch('/api/insights', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
 });
 if (!response.ok) throw Error('AI evidence selection is unavailable. The deterministic assessment remains available.');
 const reply = await response.json();
 const sections = topic ? [topic] : insightSections.map(([id]) => id);
 return validateInsightSelection(reply.selection, sections, scope.cards, result.year);
}

el('generate-insights').addEventListener('click', async event => {
 const scope = insightScope;
 if (!scope?.illustrative) return;
 const button = event.currentTarget, status = el('insight-status');
 const inputs = [...el('insight-sections').querySelectorAll('textarea')];
 if (inputs.some(input => input.value !== input.defaultValue)) {
  status.textContent = 'This draft has edits. Preserve them before regenerating by starting a new assessment.';
  return;
 }
 button.disabled = true;
 status.textContent = 'Prioritising illustrative evidence…';
 try {
  const selection = await requestInsight(scope);
  if (insightScope !== scope) return;
  if (inputs.some(input => input.value !== input.defaultValue)) {
   status.textContent = 'Your edits were preserved. The new draft was not applied.';
   return;
  }
  renderStructured(scope, selection, true);
  status.textContent = 'AI-assisted draft is ready for human review.';
 } catch (cause) {
  if (insightScope === scope) status.textContent = cause.message;
 } finally {
  if (insightScope === scope) button.disabled = false;
 }
});

el('insight-question-form').addEventListener('submit', async event => {
 event.preventDefault();
 const scope = insightScope;
 if (!scope) return;
 const text = el('insight-question').value;
 const topic = questionTopic(text);
 const years = [...new Set(text.match(/\b(?:19|20|21)\d{2}\b/g) || [])];
 const answer = el('insight-answer'), status = el('insight-answer-status');
 answer.replaceChildren();
 status.textContent = '';
 if (!topic || years.some(year => !scope.cards.some(card => card.year === year))) {
  answer.append(node('p', 'The selected evidence does not support this question. Further technical assessment is required.'));
  return;
 }
 const button = event.submitter;
 button.disabled = true;
 const candidates = sectionCandidates(topic, scope.cards, years[0] || scope.result.year)
  .filter(card => !years.length || years.includes(card.year));
 let selection = { [topic]: candidates.slice(0, 2).map(card => card.id) }, assisted = false;
 try {
  if (scope.illustrative && !years.length && selection[topic].length) {
   status.textContent = 'Reviewing relevant illustrative evidence…';
   selection = await requestInsight(scope, topic);
   assisted = true;
  }
 } catch (cause) {
  if (insightScope === scope) status.textContent = 'AI is unavailable. Showing the deterministic evidence answer.';
 } finally {
  button.disabled = false;
 }
 if (insightScope !== scope) return;
 if (assisted || !scope.illustrative) status.textContent = '';
 let cards = selection[topic].map(id => scope.cards.find(card => card.id === id));
 // A named indicator narrows a question locally, without transmitting the question.
 const subject = [...new Set(scope.cards.map(card => card.metadata.name))]
  .find(name => text.toLowerCase().includes(name.toLowerCase()) ||
   (name.includes('GHG emissions') && /\bemissions?\b/i.test(text)));
 if (subject) {
  const relevant = candidates.filter(card => card.metadata.name === subject);
  const matching = cards.filter(card => card.metadata.name === subject);
  cards = matching.length ? matching : relevant.slice(0, 2);
  if (!matching.length) assisted = false;
 }
 answer.append(node('p', (assisted ? 'AI-assisted draft answer' : 'Deterministic evidence answer') + ' · human review required', 'quiet'));
 if (!cards.length) answer.append(node('p', unavailable(topic)));
 for (const card of cards) answer.append(node('p', insightLine(card, scope, topic)), insightReference(card));
});
