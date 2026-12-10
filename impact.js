'use strict';

const impactGroups = ['Economic', 'Environmental', 'Social', 'Unclassified'];
const impactRules = {
  'real gdp': ['Economic', 1, 'Real output in constant prices', 'Higher real output supports an economic growth objective.'],
  'gdp per capita': ['Economic', 1, 'Economic output per person', 'Higher output per person supports an economic growth objective.'],
  'system energy cost': ['Economic', -1, 'Annual system-wide energy cost', 'Lower system cost is favourable for cost containment at comparable service levels.'],
  'energy bill': ['Economic', -1, 'Reported energy expenditure', 'Lower energy expenditure supports affordability if service and coverage are comparable.'],
  'avoided economic losses from climate impacts': ['Economic', 1, 'Economic losses avoided through adaptation', 'Greater avoided losses support the climate resilience objective.'],
  'ghg emissions': ['Environmental', -1, 'Greenhouse gas emissions in carbon dioxide equivalent', 'Lower emissions support climate mitigation.'],
  'total ghg emissions': ['Environmental', -1, 'Total greenhouse gas emissions', 'Lower total emissions support climate mitigation.'],
  'ghg emissions (co₂eq) by sector': ['Environmental', -1, 'Greenhouse gas emissions by sector', 'Lower sector emissions support climate mitigation.'],
  'carbon intensity': ['Environmental', -1, 'Greenhouse gas emissions per unit of output', 'Lower carbon intensity supports decarbonisation.'],
  'renewable energy share': ['Environmental', 1, 'Share of energy from renewable sources', 'A higher share supports renewable energy uptake.'],
  'forest cover': ['Environmental', 1, 'Land area under forest cover', 'A larger area supports forest-cover preservation.'],
  'deforestation rate': ['Environmental', -1, 'Rate of forest area loss', 'A lower rate supports forest preservation.'],
  'total waste generation': ['Environmental', -1, 'Total quantity of waste generated', 'Lower waste generation supports waste prevention.'],
  'employment': ['Social', 1, 'Number of jobs', 'More jobs support the employment objective. Job quality and distribution require separate evidence.'],
  'total employment': ['Social', 1, 'Total employment', 'Higher employment supports the employment objective. Job quality and distribution require separate evidence.'],
  'unemployment rate': ['Social', -1, 'Share of the labour force unemployed', 'A lower rate supports the employment objective.'],
  'percentage of population living in poverty': ['Social', -1, 'Share of the population living in poverty', 'A lower rate supports poverty reduction.']
};
const contextGroups = new Map([
  ['gdp', 'Economic'], ['labour productivity', 'Economic'], ['sectoral productivity', 'Economic'],
  ['household disposable income', 'Economic'], ['cost of adaptation actions', 'Economic'],
  ['share of green industries in gdp', 'Economic'], ['consumer price index', 'Economic'],
  ['green investment', 'Economic'], ['investment needs of ce interventions', 'Economic'],
  ['energy intensity of gdp', 'Environmental'], ['total water demand', 'Environmental'],
  ['carbon sequestration', 'Environmental'], ['reforestation', 'Environmental'],
  ['land-use change emissions', 'Environmental'], ['environmental performance index', 'Environmental'],
  ['jobs displaced', 'Social'], ['green jobs created', 'Social'], ['income inequality (gini)', 'Social'],
  ['coverage of transition assistance (% of displaced workers receiving support)', 'Social']
]);
const samplePeriods = {
  'GHG emissions': 'Annual result', 'System energy cost': 'Annual result'
};
const seriesColours = ['#3f4d59', '#14634c', '#a04324', '#584279', '#13588a', '#816000'];
const seriesDashes = ['6 4', '', '2 4', '10 4', '8 2 2 2', '4 2'];
let assessmentScenarios = [];

function resetAssessmentInputs() {
  el('baseline').replaceChildren();
  el('alternatives').replaceChildren();
  for (const id of ['year', 'start-year', 'end-year']) el(id).replaceChildren();
}

function selectedAlternatives() {
  return [...el('alternatives').querySelectorAll('input:checked')].map(input => input.value);
}

