'use strict';

const GEM_REFERENCE = (() => {
  const definitions = {
    gdp: {
      name: 'GDP Growth', unit: '%', row: 42, label: 'real gdp growth rate',
      note: 'Annual growth in real GDP. The workbook carries forward the 2029 growth rate from 2030. The earlier source and historical cutoff are unconfirmed.',
    },
    energy: {
      name: 'Energy Intensity', unit: 'Energy demand per million LCU', row: 107, label: 'energy demand per million lcu',
      note: 'Normalized energy demand per million local currency units of real GDP. The energy unit and treatment of non-energy use need confirmation.',
    },
    forest: {
      name: 'Forest Cover', unit: 'Area (workbook unit unconfirmed)', row: 66, label: 'forest',
      note: 'The workbook identifies this variable as forest. Its area unit and forest definition need confirmation.',
    },
  };

  function columnFor(year) {
    const index = year - 1999;
    return (index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '') +
      String.fromCharCode(65 + index % 26);
  }

  function checkSheet(sheet, name, header) {
    if (!sheet || sheet.A1?.v !== header) throw Error('Expected the "' + name + '" worksheet from the Reference mode workbook.');
    for (let year = 2000; year <= 2050; year++) {
      if (sheet[columnFor(year) + '1']?.v !== year) throw Error('Unexpected year labels in "' + name + '".');
    }
  }

  function readSeries(sheet, sheetName, row, firstYear, lastYear, classify, multiplier = 1) {
    const points = [];
    for (let year = firstYear; year <= lastYear; year++) {
      const cell = columnFor(year) + row;
      const source = sheet[cell];
      const number = source?.v;
      const value = source?.t === 'n' && Number.isFinite(number) ? number * multiplier : null;
      const quality = source?.t === 'e' ? 'Workbook error' :
        number === '--' ? 'Missing marker' : number === undefined || number === '' ? 'Blank' :
        value === null ? 'Invalid value' : '';
      points.push({ year, value, type: classify(year), quality, sheet: sheetName, cell });
    }
    if (!points.some(point => point.value !== null)) throw Error('No numeric results found in "' + sheetName + '", row ' + row + '.');
    return points;
  }

  function read(book) {
    const data = book?.Sheets?.data;
    const biomass = book?.Sheets?.['growth of biomass'];
    checkSheet(data, 'data', 'Time');
    checkSheet(biomass, 'growth of biomass', 'Time (Year)');
    for (const definition of Object.values(definitions)) {
      if (String(data['A' + definition.row]?.v).trim().toLowerCase() !== definition.label) {
        throw Error('Unexpected indicator label on "data", row ' + definition.row + '.');
      }
    }
    if (biomass.A3?.v !== 'forest') throw Error('Expected the forest run block in "growth of biomass".');
    const runIds = [4, 5].map(row => /^\s*:\s*(\S.*)$/.exec(biomass['A' + row]?.v)?.[1].trim());
    if (!runIds.every(Boolean) || new Set(runIds).size !== runIds.length ||
        runIds[0] !== biomass.C2?.v || runIds[1] !== biomass.D2?.v) {
      throw Error('The two forest run labels do not match the run header.');
    }
    const reference = () => 'Reference';
    return {
      reference: {
        gdp: readSeries(data, 'data', 42, 2001, 2050, year => year >= 2030 ? 'Workbook projection' : 'Reference · cutoff unconfirmed', 100),
        energy: readSeries(data, 'data', 107, 2011, 2021, reference),
        forest: readSeries(data, 'data', 66, 2000, 2023, reference),
      },
      runs: runIds.map((id, index) => ({
        id,
        forest: readSeries(biomass, 'growth of biomass', index + 4, 2000, 2050, () => 'Named model run'),
      })),
    };
  }

  const runDefinitions = {
    gdp: { name: definitions.gdp.name, unit: '%', note: 'Year-on-year change in saved total real GDP using the same annual sample in consecutive years.' },
    energy: { name: definitions.energy.name, unit: 'TJ per million LCU', note: 'Saved total normalized energy demand divided by real GDP in millions of local currency units.' },
    forest: { name: definitions.forest.name, unit: 'ha', note: 'Saved forest area from the GEM run.' },
    employment: {
      name: 'Additional Green Employment vs BAU',
      unit: 'Persons',
      note: 'Saved “additional green jobs” series: the model’s green employment minus its BAU green employment at the same time. Negative values are below BAU.',
    },
  };

  function readRun(packet) {
    if (packet?.format !== 'gem-annual-run-v1' ||
        ![packet.run, packet.source, packet.model, packet.annualSampling].every(value =>
          typeof value === 'string' && value.trim() && value.length <= 240) ||
        !/^[a-f0-9]{64}$/i.test(packet.sourceSha256 || '') ||
        !Array.isArray(packet.rows) || packet.rows.length < 2) {
      throw Error('Choose a GEM annual run JSON file with source and sampling metadata.');
    }
    const run = {
      id: packet.run, source: packet.source, sourceSha256: packet.sourceSha256,
      model: packet.model, annualSampling: packet.annualSampling, gdp: [], energy: [], forest: [],
    };
    const hasEmployment = packet.rows.some(row => row && Object.hasOwn(row, 'additionalGreenEmployment'));
    const hasComparison = packet.rows.some(row => row && (Object.hasOwn(row, 'greenEmployment') ||
      Object.hasOwn(row, 'baselineGreenEmployment')));
    if (hasEmployment) run.employment = [];
    if (hasComparison) run.employmentComparison = { current: [], baseline: [] };
    for (const [index, row] of packet.rows.entries()) {
      const previous = packet.rows[index - 1];
      if (!row || !Number.isInteger(row.year) || row.year < 1900 || row.year > 2200 ||
          ![row.time, row.realGdp, row.energyDemand, row.forest].every(Number.isFinite) ||
          (hasEmployment && !Number.isFinite(row.additionalGreenEmployment)) ||
          Math.abs(row.time - row.year) >= 1 / 12 ||
          row.realGdp <= 0 || row.energyDemand < 0 || row.forest < 0 ||
          (previous && (row.year !== previous.year + 1 || row.time <= previous.time))) {
        throw Error('The run has an invalid annual observation at row ' + (index + 1) + '.');
      }
      const growth = previous ? 100 * (row.realGdp / previous.realGdp - 1) : null;
      const intensity = row.energyDemand / (row.realGdp / 1_000_000);
      if ((previous && !Number.isFinite(growth)) || !Number.isFinite(intensity)) {
        throw Error('A derived value is outside the numeric range at row ' + (index + 1) + '.');
      }
      const source = packet.source + ' · ' + row.time;
      run.gdp.push({
        year: row.year, value: growth, type: 'Saved run · derived',
        source: previous ? packet.source + ' · ' + previous.time + ' → ' + row.time : source,
        quality: previous ? '' : 'No prior-year value',
      });
      run.energy.push({ year: row.year, value: intensity, type: 'Saved run · derived', source });
      run.forest.push({ year: row.year, value: row.forest, type: 'Saved run', source });
      if (hasEmployment) {
        run.employment.push({ year: row.year, value: row.additionalGreenEmployment, type: 'Saved run · difference versus BAU', source });
      }
      if (hasComparison) {
        if (!hasEmployment || ![row.greenEmployment, row.baselineGreenEmployment].every(Number.isFinite) ||
            row.greenEmployment < 0 || row.baselineGreenEmployment < 0 ||
            Math.abs(row.greenEmployment - row.baselineGreenEmployment - row.additionalGreenEmployment) > 0.05) {
          throw Error('The saved employment values do not reconcile at annual row ' + (index + 1) + '.');
        }
        run.employmentComparison.current.push({ year: row.year, value: row.greenEmployment });
        run.employmentComparison.baseline.push({ year: row.year, value: row.baselineGreenEmployment });
      }
    }
    return run;
  }

  return { definitions, read, runDefinitions, readRun };
})();

if (typeof module !== 'undefined') module.exports = GEM_REFERENCE;
