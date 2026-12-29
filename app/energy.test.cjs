'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, 'energy.js'), 'utf8');
const hybridCode = fs.readFileSync(path.join(__dirname, 'hybrid.js'), 'utf8');
const heatCode = ['levels.js', 'point-edit.js', 'heat.js', 'house.js']
  .map((file) => fs.readFileSync(path.join(__dirname, file), 'utf8'))
  .join('\n');
const project = (id = 'test') => ({ id, scope: ['h', 'e'], layers: { h: [] } });
function start(current = project()) {
  const ctx = {
    current,
    dec: (n, d) => n.toLocaleString('pl-PL', { maximumFractionDigits: d }),
    safe: (x) => String(x ?? '').replaceAll('<', '&lt;'),
    ico: () => '',
    persist: () => {},
    notify: () => {},
  };
  // Expose private, pure functions in this test context only.
  return vm.runInNewContext(
    heatCode +
      '\n' +
      code.replace(
        /return\s*\{\s*render,\s*items,\s*pipeRows,\s*modelName\s*,?\s*\};/,
        'return {render,items,pipeRows,state,getPipe,number,measured,hydroCalc,modelName,pumpCalc,annualCalc,pvCalc,setMode};',
      ) +
      '\nEnergy',
    ctx,
  );
}
const near = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-8, x + ' ≈ ' + y);
const E = start();
test('Polish input preserves zero and rejects incomplete, negative and non-finite quantities', () => {
  assert.equal(E.number(' 1,25 ', 'heat'), 1.25);
  assert.equal(E.number('0', 'house'), 0);
  for (const x of ['', ' ', '1,2.3', '1e3', '1 2', '0', '-2', 'NaN', null, 'Infinity'])
    assert.equal(E.number(x, 'heat'), null);
  assert.equal(E.number('1,5', 'roof'), null);
  assert.equal(E.number('0', 'roof'), 0);
});
test('Plan length is calibrated, missing scales or paths do not silently become zero', () => {
  const r = {
    path: [
      [0, 0],
      [3, 4],
      [3, 8],
    ],
  };
  assert.equal(E.measured(r, null), null);
  assert.equal(E.measured(undefined, 1), null);
  assert.equal(E.measured(r, 0.5), 4.5);
  const h = E.state().hydro;
  E.getPipe(h).len = '9';
  h.source = 'ZW01';
  assert.equal(E.getPipe(h).len, undefined);
  E.getPipe(h).vertical = '4';
  h.source = '';
  assert.equal(E.getPipe(h).len, '9');
});
test('Volume flow, area and flow reversal between known velocity and known flow', () => {
  const p = { temp: '20', len: '12', mode: 'rate', rate: '9', bore: '16', rough: '0,01', vertical: '2' };
  const x = E.hydroCalc(p);
  near(x.m3h, 0.54);
  near(x.velocity, 0.00015 / (0.008 ** 2 * Math.PI));
  near(x.volume, 12 * Math.PI * 0.008 ** 2 * 1000);
  near(E.hydroCalc({ ...p, mode: 'speed', speed: String(x.velocity) }).rate, 9);
  near(E.hydroCalc({ ...p, mode: 'heat', heat: '8', delta: '5' }).m3h, (8000 * 3600) / (998.19 * 4186 * 5));
  assert.equal(E.hydroCalc({ ...p, mode: 'heat', heat: '8', delta: '' }).m3h, null);
  assert.equal(E.hydroCalc(p, 4.5).length, 6.5);
  assert.equal(E.hydroCalc(p, null).length, null);
  assert.equal(E.hydroCalc(p, null).loss, null);
});
test('Darcy pressure drop is bounded to supported flow regimes', () => {
  const p = { temp: '20', len: '1', mode: 'speed', speed: '0.1', bore: '10', rough: '0' };
  const x = E.hydroCalc(p);
  near(x.re, (0.1 * 0.01) / 1.005e-6);
  near(x.perM, (32 * 998.19 * 1.005e-6 * 0.1) / 0.01 ** 2);
  const tr = E.hydroCalc({ ...p, speed: '0.3' });
  assert.equal(tr.transition, true);
  assert.equal(tr.loss, null);
  const t = E.hydroCalc({ ...p, speed: '1', rough: '0.01' });
  const f = 0.25 / Math.log10(0.001 / 3.7 + 5.74 / t.re ** 0.9) ** 2;
  near(t.loss, (f * 998.19) / 20);
  assert.equal(E.hydroCalc({ ...p, speed: '1', rough: '' }).loss, null);
  assert.equal(E.hydroCalc({ ...p, speed: '1', rough: '1' }).loss, null);
  assert.equal(E.hydroCalc({ ...p, mode: 'rate', rate: '999', bore: '2' }).loss, null);
});
test('Neither a new project nor a legacy project ID injects example data or results', () => {
  for (const id of ['test', 'aster']) {
    const p = project(id),
      e = start(p),
      s = e.state(),
      pipe = e.getPipe(s.hydro);
    assert.equal(e.items().length, 0);
    for (const key of [
      'air',
      'supply',
      'extras',
      'co',
      'dhw',
      'spaceFactor',
      'waterFactor',
      'preview',
      'picked',
    ])
      assert.ok(!s.pump[key]);
    assert.equal(Object.keys(s.pump.loads).length, 0);
    for (const key of ['house', 'yield1', 'wp', 'roof', 'goal', 'mode', 'picked']) assert.ok(!s.pv[key]);
    for (const key of ['temp', 'bore', 'len', 'rate', 'rough', 'vertical']) assert.ok(!pipe[key]);
    for (const value of Object.values(e.annualCalc(s.pump))) assert.equal(value, null);
    for (const value of Object.values(e.pumpCalc(s.pump))) assert.equal(value, null);
    for (const value of Object.values(e.pvCalc(s.pv, null))) assert.ok(value == null);
    for (const [key, value] of Object.entries(e.hydroCalc(pipe)))
      assert.equal(value, key === 'transition' ? false : null);
    assert.equal(p.energy, undefined);
  }
});
test('The operating point requires both temperatures. No incomplete point is estimated', () => {
  const p = E.state().pump;
  p.preview = 'PC';
  p.points = { '2_35': { output: '5', cop: '3,5' } };
  for (const [air, supply] of [
    ['', ''],
    ['2', ''],
    ['', '35'],
  ]) {
    const r = E.pumpCalc({ ...p, air, supply });
    for (const key of ['output', 'input', 'cop', 'difference']) assert.equal(r[key], null);
  }
  p.air = '2';
  p.supply = '35';
  p.loads['2'] = '4,2';
  const [output, cop] = [5, 3.5],
    r = E.pumpCalc(p);
  near(r.input, output / cop);
  near(r.difference, output - 4.2);
});
test('Hydraulics never assumes water properties or a zero vertical length', () => {
  const h = E.state().hydro;
  h.source = 'ZW1';
  const p = Object.assign(E.getPipe(h), { bore: '20', rate: '6', rough: '0,01' });
  const result = E.hydroCalc(p, 5);
  assert.ok(result.velocity > 0);
  assert.equal(result.re, null);
  assert.equal(result.loss, null);
  assert.equal(result.length, null);
  assert.equal(result.volume, null);
  assert.equal(E.hydroCalc({ ...p, mode: 'heat', heat: '9', delta: '8' }).flow, null);
  p.vertical = '0';
  p.temp = '20';
  assert.equal(E.hydroCalc(p, 5).length, 5);
  assert.ok(E.hydroCalc(p, 5).loss > 0);
});
test('Każda para temperatur ma osobne odczyty. Puste pola i błędny COP nie dają poboru', () => {
  const p = E.state().pump;
  p.points = {};
  let i = 0;
  for (const air of ['-7', '2', '7'])
    for (const supply of ['35', '55']) {
      p.points[air + '_' + supply] = { output: ++i, cop: '2,5' };
    }
  i = 0;
  for (p.air of ['-7', '2', '7'])
    for (p.supply of ['35', '55']) {
      const x = E.pumpCalc(p);
      near(x.output, ++i);
      near(x.cop, 2.5);
      near(x.input, i / 2.5);
      assert.equal(x.difference, null);
    }
  p.points['7_55'].cop = '0';
  assert.equal(E.pumpCalc(p).input, null);
  assert.equal(E.modelName({ inside: 'WE', outside: 'ZE' }), 'WE + ZE');
});
test('Annual calculation separates input energy, useful heat, SPF and extra electricity', () => {
  const p = { co: '5400', spaceFactor: '3', dhw: '1200', waterFactor: '2,4', extras: '100' };
  near(E.annualCalc(p).total, 2400);
  assert.equal(E.annualCalc({ ...p, spaceFactor: '0' }).total, null);
  assert.equal(E.annualCalc({ ...p, waterFactor: '', dhw: '0' }).total, 1900);
  assert.equal(E.annualCalc({ ...p, extras: '' }).total, null);
  assert.equal(E.annualCalc({ ...p, dhw: '' }).total, null);
});
test('PV never adds the pump twice. Separate meter totals survive mode switches', () => {
  const p = { house: '7000', mode: 'included', wp: '400', yield1: '950', goal: '100' };
  assert.equal(E.pvCalc({ ...p, mode: '' }, 3000).all, null);
  assert.equal(E.pvCalc({ ...p, goal: '' }, 3000).count, null);
  assert.equal(E.pvCalc(p, 3000).all, 7000);
  E.setMode(p, 'annual');
  assert.equal(E.pvCalc(p, 3000).all, null);
  p.house = '4000';
  assert.equal(E.pvCalc(p, 3000).all, 7000);
  assert.equal(E.pvCalc(p, null).count, null);
  E.setMode(p, 'manual');
  p.external = '2000';
  assert.equal(E.pvCalc(p, 3000).all, 6000);
  E.setMode(p, 'included');
  assert.equal(p.house, '7000');
  E.setMode(p, 'annual');
  assert.equal(p.house, '4000');
});
test('PV compares rounded-up need against the roof cap and reports a shortfall', () => {
  const p = { house: '5000', mode: 'included', wp: '400', yield1: '1000', goal: '100', roof: '9' };
  const x = E.pvCalc(p, null);
  assert.equal(x.need, 13);
  assert.equal(x.count, 9);
  near(x.kwp, 3.6);
  near(x.production, 3600);
  near(x.remaining, 1400);
  assert.equal(E.pvCalc({ ...p, roof: '' }, null).count, 13);
  assert.equal(E.pvCalc({ ...p, house: '4800', roof: '' }, null).count, 12);
  assert.equal(E.pvCalc({ ...p, roof: '0' }, null).count, 0);
  assert.equal(E.pvCalc({ ...p, roof: '5.5' }, null).count, null);
  assert.equal(E.pvCalc({ ...p, yield1: '0' }, null).count, null);
  assert.equal(E.pvCalc({ ...p, goal: '50' }, null).count, 7);
});
test('Only saved, explicit picks in active branches are returned as quote rows', () => {
  const p = project('aster'),
    e = start(p),
    s = e.state();
  p.energy = s;
  assert.equal(e.items().length, 0);
  const m = { inside: 'Moduł A', outside: 'Pompa 2' };
  s.pump.picked = m;
  s.pv.picked = { wp: 450, qty: 12 };
  assert.equal(e.items().length, 2);
  assert.ok(e.items()[0].label.includes(m.inside) && e.items()[0].label.includes(m.outside));
  assert.equal(e.items()[1].qty, 12);
  p.scope = ['h'];
  assert.equal(e.items().length, 1);
  s.pump.picked = ' ';
  assert.equal(e.items().length, 0);
  p.scope = ['e'];
  s.pv.picked.qty = 0;
  assert.equal(e.items().length, 0);
});
function panel() {
  const nodes = new Map();
  return {
    querySelector(key) {
      if (!nodes.has(key)) nodes.set(key, { innerHTML: '', focus() {} });
      return nodes.get(key);
    },
  };
}
test('Blank views only prefill the editable floor height and leave the project untouched', () => {
  for (const id of ['test', 'aster']) {
    const p = project(id),
      e = start(p),
      el = panel();
    for (const view of ['hydro', 'pump', 'pv', 'heat']) {
      e.render(el, view);
      assert.match(el.innerHTML, /en-grid/);
      assert.doesNotMatch(
        el.innerHTML,
        /undefined|NaN|Infinity|Projekt przykładowy|data-en-do="pick(PV|Pump)"|en-current|en-array/,
      );
      assert.doesNotMatch(
        el.innerHTML.replace(/<input[^>]*data-house="height0"[^>]*>/, ''),
        /<input\b[^>]*value="[^"]+"/,
      );
      assert.equal(p.house, undefined);
      assert.doesNotMatch(el.innerHTML, /<option value="[-0-9][^"]*" selected/);
      assert.equal(p.energy, undefined);
      assert.equal(p.heat, undefined);
    }
  }
});
test('User selections persist across views, with no pending quote before a pick', () => {
  const p = project(),
    e = start(p),
    el = panel();
  e.render(el, 'pump');
  const press = (enDo) =>
    el.onclick({
      target: {
        closest() {
          return { dataset: { enDo } };
        },
      },
    });
  const select = (enK, value) => el.onchange({ target: { tagName: 'SELECT', dataset: { enK }, value } });
  const input = (enK, value) =>
    el.oninput({
      target: {
        tagName: 'INPUT',
        dataset: { enK },
        value,
        setAttribute() {},
        closest: () => ({ querySelector: () => ({}) }),
      },
    });
  press('pickPump');
  assert.equal(e.items().length, 0);
  input('model', 'Pompa A');
  assert.doesNotMatch(el.innerHTML, /en-current/);
  select('air', '2');
  select('supply', '55');
  input('output', '5');
  input('cop', '3');
  e.render(el, 'pump');
  assert.match(el.innerHTML, /en-current/);
  input('load', '4,1');
  input('extras', '0');
  press('pickPump');
  assert.equal(e.items().length, 1);
  e.render(el, 'pv');
  press('pickPV');
  assert.equal(e.items().length, 1);
  select('pvMode', 'included');
  input('house', '4400');
  input('wp', '400');
  input('yield1', '1000');
  press('pickPV');
  assert.equal(e.items().length, 1);
  input('goal', '100');
  press('pickPV');
  assert.equal(e.items()[1].qty, 11);
  assert.equal(e.state().pump.loads['2'], '4,1');
  assert.equal(e.state().pump.extras, '0');
  assert.equal(e.state().pv.house, '4400');
  press('dropPV');
  assert.equal(e.items().length, 1);
  e.render(el, 'pump');
  press('dropPump');
  assert.equal(e.items().length, 0);
});
test('Hybrid templates require explicit selection and respect scope and existing edits', () => {
  const current = project(),
    el = panel();
  let saves = 0;
  const hybrid = vm.runInNewContext(hybridCode + '\nHybrid', {
    current,
    dec: String,
    ico: () => '',
    safe: (x) => String(x ?? ''),
    persist: () => saves++,
    tx: () => {},
    $: () => ({}),
  });
  hybrid.render(el);
  assert.equal(current.hybrid, undefined);
  assert.doesNotMatch(el.innerHTML, /hyGraph|data-hy="|checked/);
  const click = (hytab) => el.onclick({ target: { closest: () => ({ dataset: { hytab } }) } });
  click('heat');
  assert.equal(current.hybrid.type, 'heat');
  assert.equal(current.hybrid.solar, undefined);
  assert.equal(current.hybrid.heat.mode, undefined);
  assert.match(el.innerHTML, /Współpraca do ustalenia/);
  el.oninput({ target: { dataset: { hy: 'boiler' }, value: 'Opis użytkownika' } });
  click('solar');
  assert.match(el.innerHTML, /data-hy="storage"/);
  el.oninput({ target: { dataset: { hy: 'battery' }, type: 'checkbox', checked: false } });
  assert.doesNotMatch(el.innerHTML, /data-hy="storage"/);
  click('heat');
  assert.match(el.innerHTML, /Opis użytkownika/);
  current.scope = ['e'];
  hybrid.render(el);
  assert.equal(current.hybrid.type, 'heat');
  assert.doesNotMatch(el.innerHTML, /hyGraph|data-hytab="heat"/);
  click('solar');
  assert.equal(current.hybrid.solar.battery, false);
  assert.equal(saves, 6);
});
