'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { read, readRun, runDefinitions } = require('../gem-reference');

function workbook() {
  const data = { A1: { v: 'Time' } };
  const forest = { A1: { v: 'Time (Year)' } };
  for (let index = 1; index <= 51; index++) {
    const prefix = index >= 26 ? 'A' : '';
    const column = prefix + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[index % 26];
    data[column + '1'] = forest[column + '1'] = { v: 1999 + index };
  }
  Object.assign(data, {
    A42: { v: 'real gdp growth rate' }, A107: { v: 'energy demand per million LCU' }, A66: { v: 'forest' },
    C42: { t: 'n', v: 0.05 }, AE42: { t: 'n', v: 0.04 }, AF42: { t: 'n', v: 0.04 }, BA42: { t: 'n', v: 1 },
    M107: { t: 'n', v: 2 }, W107: { t: 'n', v: 0 },
    B66: { t: 'n', v: 42 }, W66: { t: 's', v: '--' }, Y66: { t: 'e', v: 15 },
    AZ42: { t: 'n', v: 0.04 },
  });
  Object.assign(forest, {
    A3: { v: 'forest' }, A4: { v: ' : sample run 1' }, A5: { v: ' : sample run 2' },
    C2: { v: 'sample run 1' }, D2: { v: 'sample run 2' },
    B4: { t: 'n', v: 39 }, B5: { t: 'n', v: 40 },
  });
  return { Sheets: { data, data2: {}, 'growth of biomass': forest } };
}

test('reference workbook keeps its three indicators separate from named Forest Cover runs', () => {
  const { reference, runs, observations, issues } = read(workbook(), 'approved.xlsx');
  assert.deepEqual(Object.keys(reference), ['gdp', 'energy', 'forest']);
  assert.equal(reference.gdp[0].value, 5);
  assert.equal(reference.gdp.find(point => point.year === 2030).type, 'Workbook projection');
  assert.equal(reference.gdp.at(-1).year, 2050);
  assert.equal(reference.energy.at(-1).value, 0);
  assert.deepEqual(reference.forest.slice(-3).map(point => [point.source.cell, point.value, point.quality]), [
    ['W66', null, 'Missing marker'], ['X66', null, 'Blank'], ['Y66', null, 'Workbook error'],
  ]);
  assert.deepEqual(runs.map(item => [item.id, Object.keys(item), item.forest[0].value]), [
    ['sample run 1', ['id', 'forest'], 39], ['sample run 2', ['id', 'forest'], 40],
  ]);
  assert.equal(runs[0].forest[0].source.worksheet, 'growth of biomass');
  assert.equal(reference.gdp[0].source.file, 'approved.xlsx');
  assert.equal(reference.gdp[0].source.rawValue, 0.05);
  assert.equal(reference.gdp[0].source.modelVariable, 'real GDP exogenous');
  assert.deepEqual(reference.gdp[0].source.inputCells, ['B41', 'C41']);
  assert.equal(reference.gdp[0].source.workbookVariable, 'real gdp growth rate');
  assert.equal(reference.gdp[0].indicator, 'gdp-growth');
  assert.equal(reference.gdp[0].dimension, 'economic');
  assert.equal(reference.gdp[0].scenario.kind, 'reference');
  assert.equal(runs[0].forest[0].scenario.kind, 'model-run');
  assert.ok(issues.every(point => point.value === null));
  assert.equal(new Set(observations.map(row => [row.scenario.id,row.indicator,row.year].join('|'))).size, observations.length);
});

test('accepts a later reporting year without using unlabelled cells or rounding source values', () => {
  const revised = workbook();
  revised.Sheets.data.BA1 = { v: 2051 };
  revised.Sheets.data.BA42 = { t: 'n', v: 0.0436123456789123 };
  const value = read(revised).reference.gdp.at(-1);
  assert.equal(value.year, 2051);
  assert.equal(value.source.rawValue, 0.0436123456789123);
  assert.equal(value.value, 0.0436123456789123 * 100);
  assert.equal(value.type, 'Reference · cutoff unconfirmed');
  assert.equal(read(workbook()).reference.gdp.at(-1).year, 2050);
});

