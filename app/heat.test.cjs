const assert = require('node:assert/strict');
const test = require('node:test');
const heat = require('./heat.js');
const building = () => ({
  inside: '20',
  outside: '−20',
  air: '100',
  bridge: '5',
  ground: '15',
  area: '100',
  annual: '120',
  wallArea: '100',
  wallU: '0,30',
  doorArea: '0',
  windowsArea: '10',
  windowsU: '1,1',
  roofArea: '100',
  roofU: '0,2',
  otherArea: '0',
});
const near = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-8);
test('Bilans strat i moc przy temperaturach zewnętrznych w punktach porównania', () => {
  const r = heat.calc(building());
  near(r.ht, 81);
  near(r.hv, 34);
  near(r.kw, 4.6);
  near(r.specific, 46);
  near(r.loads[-7], 3.105);
  near(r.loads[2], 2.07);
  near(r.loads[7], 1.495);
  near(r.yearly, 12000);
  assert.deepEqual(r.missing, []);
});
test('Pusta pozycja nie liczy się jak zero, a wskaźnik roczny nie wynika z mocy', () => {
  for (const [k, val] of [
    ['wallU', ''],
    ['doorArea', ''],
    ['windowsArea', '-2'],
    ['air', '0'],
    ['inside', '7'],
    ['outside', '31'],
    ['wallArea', '1e2'],
    ['bridge', '1..5'],
  ]) {
    const r = heat.calc({ ...building(), [k]: val });
    assert.equal(r.kw, null, k);
    assert(!r.transfer);
  }
  assert.equal(heat.calc({ ...building(), annual: '' }).yearly, null);
  assert.equal(heat.calc({}).yearly, null);
});
test('Każdy projekt otwiera pusty formularz strat, a wpisane dane pozostają bez zmian', () => {
  for (const id of ['aster', 'nowy']) {
    const p = { id },
      s = heat.state(p),
      r = heat.calc(s),
      pump = {};
    assert.deepEqual(s, {});
    assert.equal(p.heat, undefined);
    for (const k of ['ht', 'hv', 'kw', 'h', 'yearly', 'specific']) assert.equal(r[k], null);
    assert.ok(Object.values(r.loads).every((v) => v === null));
    assert.equal(heat.copy(s, pump, true), false);
    assert.deepEqual(pump, {});
    p.heat = { inside: '22', bridge: '0' };
    assert.deepEqual(heat.state(p), p.heat);
    assert.equal(heat.calc(heat.state(p)).kw, null);
  }
});
test('Pompę zasilają trzy moce, a ciepło roczne jest zmieniane wyłącznie na życzenie', () => {
  const pump = { co: '5100', dhw: '900', spaceFactor: '3', air: '2', picked: { id: 'X' } },
    b = building();
  assert(heat.copy(b, pump));
  assert.equal(pump.co, '5100');
  assert.equal(pump.loads[-7], '3,105');
  assert(!heat.stale(b, pump));
  assert(heat.stale({ ...b, air: '130' }, pump));
  assert(heat.copy(b, pump, true));
  assert.equal(pump.co, '12000');
  assert.equal(pump.dhw, '900');
  assert.equal(pump.picked.id, 'X');
  assert.equal(pump.air, '2');
  assert(!heat.copy({ ...b, annual: '' }, pump, true));
  assert.equal(pump.co, '12000');
  assert(!heat.copy({ ...b, air: '' }, pump));
  assert(!heat.copy({ ...b, wallArea: '40000', wallU: '4' }, pump));
});
