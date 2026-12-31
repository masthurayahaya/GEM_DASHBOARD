'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const model = require('../gem-pathways');
const point = (year,value) => ({year,value,source:{file:'fixture'}});
const current = {id:'Current model run',gdp:[point(2030,5),point(2031,4)],energy:[point(2030,2)],employment:[point(2030,-8)],employmentComparison:{current:[point(2030,72)],baseline:[point(2030,80)]}};
const workbook = {reference:{gdp:[point(2030,9)]},runs:[{id:'Run A',forest:[point(2030,20)]},{id:'Run B',forest:[point(2030,25)]}]};
test('all eight slots plus explicitly separated employment stock and difference; no cross-source borrowing',()=>{
 const sources = model.sources(workbook,current);
 const rows = model.snapshot(sources,2030);
 assert.equal(rows.length,10);
 assert.ok(rows.find(r=>r.indicator.key==='jobs').cells.every(c=>c.point===undefined));
 assert.deepEqual(rows.find(r=>r.indicator.key==='green-employment').cells.map(c=>c.point?.value),[72,undefined,undefined,undefined,80]);
 assert.deepEqual(rows.find(r=>r.indicator.key==='additional-employment').cells.map(c=>c.point?.value),[-8,undefined,undefined,undefined,undefined]);
 assert.deepEqual(rows.find(r=>r.indicator.key==='gdp').cells.map(c=>c.point?.value),[5,undefined,undefined,9,undefined]);
 assert.deepEqual(model.years(sources),[2030,2031]);
});
test('only supported comparable pairs produce deltas; preserve saved employment difference',()=>{
 const sources = model.sources(workbook,current);
 const bau = sources.find(s=>s.id==='saved-bau');
 const comparisons = model.comparison(sources,bau,2030);
 assert.deepEqual(comparisons[0].paired.map(r=>[r.indicator.key,r.delta.raw]),[['green-employment',-8]]);
 assert.ok(comparisons.slice(1).every(c=>!c.compatible && c.paired.length===0));
 assert.equal(model.comparison(sources,bau,2031)[0].paired.length,0);
 const a = sources.find(s=>s.name==='Run A');
 const b = sources.find(s=>s.name==='Run B');
 assert.equal(model.comparison([a,b],a,2030)[0].paired[0].delta.raw,5);
 assert.match(model.comparison([a,b],a,2030)[0].interpretation,/run versions/);
});
