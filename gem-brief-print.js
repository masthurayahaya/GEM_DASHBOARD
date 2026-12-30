'use strict';

function renderGemBriefPrint(container, evidence, draft) {
  const sectionTitles = new Set([
    'Key model findings', 'Economic implications', 'Social implications', 'Environmental implications',
    'Potential trade-offs and synergies', 'Policy considerations', 'Limitations and assumptions',
  ]);
  function element(tag, text) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function evidenceTable(title, columns, rows, empty) {
    const section = element('section');
    section.append(element('h2', title));
    if (!rows.length) {
      section.append(element('p', empty));
      return section;
    }
    const table = element('table');
    const header = table.createTHead().insertRow();
    for (const column of columns) {
      const cell = element('th', column);
      cell.scope = 'col';
      header.append(cell);
    }
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      row.append(...values.map(value => element('td', value)));
    }
    section.append(table);
    return section;
  }

  const details = element('dl');
  for (const [label, value] of [
    ['Selected scenario or series', evidence.scenario],
    ['Reporting year', evidence.year],
    ['Comparator', evidence.comparator || 'No comparator selected'],
  ]) {
    details.append(element('dt', label), element('dd', value));
  }
  const narrative = element('section');
  const context = evidence.scenario + ' · ' + evidence.year +
    (evidence.comparator ? ' · Comparator: ' + evidence.comparator : '');
  const blocks = draft.trim().split(/\r?\n[ \t]*\r?\n+/);
  if (blocks[0] === context) blocks.shift();
  for (const block of blocks) {
    const [first, ...lines] = block.split(/\r?\n/);
    if (sectionTitles.has(first)) {
      narrative.append(element('h2', first));
      if (lines.length) narrative.append(element('p', lines.join('\n')));
    } else {
      narrative.append(element('p', block));
    }
  }
  container.replaceChildren(
    element('p', 'Green Economy Policy Support Toolkit'),
    element('h1', 'GEM Policy Brief'),
    details,
    narrative,
    evidenceTable('Source references', ['Indicator', 'Series', 'Source record'],
      evidence.sources.map(item => [item.indicator, item.series, item.reference]),
      'No selected source records are available.'),
    evidenceTable('Data gaps', ['Indicator', 'Series', 'Limitation'],
      evidence.gaps.map(item => [item.indicator, item.series,
        [item.reason, item.reference].filter(Boolean).join(' · ')]),
      'No missing values in the selected scope.')
  );
}

function printGemBrief(evidence, draft) {
  const container = document.getElementById('gem-brief-print');
  renderGemBriefPrint(container, evidence, draft);
  const title = document.title;
  document.title = 'GEM Policy Brief - ' + evidence.scenario + ' - ' + evidence.year;
  document.body.classList.add('gem-printing');
  function cleanUp() {
    document.body.classList.remove('gem-printing');
    document.title = title;
    container.replaceChildren();
  }
  window.addEventListener('afterprint', cleanUp, { once: true });
  try {
    window.print();
  } catch (error) {
    window.removeEventListener('afterprint', cleanUp);
    cleanUp();
    throw error;
  }
}
