(() => {
'use strict';

let officerRole = null;
let review = null;

function message(text = '') {
  el('central-message').textContent = text;
}

async function request(action, options = null, id = '') {
  const query = new URLSearchParams({ action, ...(id ? { id } : {}) });
  const response = await fetch('/api/officer?' + query, options === null ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...options, action })
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'The central catalogue is unavailable.');
  return data;
}

async function busy(button, work, onError = message) {
  button.disabled = true;
  try { await work(); }
  catch (error) { onError(error.message); }
  finally { button.disabled = false; }
}

function displayStatus(status) {
  const label = node('span', status, 'dataset-status');
  label.dataset.state = status;
  return label;
}

function button(label, action, primary = false) {
  const control = node('button', label, primary ? 'primary' : '');
  control.type = 'button';
  control.addEventListener('click', () => busy(control, action));
  return control;
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(value));
}

function renderList(datasets) {
  const available = datasets.filter(item => item.status !== 'Illustrative');
  const target = el('dataset-list');
  target.replaceChildren();
  if (!available.length) target.append(node('p', 'There are no published datasets yet.'));
  for (const item of available) {
    const card = node('article', '', 'dataset-card');
    card.append(displayStatus(item.status), node('h3', item.name + ' · v' + item.version),
      node('p', item.source),
      node('p', item.first_year + '–' + item.last_year + ' · Updated ' + formatDate(item.updated_at), 'quiet'),
      node('p', item.scenarios.map(scenario => scenario.name).join(', '), 'quiet'),
      button('View dataset', () => showDataset(item.id)));
    if (officerRole === 'technical') card.append(node('p', 'Dataset key · ' + item.dataset_key, 'quiet'));
    target.append(card);
  }
}

async function loadSession() {
  const session = await request('session');
  officerRole = session.role;
  el('officer-sign-in').hidden = session.signedIn;
  el('officer-session').hidden = !session.signedIn;
  el('review-central-import').hidden = officerRole !== 'technical';
  el('dataset-list').replaceChildren();
  if (session.signedIn) {
    el('officer-role').textContent = officerRole === 'technical' ? 'Technical officer' :
      officerRole === 'policy' ? 'Policy officer' : 'This account has no toolkit role.';
    if (officerRole) renderList((await request('list')).datasets);
  }
}

async function showDataset(id) {
  const { dataset } = await request('dataset', null, id);
  const detail = el('dataset-detail');
  const title = node('h3', dataset.name + ' · version ' + dataset.version);
  title.tabIndex = -1;
  const scenarios = node('ul', '');
  for (const item of dataset.scenarios) {
    scenarios.append(node('li', item.name + (item.reference ? ' (reference)' : '') + ' · ' + item.definition));
  }
  const indicators = node('ul', '');
  for (const item of dataset.indicators) {
    const match = catalogue.find(entry => entry.id === dataset.mappings[item.name]);
    indicators.append(node('li', item.name + ' (' + item.units.join(', ') + ') · ' + item.definition +
      ' · ' + (match ? match.name : 'Additional indicator')));
  }
  detail.replaceChildren(title, displayStatus(dataset.status), node('p', dataset.source),
    node('h4', 'Scenario definitions'), scenarios, node('h4', 'Indicator definitions and mappings'), indicators,
    button(dataset.status === 'Unverified' ? 'Inspect in assessment' : 'Use this version in assessment', async () => {
      if (start(dataset.records, dataset) && Object.keys(dataset.mappings).length && applyMapping()) {
        openPage(2);
        await updateComparison();
      }
    }, true));
  if (dataset.history) {
    const list = node('ul', '');
    for (const event of dataset.history) list.append(node('li', formatDate(event.occurred_at) + ' · ' + event.event));
    detail.append(node('h4', 'Version history'), list);
  }
  if (dataset.validation) {
    detail.append(node('p', dataset.validation.recordCount + ' result rows · ' + dataset.validation.warningCount + ' validation warnings'));
    if (dataset.validation.warnings.length) {
      const warnings = node('details', '');
      warnings.append(node('summary', 'Validation warnings'));
      const list = node('ul', '');
      for (const warning of dataset.validation.warnings) list.append(node('li', warning));
      warnings.append(list);
      detail.append(warnings);
    }
  }
  if (dataset.status === 'Unverified' && officerRole === 'technical') {
    const label = node('label', '', 'catalogue-choice');
    const confirmed = document.createElement('input');
    confirmed.type = 'checkbox';
    label.append(confirmed, node('span', 'I reviewed the validation results, scenario definitions and indicator mappings.'));
    detail.append(label, button('Approve version', async () => {
      if (!confirmed.checked) throw Error('Confirm the review before approving.');
      await request('approve', { id, reviewed: true });
      message('Version approved.');
      renderList((await request('list')).datasets);
      await showDataset(id);
    }));
  }
  detail.hidden = false;
  title.focus();
}

