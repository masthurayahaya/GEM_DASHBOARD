'use strict';

(() => {
  const input = el('gem-file');
  const runInput = el('gem-run-file');
  const view = el('gem-view');
  const indicator = el('gem-indicator');
  const run = el('gem-run');
  const status = el('gem-status');
  const results = el('gem-results');
  const format = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 4 });
  const { definitions, read, runDefinitions, readRun } = GEM_REFERENCE;
  let workbook;
  let currentPolicy;
  let additionalRuns = [];
  let defaultLoading = false;
  let defaultLoaded = false;
  const localKey = 'gem-saved-run-packets-v1';
  let savedPackets = [];
  let referenceChoice = 'gdp';

  const runs = () => [...(workbook?.runs || []), ...(currentPolicy ? [currentPolicy] : []), ...additionalRuns];
  const publish = () => window.dispatchEvent(new CustomEvent('gem:datasets', { detail: { workbook, currentPolicy, additionalRuns } }));

  function sourceLabel(source) {
    const coordinate = source.worksheet ? source.worksheet + '!' + source.cell :
      [source.previousSavedTime, source.savedTime].filter(time => time !== undefined).join(' → ');
    return [source.file, coordinate, source.modelVariable].join(' · ');
  }

  function drawChart(figure, points, { showBauLine = false, extent } = {}) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 720 235');
    svg.setAttribute('aria-hidden', 'true');
    function add(tag, attributes, label = '') {
      const element = document.createElementNS(svg.namespaceURI, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      element.textContent = label;
      svg.append(element);
    }
    const values = extent || points.flatMap(point => point.value === null ? [] : [point.value]);
    const low = showBauLine ? Math.min(0, ...values) : Math.min(...values);
    const high = showBauLine ? Math.max(0, ...values) : Math.max(...values);
    const padding = (high - low || Math.abs(high) || 1) * 0.07;
    const lower = low - padding;
    const upper = high + padding;
    const first = points[0].year;
    const last = points.at(-1).year;
    const left = Math.max(92, ...[lower, upper, (lower + upper) / 2].map(value => format.format(value).length * 9 + 14));
    const right = 680;
    const x = year => first === last ? (left + right) / 2 : left + (right - left) * (year - first) / (last - first);
    const y = value => 198 - 176 * (value - lower) / (upper - lower);
    for (const level of [upper, (upper + lower) / 2, lower]) {
      add('line', { x1: left, x2: right, y1: y(level), y2: y(level), stroke: '#d4e0d8' });
      add('text', { x: left - 8, y: y(level) + 4, 'text-anchor': 'end' }, format.format(level));
    }
    for (const year of GEM_POLICY_DASHBOARD.trendYearTicks(first, last)) {
      add('text', { x: x(year), y: 222, 'text-anchor': 'middle' }, year);
    }
    if (showBauLine) {
      add('line', { x1: left, x2: right, y1: y(0), y2: y(0), stroke: '#685477', 'stroke-dasharray': '4 3' });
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
    figure.querySelector('svg')?.remove();
    figure.prepend(svg);
  }

  function render() {
    const showingRun = view.value === 'runs';
    const key = indicator.value;
    const selectedRun = showingRun ? runs().find(item => item.id === run.value) : undefined;
    const points = selectedRun ? selectedRun[key] : workbook.reference[key];
    const definition = selectedRun?.model ? runDefinitions[key] : definitions[key];
    const comparison = key === 'employment' ? selectedRun?.employmentComparison : undefined;
    const employmentNote = key === 'employment' && !comparison
      ? ' Only the saved difference is included in this import.' : '';
    const runNote = selectedRun?.model
      ? ' Model: ' + selectedRun.model + '. ' + selectedRun.annualSampling
      : selectedRun ? ' Run coverage includes the reference period. The projection cutoff has not been confirmed.' : '';
    el('gem-title').textContent = definition.name + (selectedRun ? ' · ' + selectedRun.id : '');
    el('gem-note').textContent = definition.note + employmentNote + runNote;
    el('gem-employment-comparison').hidden = !comparison;
    el('gem-current-heading').hidden = !comparison;
    el('gem-baseline-heading').hidden = !comparison;
    el('gem-value-heading').textContent = comparison ? 'Saved difference (persons)' : 'Value';
    el('gem-caption').textContent = definition.unit +
      (!showingRun && key === 'gdp' ? ' · dashed line: workbook projection' : '') +
      (key === 'employment' ? ' · dashed line: no difference from BAU' : '');
    el('gem-rows').replaceChildren(...points.map((point, index) => {
      const value = point.quality || format.format(point.value);
      const row = document.createElement('tr');
      const year = node('th', point.year);
      year.scope = 'row';
      row.append(year);
      if (comparison) {
        row.append(node('td', format.format(comparison.current[index].value)),
          node('td', format.format(comparison.baseline[index].value)));
      }
      row.append(node('td', value), node('td', point.type), node('td', sourceLabel(point.source)));
      return row;
    }));
    if (comparison) {
      const extent = [...comparison.current, ...comparison.baseline].map(point => point.value);
      drawChart(el('gem-current-employment'), comparison.current, { extent });
      drawChart(el('gem-baseline-employment'), comparison.baseline, { extent });
    }
    drawChart(el('gem-chart'), points, { showBauLine: key === 'employment' });
    results.hidden = false;
  }

  function switchView() {
    const showingRun = view.value === 'runs';
    el('gem-run-control').hidden = !showingRun;
    const previousChoice = showingRun ? indicator.value : referenceChoice;
    const selected = showingRun ? runs().find(item => item.id === run.value) : workbook.reference;
    const labels = selected.model ? runDefinitions : definitions;
    const keys = Object.keys(labels).filter(key => Object.hasOwn(selected, key));
    options(indicator, keys.map(key => [key, labels[key].name]));
    indicator.value = keys.includes(previousChoice) ? previousChoice : keys[0];
    render();
  }

  function syncView(preferred = view.value, preferredRun = run.value) {
    const availableRuns = runs();
    const views = [];
    if (workbook) views.push(['reference', 'Reference workbook series']);
    if (availableRuns.length) views.push(['runs', 'Named model runs']);
    if (!views.length) {
      results.hidden = true;
      return;
    }
    options(view, views);
    if (views.some(([value]) => value === preferred)) view.value = preferred;
    options(run, availableRuns.map(item => [item.id, item.id]));
    if (availableRuns.some(item => item.id === preferredRun)) run.value = preferredRun;
    switchView();
  }

  view.addEventListener('change', switchView);
  indicator.addEventListener('change', () => {
    if (view.value === 'reference') referenceChoice = indicator.value;
    render();
  });
  run.addEventListener('change', switchView);
  for (const button of document.querySelectorAll('[data-gem-indicator]')) {
    button.addEventListener('click', () => {
      const key = button.dataset.gemIndicator;
      if (key === 'employment' && currentPolicy?.employment) {
        syncView('runs', currentPolicy.id);
      } else if (workbook?.reference[key]) {
        referenceChoice = key;
        syncView('reference');
      } else if (currentPolicy?.[key]) {
        syncView('runs', currentPolicy.id);
      }
      if ([...indicator.options].some(option => option.value === key)) {
        indicator.value = key;
        render();
      }
    });
  }

  function watchFile(input, status, extension, label, readFile, update, show) {
    let uploadId = 0;
    input.addEventListener('change', async () => {
      const version = ++uploadId;
      status.textContent = '';
      const file = input.files[0];
      if (!file) {
        if (input !== runInput) update(undefined);
        syncView();
        publish();
        return;
      }
      if (!file.name.toLowerCase().endsWith(extension) || file.size > 2_000_000) {
        status.textContent = 'Choose the ' + label + ' under 2 MB.';
        return;
      }
      status.textContent = 'Reading ' + label + '…';
      try {
        const loaded = await readFile(file);
        if (version !== uploadId) return;
        update(loaded);
        show(loaded);
        publish();
        status.textContent = 'Loaded ' + file.name + '.' +
          (loaded.observations ? ' ' + loaded.observations.length + ' observations, ' + loaded.issues.length + ' with a data gap or cell error.' : '');
      } catch (error) {
        if (version === uploadId) status.textContent = error.message || 'Could not read the ' + label + '.';
      }
    });
  }

  watchFile(input, status, '.xlsx', 'Reference mode workbook', async file => {
    const [xlsx, bytes] = await Promise.all([loadExcelLibrary(), file.arrayBuffer()]);
    return read(xlsx.read(bytes, { type: 'array', sheets: ['data', 'growth of biomass'] }), file.name);
  }, loaded => { workbook = loaded; }, () => syncView('reference'));

  watchFile(runInput, el('gem-run-status'), '.json', 'named model run file', async file => {
    const packet = JSON.parse(await file.text());
    const loaded = readRun(packet);
    return { loaded, packet };
  }, ({loaded, packet}) => {
    if (workbook?.runs?.some(run => run.id === loaded.id)) throw Error('This name is already used by a workbook run.');
    if (currentPolicy?.id === loaded.id) {
      if (currentPolicy.sourceSha256 !== loaded.sourceSha256) throw Error('This name is already used by the loaded model run. Give the new run a unique name.');
      return;
    }
    if (additionalRuns.some(run => run.id === loaded.id && run.sourceSha256 !== loaded.sourceSha256)) throw Error('Give the new run a unique name.');
    if (!currentPolicy) currentPolicy = loaded;
    else if (!additionalRuns.some(run => run.id === loaded.id)) additionalRuns = [...additionalRuns, loaded];
    if (el('gem-remember-run').checked) {
      savedPackets = [...savedPackets.filter(item => item.run !== packet.run), packet];
      try { localStorage.setItem(localKey, JSON.stringify(savedPackets)); el('gem-forget-runs').hidden = false; } catch { el('gem-default-overview-status').textContent = 'Imported run is available now, but the browser could not remember it.'; }
    }
  }, ({loaded}) => {
    indicator.value = 'gdp';
    syncView('runs', loaded.id);
  });
  function defaultStatus(message, retry = false) {
    el('gem-default-status').textContent = message;
    el('gem-default-overview-status').textContent = message;
    el('gem-default-retry').hidden = !retry;
    if (!runs().length && !workbook) el('pathway-empty').textContent = message;
  }
  async function loadDefault() {
    if (defaultLoading || defaultLoaded) return;
    defaultLoading = true;
    defaultStatus('Loading configured GEM results…');
    try {
      const response = await fetch('/api/gem-default-run', { cache: 'no-store' });
      if (response.status === 404) {
        defaultStatus(currentPolicy ? 'Loaded model runs from this browser session. No hosted default is configured.' : 'No default run configured. Load a Reference mode workbook or a saved run in Data & Sources.');
        return;
      }
      if (!response.ok) throw Error('Default dataset could not be loaded.');
      const loaded = readRun(await response.json());
      if (currentPolicy && currentPolicy.id !== loaded.id) additionalRuns = [currentPolicy, ...additionalRuns];
      currentPolicy = loaded;
      additionalRuns = additionalRuns.filter(item => item.id !== loaded.id);
      defaultLoaded = true;
      syncView('runs', currentPolicy.id);
      publish();
      defaultStatus('Loaded default: ' + loaded.id + ' · ' + loaded.source + ' · ' + loaded.gdp.length + ' reporting years.');
    } catch {
      defaultStatus('Could not load the default GEM run. Retry or upload a saved run in Data & Sources.', true);
    } finally {
      defaultLoading = false;
    }
  }
  el('gem-default-retry').addEventListener('click', loadDefault);
  el('gem-forget-runs').addEventListener('click', () => {
    try { localStorage.removeItem(localKey); } catch { /* local storage may be disabled */ }
    savedPackets = [];
    el('gem-forget-runs').hidden = true;
    el('gem-remember-run').checked = false;
    el('gem-run-status').textContent = 'Browser copy removed. Currently loaded runs remain available in this session.';
  });
  try {
    const stored = JSON.parse(localStorage.getItem(localKey) || '[]');
    if (Array.isArray(stored)) {
      for (const packet of stored) {
        try {
          const loaded = readRun(packet);
          if (!runs().some(run => run.id === loaded.id)) {
            savedPackets.push(packet);
            if (!currentPolicy) currentPolicy = loaded; else additionalRuns.push(loaded);
          }
        } catch { /* corrupted or incompatible saved packet is ignored */ }
      }
      if (currentPolicy) {
        el('gem-forget-runs').hidden = false;
        el('gem-remember-run').checked = true;
        syncView('runs', currentPolicy.id);
        publish();
      }
    }
  } catch { /* storage is optional */ }
  loadDefault();
})();