function renderAlternatives(selected) {
  const baseline = el('baseline').value;
  const candidates = assessmentScenarios.filter(name => name !== baseline);
  const keep = selected.filter(name => candidates.includes(name));
  const defaults = keep.length ? keep : candidates.slice(0, 2);
  el('alternatives').replaceChildren(...candidates.map(name => {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = name;
    input.checked = defaults.includes(name);
    const label = node('label', '');
    label.append(input, node('span', name));
    return label;
  }));
}

function initialiseAssessmentInputs(scenarios, years, firstRecord) {
  assessmentScenarios = scenarios;
  const baseline = el('baseline');
  const previous = baseline.value, alternatives = selectedAlternatives();
  const fixed = firstRecord.basis === 'percent_change';
  options(baseline, (fixed ? [firstRecord.reference_scenario] : scenarios).map(name => [name, name]));
  baseline.disabled = fixed;
  if (!fixed && scenarios.includes(previous)) baseline.value = previous;
  renderAlternatives(alternatives);
  for (const [id, fallback] of [['year', years[0]], ['start-year', years[0]], ['end-year', years.at(-1)]]) {
    const select = el(id), value = select.value;
    options(select, years.map(year => [year, year]));
    select.value = years.includes(value) ? value : fallback;
  }
}

function assessmentInputChanged(target) {
  if (target.id === 'baseline') renderAlternatives(selectedAlternatives());
  const start = el('start-year'), end = el('end-year'), focus = el('year');
  if (target === start && start.value > end.value) end.value = start.value;
  if (target === end && end.value < start.value) start.value = end.value;
  if (target === focus && focus.value < start.value) start.value = focus.value;
  if (target === focus && focus.value > end.value) end.value = focus.value;
  if (focus.value < start.value) focus.value = start.value;
  if (focus.value > end.value) focus.value = end.value;
  updateComparison();
}

async function updateComparison() {
  const version = ++requestVersion;
  const status = el('assessment-status');
  el('generate').disabled = true;
  el('impact-results').hidden = true;
  comparison = null;
  trends = [];
  error();
  const alternatives = selectedAlternatives();
  if (!alternatives.length) {
    status.textContent = 'Select at least one alternative scenario.';
    return;
  }
  status.textContent = 'Calculating impacts…';
  el('question').textContent = el('dataset-label').textContent;
  try {
    const response = await fetch('/api/compare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        records: data.map(row => ({ ...row, basis: row.basis || 'absolute' })),
        scenarios: [el('baseline').value, ...alternatives],
        year: el('year').value, startYear: el('start-year').value, endYear: el('end-year').value,
        indicators: activeSelections.map(([name]) => name)
      })
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Comparison failed.');
    if (version !== requestVersion) return;
    comparison = result;
    trends = result.trend;
    renderImpact();
    el('impact-results').hidden = false;
    el('generate').disabled = false;
    status.textContent = result.startYear + '–' + result.endYear + ' · ' + result.trend.length + ' available reporting years';
    if (!el('evidence-page').hidden) openEvidence(false);
  } catch (cause) {
    if (version !== requestVersion) return;
    comparison = null;
    status.textContent = '';
    error(cause.message || 'Comparison failed.');
    if (!el('evidence-page').hidden) openEvidence(false);
  }
}

function cleanIndicator(name) {
  return name.toLowerCase().trim().replace(/ \((?:rm|ha|ha\/a|co₂e|%)\)$/, '');
}

function impactMetadata(index) {
  const [name, mapping] = activeSelections[index];
  const framework = catalogue[Number(mapping.value)];
  const sourceMeta = centralDataset?.indicators?.find(item => item.name === name);
  const key = cleanIndicator(name);
  const rule = Object.hasOwn(impactRules, key) ? impactRules[key] : null;
  const sampleDefinition = sampleIndicators.find(item => item[0] === name)?.[3];
  const definition = sourceMeta?.definition || (sampleLoaded ? sampleDefinition : '') || framework.definition;
  const statedDefinition = definition || '';
  const cumulative = /\b(?:cumulative|running total|to date)\b/i.test(statedDefinition);
  const annual = /\b(?:annual|annually|per year)\b/i.test(statedDefinition);
  const period = cumulative && annual ? 'Annual or cumulative basis needs clarification' : cumulative ? 'Cumulative result' :
    annual ? 'Annual result' : (sampleLoaded && samplePeriods[name]) || 'Reporting value · annual or cumulative basis unspecified';
  return { name, label: framework.name, thrust: framework.imported ? 'No official strategic thrust mapped' : framework.thrust,
    group: rule?.[0] || contextGroups.get(key) || 'Unclassified', direction: rule?.[1], definition: definition || rule?.[2] || 'Definition not supplied',
    rule: rule?.[3], period };
}