function control(label, input) {
  const wrapper = node('label', label);
  wrapper.append(input);
  return wrapper;
}

async function inspectImport() {
  message();
  const text = el('input').value;
  const result = await request('inspect', { text });
  if (result.errors.length) throw Error(result.errors.join('\n'));
  const fields = el('review-fields');
  const reference = document.createElement('select');
  options(reference, result.scenarios.map(name => [name, name]));
  reference.value = result.baseline;
  const scenarios = new Map();
  const indicators = new Map();
  const groups = [];
  for (const [heading, rows] of [
    ['Scenario definitions', result.scenarios.map(name => ({ name }))],
    ['Indicator definitions and mappings', result.indicators]
  ]) {
    const group = document.createElement('fieldset');
    group.append(node('legend', heading));
    for (const item of rows) {
      const definition = document.createElement('textarea');
      definition.required = true;
      definition.maxLength = 1000;
      group.append(control(item.name + ' definition', definition));
      if (item.frameworkId === undefined) scenarios.set(item.name, definition);
      else {
        const mappingInput = document.createElement('select');
        options(mappingInput, [['', 'Additional indicator'], ...catalogue.filter(entry => !entry.imported)
          .map(entry => [entry.id, entry.thrust + ' · ' + entry.name])]);
        mappingInput.value = item.frameworkId;
        group.append(control(item.name + ' framework mapping', mappingInput));
        indicators.set(item.name, { definition, mappingInput });
      }
    }
    groups.push(group);
  }
  fields.replaceChildren(control('Reference scenario', reference), ...groups);
  review = { text, reference, scenarios, indicators };
  el('review-message').textContent = result.recordCount + ' rows validated. ' + result.warningCount + ' warnings.';
  if (result.warnings.length) el('review-message').textContent += '\n' + result.warnings.slice(0, 5).join('\n');
  el('dataset-review').hidden = false;
  el('dataset-review').elements.key.focus();
}

el('officer-sign-in').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  busy(event.submitter, async () => {
    message();
    await request('sign-in', Object.fromEntries(new FormData(form)));
    form.reset();
    await loadSession();
  });
});
el('officer-sign-out').addEventListener('click', event => busy(event.currentTarget, async () => {
  try { await request('sign-out', {}); }
  finally {
    review = null;
    el('dataset-review').reset();
    el('dataset-review').hidden = true;
    el('review-fields').replaceChildren();
    el('dataset-detail').replaceChildren();
    el('dataset-detail').hidden = true;
    if (centralDataset) {
      centralDataset = null; data = []; comparison = null; trends = []; activeSelections = [];
      reviewed = false; draftKey = ''; requestVersion++;
      el('draft').value = '';
      for (const id of ['bars','references','catalogue','evidence-results','trade-offs','impact-kpis']) el(id).replaceChildren();
      el('current-dataset').hidden = true;
      el('current-dataset-details').textContent = '';
      el('dataset-label').textContent = 'No dataset loaded';
      openPage(0);
    }
    message();
    await loadSession();
  }
}));
el('review-central-import').addEventListener('click', event => busy(event.currentTarget, inspectImport, error));
el('dataset-review').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!review) return;
  busy(event.submitter, async () => {
    const metadata = Object.fromEntries(new FormData(form));
    const { version } = await request('submit', {
      ...metadata, text: review.text, reference: review.reference.value,
      scenarios: [...review.scenarios].map(([name, definition]) => ({ name, definition: definition.value })),
      indicators: [...review.indicators].map(([name, { definition, mappingInput }]) =>
        ({ name, definition: definition.value, frameworkId: mappingInput.value }))
    });
    form.reset();
    form.hidden = true;
    review = null;
    el('review-fields').replaceChildren();
    message('Version ' + version.version + ' saved as Unverified.');
    renderList((await request('list')).datasets);
    await showDataset(version.id);
  }, text => { el('review-message').textContent = text; });
});
for (const link of document.querySelectorAll('[data-catalogue-link]')) {
  link.addEventListener('click', () => el('central-catalogue').focus());
}
loadSession().catch(error => message(error.message));
})();
