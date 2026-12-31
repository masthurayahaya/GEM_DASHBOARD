'use strict';

function makeGemAnalysis(dashboard) {
  const primary = dashboard.indicators.filter(indicator => ['gdp', 'energy', 'forest'].includes(indicator.key));
  const jobDirection = dashboard.indicators.find(indicator => indicator.key === 'jobs').direction;
  const indicators = [
    primary[0],
    { key: 'green-employment', name: 'Green employment stock', dimension: 'Economic', unit: 'Persons',
      direction: jobDirection, definition: 'Modelled employment summed across the GEM green activity groups. This is an employment level.' },
    { key: 'additional-employment', name: 'Additional Green Employment vs BAU', dimension: 'Economic', unit: 'Persons',
      definition: 'Saved GEM difference between Current Policy and its embedded BAU green-employment stock at the same time.' },
    ...primary.slice(1),
  ];
  const format = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  const topics = [
    { id: 'employment', label: 'Green employment', question: 'How does green employment under Current Policy compare with saved BAU?',
      keys: ['green-employment', 'additional-employment'], source: 'current-policy',
      comparator: 'saved-bau', limit: 'Employment stock and its difference from BAU do not measure gross job creation.' },
    { id: 'growth', label: 'Economic growth', question: 'What does the GEM series show about annual real GDP growth?',
      keys: ['gdp'], source: 'current-policy',
      limit: 'The loaded datasets do not establish a matched policy baseline for GDP growth.' },
    { id: 'energy', label: 'Energy intensity', question: 'How does energy intensity change over the reporting period?',
      keys: ['energy', 'gdp'], source: 'current-policy',
      limit: 'GDP provides context for the intensity measure. These results do not establish what caused the change.' },
    { id: 'forest', label: 'Forest cover', question: 'How does forest cover compare across the saved workbook run versions?',
      keys: ['forest'], source: 'workbook-forest-pair',
      limit: 'The workbook comparison describes run versions. Their policy assumptions were not supplied.' },
    { id: 'social', label: 'Wages and household affordability', question: 'What evidence is available about bottom-decile wages and households below PAKW?',
      keys: [], limit: 'The integrated datasets have no verified bottom-decile wage or household PAKW series.' },
  ];

  function focusFor(id, custom, theme) {
    if (id === 'custom') {
      const question = (typeof custom === 'string' ? custom : '').trim().slice(0, 300);
      if (!question) return null;
      const topic = topics.find(item => item.id === theme);
      return { ...topic, id, question, keys: topic?.keys || [] };
    }
    return topics.find(item => item.id === id) || null;
  }

  function recommendComparison(focus, available) {
    if (!focus?.source) return null;
    const preferred = focus.source === 'workbook-forest-pair' ?
      available.find(item => item.id.startsWith('workbook-run:')) : available.find(item => item.id === focus.source);
    const hasCoverage = source => indicators.some(indicator => focus.keys.includes(indicator.key) &&
      series(source, indicator).some(point => point.value != null));
    const selected = [preferred, ...(!focus.comparator && focus.source !== 'workbook-forest-pair' ?
      available.filter(item => item.kind === 'reference') : [])].find(item => item && hasCoverage(item));
    if (!selected) return null;
    const choices = comparators(selected, available);
    const comparator = focus.source === 'workbook-forest-pair' ? choices[0] :
      choices.find(item => item.id === focus.comparator);
    return { selected, comparator };
  }

  function priorityOrder(items, focus, getKey = indicator => indicator.key) {
    const keys = focus?.keys || [];
    return [...keys.flatMap(key => items.filter(item => getKey(item) === key)),
      ...items.filter(item => !keys.includes(getKey(item)))];
  }

  function focusInterpretation(focus, rows) {
    if (!focus) return '';
    if (!focus.keys.length) return focus.limit || 'Select a focus area to get evidence-based recommendations for this question.';
    const relevant = rows.filter(row => focus.keys.includes(row.indicator.key) && row.actual?.value != null);
    if (!relevant.length) return 'The current selection has no verified values for the recommended indicators. ' + (focus.limit || '');
    const matches = relevant.filter(row => row.delta);
    const detail = matches.length ? matches.map(row => row.indicator.name + ': ' + difference(row.delta) + ' against the comparator.').join(' ') :
      'Available for the selected year: ' + relevant.map(row => row.indicator.name).join(', ') +
      '. No matched comparator was verified for these indicators.';
    return detail + (focus.limit ? ' ' + focus.limit : '');
  }

  function series(source, indicator) {
    if (!source) return [];
    if (indicator.key === 'green-employment') {
      if (source.id === 'saved-bau') return source.points;
      const jobs = dashboard.series(source, { key: 'jobs' });
      return jobs.related === indicator.name ? jobs.points : [];
    }
    if (indicator.key === 'additional-employment') return source.data?.employment || [];
    return source.data?.[indicator.key] || [];
  }

  function comparators(source, sources) {
    if (!source || source.kind === 'reference') return [];
    if (source.id === 'current-policy') {
      const jobs = dashboard.series(source, { key: 'jobs' });
      return jobs.baseline.length ? [{ id: 'saved-bau', name: 'BAU saved in Current Policy', points: jobs.baseline }] : [];
    }
    return source.id.startsWith('workbook-run:') ? sources.filter(other => other.id !== source.id && other.id.startsWith('workbook-run:')) : [];
  }

  function sourceNotes(source) {
    if (!source) return 'Load an approved GEM workbook or saved run to begin.';
    if (source.id === 'saved-bau') {
      return 'Embedded green-employment baseline from the Current Policy file. An independent BAU run and its assumptions have not been verified.';
    }
    if (source.kind === 'reference') {
      return 'Workbook reference series. The GDP projection segment is labelled in the results. The historical cutoff is unconfirmed.';
    }
    if (source.data.model) {
      return ['Model: ' + source.data.model + '.', source.data.annualSampling,
        'Policy settings and run assumptions were not supplied.'].filter(Boolean).join(' ');
    }
    return 'Named forest output in the Reference mode workbook. Policy assumptions and the projection cutoff were not supplied.';
  }

  function coverage(points) {
    const observed = points.filter(point => point.value != null);
    return { count: observed.length, first: observed[0]?.year, last: observed.at(-1)?.year };
  }

  function results(source, baseline, selected, year) {
    return selected.map(indicator => {
      const points = series(source, indicator);
      const other = series(baseline, indicator);
      const actual = points.find(point => point.year === year);
      const reference = other.find(point => point.year === year);
      const saved = baseline?.id === 'saved-bau' && indicator.key === 'green-employment' ?
        source.data.employment.find(point => point.year === year) : undefined;
      return { indicator, points, other, actual, reference,
        delta: dashboard.compare(indicator, indicator.unit, actual, reference, saved) };
    });
  }

  function value(point) { return point?.value == null ? '—' : format.format(point.value); }
  function difference(delta) {
    if (!delta) return '—';
    return signed.format(delta.raw) + ' ' + delta.scale.toLowerCase() +
      (delta.relative === null ? '' : ' (' + signed.format(delta.relative) + '%)');
  }
  function sourceRef(point) {
    const input = point?.source;
    if (!input) return '';
    const time = [input.previousSavedTime, input.savedTime].filter(item => item !== undefined).join(' → ');
    return [input.file, input.worksheet ? input.worksheet + '!' + input.cell : time ? 'saved time ' + time : '',
      input.modelVariable].filter(Boolean).join(' · ');
  }
  function crossOutcome(rows, baseline) {
    if (!baseline) return 'Choose a compatible comparator to assess changes across outcomes.';
    if (baseline.id.startsWith('workbook-run:')) {
      return 'These workbook run versions support a numerical comparison. Their policy assumptions were not supplied.';
    }
    const paired = rows.filter(row => row.delta && row.indicator.direction && row.delta.raw !== 0);
    if (paired.length < 2) return 'Fewer than two comparable indicators changed. A cross-outcome trade-off or synergy cannot be assessed.';
    const better = paired.filter(row => row.delta.outcome === 'favourable');
    const worse = paired.filter(row => row.delta.outcome === 'unfavourable');
    const names = items => items.map(row => row.indicator.name).join(', ');
    if (better.length && worse.length) return 'Potential trade-off: ' + names(better) +
      ' moved in a preferred direction, while ' + names(worse) + ' moved in the opposite direction.';
    if (better.length > 1) return 'Potential synergy: ' + names(better) +
      ' moved in their preferred directions in the selected comparison.';
    return names(worse) + ' moved against their preferred directions in the selected comparison.';
  }

  function exportEvidence(source, baseline, rows, year, focus) {
    return {
      scenario: source.name, year, comparator: baseline?.name, policyQuestion: focus?.question,
      sources: rows.flatMap(({ indicator, actual, reference }) => [
        actual?.value != null && actual.source ? {
          indicator: indicator.name, series: source.name, reference: sourceRef(actual),
        } : null,
        baseline && reference?.value != null && reference.source ? {
          indicator: indicator.name, series: baseline.name, reference: sourceRef(reference),
        } : null,
      ].filter(Boolean)),
      gaps: rows.flatMap(({ indicator, actual, reference, delta }) => {
        const gaps = [];
        if (actual?.value == null) gaps.push({
          indicator: indicator.name, series: source.name,
          reason: actual?.quality || 'Selected value unavailable', reference: sourceRef(actual),
        });
        if (baseline && !delta) gaps.push({
          indicator: indicator.name, series: baseline.name,
          reason: reference?.quality || (reference?.value == null ? 'Comparator value unavailable' : 'No matched selected value'),
          reference: sourceRef(reference),
        });
        return gaps;
      }),
    };
  }

  function brief(source, baseline, rows, year, focus) {
    rows = priorityOrder(rows, focus, row => row.indicator.key);
    const sections = [
      ['Key model findings', rows.filter(row => row.actual?.value != null).map(row => {
        const { indicator, actual, reference, delta } = row;
        return indicator.name + ': ' + value(actual) + ' ' + indicator.unit + ' (' + actual.type + ')' +
          (delta ? '; ' + baseline.name + ': ' + value(reference) + ' ' + indicator.unit +
          '; difference: ' + difference(delta) : '') +
          '. Source: ' + sourceRef(actual) + (delta ? '; comparator: ' + sourceRef(reference) : '') + '.';
      })],
    ];
    if (!sections[0][1].length) sections[0][1].push('No verified selected values for this reporting year.');
    if (focus) {
      sections.unshift(['Policy question', [focus.question]]);
      sections.push(['Interpretation for the policy focus', [focusInterpretation(focus, rows)]]);
    }
    for (const dimension of ['Economic', 'Social', 'Environmental']) {
      const selected = rows.filter(row => row.indicator.dimension === dimension);
      const paired = selected.filter(row => row.delta);
      const comparablePolicy = baseline?.id === 'saved-bau';
      const lines = comparablePolicy ? paired.map(row => row.indicator.name + ' is ' +
        (row.delta.raw === 0 ? 'at parity with the comparator.' : row.delta.raw > 0 ? 'higher than the comparator.' : 'lower than the comparator.')) : [];
      if (!lines.length) lines.push(selected.some(row => row.actual?.value != null) ?
        'The selected values describe this series. A policy effect is not established.' :
        'No selected, verified results support an interpretation for this dimension and year.');
      sections.push([dimension + ' implications', lines]);
    }
    sections.push(['Potential trade-offs and synergies', [crossOutcome(rows, baseline)]],
      ['Policy considerations', [baseline?.id === 'saved-bau' ?
        'Use the verified differences to focus policy review. Request matching baseline evidence for the outcomes still missing.' :
        'Request a documented policy baseline with the same indicator definitions, units and reporting years before using these results to choose a policy.']],
      ['Limitations and assumptions', [
        sourceNotes(source),
        ...(baseline ? [sourceNotes(baseline)] : []),
        ...rows.filter(row => row.actual?.value == null || (baseline && !row.delta))
          .map(row => row.indicator.name + ': ' + (row.actual?.value == null ?
            row.actual?.quality || 'selected value unavailable' : 'comparable baseline unavailable') + '.'),
        'The selected results do not establish a causal relationship.',
      ]]);
    return [source.name + ' · ' + year + (baseline ? ' · Comparator: ' + baseline.name : ''),
      ...sections.map(([title, lines]) => title + '\n' + lines.map(line => '• ' + line).join('\n'))].join('\n\n');
  }

  return { indicators, topics, focusFor, recommendComparison, priorityOrder, focusInterpretation,
    series, comparators, sourceNotes, coverage, results, value, difference, sourceRef, crossOutcome, brief, exportEvidence };
}