function formatObservation(row, basis) {
  if (row.value === null) return 'No data';
  return fmt.format(row.value) + (row.unit === '%' ? '%' : ' ' + row.unit) +
    (basis === 'percent_change' ? ' from reference' : '');
}

function formatChange(change, unit) {
  if (change.reportedChange !== null) return signed.format(change.reportedChange) + '% reported vs reference';
  if (change.percentagePoints !== null) return signed.format(change.percentagePoints) + ' percentage points';
  if (change.difference === null) return 'Change unavailable';
  const raw = signed.format(change.difference) + ' ' + unit;
  return change.percentChange === null ? raw : raw + ' (' + signed.format(change.percentChange) + '% vs baseline)';
}

function directionFor(meta, change) {
  const value = change.reportedChange ?? change.percentagePoints ?? change.difference;
  if (value === null) return 'Evidence gap';
  if (value === 0) return 'No change';
  if (!meta.direction) return 'Context needed';
  return value * meta.direction > 0 ? 'Favourable' : 'Unfavourable';
}

function evidenceButton(text, index) {
  const button = node('button', text);
  button.type = 'button';
  button.addEventListener('click', () => {
    openEvidence();
    el('evidence-' + index)?.focus();
  });
  return button;
}

function renderImpact() {
  const kpis = el('impact-kpis'), charts = el('bars');
  kpis.replaceChildren();
  charts.replaceChildren();
  for (const group of impactGroups) {
    const cards = node('div', '', 'finding-grid');
    comparison.results.forEach((item, index) => {
      const meta = impactMetadata(index);
      if (meta.group !== group) return;
      const card = node('article', '', 'impact-card');
      const list = node('ul', '');
      item.rows.slice(1).forEach((row, alternative) => {
        const change = item.changes[alternative];
        list.append(node('li', row.scenario + ' · ' + formatObservation(row, comparison.basis) + ' · ' + formatChange(change, row.unit)));
      });
      card.append(node('h3', meta.label), node('p', meta.thrust, 'quiet'),
        node('p', comparison.scenarios[0] + ' · ' + formatObservation(item.rows[0], comparison.basis), 'quiet'),
        list, evidenceButton('View evidence', index));
      cards.append(card);
    });
    if (cards.children.length) {
      const section = node('section', '', 'impact-group');
      section.append(node('h2', group), cards);
      kpis.append(section);
    }
  }
  comparison.results.forEach((item, index) => charts.append(renderTrend(item, index)));
}

