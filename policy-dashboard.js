'use strict';

const GEM_POLICY_DASHBOARD = (() => {
  const indicators = [
    { key: 'gdp', dimension: 'Economic', name: 'GDP Growth', unit: '% per year', direction: 1,
      definition: 'Year-on-year change in real gross domestic product.' },
    { key: 'jobs', dimension: 'Economic', name: 'Green Jobs Created', unit: 'Jobs per year', direction: 1,
      definition: 'New green jobs created during the reporting year. The saved model output measures green employment in persons.',
      gap: 'Gross job creation is unavailable.' },
    { key: 'wages', dimension: 'Social', name: 'Median Wages of the Bottom 10%', unit: 'Unit to confirm',
      definition: 'Median wage within the lowest tenth of the agreed population. The ranking and pay basis need confirmation.',
      gap: 'No bottom-decile wage series.' },
    { key: 'pakw', dimension: 'Social', name: 'Percentage of Households Below PAKW', unit: '% of households',
      definition: 'Share of eligible households below their applicable Perbelanjaan Asas Kehidupan Wajar threshold.',
      gap: 'No household-level PAKW series.' },
    { key: 'extraction', dimension: 'Environmental', name: 'Natural Resources Extraction per Capita', unit: 'Unit to confirm',
      definition: 'Annual domestic extraction of an agreed resource basket divided by resident population.',
      gap: 'No approved combined extraction series.' },
    { key: 'energy', dimension: 'Environmental', name: 'Energy Intensity', unit: 'TJ per million LCU', direction: -1,
      definition: 'Normalized energy demand, including non-energy use, per million local currency units of real GDP.' },
    { key: 'river', dimension: 'Environmental', name: 'River Water Safety Level', unit: 'Metric to confirm',
      definition: 'River water quality against the agreed safety classification or compliance threshold.',
      gap: 'No river-water safety series.' },
    { key: 'forest', dimension: 'Environmental', name: 'Forest Cover', unit: 'ha', direction: 1,
      definition: 'Area classified as forest in the GEM model.' },
  ];
  const keys = ['gdp', 'energy', 'forest', 'employment'];

  function sources(workbook, currentPolicy, additionalRuns = []) {
    const result = [];
    if (currentPolicy) result.push({ id: 'current-policy', name: currentPolicy.id, kind: 'run', data: currentPolicy });
    for (const run of additionalRuns) result.push({ id: 'imported-run:' + run.id, name: run.id, kind: 'run', data: run });
    for (const run of workbook?.runs || []) result.push({ id: 'workbook-run:' + run.id, name: run.id, kind: 'run', data: run });
    if (workbook) result.push({ id: 'reference-workbook', name: 'Reference workbook series', kind: 'reference', data: workbook.reference });
    return result;
  }

  function years(source) {
    return [...new Set(keys.flatMap(key => (source?.data[key] || []).filter(point => point.value !== null).map(point => point.year)))]
      .sort((a, b) => a - b);
  }

  function series(source, indicator) {
    if (!source) return { points: [], baseline: [] };
    const { data } = source;
    if (indicator.key !== 'jobs') return { points: data[indicator.key] || [], baseline: [] };
    if (!data.employment?.length) return { points: [], baseline: [] };
    const pair = data.employmentComparison;
    if (!pair) return { points: data.employment, baseline: [], related: 'Additional green employment vs BAU', unit: 'Persons' };
    return {
      points: data.employment.map((point, index) => ({ ...point, value: pair.current[index].value,
        source: { ...point.source, modelVariable: 'Total green jobs' } })),
      baseline: data.employment.map((point, index) => ({ ...point, value: pair.baseline[index].value,
        source: { ...point.source, modelVariable: 'baseline green jobs' } })),
      reportedDifference: data.employment,
      related: 'Green employment stock', unit: 'Persons',
    };
  }

  function compare(indicator, unit, selected, baseline, reported) {
    if (selected?.value == null || baseline?.value == null) return null;
    const raw = reported?.value ?? selected.value - baseline.value;
    const scale = unit.startsWith('%') ? 'percentage points' : unit;
    const relative = scale !== 'percentage points' && baseline.value > 0 ? raw / baseline.value * 100 : null;
    const outcome = (!indicator.direction || raw === 0) ? 'neutral' : raw * indicator.direction > 0 ? 'favourable' : 'unfavourable';
    return { raw, scale, relative, outcome };
  }

  function detailFor(indicator, source, selectedYear) {
    const data = series(source, indicator);
    const unit = data.unit || indicator.unit;
    const selected = data.points.find(point => point.year === selectedYear);
    const baselinePoint = data.baseline.find(point => point.year === selectedYear);
    const delta = compare(indicator, unit, selected, baselinePoint, data.reportedDifference?.find(point => point.year === selectedYear));
    return { ...data, unit, selected, baselinePoint, delta };
  }

  function comparisonRows(source, year) {
    if (source?.id !== 'current-policy') return [];
    return indicators.flatMap(indicator => {
      const view = detailFor(indicator, source, year);
      const label = { name: indicator.name, dimension: indicator.dimension, unit: indicator.unit };
      if (!view.related) return [{ ...label, ...view }];
      const gap = { ...label, gap: indicator.gap };
      return source.data.employmentComparison ? [gap, {
        ...view, name: view.related, dimension: indicator.dimension, relatedRow: true,
      }] : [gap];
    });
  }

  function insightFor(rows) {
    return {
      verified: rows.filter(row => row.delta),
      withoutBaseline: rows.filter(row => !row.delta && row.selected?.value != null),
      withoutCurrent: rows.filter(row => row.selected?.value == null),
    };
  }

  // Keep real year endpoints and choose readable, calendar-aligned intermediate ticks.
  function trendYearTicks(first, last) {
    if (first === last) return [first];
    const span = last - first;
    const target = span / 5;
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, target)));
    const step = [1, 2, 5, 10].map(value => value * magnitude).find(value => value >= target);
    const ticks = [first];
    for (let year = Math.ceil(first / step) * step; year < last; year += step) {
      if (year - first >= step * 0.6 && last - year >= step * 0.6) ticks.push(year);
    }
    return [...ticks, last];
  }

  return { indicators, sources, years, series, compare, detailFor, comparisonRows, insightFor, trendYearTicks };
})();

