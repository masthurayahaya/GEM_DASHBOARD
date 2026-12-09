const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('editing the import invalidates a validation response still in flight', async () => {
 const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
 const src = html.slice(html.indexOf('let workbook='), html.indexOf("el('accept').addEventListener"));
 const elements = new Map();
 const el = id => {
  if (!elements.has(id)) elements.set(id, {
   handlers: {}, value: '', hidden: false, replaceChildren(){}, append(){},
   addEventListener(event, callback){ this.handlers[event] = callback; }
  });
  return elements.get(id);
 };
 let resolve;
 const context = vm.createContext({ el, error(){}, fetch: () => new Promise(done => { resolve = done; }), pending: null });
 vm.runInContext(src, context);
 el('input').value = 'first dataset';
 const validation = el('validate').handlers.click();
 el('input').value = 'different dataset';
 el('input').handlers.input();
 resolve({ ok: true, json: async () => ({ records: [{ scenario: 'old' }], warnings: [], errors: [] }) });
 await validation;
 assert.equal(context.pending, null);
 assert.equal(el('accept').hidden, true);
});
