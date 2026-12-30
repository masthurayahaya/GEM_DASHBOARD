'use strict';

const GEM_REFERENCE = (() => {
  const definitions = {
    gdp: {
      id: 'gdp-growth', dimension: 'economic', name: 'GDP Growth', unit: '%', row: 42, label: 'real gdp growth rate',
      modelVariable: 'real GDP exogenous',
      note: 'Annual growth in real GDP. The workbook carries forward the 2029 growth rate from 2030. The earlier source and historical cutoff are unconfirmed.',
    },
    energy: {
      id: 'energy-intensity', dimension: 'environmental', name: 'Energy Intensity', unit: 'TJ per million LCU',
      row: 107, label: 'energy demand per million lcu', modelVariable: 'energy demand per million LCU',
      note: 'Normalized energy demand per million local currency units of real GDP. The GEM demand boundary includes non-energy use.',
    },
    forest: {
      id: 'forest-cover', dimension: 'environmental', name: 'Forest Cover', unit: 'ha',
      row: 66, label: 'forest', modelVariable: 'forest',
      note: 'Area of forest using the GEM model’s forest definition.',
    },
  };

  function yearColumns(sheet, name, header) {
    if (!sheet || sheet.A1?.v !== header) throw Error('Expected the "' + name + '" worksheet from the Reference mode workbook.');
    const columns = Object.entries(sheet).flatMap(([address, cell]) => {
      const headerCell = /^([A-Z]+)1$/.exec(address);
      if (!headerCell || address === 'A1' || cell.v === undefined || cell.v === '') return [];
      const column = headerCell[1];
      if (!Number.isInteger(cell.v) || cell.v < 1900 || cell.v > 2200) {
        throw Error('Unexpected year label in "' + name + '" at ' + address + '.');
      }
      return [{ column, year: cell.v }];
    }).sort((a, b) => a.column.length - b.column.length || a.column.localeCompare(b.column, 'en'));
    if (columns.length < 2 || columns[0].column !== 'B' || columns.some((item, index) =>
      index && item.year !== columns[index - 1].year + 1)) {
      throw Error('Unexpected year labels in "' + name + '".');
    }
    const columnNumber = column => [...column].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0);
    if (columns.some((item, index) => columnNumber(item.column) !== index + 2)) {
      throw Error('Missing year header in "' + name + '".');
    }
    return columns;
  }

  function observation(definition, scenario, year, value, source, type, quality = '') {
    return { indicator: definition.id, indicatorName: definition.name, dimension: definition.dimension,
      scenario, year, value, unit: definition.unit, source, type, quality };
  }

  function readSeries({ sheet, sheetName, columns, row, definition, scenario, file, classify, multiplier = 1 }) {
    const observed = columns.map(({ column }) => sheet[column + row]?.v !== undefined &&
      sheet[column + row]?.v !== '');
    const first = scenario.kind === 'model-run' ? 0 : observed.indexOf(true);
    const last = scenario.kind === 'model-run' ? columns.length - 1 : observed.lastIndexOf(true);
    if (first === -1) throw Error('No observations found in "' + sheetName + '", row ' + row + '.');
    const points = columns.slice(first, last + 1).map(({ column, year }, index) => {
      const cell = column + row;
      const source = sheet[cell];
      const number = source?.v;
      const scaled = source?.t === 'n' ? number * multiplier : NaN;
      const value = Number.isFinite(scaled) ? scaled : null;
      const quality = source?.t === 'e' ? 'Workbook error' :
        number === '--' ? 'Missing marker' : number === undefined || number === '' ? 'Blank' :
        value === null ? 'Invalid value' : '';
      const previousColumn = columns[first + index - 1]?.column;
      const inputs = definition.id === 'gdp-growth' && previousColumn ?
        [previousColumn + '41', column + '41'] :
        definition.id === 'energy-intensity' ? [column + '101', column + '41'] : [];
      return observation(definition, scenario, year, value, {
        file, worksheet: sheetName, cell, modelVariable: definition.modelVariable,
        workbookVariable: scenario.kind === 'model-run' ? 'forest' : sheet['A' + row]?.v, rawValue: number ?? null,
        rawUnit: multiplier === 100 ? 'fraction' : definition.unit, inputCells: inputs,
      }, classify(year), quality);
    });
    if (!points.some(point => point.value !== null)) throw Error('No numeric results found in "' + sheetName + '", row ' + row + '.');
    return points;
  }

  function read(book, file = 'Reference mode (1).xlsx') {
    const data = book?.Sheets?.data;
    const biomass = book?.Sheets?.['growth of biomass'];
    const dataColumns = yearColumns(data, 'data', 'Time');
    const runColumns = yearColumns(biomass, 'growth of biomass', 'Time (Year)');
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
    const anchor = dataColumns.find(column => column.year === 2029);
    const continuedRate = anchor ? data[anchor.column + '42']?.v : undefined;
    const reference = Object.fromEntries(Object.entries(definitions).map(([key, definition]) => [
      key, readSeries({
        sheet: data, sheetName: 'data', columns: dataColumns, row: definition.row, definition, file,
        scenario: { id: 'reference', name: 'Reference workbook series', kind: 'reference' },
        classify: key === 'gdp' ? year => {
          const column = dataColumns.find(item => item.year === year).column;
          return year >= 2030 && Number.isFinite(continuedRate) && data[column + '42']?.v === continuedRate
            ? 'Workbook projection' : 'Reference · cutoff unconfirmed';
        } : () => 'Reference',
        multiplier: key === 'gdp' ? 100 : 1,
      }),
    ]));
    const runs = runIds.map((id, index) => ({
      id,
      forest: readSeries({
        sheet: biomass, sheetName: 'growth of biomass', columns: runColumns, row: index + 4,
        definition: definitions.forest, file, scenario: { id, name: id, kind: 'model-run' },
        classify: () => 'Named model run',
      }),
    }));
    const observations = [...Object.values(reference).flat(), ...runs.flatMap(run => run.forest)];
    const issues = observations.filter(point => point.quality);
    return { reference, runs, observations, issues };
  }

  const runDefinitions = {
    gdp: { ...definitions.gdp, modelVariable: 'total real gdp', note: 'Year-on-year change in saved total real GDP using the same annual sample in consecutive years.' },
    energy: { ...definitions.energy, note: 'Saved total normalized energy demand divided by real GDP in millions of local currency units.' },
    forest: { ...definitions.forest, note: 'Saved forest area from the GEM run.' },
    employment: {
      id: 'additional-green-employment', dimension: 'economic', modelVariable: 'additional green jobs',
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
    const scenario = { id: packet.run, name: packet.run, kind: 'model-run' };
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
      const source = { file: packet.source, model: packet.model, savedTime: row.time };
      run.gdp.push(observation(runDefinitions.gdp, scenario, row.year, growth, {
        ...source, modelVariable: 'total real gdp', previousSavedTime: previous?.time,
      }, 'Saved run · derived', previous ? '' : 'No prior-year value'));
      run.energy.push(observation(runDefinitions.energy, scenario, row.year, intensity, {
        ...source, modelVariable: 'total normalized energy demand / total real gdp',
      }, 'Saved run · derived'));
      run.forest.push(observation(runDefinitions.forest, scenario, row.year, row.forest,
        { ...source, modelVariable: 'forest' }, 'Saved run'));
      if (hasEmployment) {
        run.employment.push(observation(runDefinitions.employment, scenario, row.year, row.additionalGreenEmployment,
          { ...source, modelVariable: 'additional green jobs' }, 'Saved run · difference versus BAU'));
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
