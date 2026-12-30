'use strict';

const gemBriefSectionTitles = new Set([
  'Policy question', 'Interpretation for the policy focus', 'Key model findings', 'Economic implications', 'Social implications', 'Environmental implications',
  'Potential trade-offs and synergies', 'Policy considerations', 'Limitations and assumptions',
]);

function renderGemBriefPrint(container, evidence, draft) {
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
    ...(evidence.policyQuestion ? [['Policy question', evidence.policyQuestion]] : []),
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
    if (gemBriefSectionTitles.has(first)) {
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

function briefPdfText(text) {
  return String(text).replaceAll('→', ' to ').replace(/[–—−]/g, '-')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[…]/g, '...')
    .replace(/[•]/g, '-').replace(/[·]/g, '|').replace(/[\u00a0\u202f]/g, ' ');
}

function needsBriefPrint(evidence, draft) {
  return /[^\x09\x0a\x0d\x20-\x7e]/.test(briefPdfText(draft) + briefPdfText(JSON.stringify(evidence)));
}

function buildGemBriefPdf(Pdf, evidence, draft) {
  const doc = new Pdf({ unit: 'mm', format: 'a4', putOnlyUsedFonts: true });
  const margin = 16;
  const width = 178;
  const bottom = 278;
  let y = 19;
  doc.setProperties({ title: briefPdfText('GEM Policy Brief - ' + evidence.scenario + ' - ' + evidence.year),
    author: 'Green Economy Policy Support Toolkit' });

  function reserve(space) {
    if (y + space <= bottom) return;
    doc.addPage();
    y = 19;
  }

  function write(text, { size = 10.5, bold = false, step = 5, colour = '#172c43', after = 2 } = {}) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(colour);
    const lines = doc.splitTextToSize(briefPdfText(text), width);
    for (const line of lines) {
      reserve(step);
      doc.text(line, margin, y);
      y += step;
    }
    y += after;
  }

  function heading(text) {
    reserve(15);
    y += 2;
    write(text, { size: 13, bold: true, step: 6, after: 1 });
  }

  write('Green Economy Policy Support Toolkit', { bold: true, colour: '#12645c', after: 4 });
  write('GEM Policy Brief', { size: 25, bold: true, step: 10, after: 3 });
  write('Selected scenario or series: ' + evidence.scenario);
  write('Reporting year: ' + evidence.year);
  write('Comparator: ' + (evidence.comparator || 'No comparator selected'), { after: 4 });
  if (evidence.policyQuestion) write('Policy question: ' + evidence.policyQuestion, { after: 4 });

  const context = evidence.scenario + ' · ' + evidence.year +
    (evidence.comparator ? ' · Comparator: ' + evidence.comparator : '');
  const paragraphs = draft.trim().split(/\r?\n[ \t]*\r?\n+/);
  if (paragraphs[0] === context) paragraphs.shift();
  for (const paragraph of paragraphs) {
    const [first, ...lines] = paragraph.split(/\r?\n/);
    if (gemBriefSectionTitles.has(first)) {
      heading(first);
      if (lines.length) write(lines.join('\n'));
    } else {
      write(paragraph);
    }
  }

  heading('Source references');
  if (!evidence.sources.length) write('No selected source records are available.');
  for (const item of evidence.sources) {
    reserve(13);
    write(item.indicator + ' - ' + item.series, { bold: true, after: 0 });
    write(item.reference, { size: 9.5, colour: '#4d6072', step: 4.6 });
  }
  heading('Data gaps');
  if (!evidence.gaps.length) write('No missing values in the selected scope.');
  for (const item of evidence.gaps) {
    reserve(13);
    write(item.indicator + ' - ' + item.series, { bold: true, after: 0 });
    write([item.reason, item.reference].filter(Boolean).join(' | '), { size: 9.5, colour: '#4d6072', step: 4.6 });
  }
  const pages = doc.getNumberOfPages();
  for (let number = 1; number <= pages; number++) {
    doc.setPage(number).setFont('helvetica', 'normal').setFontSize(9).setTextColor('#4d6072');
    doc.text(number + ' / ' + pages, 194, 287, { align: 'right' });
  }
  return doc;
}

let gemPdfLibrary;
function loadGemPdf() {
  if (!gemPdfLibrary) gemPdfLibrary = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/jspdf.umd.min.js';
    script.onload = () => window.jspdf?.jsPDF ? resolve(window.jspdf.jsPDF) : reject(Error('PDF generator unavailable.'));
    script.onerror = () => reject(Error('PDF generator unavailable.'));
    document.head.append(script);
  }).catch(error => {
    gemPdfLibrary = undefined;
    throw error;
  });
  return gemPdfLibrary;
}

if (typeof module !== 'undefined') module.exports = { buildGemBriefPdf, needsBriefPrint };
