'use strict';

(() => {
  const input = el('gem-file');
  const view = el('gem-view');
  const indicator = el('gem-indicator');
  const run = el('gem-run');
  const status = el('gem-status');
  const results = el('gem-results');
  const format = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 4 });
  const { definitions, read } = GEM_REFERENCE;
  let series;
  let uploadId = 0;
  let referenceChoice = 'gdp';

  function drawChart(points) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 720 235');
    svg.setAttribute('aria-hidden', 'true');
    function add(tag, attributes, label = '') {
      const element = document.createElementNS(svg.namespaceURI, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      element.textContent = label;
      svg.append(element);
    }
    const values = points.flatMap(point => point.value === null ? [] : [point.value]);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const padding = (high - low || Math.abs(high) || 1) * 0.07;
    const lower = low - padding;
    const upper = high + padding;
    const first = points[0].year;
    const last = points.at(-1).year;
    const x = year => 92 + 604 * (year - first) / (last - first);
    const y = value => 198 - 176 * (value - lower) / (upper - lower);
    for (const level of [upper, (upper + lower) / 2, lower]) {
      add('line', { x1: 92, x2: 696, y1: y(level), y2: y(level), stroke: '#d4e0d8' });
      add('text', { x: 84, y: y(level) + 4, 'text-anchor': 'end' }, format.format(level));
    }
    for (const year of [first, Math.round((first + last) / 2), last]) {
      add('text', { x: x(year), y: 222, 'text-anchor': 'middle' }, year);
    }
    let previous;
    for (const point of points) {
      if (point.value === null) {
        previous = undefined;
        continue;
      }
      const projection = point.type === 'Workbook projection';
      const color = projection ? '#685477' : '#246249';
      if (previous) {
        const line = { x1: x(previous.year), y1: y(previous.value), x2: x(point.year), y2: y(point.value), stroke: color, 'stroke-width': 2 };
        if (projection) line['stroke-dasharray'] = '4 3';
        add('line', line);
      }
      add('circle', { cx: x(point.year), cy: y(point.value), r: 2.4, fill: color });
      previous = point;
    }
    const figure = el('gem-chart');
    figure.querySelector('svg')?.remove();
    figure.prepend(svg);
  }

  function render() {
    const showingRun = view.value === 'runs';
    const key = indicator.value;
    const definition = definitions[key];
    const selectedRun = series.runs.find(item => item.id === run.value);
    const points = showingRun ? selectedRun[key] : series.reference[key];
    const runNote = 'Run coverage includes the reference period. The projection cutoff has not been confirmed.';
    el('gem-title').textContent = definition.name + (showingRun ? ' · ' + selectedRun.id : '');
    el('gem-note').textContent = definition.note + (showingRun ? ' ' + runNote : '');
    el('gem-caption').textContent = definition.unit + (!showingRun && key === 'gdp' ? ' · dashed line: workbook projection' : '');
    el('gem-rows').replaceChildren(...points.map(point => {
      const value = point.quality || format.format(point.value);
      const row = document.createElement('tr');
      const year = node('th', point.year);
      year.scope = 'row';
      row.append(year, node('td', value), node('td', point.type), node('td', point.sheet + '!' + point.cell));
      return row;
    }));
    drawChart(points);
    results.hidden = false;
  }

  function switchView() {
    const showingRun = view.value === 'runs';
    el('gem-run-control').hidden = !showingRun;
    const keys = showingRun ? ['forest'] : Object.keys(definitions);
    options(indicator, keys.map(key => [key, definitions[key].name]));
    indicator.value = showingRun ? 'forest' : referenceChoice;
    render();
  }

  view.addEventListener('change', switchView);
  indicator.addEventListener('change', () => {
    if (view.value === 'reference') referenceChoice = indicator.value;
    render();
  });
  run.addEventListener('change', render);
  input.addEventListener('change', async () => {
    const version = ++uploadId;
    results.hidden = true;
    series = undefined;
    status.textContent = '';
    const file = input.files[0];
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 2_000_000) {
      status.textContent = 'Choose the Reference mode .xlsx workbook under 2 MB.';
      return;
    }
    status.textContent = 'Reading workbook…';
    try {
      const [xlsx, bytes] = await Promise.all([loadExcelLibrary(), file.arrayBuffer()]);
      if (version !== uploadId) return;
      series = read(xlsx.read(bytes, { type: 'array', sheets: ['data', 'growth of biomass'] }));
      view.value = 'reference';
      referenceChoice = 'gdp';
      options(run, series.runs.map(item => [item.id, item.id]));
      switchView();
      status.textContent = 'Loaded ' + file.name + '.';
    } catch (error) {
      if (version === uploadId) status.textContent = error.message || 'Could not read the workbook.';
    }
  });
})();