test('rejects a shifted year header or mismatched run labels', () => {
  const shifted = workbook();
  shifted.Sheets.data.B1 = { v: 2001 };
  assert.throws(() => read(shifted), /Unexpected year labels/);
  const wrongRun = workbook();
  wrongRun.Sheets['growth of biomass'].D2 = { v: 'unrelated run' };
  assert.throws(() => read(wrongRun), /do not match the run header/);
});

function packet() {
  return {
    format: 'gem-annual-run-v1', run: 'Current Policy Scenario', model: 'Example.mdl',
    source: 'Example.vdf', sourceSha256: 'a'.repeat(64), annualSampling: 'Every twelfth observation.',
    rows: [
      { year: 2020, time: 2020.01, realGdp: 50_000_000, energyDemand: 100, forest: 24 },
      { year: 2021, time: 2021.01, realGdp: 52_000_000, energyDemand: 104, forest: 23 },
    ],
  };
}

test('keeps Current Policy in a saved run and derives annual GDP growth and energy intensity', () => {
  const run = readRun(packet());
  assert.equal(run.reference, undefined);
  assert.equal(run.gdp[0].value, null);
  assert.equal(run.gdp[0].quality, 'No prior-year value');
  assert.ok(Math.abs(run.gdp[1].value - 4) < 1e-10);
  assert.equal(run.gdp[1].source.file, 'Example.vdf');
  assert.equal(run.gdp[1].source.previousSavedTime, 2020.01);
  assert.equal(run.gdp[1].source.savedTime, 2021.01);
  assert.deepEqual(run.energy.map(point => point.value), [2, 2]);
  assert.deepEqual(run.forest.map(point => point.value), [24, 23]);
  assert.equal(runDefinitions.energy.unit, 'TJ per million LCU');
  assert.equal(runDefinitions.forest.unit, 'ha');
  assert.equal(run.employment, undefined);
});

test('adds saved green employment only when supplied and preserves negative values', () => {
  const uploaded = packet();
  uploaded.rows[0].additionalGreenEmployment = -41.5;
  uploaded.rows[1].additionalGreenEmployment = 13;
  const run = readRun(uploaded);
  assert.deepEqual(run.employment.map(point => point.value), [-41.5, 13]);
  assert.equal(run.employment[0].type, 'Saved run · difference versus BAU');
  assert.equal(runDefinitions.employment.unit, 'Persons');
  assert.equal(read(workbook()).reference.employment, undefined);
  delete uploaded.rows[1].additionalGreenEmployment;
  assert.throws(() => readRun(uploaded), /invalid annual observation/);
});

test('reconciles saved green employment against the underlying pair before showing both', () => {
  const uploaded = packet();
  Object.assign(uploaded.rows[0], { greenEmployment: 79.5, baselineGreenEmployment: 121, additionalGreenEmployment: -41.5 });
  Object.assign(uploaded.rows[1], { greenEmployment: 134, baselineGreenEmployment: 121, additionalGreenEmployment: 13 });
  const run = readRun(uploaded);
  assert.deepEqual(run.employmentComparison.current.map(point => point.value), [79.5, 134]);
  assert.deepEqual(run.employmentComparison.baseline.map(point => point.value), [121, 121]);
  uploaded.rows[1].baselineGreenEmployment = 120;
  assert.throws(() => readRun(uploaded), /do not reconcile/);
});

test('rejects gaps, incorrect timestamps, and invalid GDP denominators', () => {
  for (const change of [{ year: 2022, time: 2022 }, { time: 2020.01 }, { realGdp: 0 }]) {
    const invalid = packet();
    Object.assign(invalid.rows[1], change);
    assert.throws(() => readRun(invalid), /invalid annual observation/);
  }
});
