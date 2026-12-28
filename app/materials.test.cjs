'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const EC = require('./ecalc.js'),
  Q = require('./quote.js');
const { spec } = require('./project-data.js');
const pump = 'PC A';
const read = (name) => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
const ws = read('workspace');
const code =
  ['electric', 'energy', 'vent'].map(read).join('\n') +
  '\n' +
  ws.slice(ws.indexOf('function getQuoteItems('), ws.indexOf("$('qNav').onclick")) +
  '\ngetQuoteItems';
const route = (id, len, opts = {}) => ({
  id,
  t: id.replace(/\d+$/, ''),
  path: [
    [0, 0],
    [len * 10, 0],
  ],
  ...opts,
});
function fixture() {
  const p = EC.prepare({
    ref: 'P-001',
    scope: ['e', 'h', 'r'],
    ratio: 0.1,
    layers: { e: [], h: [], r: [] },
    energy: { hydro: { pipes: {} } },
  });
  const items = vm.runInNewContext(code, {
    current: p,
    EC,
    spec,
    $: () => ({}),
    nameOf: (b, n) => (n.path ? spec[b].traces : spec[b].types)[n.t],
    dec: (x, d) => x.toLocaleString('pl-PL', { maximumFractionDigits: d }),
    round: (n) => Math.round(n * 100) / 100,
    lengthOf: (path) =>
      path.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - path[i][0], y - path[i][1]), 0),
  });
  const PlanTables = vm.runInNewContext(read('plan-tables') + '\nPlanTables', {
    spec,
    Quote: Q,
    EC,
    dec: (n, d) => n.toLocaleString('pl-PL', { maximumFractionDigits: d }),
    lengthOf: (path) => path[1][0],
  });
  const tables = (branches = p.scope) =>
    PlanTables.build(
      p,
      branches,
      branches.flatMap((b) =>
        p.layers[b].map((z) => ({ b, z, label: (z.path ? spec[b].traces : spec[b].types)[z.t] })),
      ),
      items(branches),
    );
  return { p, pipes: p.energy.hydro.pipes, live: () => Q.catalog(items()), tables };
}
const priced = (live) => {
  const q = Q.makeQuote({ ref: 'P-001' }, live);
  q.buyer = 'Test';
  q.vendor = 'Firma';
  for (const r of q.rows) r.price = '19,99';
  return q;
};
const oldPipe = { id: 'hy-CW', label: 'Przewód · Ciepła woda', branch: 'h', ref: 'CW01', qty: 6, unit: 'm' };
test('CW01 ma 6 m na planie i 2 m dodatkowo. Wartość rośnie o 39,98 zł, także w starej ofercie', () => {
  const { p, pipes, live } = fixture();
  p.layers.h.push(route('CW01', 6));
  pipes.pipe_CW01 = { bore: '20', vertical: '2' };
  const before = Q.catalog([oldPipe]),
    q = priced(before),
    after = live();
  const row = after.get('hy-CW-d20');
  assert.equal(row.qty, '8');
  assert.equal(row.detail, '6 m z rzutu + 2 m poza rzutem');
  assert.equal(Q.analyze(q, before).total, 11994n);
  assert.equal(Q.alignPipes(q, after), true);
  assert.equal(Q.alignPipes(q, after), false);
  assert.equal(Q.analyze(q, after).draft, true);
  assert.equal(Q.analyze(q, after).conflicts, 1);
  assert.equal(q.rows[0].qty, '6');
  assert.equal(q.rows[0].price, '19,99');
  assert.equal(Q.sync(q, after, [row.id]), 1);
  assert.equal(Q.sync(q, after, [row.id]), 0);
  const model = Q.analyze(q, after);
  assert.equal(model.draft, false);
  assert.equal(model.total, 15992n);
  assert.equal(model.total - 11994n, 3998n);
  assert.match(Q.supplierCSV(model), /"CW01";"Przewód · Ciepła woda · Ø wew. 20 mm";"8";"m"/);
  assert.deepEqual(q, priced(after));
});
test('Wspólny rodzaj i średnica sumują się przed zaokrągleniem. Inne średnice i brak średnicy są osobno', () => {
  const { p, pipes, live } = fixture();
  p.layers.h.push(
    route('CW01', 6),
    route('CW02', 1.1124),
    route('CW03', 2),
    route('CW04', 4),
    route('KA01', 8),
    route('ZW01', 2),
  );
  Object.assign(pipes, {
    pipe_CW01: { bore: '20,0', vertical: '2,1254' },
    pipe_CW02: { bore: '20', vertical: '0' },
    pipe_CW03: { bore: '16', vertical: '1' },
    pipe_ZW01: { bore: '20' },
    pipe_: { bore: '16', len: '500' },
    pipe_KA01: { vertical: '99' },
  });
  const m = live();
  assert.equal(m.size, 5);
  assert.equal(m.get('hy-CW-d20').size, 'Ø wew. 20 mm');
  assert.equal(m.get('hy-CW-d16').size, 'Ø wew. 16 mm');
  assert.equal(m.get('hy-CW-d20').qty, '9,238');
  assert.equal(m.get('hy-CW-d20').ref, 'CW01, CW02');
  assert.equal(m.get('hy-CW-d16').qty, '3');
  assert.equal(m.get('hy-CW-dx').qty, '4');
  assert.equal(m.get('hy-ZW-d20').qty, '2');
  assert.equal(m.get('hy-KA').qty, '8');
  const q = priced(Q.catalog([{ ...oldPipe, ref: 'CW01, CW02, CW03, CW04' }]));
  assert.equal(Q.alignPipes(q, m), false);
  Q.sync(q, m, [...m.keys()]);
  const model = Q.analyze(q, m);
  assert.equal(model.stale, 1);
  assert.equal(model.total, null);
  assert.equal(q.rows[0].price, '19,99');
  assert.ok(q.rows.slice(1).every((r) => !r.price));
});
test('Zmiana pojedynczej rury zachowuje własną nazwę i ilość oraz świadome pominięcia', () => {
  const { p, pipes, live } = fixture();
  p.layers.h.push(route('CW01', 6));
  const q = priced(live());
  Object.assign(q.rows[0], { label: 'Rura z zapasem', qty: '9,75' });
  pipes.pipe_CW01 = { bore: '20,5', vertical: '2' };
  const fresh = live();
  assert.ok(Q.alignPipes(q, fresh));
  Q.sync(q, fresh, [...fresh.keys()]);
  const r = q.rows[0];
  assert.equal(r.label, 'Rura z zapasem');
  assert.equal(r.qty, '9,75');
  assert.equal(r.src.qty, '8');
  assert.equal(r.price, '19,99');
  assert.equal(Q.analyze(q, fresh).total, 19490n);
  const empty = { rows: [], omitted: ['hy-CW'] };
  assert.ok(Q.alignPipes(empty, fresh));
  assert.equal(Q.changes(empty, fresh)[0].change, 'excluded');
  pipes.pipe_CW01.bore = '16';
  assert.equal(Q.alignPipes(q, live()), false);
  assert.equal(Q.analyze(q, live()).pending, 1);
});
test('Brak skali i błędne wartości nie tworzą ilości z samego pionu ani częściowej sumy', () => {
  const { p, pipes, live } = fixture();
  p.layers.h.push(route('CO01', 3));
  pipes.pipe_CO01 = { bore: '16', vertical: '2' };
  p.ratio = null;
  assert.equal(live().get('hy-CO-d16').qty, '');
  p.ratio = 0.1;
  for (const [bore, vertical] of [
    ['-1', '1'],
    ['20', '-2'],
    ['a', '4'],
    ['16', '1,2,3'],
  ]) {
    pipes.pipe_CO01 = { bore, vertical };
    const m = live(),
      q = priced(m);
    q.rows[0].qty = '8';
    const result = Q.analyze(q, m);
    assert.ok(result.draft);
    assert.equal(result.total, null);
    assert.match(result.rows[0].errors.qty, /CO01/);
    assert.doesNotMatch(Q.supplierCSV(result), /;"8";/);
  }
});
test('Szkic i sprzęt ze schematu wymagają decyzji, a przewody z obwodu liczą się tylko raz', () => {
  const { p, live } = fixture();
  p.hybrid = {
    heat: { boiler: 'Kocioł K-01', buffer: 'B-01' },
    solar: { inverter: 'F-01', battery: true, storage: '10 kWh' },
  };
  p.layers.e.push(
    { id: 'R01', t: 'R', x: 0, y: 0 },
    { id: 'G01', t: 'G', cid: 'OB-01', x: 60, y: 0 },
    route('E01', 6, { cid: 'OB-01', from: 'R01', to: 'G01' }),
    route('EL01', 9),
  );
  p.electric.circuits.push({ id: 'OB-01', b: 'R01', name: 'Parter', spare: 10, extra: 2 });
  const m = live(),
    q = priced(m);
  assert.equal(m.get('el-cable-OB-01').qty, '8,8');
  assert.equal(m.get('el-sketch-EL01').qty, '9');
  assert.ok(!m.has('el-sketch-E01'));
  assert.equal(Q.analyze(q, m).pending, 5);
  assert.ok(Q.analyze(q, m).draft);
  assert.equal(Q.sync(q, m, ['hybrid-boiler', 'el-sketch-EL01']), 2);
  assert.equal(Q.sync(q, m, ['hybrid-boiler']), 0);
  q.omitted = Q.changes(q, m).map((x) => x.s.id);
  q.rows.filter((r) => !r.price).forEach((r) => (r.price = '1'));
  assert.equal(Q.analyze(q, m).draft, false);
  const csv = Q.supplierCSV(Q.analyze(q, m));
  assert.match(csv, /Kocioł K-01/);
  assert.match(csv, /EL01/);
  assert.doesNotMatch(csv, /B-01";"1";"szt\."|10 kWh|Falownik/);
  p.layers.e.push({ id: 'F01', t: 'F' });
  p.hybrid.solar.battery = false;
  assert.equal(live().get('el-pt-F').qty, '1');
  assert.ok(!live().has('hybrid-inverter'));
  assert.ok(!live().has('hybrid-storage'));
  p.scope = ['h'];
  assert.equal(live().size, 2);
  p.hybrid.heat.boiler = ' ';
  assert.equal(live().size, 1);
});
test('Wybrana pompa i panele zastępują symbole na planie, zachowując ewentualną drugą pompę', () => {
  const { p, live } = fixture();
  p.layers.h.push({ t: 'PC', id: 'PC01' }, { t: 'PC', id: 'PC02' });
  p.layers.e.push({ t: 'PV', id: 'PV01' });
  p.energy.pump = { picked: pump };
  p.energy.pv = { picked: { wp: 450, qty: 12 } };
  const m = live();
  assert.equal(m.size, 3);
  assert.equal(m.get('hy-PC').ref, 'PC02');
  assert.equal(m.get('energy-pump-' + pump).ref, 'PC01');
  assert.equal(m.get('energy-pv-450').qty, '12');
  p.scope = ['r'];
  assert.equal(live().size, 0);
});
test('W kanale bez liczby równoległych rur komunikat wskazuje właściwe brakujące dane', () => {
  const { p, live } = fixture();
  p.layers.r.push(route('NA01', 6, { diameter: 63, ductType: 'semi' }));
  const first = live(),
    q = priced(first);
  assert.equal(q.rows[0].src.size, 'Ø wew. 63 mm');
  assert.match(Q.analyze(q, first).rows[0].errors.qty, /równoległych/);
  p.layers.r[0].parallel = 2;
  Q.sync(q, live(), [...live().keys()]);
  assert.equal(q.rows[0].qty, '12');
  assert.equal(Q.analyze(q, live()).total, 23988n);
});
test('A3 · podaje obmiar, modele, średnice i rzeczywiste ilości do zakupu z trzech branż', () => {
  const { p, pipes, tables } = fixture();
  p.layers.h.push({ t: 'PC', id: 'PC01' }, route('CW01', 6), route('CW02', 3));
  pipes.pipe_CW01 = { bore: 20, vertical: 2 };
  pipes.pipe_CW02 = { bore: 16, vertical: '1,5' };
  p.energy.pump = { picked: pump };
  p.energy.pv = { picked: { wp: 450, qty: 12 } };
  p.layers.r.push(
    { id: 'J01', t: 'J', model: 'Centrala 300' },
    route('NA01', 6, { ductType: 'semi', diameter: 63, parallel: 2 }),
  );
  p.layers.e.push(
    { id: 'R01', t: 'R', x: 0, y: 0 },
    { id: 'G01', t: 'G', cid: 'OB-01', x: 60, y: 0 },
    route('E01', 6, { cid: 'OB-01', from: 'R01', to: 'G01' }),
    route('EL01', 9),
  );
  p.electric.circuits.push({
    id: 'OB-01',
    b: 'R01',
    name: 'Parter',
    spare: 10,
    extra: 2,
    cable: 'YDY',
    mat: 'Cu',
    cores: 3,
    area: 2.5,
  });
  const [detail, buy] = tables(),
    find = (id) => detail.rows.find((x) => x.values[0] === id).values;
  assert.ok(find('PC01')[3].includes(pump));
  assert.match(find('NA01')[3], /2 × Ø wew. 63 mm/);
  assert.match(find('J01')[3], /300/);
  assert.match(find('CW01')[3], /Ø wew. 20 mm.*\+2 m/);
  assert.equal(find('CW01')[5], '6 m');
  assert.match(find('E01')[3], /YDY · Cu · 3 × 2,5 mm²/);
  const purchase = (ref) => buy.rows.find((x) => x.values[1] === ref).values;
  assert.equal(purchase('PC01')[4], '1 kpl.');
  assert.equal(purchase('Bilans PV')[4], '12 szt.');
  assert.equal(purchase('CW01')[4], '8 m');
  assert.equal(purchase('CW02')[4], '4,5 m');
  assert.equal(purchase('NA01')[3], '6 m');
  assert.equal(purchase('NA01')[4], '12 m');
  assert.equal(purchase('OB-01')[3], '6 m');
  assert.equal(purchase('OB-01')[4], '8,8 m');
  assert.match(purchase('OB-01')[5], /\+2 m.*10%/);
  assert.ok(!buy.rows.some((x) => x.values[1] === 'EL01'));
  assert.ok(!p.quote);
});
test('A3 · respektuje korekty, nie ujawnia cen, danych klienta, robocizny ani niewidocznych warstw', () => {
  const { p, pipes, tables, live } = fixture();
  p.layers.h.push(route('CW01', 6));
  pipes.pipe_CW01 = { bore: 20, vertical: 2 };
  p.layers.r.push({ id: 'J01', t: 'J', model: 'Urządzenie 500' });
  p.energy.pv = { picked: { wp: 460, qty: 8 } };
  p.quote = priced(live());
  p.quote.buyer = 'Klient 445';
  const pipe = p.quote.rows.find((r) => r.src.ref === 'CW01');
  pipe.qty = '9,75';
  pipe.label = 'Rura z zapasem';
  p.quote.rows.push(
    { ...Q.manual('labor'), label: 'Koszt montażu' },
    { ...Q.manual('material'), label: 'Wspornik' },
  );
  const backup = JSON.stringify(p),
    full = tables()[1],
    only = tables(['h']);
  const row = full.rows.find((x) => x.values[1] === 'CW01').values;
  assert.equal(row[4], '9,75 m');
  assert.match(row[5], /ręczna/);
  assert.match(row[2], /Rura z zapasem.*\n.*Ø wew\. 20 mm/);
  assert.match(JSON.stringify(full), /Wspornik/);
  assert.doesNotMatch(JSON.stringify(full), /Koszt montażu|19,99|Klient 445/);
  assert.doesNotMatch(JSON.stringify(only), /Wspornik|J01|Urządzenie 500|460 Wp/);
  assert.equal(JSON.stringify(p), backup);
});
test('A3 · bez skali, przy błędzie lub zmianie względem oferty nie pokazuje nieaktualnej ilości', () => {
  const { p, pipes, tables, live } = fixture();
  p.layers.h.push(route('CW01', 6));
  pipes.pipe_CW01 = { bore: 20, vertical: 2 };
  p.quote = priced(live());
  pipes.pipe_CW01.vertical = 5;
  const row = () => tables()[1].rows[0];
  assert.equal(row().values[4], '11 m');
  assert.ok(row().warning);
  assert.match(row().values[5], /Porównaj z wyceną/);
  p.ratio = null;
  assert.equal(row().values[3], 'Brak skali');
  assert.equal(row().values[4], '—');
  assert.ok(row().warning);
  p.ratio = 0.1;
  pipes.pipe_CW01.vertical = 'abc';
  assert.ok(row().warning);
  assert.equal(row().values[4], '—');
  assert.equal(p.quote.rows[0].qty, '8');
});
test('A3 · tylko zaakceptowane szkice i urządzenia, bez pominiętych i usuniętych pozycji', () => {
  const { p, tables, live } = fixture();
  p.layers.e.push(route('EL01', 9));
  p.layers.h.push({ t: 'M', id: 'M01' }, { t: 'P', id: 'P01' });
  p.hybrid = { heat: { boiler: 'Kocioł K-01', buffer: 'Bufor B-01' } };
  const m = live();
  p.quote = priced(m);
  Q.sync(p.quote, m, ['el-sketch-EL01', 'hybrid-boiler']);
  p.quote.omitted = ['hy-M'];
  p.quote.rows = p.quote.rows.filter((r) => r.src.id !== 'hy-M');
  p.layers.h.pop();
  const result = tables()[1];
  assert.equal(result.rows.length, 2);
  assert.match(JSON.stringify(result), /Kocioł K-01/);
  assert.match(JSON.stringify(result), /EL01.*9 m/);
  assert.doesNotMatch(JSON.stringify(result), /M01|P01|Bufor B-01/);
  assert.equal(result.notes.length, 3);
});
