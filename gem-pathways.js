'use strict';

// Presentation-only adapter: reuse the same source, indicator and comparison rules
// as the existing GEM analysis; never manufacture values or compatible baselines.
function makeGemPathways(dashboard, analysis) {
  const dimensions = ['Economic', 'Social', 'Environmental'];
  const stock = analysis.indicators.find(item => item.key === 'green-employment');
  const difference = analysis.indicators.find(item => item.key === 'additional-employment');
  const rows = dashboard.indicators.flatMap(item => item.key === 'jobs' ? [item, stock, difference] : [item]);
  const palette = ['#89939F', '#009E95', '#8247D5', '#3868A5', '#B16A32', '#387858'];
  function sources(workbook, currentPolicy, additionalRuns = []) {
    const all = dashboard.sources(workbook, currentPolicy, additionalRuns);
    const current = all.find(item => item.id === 'current-policy');
    const baseline = analysis.comparators(current, all).find(item => item.id === 'saved-bau');
    return [...all, ...(baseline ? [baseline] : [])].map((item, i) => ({
      ...item, color: item.id === 'saved-bau' ? palette[0] :
        item.id === 'current-policy' ? palette[1] : palette[2 + i % (palette.length - 2)]
    }));
  }
  function points(source, indicator) {
    // Gross new jobs are not present in the integrated source profile.
    if (indicator.key === 'jobs') return [];
    return analysis.series(source, indicator);
  }
  function years(selected) {
    return [...new Set(selected.flatMap(source => rows.flatMap(indicator =>
      points(source, indicator).filter(point => point.value != null).map(point => point.year))))].sort((a,b) => a-b);
  }
  function snapshot(selected, year) {
    return rows.map(indicator => ({
      indicator, cells: selected.map(source => ({source, point: points(source, indicator).find(point => point.year === year)}))
    }));
  }
  function comparison(selected, reference, year) {
    if (!reference) return [];
    return selected.filter(source => source.id !== reference.id).map(source => {
      // The existing source policy only permits embedded BAU and workbook run pairs.
      // The former is directional: Current Policy versus its saved BAU.
      const compatible = analysis.comparators(source, selected).find(item => item.id === reference.id);
      const paired = compatible ? analysis.results(source, compatible, analysis.indicators.filter(item => item.key !== 'additional-employment'), year).filter(row => row.delta) : [];
      return { source, reference, paired, compatible: Boolean(compatible), interpretation: compatible && paired.length ? analysis.crossOutcome(paired, compatible) : compatible ? 'No matched observations at this reporting year.' : 'No verified comparable pair for this reference.' };
    });
  }
  return { dimensions, rows, sources, points, years, snapshot, comparison };
}
if (typeof module !== 'undefined') module.exports = makeGemPathways(require('./policy-dashboard'), require('./gem-analysis'));

