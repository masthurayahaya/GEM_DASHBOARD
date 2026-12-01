const MAX_BYTES = 2_000_000;
const columns = ['scenario','year','indicator','unit','value','source','assumptions','basis','reference_scenario'];

function readRows(text, delimiter) {
  const rows = [];
  let row = [], value = '', quoted = false, line = 1, start = 1, closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else { value += char; if (char === '\n') line++; }
    } else if (char === '"' && value === '' && !closed) quoted = true;
    else if (char === delimiter || char === '\n' || char === '\r') {
      row.push(value.trim()); value = ''; closed = false;
      if (char !== delimiter) {
        if (row.some(Boolean)) rows.push({ line: start, fields: row });
        row = []; if (char === '\r' && text[i + 1] === '\n') i++;
        line++; start = line;
      }
    } else {
      if (closed || char === '"') throw new Error('Invalid quotation on line ' + line + '.');
      value += char;
    }
  }
  if (quoted) throw new Error('Unclosed quotation on line ' + start + '.');
  row.push(value.trim());
  if (row.some(Boolean)) rows.push({ line: start, fields: row });
  return rows;
}

function validate(text) {
  const errors = [], warnings = [], records = [], seen = new Set();
  let rows;
  try { rows = readRows(text.replace(/^\uFEFF/, ''), text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ','); }
  catch (error) { return { records, errors: [error.message], warnings }; }
  const header = rows.shift();
  if (!header || header.fields.map(v => v.toLowerCase()).join(',') !== columns.join(',')) {
    return { records, errors: ['Use these columns in order: ' + columns.join(', ') + '.'], warnings };
  }
  if (!rows.length) return { records, errors: ['Add at least one data row.'], warnings };
  for (const row of rows) {
    const [scenario, year, indicator, unit, value, source, assumptions, basis, reference_scenario] = row.fields;
    const problems = [];
    if (row.fields.length !== columns.length) problems.push('expected nine columns');
    if (!scenario || !indicator || !unit || !source) problems.push('scenario, indicator, unit and source are required');
    if (!/^\d{4}$/.test(year || '')) problems.push('year must have four digits');
    if (value !== '' && (value === undefined || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))) problems.push('value must be a number or blank');
    if (!['absolute','percent_change'].includes(basis)) problems.push('basis must be absolute or percent_change');
    if (basis === 'percent_change' && !reference_scenario) problems.push('reference_scenario is required for percent_change');
    if (basis === 'percent_change' && unit !== '%') problems.push('percent_change requires unit %');
    const key = JSON.stringify([scenario, year, indicator]);
    if (seen.has(key)) problems.push('duplicate scenario, year and indicator');
    seen.add(key);
    if (problems.length) { errors.push('Row ' + row.line + ': ' + problems.join('; ') + '.'); continue; }
    if (!assumptions) warnings.push('Row ' + row.line + ': no assumptions supplied.');
    records.push({ scenario, year, indicator, unit, value: value === '' ? null : Number(value), source, assumptions, basis, reference_scenario });
  }
  const bases = new Set(records.map(r => r.basis));
  const references = new Set(records.filter(r => r.basis === 'percent_change').map(r => r.reference_scenario));
  if (bases.size > 1) errors.push('Use a single basis in each import.');
  if (references.size > 1) errors.push('Use the same reference scenario for all percentage changes.');
  return { records, errors, warnings };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({error:'Use POST.'}); }
  const text = req.body && req.body.text;
  if (typeof text !== 'string') return res.status(400).json({error:'Provide CSV or TSV text.'});
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) return res.status(413).json({error:'Use a file under 2 MB.'});
  return res.status(200).json(validate(text));
};
module.exports.validate = validate;