if (typeof module !== 'undefined') module.exports = makeGemAnalysis(require('./policy-dashboard'));

if (typeof document !== 'undefined') (() => {
  const dashboard = GEM_POLICY_DASHBOARD;
  const analysis = makeGemAnalysis(dashboard);
  const scenario = el('gem-analysis-scenario');
  const comparator = el('gem-analysis-comparator');
  const reportingYear = el('gem-analysis-year');
  const metric = el('gem-analysis-metric');
  const draft = el('gem-analysis-draft');
  const pdf = el('gem-analysis-export-pdf');
  const question = el('gem-analysis-question');
  const customQuestion = el('gem-analysis-custom-question');
  const theme = el('gem-analysis-focus-theme');
  const storageKey = 'gem-analysis-scope-v1';
  let preferences = {};
  try { preferences = JSON.parse(sessionStorage.getItem(storageKey) || '{}') || {}; } catch { /* storage is optional */ }
  let available = [];
  let compareOptions = [];
  let datasetRevision = 0;
  let generated;
  let exporting = false;
  const checked = new Set(Array.isArray(preferences.indicators) ? preferences.indicators :
    analysis.indicators.filter(item => item.key !== 'additional-employment').map(item => item.key));
  let focusIndicator = preferences.trend || '';
  options(question, [['', 'Choose a policy question'],
    ...analysis.topics.map(item => [item.id, item.question]), ['custom', 'Write my own policy question']]);
  question.value = typeof preferences.question === 'string' ? preferences.question : '';
  if (question.selectedIndex < 0) question.value = '';
  customQuestion.value = typeof preferences.custom === 'string' ? preferences.custom.slice(0, 300) : '';
  options(theme, [['', 'No topic selected'], ...analysis.topics.map(item => [item.id, item.label])]);
  theme.value = typeof preferences.theme === 'string' ? preferences.theme : '';

  function remember(change) {
    Object.assign(preferences, change);
    try { sessionStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* in-page state remains available */ }
  }

  const activeFocus = () => analysis.focusFor(question.value, customQuestion.value, theme.value);
  const selectedSource = () => available.find(item => item.id === scenario.value);
  const selectedBaseline = () => compareOptions.find(item => item.id === comparator.value);
  const selectedYear = () => Number(reportingYear.value);
  const selectedIndicators = () => analysis.priorityOrder(analysis.indicators.filter(item => checked.has(item.key)), activeFocus());
  const stateRows = () => analysis.results(selectedSource(), selectedBaseline(), selectedIndicators(), selectedYear());
  const scopeKey = () => JSON.stringify([datasetRevision, scenario.value, comparator.value, reportingYear.value,
    selectedIndicators().map(item => item.key), activeFocus()?.question, activeFocus()?.keys]);

  function updateExport() {
    const current = generated?.scope === scopeKey();
    pdf.disabled = exporting || !current || !draft.value.trim();
    if (generated && !current) el('gem-analysis-brief-status').textContent =
      'The scope changed. Generate a new brief to export it. Your edits are still in the draft.';
    else if (current) el('gem-analysis-brief-status').textContent =
      'Draft generated from the selected evidence. Review and edit before sharing.';
  }

  function showStage(key, trigger) {
    for (const button of document.querySelectorAll('#gem-analysis-tabs button')) {
      const isActive = button.dataset.gemStage === key;
      if (isActive) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
      el('gem-analysis-' + button.dataset.gemStage + '-panel').hidden = !isActive;
    }
    if (!el('gem-analysis').hidden) {
      const nav = [...document.querySelectorAll('nav [data-go="7"]')];
      const selected = nav.includes(trigger) ? trigger :
        nav.find(button => button.dataset.gemStage === key);
      for (const button of nav) {
        if (button === selected) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    }
  }

  function availability(points) {
    const { count, first, last } = analysis.coverage(points);
    return count ? count + ' annual values · ' + (first === last ? first : first + '–' + last) : 'No available values';
  }

  function createRow(parts) {
    const row = document.createElement('tr');
    const title = node('th', parts[0]);
    title.scope = 'row';
    row.append(title, ...parts.slice(1).map(part => node('td', part)));
    return row;
  }

  function listIndicators() {
    const list = el('gem-analysis-indicator-groups');
    list.replaceChildren();
    for (const dimension of ['Economic', 'Social', 'Environmental']) {
      const box = document.createElement('fieldset');
      box.dataset.dimension = dimension.toLowerCase();
      box.append(node('legend', dimension));
      const focus = activeFocus();
      const indicators = analysis.priorityOrder(analysis.indicators.filter(item => item.dimension === dimension), focus);
      if (!indicators.length) box.append(node('p', 'No verified social series in the integrated datasets.', 'quiet'));
      for (const indicator of indicators) {
        const label = node('label', '', 'gem-analysis-choice');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked.has(indicator.key);
        const description = document.createElement('span');
        const note = document.createElement('small');
        note.textContent = [
          indicator.unit, indicator.definition, 'Selected: ' + availability(analysis.series(selectedSource(), indicator)),
          ...(selectedBaseline() ? ['Comparator: ' + availability(analysis.series(selectedBaseline(), indicator))] : []),
        ].join(' · ');
        description.append(node('strong', indicator.name), note);
        if (focus?.keys.includes(indicator.key)) description.append(node('small', 'Recommended for the policy question', 'gem-analysis-recommended'));
        label.append(input, description);
        input.addEventListener('change', () => {
          if (input.checked) checked.add(indicator.key);
          else checked.delete(indicator.key);
          remember({ indicators: [...checked] });
          render();
        });
        box.append(label);
      }
      list.append(box);
    }
  }

  function renderTrend(rows) {
    const row = rows.find(item => item.indicator.key === focusIndicator);
    el('gem-analysis-trend-chart').replaceChildren();
    el('gem-analysis-trend-evidence').replaceChildren();
    el('gem-analysis-annual-values').replaceChildren();
    el('gem-analysis-trend-block').hidden = !row;
    if (!row) return;
    el('gem-analysis-trend-title').textContent = row.indicator.name;
    el('gem-analysis-trend-unit').textContent = row.indicator.unit;
    el('gem-analysis-trend-chart').append(dashboard.chart(row.points, row.other, selectedYear(), true, row.indicator.unit));
    el('gem-analysis-trend-baseline').hidden = !row.other.some(point => point.value !== null);
    el('gem-analysis-trend-projection').hidden = !row.points.some(point => point.type === 'Workbook projection');
    for (const [label, point] of [['Selected', row.actual], ['Comparator', row.reference]]) {
      if (point?.source) el('gem-analysis-trend-evidence').append(node('li', label + ' · ' + analysis.sourceRef(point)));
    }
    const years = [...new Set([...row.points, ...row.other].map(point => point.year))].sort((a, b) => a - b);
    for (const year of years) {
      const actual = row.points.find(point => point.year === year);
      const other = row.other.find(point => point.year === year);
      const annual = createRow([year, analysis.value(actual), analysis.value(other),
        actual?.quality || actual?.type || other?.type || 'Unavailable',
        [analysis.sourceRef(actual), analysis.sourceRef(other)].filter(Boolean).join(' / ')]);
      if (year === selectedYear()) annual.className = 'policy-active-year';
      el('gem-analysis-annual-values').append(annual);
    }
  }

  function render() {
    const source = selectedSource();
    const baseline = selectedBaseline();
    const rows = stateRows();
    const focus = activeFocus();
    el('gem-analysis-custom-focus').hidden = question.value !== 'custom';
    el('gem-analysis-active-focus').hidden = !focus;
    el('gem-analysis-focus-text').textContent = focus?.question || '';
    el('gem-analysis-focus-limit').textContent = focus?.limit || '';
    const recommended = analysis.indicators.filter(item => focus?.keys.includes(item.key));
    const recommendation = analysis.recommendComparison(focus, available);
    const availableRecommendations = recommended.filter(item =>
      analysis.series(source, item).some(point => point.value != null));
    el('gem-analysis-recommended-indicators').textContent = recommended.length ?
      'Recommended for this question: ' + recommended.map(item => item.name).join(', ') + '.' :
      focus?.limit || '';
    el('gem-analysis-apply-indicators').hidden = !availableRecommendations.some(item => !checked.has(item.key));
    el('gem-analysis-recommended-scenario').textContent = recommendation ?
      'Suggested for this question: ' + recommendation.selected.name +
        (recommendation.comparator ? ' compared with ' + recommendation.comparator.name : '') + '.' :
      focus ? 'No compatible scenario recommendation is available for this question.' : '';
    el('gem-analysis-apply-scenario').hidden = !recommendation ||
      (source?.id === recommendation.selected.id && baseline?.id === recommendation.comparator?.id);
    el('gem-analysis-focus-interpretation').textContent = analysis.focusInterpretation(focus, rows);
    el('gem-analysis-selected-note').textContent = analysis.sourceNotes(source);
    el('gem-analysis-baseline-note').textContent = baseline ? analysis.sourceNotes(baseline) :
      'No comparator selected. Reference workbook series remain separate.';
    el('gem-analysis-selection-note').textContent = source ?
      rows.length + ' selected indicators for ' + (selectedYear() || 'the selected scope') + '.' :
      'Open GEM Reference & Runs to load the local files.';
    const resultBody = el('gem-analysis-results-body');
    resultBody.replaceChildren();
    for (const row of rows) {
      const outcome = row.delta?.outcome || 'neutral';
      const result = createRow([row.indicator.name, row.indicator.dimension, row.indicator.unit,
        analysis.value(row.actual), analysis.value(row.reference), analysis.difference(row.delta),
        row.actual?.quality || row.actual?.type || 'No selected value for this year']);
      result.cells[5].dataset.outcome = outcome;
      resultBody.append(result);
    }
    const trendChoices = rows.filter(row => row.points.some(point => point.value !== null) ||
      row.other.some(point => point.value !== null));
    if (!trendChoices.some(row => row.indicator.key === focusIndicator)) focusIndicator = trendChoices[0]?.indicator.key || '';
    options(metric, trendChoices.map(row => [row.indicator.key, row.indicator.name]));
    metric.value = focusIndicator;
    renderTrend(rows);
    el('gem-analysis-cross-outcomes').textContent = analysis.crossOutcome(rows, baseline);
    el('gem-analysis-generate').disabled = !source || !rows.some(row => row.actual?.value != null);
    updateExport();
  }

  function refreshYears(preferredYear) {
    const years = [...new Set([...dashboard.years(selectedSource()),
      ...analysis.indicators.flatMap(indicator => analysis.series(selectedBaseline(), indicator)
        .filter(point => point.value != null).map(point => point.year))])].sort((a, b) => a - b);
    options(reportingYear, years.length ? years.map(year => [String(year), String(year)]) : [['', 'No years loaded']]);
    reportingYear.disabled = !years.length;
    if (years.length) reportingYear.value = years.includes(preferredYear) ? preferredYear :
      years.includes(2030) ? 2030 : years.at(-1);
  }

  function resetComparator(preferDefault) {
    const preferred = comparator.value;
    compareOptions = analysis.comparators(selectedSource(), available);
    options(comparator, [['', 'No comparator'], ...compareOptions.map(item => [item.id, item.name])]);
    comparator.disabled = !compareOptions.length;
    if (compareOptions.some(item => item.id === preferred)) comparator.value = preferred;
    else if (preferDefault && compareOptions[0]?.id === 'saved-bau') comparator.value = 'saved-bau';
  }

  function scopeChanged() {
    refreshYears(selectedYear());
    listIndicators();
    render();
  }

  for (const button of document.querySelectorAll('[data-gem-stage]')) {
    button.addEventListener('click', () => {
      showStage(button.dataset.gemStage, button);
      if (button.dataset.go === '7') el('gem-analysis-title').focus();
      if (Object.hasOwn(button.dataset, 'gemEvidence')) el('gem-analysis-cross-title').focus();
    });
  }
  function saveScope() {
    remember({ source: scenario.value, comparator: comparator.value, year: selectedYear() });
  }
  scenario.addEventListener('change', () => { resetComparator(true); scopeChanged(); saveScope(); });
  comparator.addEventListener('change', () => { scopeChanged(); saveScope(); });
  reportingYear.addEventListener('change', () => { saveScope(); render(); });
  metric.addEventListener('change', () => {
    focusIndicator = metric.value;
    remember({ trend: focusIndicator });
    renderTrend(stateRows());
  });
  function focusChanged() {
    remember({ question: question.value, custom: customQuestion.value, theme: theme.value });
    listIndicators();
    render();
  }
  question.addEventListener('change', focusChanged);
  customQuestion.addEventListener('input', focusChanged);
  theme.addEventListener('change', focusChanged);
  el('gem-analysis-apply-indicators').addEventListener('click', () => {
    const focus = activeFocus();
    for (const item of analysis.indicators) {
      if (focus?.keys.includes(item.key) && analysis.series(selectedSource(), item).some(point => point.value != null)) checked.add(item.key);
    }
    remember({ indicators: [...checked] });
    listIndicators();
    render();
  });
  el('gem-analysis-apply-scenario').addEventListener('click', () => {
    const recommendation = analysis.recommendComparison(activeFocus(), available);
    if (!recommendation) return;
    scenario.value = recommendation.selected.id;
    resetComparator(false);
    comparator.value = recommendation.comparator?.id || '';
    scopeChanged();
    saveScope();
  });
  el('gem-analysis-generate').addEventListener('click', () => {
    const source = selectedSource();
    const baseline = selectedBaseline();
    const rows = stateRows();
    const year = selectedYear();
    const focus = activeFocus();
    draft.value = analysis.brief(source, baseline, rows, year, focus);
    generated = { scope: scopeKey(), evidence: analysis.exportEvidence(source, baseline, rows, year, focus) };
    updateExport();
  });
  draft.addEventListener('input', updateExport);
  pdf.addEventListener('click', async () => {
    if (pdf.disabled || generated?.scope !== scopeKey() || !draft.value.trim()) return;
    const { evidence, scope } = generated;
    const text = draft.value;
    const status = el('gem-analysis-brief-status');
    if (needsBriefPrint(evidence, text)) {
      status.textContent = 'This draft uses a wider character set. Choose Save as PDF in the browser print dialog.';
      printGemBrief(evidence, text);
      return;
    }
    exporting = true;
    updateExport();
    status.textContent = 'Preparing PDF…';
    let message;
    try {
      const Pdf = await loadGemPdf();
      if (scope === scopeKey() && draft.value === text) {
        const document = buildGemBriefPdf(Pdf, evidence, text);
        const name = evidence.scenario.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');
        document.save('GEM-Policy-Brief-' + name + '-' + evidence.year + '.pdf');
        message = 'PDF exported from the selected brief.';
      }
    } catch (error) {
      message = error.message || 'The PDF could not be generated.';
    } finally {
      exporting = false;
      updateExport();
      if (message && scope === scopeKey() && draft.value === text) status.textContent = message;
    }
  });
  window.addEventListener('gem:datasets', event => {
    datasetRevision++;
    const previous = scenario.value;
    const hadCurrent = available.some(item => item.id === 'current-policy');
    available = dashboard.sources(event.detail.workbook, event.detail.currentPolicy, event.detail.additionalRuns);
    options(scenario, available.length ? available.map(item => [item.id, item.name]) : [['', 'No dataset loaded']]);
    if (available.some(item => item.id === preferences.source)) scenario.value = preferences.source;
    else if (!hadCurrent && event.detail.currentPolicy) scenario.value = 'current-policy';
    else if (available.some(item => item.id === previous)) scenario.value = previous;
    else if (available[0]) scenario.value = available[0].id;
    scenario.disabled = !available.length;
    resetComparator(true);
    if (scenario.value === preferences.source &&
      (preferences.comparator === '' || compareOptions.some(item => item.id === preferences.comparator))) {
      comparator.value = preferences.comparator;
    }
    if (Number.isInteger(preferences.year)) refreshYears(preferences.year);
    scopeChanged();
  });
  showStage('focus');
  scopeChanged();
})();

