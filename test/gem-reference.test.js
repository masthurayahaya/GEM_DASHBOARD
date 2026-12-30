'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { read } = require('../gem-reference');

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
    C42: { t: 'n', v: 0.05 }, AF42: { t: 'n', v: 0.04 }, BA42: { t: 'n', v: 1 },
    M107: { t: 'n', v: 2 }, W107: { t: 'n', v: 0 },
    B66: { t: 'n', v: 42 }, W66: { t: 's', v: '--' }, Y66: { t: 'e', v: 15 },
  });
  Object.assign(forest, {
    A3: { v: 'forest' }, A4: { v: ' : sample run 1' }, A5: { v: ' : sample run 2' },
    C2: { v: 'sample run 1' }, D2: { v: 'sample run 2' },
    B4: { t: 'n', v: 39 }, B5: { t: 'n', v: 40 },
  });
  return { Sheets: { data, data2: {}, 'growth of biomass': forest } };
}

test('reference workbook keeps its three indicators separate from named Forest Cover runs', () => {
  const { reference, runs } = read(workbook());
  assert.deepEqual(Object.keys(reference), ['gdp', 'energy', 'forest']);
  assert.equal(reference.gdp[0].value, 5);
  assert.equal(reference.gdp.find(point => point.year === 2030).type, 'Workbook projection');
  assert.equal(reference.gdp.at(-1).year, 2050);
  assert.equal(reference.energy.at(-1).value, 0);
  assert.deepEqual(reference.forest.slice(-3).map(point => [point.cell, point.value, point.quality]), [
    ['W66', null, 'Missing marker'], ['X66', null, 'Blank'], ['Y66', null, 'Workbook error'],
  ]);
  assert.deepEqual(runs.map(item => [item.id, Object.keys(item), item.forest[0].value]), [
    ['sample run 1', ['id', 'forest'], 39], ['sample run 2', ['id', 'forest'], 40],
  ]);
  assert.equal(runs[0].forest[0].sheet, 'growth of biomass');
});

test('rejects a shifted year header or mismatched run labels', () => {
  const shifted = workbook();
  shifted.Sheets.data.B1 = { v: 2001 };
  assert.throws(() => read(shifted), /Unexpected year labels/);
  const wrongRun = workbook();
  wrongRun.Sheets['growth of biomass'].D2 = { v: 'unrelated run' };
  assert.throws(() => read(wrongRun), /do not match the run header/);
});
