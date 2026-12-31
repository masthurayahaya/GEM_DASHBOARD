'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { defaultPacket } = require('../api/gem-default-run');
const { readRun } = require('../gem-reference');
const dashboard = require('../policy-dashboard');
const analysis = require('../gem-analysis');
const pathways = require('../gem-pathways');

const fixture = {
  format:'gem-annual-run-v1',run:'Test run',source:'test.vdf',sourceSha256:'a'.repeat(64),model:'test.mdl',annualSampling:'Synthetic regression fixture',
  rows:[{year:2030,time:2030,realGdp:10,energyDemand:1,forest:2,additionalGreenEmployment:3},
        {year:2031,time:2031,realGdp:11,energyDemand:1,forest:2,additionalGreenEmployment:4}]
};
test('default API requires environment-specific protected results and validates through the original reader', () => {
  const payload = JSON.stringify(fixture);
  assert.equal(defaultPacket({VERCEL_ENV:'production',GEM_DEFAULT_RUN_JSON:payload}),null);
  assert.deepEqual(defaultPacket({VERCEL_ENV:'production',GEM_PROTECTED_PRODUCTION_RUN_JSON:payload}),fixture);
  assert.equal(defaultPacket({VERCEL_ENV:'preview',GEM_PROTECTED_PRODUCTION_RUN_JSON:payload}),null);
  assert.equal(defaultPacket({VERCEL_ENV:'development',GEM_DEFAULT_RUN_JSON:payload,GEM_PROTECTED_PRODUCTION_RUN_JSON:payload}),null);
  assert.equal(defaultPacket({VERCEL_ENV:'production'}),null);
  assert.throws(()=>defaultPacket({VERCEL_ENV:'production',GEM_PROTECTED_PRODUCTION_RUN_JSON:'{}'}),/annual run JSON/);
  assert.equal(defaultPacket({VERCEL_ENV:'preview'}),null);
  assert.deepEqual(defaultPacket({VERCEL_ENV:'preview',GEM_DEFAULT_RUN_JSON:payload}),fixture);
  assert.throws(()=>defaultPacket({VERCEL_ENV:'preview',GEM_DEFAULT_RUN_JSON:'{}'}),/annual run JSON/);
});
test('additional imports retain the default run and never claim unverified compatible baselines', () => {
  const initial=readRun(fixture), extra=readRun({...fixture,run:'Extra test run'});
  const all=dashboard.sources(undefined,initial,[extra]);
  assert.deepEqual(all.map(s=>s.id),['current-policy','imported-run:Extra test run']);
  assert.ok(analysis.comparators(all[1],[...all,{id:'workbook-run:test'}]).length===0);
  const rows=pathways.snapshot(pathways.sources(undefined,initial,[extra]),2031);
  assert.deepEqual(rows.find(r=>r.indicator.key==='additional-employment').cells.map(c=>c.point.value),[4,4]);
  assert.ok(rows.find(r=>r.indicator.key==='green-employment').cells.every(c=>c.point===undefined));
});