function chartSeries(series, unit, label) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  const width = 760, height = 265, left = 94, right = 32, top = 20, bottom = 44;
  const start = Number(series[0].year), end = Number(series.at(-1).year);
  const x = year => start === end ? width / 2 : left + (Number(year) - start) / (end - start) * (width - left - right);
  const values = series.flatMap(item => item.results.rows.filter(row => row.value !== null).map(row => row.value));
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) { const pad = Math.abs(min) * 0.05 || 1; min -= pad; max += pad; }
  const y = value => top + (max - value) / (max - min) * (height - top - bottom);
  if (!Number.isFinite(max - min) || max === min) return null;
  function add(tag, attrs, text) {
    const item = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
    if (text) item.textContent = text;
    svg.append(item);
  }
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label + ' by reporting year, ' + unit);
  svg.style.width = '100%';
  for (let tick = 0; tick <= 4; tick++) {
    const value = min + (max - min) * tick / 4, py = y(value);
    add('line', { x1: left, x2: width - right, y1: py, y2: py, stroke: '#d4e5da' });
    add('text', { x: left - 8, y: py + 4, 'text-anchor': 'end', 'font-size': 13, fill: '#365747' }, fmt.format(value));
  }
  const ticks = series.filter(({ year }, index) => index === 0 || index === series.length - 1 ||
    (Number(year) - start >= 2 && end - Number(year) >= 2 && (Number(year) - start) % Math.max(2, Math.ceil((end - start) / 6)) === 0));
  for (const { year } of ticks) add('text', { x: x(year), y: height - 14, 'text-anchor': 'middle', 'font-size': 14, fill: '#365747' }, year);
  comparison.scenarios.forEach((scenario, index) => {
    let previous;
    const colour = seriesColours[index % seriesColours.length], dash = seriesDashes[index % seriesDashes.length];
    for (const { year, results } of series) {
      const value = results.rows[index].value;
      if (value === null) { previous = undefined; continue; }
      if (previous) {
        const skipsReportingYears = Number(year) - Number(previous.year) > 1;
        add('line', { x1: x(previous.year), x2: x(year), y1: y(previous.value), y2: y(value),
          stroke: colour, 'stroke-width': 2, 'stroke-dasharray': skipsReportingYears ? '16 7' : dash });
      }
      add('circle', { cx: x(year), cy: y(value), r: 4, fill: colour });
      previous = { year, value };
    }
  });
  return svg;
}

function renderTrend(item, index) {
  const meta = impactMetadata(index);
  const panel = node('section', '', 'panel');
  panel.id = 'indicator-chart-' + index;
  const heading = node('h2', meta.label);
  heading.tabIndex = -1;
  panel.append(heading, node('p', meta.period + ' · ' + meta.thrust, 'quiet'));
  const series = trends.map(entry => ({ year: entry.year, results: entry.results[index] }));
  const units = new Set(series.flatMap(entry => entry.results.rows.filter(row => row.value !== null).map(row => row.unit)));
  if (units.size === 1 && comparison.scenarios.length <= seriesColours.length) {
    const unit = [...units][0];
    const chart = chartSeries(series, unit, meta.label);
    if (chart) {
      const wrapper = node('div', '', 'chart-scroll');
      wrapper.append(chart);
      panel.append(wrapper);
      const legend = node('ul', '');
      comparison.scenarios.forEach((scenario, index) => {
        const label = node('li', scenario);
        label.style.color = seriesColours[index];
        legend.append(label);
      });
      panel.append(legend);
    }
  } else {
    const explanation = units.size > 1 ? 'A shared chart is unavailable because the horizon contains different units.' :
      units.size === 0 ? 'No observations are available for this selection.' : 'Use the reporting table to review more than six scenarios.';
    panel.append(node('p', explanation, 'quiet'));
  }
  const table = node('table', '', 'chart-table');
  const caption = node('caption', meta.label + ' · reported observations');
  const headings = node('tr', '');
  for (const label of ['Year', ...comparison.scenarios]) {
    const cell = node('th', label);
    cell.scope = 'col';
    headings.append(cell);
  }
  const head = node('thead', '');
  head.append(headings);
  const rows = node('tbody', '');
  for (const { year, results } of series) {
    const tr = node('tr', ''), th = node('th', year);
    th.scope = 'row';
    tr.append(th);
    for (const row of results.rows) tr.append(node('td', formatObservation(row, comparison.basis)));
    rows.append(tr);
  }
  table.append(caption, head, rows);
  const detail = node('details', ''), wrapper = node('div', '', 'chart-scroll');
  wrapper.append(table);
  detail.append(node('summary', 'View reported data table'), wrapper);
  panel.append(detail);
  return panel;
}

