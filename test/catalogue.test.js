const { test } = require('node:test');
const assert = require('node:assert/strict');
const { draft, inspect, requireOfficer } = require('../lib/catalogue');
const { sameOrigin } = require('../lib/officer-auth');

const csv = [
  'scenario,year,indicator,unit,value,source,assumptions,basis,reference_scenario',
  'Reference,2030,Real GDP,RM bn,100,Illustrative,Reference policies,absolute,',
  'Solar,2030,Real GDP,RM bn,103,Illustrative,Solar policies,absolute,',
  'Mixed,2030,Real GDP,RM bn,,Illustrative,Mixed policies,absolute,'
].join('\n');

const payload = {
  key: 'example',
  name: 'Illustrative renewable pathways',
  source: 'Illustrative',
  text: csv,
  reference: 'Reference',
  scenarios: [
    { name: 'Reference', definition: 'Reference policies' },
    { name: 'Solar', definition: 'Solar policies' },
    { name: 'Mixed', definition: 'Mixed policies' }
  ],
  indicators: [{ name: 'Real GDP', definition: 'GDP in constant prices', frameworkId: inspect(csv).result.indicators[0].frameworkId }]
};

test('preserves modelling basis, missing values, definitions and official mappings', () => {
  const version = draft(payload);
  assert.equal(version.records[2].value, null);
  assert.equal(version.records[2].basis, 'absolute');
  assert.equal(version.indicators[0].definition, 'GDP in constant prices');
  assert.equal(version.scenarios[0].reference, true);
  assert.equal(version.mappings['Real GDP'], payload.indicators[0].frameworkId);
  assert.ok(version.mappings['Real GDP']);
});

test('TSV and CSV yield identical validated records', () => {
  assert.deepEqual(inspect(csv.replaceAll(',', '\t')).records, inspect(csv).records);
});

test('rejects missing review metadata and unofficial framework IDs', () => {
  assert.throws(() => draft({ ...payload, scenarios: [] }), { status: 400 });
  assert.throws(() => draft({ ...payload, indicators: [{ ...payload.indicators[0], frameworkId: 'fake' }] }), { status: 400 });
});

test('rejects insufficient scenarios and invalid reference', () => {
  assert.throws(() => draft({ ...payload, text: csv.split('\n').slice(0, 3).join('\n') }), { status: 422 });
  assert.throws(() => draft({ ...payload, reference: 'Unknown' }), { status: 400 });
});

test('role guards reject missing roles and policy users on management routes', () => {
  assert.throws(() => requireOfficer(null), { status: 403 });
  assert.throws(() => requireOfficer('policy', true), { status: 403 });
  assert.doesNotThrow(() => requireOfficer('technical', true));
});

test('rejects cross-origin and non-JSON writes', () => {
  const req = { headers: { origin: 'https://preview.example', host: 'preview.example', 'content-type': 'application/json' } };
  assert.doesNotThrow(() => sameOrigin(req));
  assert.throws(() => sameOrigin({ headers: { ...req.headers, origin: 'https://other.example' } }), { status: 403 });
  assert.throws(() => sameOrigin({ headers: { ...req.headers, 'content-type': 'text/plain' } }), { status: 415 });
});