if (typeof document !== 'undefined') (() => {
  const analysis = makeGemAnalysis(GEM_POLICY_DASHBOARD);
  const model = makeGemPathways(GEM_POLICY_DASHBOARD, analysis);
  const controls = el('pathway-options'), year = el('pathway-year'), ref = el('pathway-reference'), focus = el('pathway-focus');
  let available = [], checked = new Set();
  const dimensionClass = value => value.toLowerCase();
  const selected = () => available.filter(item => checked.has(item.id));
  const format = analysis.value;
  options(focus, [['', 'All outcomes'], ...analysis.topics.map(topic => [topic.id, topic.label])]);
  function dot(source) {
    const mark = node('span', '', 'pathway-dot');
    mark.style.backgroundColor = source.color;
    mark.setAttribute('aria-hidden','true');
    return mark;
  }
  function updateOptions() {
    controls.replaceChildren();
    for (const source of available) {
      const label = node('label', '', 'pathway-choice');
      label.style.setProperty('--series', source.color);
      const input = document.createElement('input');
      input.type = 'checkbox'; input.checked = checked.has(source.id);
      input.addEventListener('change', () => {
        if (input.checked) checked.add(source.id); else checked.delete(source.id);
        refresh();
      });
      label.append(input, dot(source), node('span', source.name));
      controls.append(label);
    }
  }
  function refresh() {
    const current = selected(), priorYear = Number(year.value), priorRef = ref.value;
    const years = model.years(current);
    options(year, years.length ? years.map(y => [String(y), String(y)]) : [['','No years']]);
    if (years.length) year.value = years.includes(priorYear) ? String(priorYear) : String(years.includes(2030) ? 2030 : years.at(-1));
    year.disabled = !years.length;
    options(ref, [['','No reference'], ...current.map(source => [source.id, source.name])]);
    ref.value = current.some(source => source.id === priorRef) ? priorRef :
      current.find(source => source.id === 'saved-bau')?.id || '';
    render();
  }
  function renderTable(rows, current) {
    const table = el('pathway-table');
    const head = document.createElement('thead'), hr = document.createElement('tr');
    const metric = node('th', 'Indicator (unit)'); metric.scope = 'col'; hr.append(metric);
    for (const source of current) {
      const th = node('th', source.name); th.scope = 'col';
      th.style.borderTop = '4px solid ' + source.color; hr.append(th);
    }
    head.append(hr); table.replaceChildren(head);
    for (const dimension of model.dimensions) {
      const body = document.createElement('tbody'), category = document.createElement('tr');
      const heading = node('th', dimension); heading.scope = 'rowgroup'; heading.colSpan = current.length + 1;
      category.className = 'pathway-category ' + dimensionClass(dimension); category.append(heading); body.append(category);
      for (const {indicator, cells} of rows.filter(row => row.indicator.dimension === dimension)) {
        const tr = document.createElement('tr'), th = node('th', indicator.name);
        th.scope = 'row'; th.title = indicator.definition + (indicator.gap ? ' ' + indicator.gap : '');
        th.append(node('small', indicator.unit));
        tr.append(th);
        for (const {source,point} of cells) {
          const td = node('td', format(point));
          td.style.backgroundColor = source.color + '13';
          td.title = point?.value != null ? [point.type, analysis.sourceRef(point)].filter(Boolean).join(' · ') :
            point?.quality || indicator.gap || 'No value for this series and year.';
          tr.append(td);
        }
        body.append(tr);
      }
      table.append(body);
    }
  }
  function renderCharts(rows, current, activeFocus) {
    const container = el('pathway-charts'); container.replaceChildren();
    const stockAvailable = rows.find(row => row.indicator.key === 'green-employment')?.cells.some(cell => cell.point?.value != null);
    const base = ['gdp',stockAvailable ? 'green-employment' : 'additional-employment','energy'];
    const preferred = [...new Set([...(activeFocus?.keys || []), ...base])];
    const featured = preferred.map(key => rows.find(row => row.indicator.key === key)).filter(Boolean).slice(0,3);
    for (const {indicator, cells} of featured) {
      const block = node('div', '', 'pathway-chart');
      const title = node('h3', indicator.name); title.title = indicator.definition;
      title.append(node('small', indicator.unit)); block.append(title);
      const area = node('div', '', 'pathway-bars');
      const values = cells.map(cell => cell.point?.value).filter(Number.isFinite);
      const lo = Math.min(0, ...values), hi = Math.max(0, ...values), span = hi-lo || 1;
      for (const {source, point} of cells) {
        const line = node('div','','pathway-bar-row'), name = node('span',source.name,'pathway-bar-name');
        const track = node('div','','pathway-track'), value = node('strong',format(point),'pathway-value');
        if (point?.value != null) {
          const fill = node('span','','pathway-fill');
          fill.style.background = source.color;
          fill.style.left = ((Math.min(0,point.value)-lo)/span*100)+'%';
          fill.style.width = (Math.abs(point.value)/span*100)+'%';
          const zero = node('span','','pathway-zero'); zero.style.left = ((-lo)/span*100)+'%';
          track.append(zero,fill); track.title = source.name + ': ' + format(point) + ' ' + indicator.unit;
        } else track.classList.add('unavailable');
        line.append(name,track,value); area.append(line);
      }
      if (!values.length) area.append(node('p','No data for selected year.','quiet'));
      else area.append(node('div', format({value:lo}) + ' — ' + format({value:hi}) + ' ' + indicator.unit,'pathway-axis'));
      block.append(area); container.append(block);
    }
    const legend = el('pathway-legend'); legend.replaceChildren(...current.map(source => {
      const item = node('span',''); item.append(dot(source),node('span',source.name)); return item;
    }));
  }
  function render() {
    const current = selected(), reference = current.find(source => source.id === ref.value), reportingYear = Number(year.value);
    const rows = model.snapshot(current, reportingYear), activeFocus = analysis.focusFor(focus.value);
    el('pathway-status').textContent = !current.length ? 'Select at least one series.' :
      !year.value ? 'No available reporting years for this selection.' :
      current.length + ' series · ' + reportingYear + ' · Saved model results / reference series';
    renderTable(rows,current); renderCharts(rows,current,activeFocus);
    const insights = el('pathway-insight-body'); insights.replaceChildren();
    const comparisons = model.comparison(current,reference,reportingYear);
    if (!comparisons.length) insights.append(node('p','Select at least two series and a compatible reference to assess differences.'));
    const differenceRow = rows.find(row => row.indicator.key === 'additional-employment');
    for (const cell of differenceRow?.cells || []) {
      if (cell.point?.value == null) continue;
      insights.append(node('p',cell.source.name + ': ' + format(cell.point) + ' persons is the saved additional green employment versus embedded BAU, not gross jobs created or the total employment stock.'));
    }
    for (const item of comparisons) {
      const p = node('p',''); p.append(node('strong',item.source.name + ' vs ' + item.reference.name + ': '));
      const changes = item.paired.map(row => row.indicator.name + ' ' + analysis.difference(row.delta) +
        (row.delta.outcome === 'neutral' ? '' : ' (' + row.delta.outcome + ')'));
      p.append(document.createTextNode(changes.length ? changes.join('; ') + '. ' + item.interpretation : item.interpretation));
      insights.append(p);
    }
    const missing = rows.filter(row => current.length && row.cells.every(cell => cell.point?.value == null)).map(row => row.indicator.name);
    if (missing.length) insights.append(node('p','No selected value: ' + missing.join(', ') + '.', 'quiet'));
    if (activeFocus?.limit) insights.append(node('p',activeFocus.limit,'quiet'));
    insights.append(node('p','Model results are conditional on simulation assumptions; no causal impacts are inferred. Unmatched series are displayed for context only.', 'quiet'));
    el('pathway-sources').replaceChildren(...current.map(source => {
      const p = node('p',''); p.append(node('strong',source.name + ': '),document.createTextNode(analysis.sourceNotes(source))); return p;
    }));
    const definitions = document.createElement('dl');
    for (const {indicator} of rows) {
      definitions.append(node('dt',indicator.name + ' (' + indicator.unit + ')'),node('dd',indicator.definition + (indicator.gap ? ' ' + indicator.gap : '')));
    }
    el('pathway-sources').append(node('h3','Indicator definitions'),definitions);
  }
  for (const input of [year,ref,focus]) input.addEventListener('change',render);
  window.addEventListener('gem:datasets', event => {
    const previous = new Set(available.map(source => source.id));
    available = model.sources(event.detail.workbook,event.detail.currentPolicy,event.detail.additionalRuns);
    checked = new Set(available.filter(source => checked.has(source.id) || !previous.has(source.id)).map(source => source.id));
    el('pathway-empty').hidden = available.length > 0; el('pathway-ready').hidden = !available.length;
    updateOptions(); refresh();
  });
})();
