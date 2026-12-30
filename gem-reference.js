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

  return { definitions, read };
})();

if (typeof module !== 'undefined') module.exports = GEM_REFERENCE;