function openEvidence(focus = true) {
  openPage(5, focus);
  const trade = el('trade-offs'), evidence = el('evidence-results');
  trade.replaceChildren();
  evidence.replaceChildren();
  if (!comparison || !reviewed) {
    trade.append(node('p', 'Complete an impact assessment to review the trade-offs and evidence.'));
    return;
  }
  const first = trends[0], last = trends.at(-1);
  trade.append(node('p', 'Modelled changes against ' + comparison.scenarios[0] + ' · ' + comparison.year +
    '. Favourability reflects the stated objective for each indicator. Review the assumptions before drawing policy conclusions.'));
  for (const [alternative, scenario] of comparison.scenarios.slice(1).entries()) {
    const panel = node('section', '', 'panel');
    panel.append(node('h2', scenario));
    const favourable = [], adverse = [];
    for (const group of impactGroups) {
      const matches = comparison.results.map((item, index) => ({ item, index, meta: impactMetadata(index) }))
        .filter(({ meta }) => meta.group === group);
      if (!matches.length) continue;
      panel.append(node('h3', group));
      for (const { item, index, meta } of matches) {
        const value = item.changes[alternative], unit = item.rows[alternative + 1].unit;
        const direction = directionFor(meta, value);
        if (direction === 'Favourable') favourable.push(meta.label);
        if (direction === 'Unfavourable') adverse.push(meta.label);
        const entry = node('article', '', 'finding');
        const heading = node('strong', direction, 'direction');
        heading.dataset.kind = direction;
        entry.append(node('h4', meta.label), heading, node('p', formatChange(value, unit)));
        if (meta.rule) entry.append(node('p', meta.rule, 'quiet'));
        if (value.limitation) entry.append(node('p', value.limitation, 'quiet'));
        if (first.year !== last.year) {
          const start = first.results[index], end = last.results[index];
          const a = start.changes[alternative], b = end.changes[alternative];
          entry.append(node('p', 'Earlier · ' + first.year + ' · ' + formatChange(a, start.rows[alternative + 1].unit) +
            ' · ' + directionFor(meta, a) + ' | Later · ' + last.year + ' · ' + formatChange(b, end.rows[alternative + 1].unit) +
            ' · ' + directionFor(meta, b), 'quiet'));
        }
        entry.append(evidenceButton('Inspect evidence', index));
        panel.append(entry);
      }
    }
    const note = favourable.length && adverse.length ?
      'Competing objectives at ' + comparison.year + ' · favourable for ' + favourable.join(', ') + ' while unfavourable for ' + adverse.join(', ') + '.' :
      'Competing objectives require favourable and unfavourable signals with documented direction.';
    panel.append(node('p', note, 'quiet'));
    trade.append(panel);
  }
  evidence.append(node('h2', 'Evidence and assumptions'));
  comparison.results.forEach((item, index) => {
    const meta = impactMetadata(index), panel = node('section', '', 'panel');
    const title = node('h3', meta.label);
    title.id = 'evidence-' + index;
    title.tabIndex = -1;
    panel.append(title, node('p', 'Definition · ' + meta.definition), node('p', meta.thrust + ' · ' + meta.period, 'quiet'),
      node('p', 'Dataset · ' + el('dataset-label').textContent + (centralDataset ? ' · ' + centralDataset.source : ' · No catalogue version'), 'quiet'));
    const years = [...new Set([comparison.year, first.year, last.year])];
    for (const year of years) {
      const result = trends.find(entry => entry.year === year).results[index];
      const block = node('details', '');
      block.id = 'evidence-' + index + '-' + year;
      block.open = year === comparison.year;
      block.append(node('summary', year + (year === comparison.year ? ' · Reporting year' : ' · Horizon endpoint')));
      const grid = node('div', '', 'evidence-records');
      result.rows.forEach((row, i) => {
        const card = node('div', '');
        const scenarioDefinition = centralDataset?.scenarios?.find(item => item.name === row.scenario)?.definition;
        card.append(node('strong', row.scenario + (i === 0 ? ' · Baseline' : '')),
          node('p', formatObservation(row, comparison.basis)),
          node('p', row.source ? 'Source · ' + row.source : 'Source observation unavailable', 'quiet'),
          node('p', row.assumptions ? 'Assumptions · ' + row.assumptions : 'Assumptions not supplied', 'quiet'));
        if (scenarioDefinition) card.append(node('p', 'Scenario definition · ' + scenarioDefinition, 'quiet'));
        const limitation = result.changes[i - 1]?.limitation;
        if (limitation) card.append(node('p', 'Limitation · ' + limitation, 'quiet'));
        grid.append(card);
      });
      block.append(grid);
      panel.append(block);
    }
    evidence.append(panel);
  });
}