if (typeof module !== 'undefined') module.exports = GEM_POLICY_DASHBOARD;

if (typeof document !== 'undefined') (() => {
  const { indicators, sources, years, compare, detailFor, comparisonRows, insightFor } = GEM_POLICY_DASHBOARD;
  const scenario = el('policy-scenario');
  const year = el('policy-year');
  const group = el('policy-groups');
  const detail = el('policy-detail');
  const format = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  let available = [];
  let active = 'gdp';

  function sourceText(point) {
    const input = point?.source;
    if (!input) return '';
    const coordinate = input.worksheet ? input.worksheet + '!' + input.cell : 'saved time ' +
      [input.previousSavedTime, input.savedTime].filter(item => item !== undefined).join(' → ');
    return [input.file, coordinate, input.modelVariable].join(' · ');
  }

  function chart(points, baseline, selectedYear, large, unit = '') {
    const drawable = [...points, ...baseline].filter(point => point.value !== null);
    if (!drawable.length) return node('span', 'No trend data', 'policy-empty-trend');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const width = large ? 600 : 210;
    const height = large ? 204 : 36;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('aria-hidden', 'true');
    const first = Math.min(...drawable.map(point => point.year));
    const last = Math.max(...drawable.map(point => point.year));
    const low = Math.min(...drawable.map(point => point.value));
    const high = Math.max(...drawable.map(point => point.value));
    const levels = [...new Set([high, (high + low) / 2, low])];
    const left = large ? Math.max(66, ...levels.map(value => format.format(value).length * 9 + 14)) : 4;
    const right = width - (large ? 35 : 10);
    const padding = large ? (high - low || Math.abs(high) || 1) * 0.07 : 0;
    const lower = low - padding;
    const upper = high + padding;
    const top = large ? 24 : 4;
    const bottom = height - (large ? 32 : 4);
    const x = value => first === last ? (left + right) / 2 : left + (right - left) * (value - first) / (last - first);
    const y = value => upper === lower ? (top + bottom) / 2 : bottom - (bottom - top) * (value - lower) / (upper - lower);
    function mark(tag, attrs, label) {
      const item = document.createElementNS(svg.namespaceURI, tag);
      Object.entries(attrs).forEach(([key, value]) => item.setAttribute(key, value));
      if (label !== undefined) item.textContent = label;
      svg.append(item);
    }
    if (large) {
      if (unit) mark('text', { x: left, y: 12, class: 'policy-axis-unit' }, unit);
      for (const value of levels) {
        mark('line', { x1: left, x2: right, y1: y(value), y2: y(value), class: 'policy-gridline' });
        mark('text', { x: left - 7, y: y(value) + 3, 'text-anchor': 'end' }, format.format(value));
      }
      for (const tick of GEM_POLICY_DASHBOARD.trendYearTicks(first, last)) {
        mark('text', { x: x(tick), y: height - 8, 'text-anchor': 'middle' }, tick);
      }
    }
    for (const [values, style] of [[baseline, 'baseline'], [points, 'selected']]) {
      let previous;
      for (const point of values) {
        if (point.value === null) { previous = undefined; continue; }
        const className = 'policy-series ' + style + (point.type === 'Workbook projection' ? ' projection' : '');
        if (previous) mark('line', { x1: x(previous.year), y1: y(previous.value), x2: x(point.year), y2: y(point.value), class: className });
        if (point.year === selectedYear || drawable.length === 1) {
          mark('circle', { cx: x(point.year), cy: y(point.value), r: large ? 4 : 3, class: className });
        }
        previous = point;
      }
    }
    return svg;
  }

  GEM_POLICY_DASHBOARD.chart = chart;

  function number(point) { return point?.value == null ? '—' : format.format(point.value); }

  function differenceText(delta) {
    return signed.format(delta.raw) + ' ' + delta.scale + (delta.relative === null ? '' : ' · ' + signed.format(delta.relative) + '%');
  }

  function cardFor(indicator, source, selectedYear) {
    const view = detailFor(indicator, source, selectedYear);
    const card = node('button', '', 'policy-card');
    card.type = 'button';
    card.dataset.indicator = indicator.key;
    card.setAttribute('aria-pressed', String(active === indicator.key));
    card.addEventListener('click', () => {
      active = indicator.key;
      render();
      el('policy-detail-title').focus({ preventScroll: true });
      detail.scrollIntoView({ block: 'nearest' });
    });
    const unit = node('span', view.related ? view.related + ' · ' + view.unit.toLowerCase() : indicator.unit, 'policy-unit');
    card.append(node('span', indicator.name, 'policy-card-name'), unit);
    if (view.related) {
      card.append(node('span', indicator.gap, 'policy-card-gap'));
    }
    card.append(node('strong', number(view.selected), 'policy-number'));
    const sub = view.delta ? 'Saved BAU ' + number(view.baselinePoint) :
      (view.selected?.value != null ? view.selected.type : view.selected?.quality || indicator.gap || 'No data for this selection');
    card.append(node('span', sub, 'policy-card-sub'));
    if (view.delta) {
      const change = node('span', differenceText(view.delta), 'policy-delta');
      change.dataset.outcome = view.delta.outcome;
      card.append(change);
    }
    card.append(chart(view.points, view.baseline, selectedYear, false));
    return card;
  }

  function renderDetail(indicator, source, selectedYear) {
    const view = detailFor(indicator, source, selectedYear);
    el('policy-detail-title').textContent = view.related || indicator.name;
    el('policy-definition').textContent = indicator.definition;
    el('policy-detail-unit').textContent = view.related ? view.unit + ' · related model evidence' : view.unit;
    el('policy-detail-chart').replaceChildren(chart(view.points, view.baseline, selectedYear, true, view.unit));
    el('policy-detail-gap').textContent = view.related ? indicator.gap :
      !view.points.length ? indicator.gap || (source ? 'This series has no values for the indicator.' :
        'Load a GEM dataset to see available results.') : '';
    const value = view.selected?.value;
    el('policy-detail-scope').textContent = value == null ? (view.selected?.quality || 'No value for this selection') :
      [source.name, selectedYear, view.selected.type].join(' · ');
    el('policy-detail-source').textContent = sourceText(view.selected);
    el('policy-baseline-source').textContent = view.baselinePoint ? 'Saved BAU · ' + sourceText(view.baselinePoint) : '';
    el('policy-baseline-legend').hidden = !view.baseline.length;
    el('policy-selected-legend').hidden = !view.points.length;
    el('policy-projection-legend').hidden = !view.points.some(point => point.type === 'Workbook projection');
    el('policy-detail-values').replaceChildren();
    for (const point of view.points) {
      const b = view.baseline.find(item => item.year === point.year);
      const delta = compare(indicator, view.unit, point, b, view.reportedDifference?.find(item => item.year === point.year));
      const row = document.createElement('tr');
      const heading = node('th', point.year);
      heading.scope = 'row';
      row.append(heading, node('td', number(point)), node('td', number(b)),
        node('td', delta ? differenceText(delta) : '—'), node('td', point.quality || point.type), node('td', sourceText(point)));
      if (point.year === selectedYear) row.className = 'policy-active-year';
      el('policy-detail-values').append(row);
    }
    el('policy-detail-table').hidden = !view.points.length;
  }

  function renderComparison(rows, selectedYear) {
    el('policy-comparison').hidden = !rows.length;
    if (!rows.length) return;
    el('policy-comparison-year').textContent = selectedYear;
    for (const dimension of ['Economic', 'Social', 'Environmental']) {
      const section = el('policy-comparison-' + dimension.toLowerCase());
      const bands = rows.filter(row => row.dimension === dimension).map(row => {
        const line = document.createElement('tr');
        if (row.relatedRow) line.className = 'policy-related-row';
        const title = node('th', row.name);
        title.scope = 'row';
        title.append(node('span', row.unit + (row.relatedRow ? ' · related measure' : ''), 'policy-table-unit'));
        if (row.gap) title.append(node('span', row.gap, 'policy-table-unit'));
        const current = node('td', number(row.selected));
        const bau = node('td', number(row.baselinePoint));
        const difference = node('td', row.delta ? differenceText(row.delta) : '—');
        if (!row.selected || row.selected.value === null) current.className = 'policy-table-gap';
        if (!row.baselinePoint || row.baselinePoint.value === null) bau.className = 'policy-table-gap';
        if (row.delta) difference.dataset.outcome = row.delta.outcome;
        else difference.className = 'policy-table-gap';
        line.append(title, current, bau, difference);
        return line;
      });
      section.replaceChildren(section.rows[0], ...bands);
    }
  }

  function renderInsight(rows, selectedYear) {
    el('policy-insight').hidden = !rows.length;
    if (!rows.length) return;
    const { verified, withoutBaseline, withoutCurrent } = insightFor(rows);
    const summary = el('policy-insight-summary');
    summary.replaceChildren();
    if (!verified.length) {
      summary.append(node('p', 'No verified Current Policy–BAU differences for ' + selectedYear + '.'));
    }
    for (const row of verified) {
      const delta = row.delta;
      const unit = delta.scale.toLowerCase();
      const direction = delta.raw === 0 ? 'at the same level as saved BAU' :
        format.format(Math.abs(delta.raw)) + ' ' + unit + (delta.raw > 0 ? ' above' : ' below') + ' saved BAU';
      const relative = delta.relative === null || delta.raw === 0 ? '' :
        ' (' + signed.format(delta.relative) + '%)';
      const line = node('p', '');
      line.append(node('strong', row.name), document.createTextNode(' in ' + selectedYear + ' is '));
      const change = node('strong', direction + relative, 'policy-insight-delta');
      change.dataset.outcome = delta.outcome;
      line.append(change, document.createTextNode('.'));
      summary.append(line);
    }
    el('policy-insight-limit').textContent = verified.length === 1 ?
      'Only one measure has a verified pair, so a cross-indicator trade-off cannot be assessed.' : '';
    const gaps = el('policy-insight-gaps');
    gaps.replaceChildren();
    for (const [label, list] of [
      ['BAU gaps', withoutBaseline],
      ['Current Policy gaps', withoutCurrent],
    ]) {
      if (!list.length) continue;
      const line = node('p', '');
      line.append(node('strong', label), document.createTextNode(' · ' + list.map(row => row.name).join(', ') + '.'));
      gaps.append(line);
    }
  }

  function render() {
    const source = available.find(item => item.id === scenario.value);
    const selectedYear = Number(year.value);
    group.replaceChildren();
    for (const dimension of ['Economic', 'Social', 'Environmental']) {
      const section = node('section', '', 'policy-group');
      section.dataset.dimension = dimension.toLowerCase();
      const title = node('h2', dimension);
      title.id = 'policy-group-' + section.dataset.dimension;
      section.setAttribute('aria-labelledby', title.id);
      const cards = node('div', '', 'policy-cards');
      cards.append(...indicators.filter(item => item.dimension === dimension).map(item => cardFor(item, source, selectedYear)));
      section.append(title, cards);
      group.append(section);
    }
    el('policy-scope-status').textContent = !source ? 'Load a verified workbook or named run to see available values.' :
      source.kind === 'reference' ? 'Reference series · workbook projections shown where identified' :
        'Saved model results · years are reporting years';
    el('policy-baseline-status').textContent = source?.data.employmentComparison ?
      'Saved BAU available for green employment' : 'No paired baseline for this selection';
    el('policy-header-scope').textContent = source ? source.name + ' · ' + selectedYear : 'No GEM source loaded';
    const comparison = comparisonRows(source, selectedYear);
    renderComparison(comparison, selectedYear);
    renderInsight(comparison, selectedYear);
    renderDetail(indicators.find(item => item.key === active), source, selectedYear);
  }

  function setYears(preferred) {
    const source = available.find(item => item.id === scenario.value);
    const coverage = years(source);
    options(year, coverage.length ? coverage.map(item => [String(item), String(item)]) : [['', 'No years loaded']]);
    year.disabled = !coverage.length;
    if (coverage.length) year.value = coverage.includes(preferred) ? preferred :
      source.kind === 'run' && coverage.includes(2030) ? 2030 : coverage.at(-1);
    render();
  }

  scenario.addEventListener('change', () => setYears(Number(year.value)));
  year.addEventListener('change', render);
  window.addEventListener('gem:datasets', event => {
    const previousSource = scenario.value;
    available = sources(event.detail.workbook, event.detail.currentPolicy, event.detail.additionalRuns);
    options(scenario, available.length ? available.map(item => [item.id, item.name]) : [['', 'No dataset loaded']]);
    scenario.disabled = !available.length;
    if (available.some(item => item.id === previousSource)) scenario.value = previousSource;
    else if (available[0]) scenario.value = available[0].id;
    setYears(Number(year.value));
  });
  setYears(NaN);
})();

