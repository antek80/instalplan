'use strict';
const EC = require('./ecalc.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const vm = require('node:vm');
const b = 'R17',
  cid = 'OB-97';
const approx = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≈ ' + b);
const empty = (e = []) => EC.prepare({ scope: ['e'], ratio: null, layers: { e } });
const board = () => ({ id: b, t: 'R', x: 0, y: 0, note: '' });
function connected() {
  const p = empty([
    board(),
    { id: 'D31', t: 'D', x: 3, y: 4, cid },
    { id: 'O81', t: 'O', x: 3, y: 9, cid },
    {
      id: 'E10',
      t: 'E',
      cid,
      from: b,
      to: 'D31',
      path: [
        [0, 0],
        [3, 4],
      ],
    },
    {
      id: 'EL17',
      t: 'EL',
      cid,
      from: 'D31',
      to: 'O81',
      path: [
        [3, 4],
        [3, 9],
      ],
    },
  ]);
  const c = { id: cid, b, name: 'A' };
  p.electric.circuits.push(c);
  return { p, c };
}

test('Inicjalizacja tworzy wyłącznie puste kolekcje, zachowuje dane i geometrię', () => {
  const p = empty();
  assert.deepEqual(p.electric, { circuits: [], devices: [], racks: {} });
  assert.deepEqual(p.layers.e, []);
  const { p: project } = connected();
  project.layers.e[1].watts = 49;
  project.electric.racks[b] = { rows: 3, cols: 10, network: 'TT' };
  const copy = structuredClone(project);
  assert.equal(EC.prepare(project), project);
  assert.deepEqual(project, copy);
  const custom = { layers: { e: project.layers.e }, electric: { circuits: project.electric.circuits } };
  EC.prepare(custom);
  assert.deepEqual(custom.layers.e, copy.layers.e);
  assert.deepEqual(custom.electric.circuits, copy.electric.circuits);
  assert.deepEqual(custom.electric.devices, []);
});

test('Brak obwodów i nieznane moce są odróżniane od wpisanej wartości zerowej', () => {
  const a = EC.aggregate(empty([board()]), b);
  assert.equal(a.total, null);
  assert.equal(a.material, null);
  assert.deepEqual(a.phase, [null, null, null]);
  const { p, c } = connected();
  for (const watts of [null, undefined, '', ' ', [], false, NaN]) {
    p.layers.e[1].watts = watts;
    const z = EC.balance(p, c);
    assert.equal(z.power, null);
    assert.equal(z.current, null);
    assert.equal(z.missing, 2);
  }
  p.layers.e[1].watts = 0;
  assert.equal(EC.aggregate(p, b).total, 0);
  assert.equal(EC.balance(p, c).current, null);
  p.layers.e[2].watts = 0;
  Object.assign(c, { phase: 'L2', volts: 230, pf: 1 });
  assert.equal(EC.balance(p, c).current, 0);
  assert.deepEqual(EC.aggregate(p, b).phase, [null, 0, null]);
});

test('Bilans mocy i obliczenia jednofazowe i symetryczne wymagają kompletnych parametrów', () => {
  const { p, c } = connected();
  p.layers.e[1].watts = 48;
  assert.equal(EC.aggregate(p, b).total, 48);
  assert.equal(EC.aggregate(p, b).noPhase, 48);
  assert.equal(EC.balance(p, c).missing, 1);
  p.layers.e[2].watts = 42;
  c.phase = '3';
  assert.deepEqual(EC.aggregate(p, b).phase, [30, 30, 30]);
  assert.equal(EC.balance(p, c).current, null);
  c.volts = 400;
  assert.equal(EC.balance(p, c).current, null);
  c.pf = 0.9;
  approx(EC.balance(p, c).current, 90 / (400 * 0.9 * Math.sqrt(3)));
  c.phase = 'L1';
  c.volts = 230;
  approx(EC.balance(p, c).current, 90 / (230 * 0.9));
  assert.deepEqual(EC.aggregate(p, b).phase, [90, null, null]);
  for (const pf of [null, undefined, NaN, '', 0, -2, 1.1])
    assert.equal(EC.calculation({ power: 1, phase: 'L2', volts: 230, pf }), null);
  for (const phase of ['', null, 'R12'])
    assert.equal(EC.calculation({ power: 1, phase, volts: 230, pf: 0.8 }), null);
});

test('Metraż wymaga skali i ciągłej trasy, dodatki wyłącznie z wpisów', () => {
  const { p, c } = connected();
  assert.deepEqual(EC.graph(p, c).routes.get('O81'), ['E10', 'EL17']);
  assert.equal(EC.balance(p, c).material, null);
  p.ratio = 0.2;
  assert.equal(EC.balance(p, c).material, 2);
  c.extra = 2.1;
  c.spare = 8;
  approx(EC.balance(p, c).material, 4.1 * 1.08);
  p.layers.e = p.layers.e.filter((x) => x.id !== 'E10');
  assert.equal(EC.balance(p, c).broken, 2);
  assert.equal(EC.balance(p, c).material, null);
  assert.equal(EC.numId(EC.all(p), 'D'), 'D32');
});

test('Szyny i zabezpieczenia wymagają danych z dokumentacji', () => {
  const { p, c } = connected();
  const blank = EC.allocate(p, b);
  assert.equal(blank.slots, null);
  assert.equal(blank.free, null);
  assert.deepEqual(blank.plan, []);
  assert.equal(EC.layout(p, b).rows, null);
  assert.deepEqual(p.electric.racks, {});
  assert.ok(EC.checks(p, c).comparisons.every((x) => !x.known && x.ok === null));
  p.electric.devices.push(
    { id: 'Q13', kind: 'MCB', b, circuit: cid, width: 2 },
    { id: 'A92', kind: 'AUX', b, width: 4 },
  );
  assert.equal(EC.allocate(p, b).slots, null);
  p.electric.racks[b] = { rows: 2, cols: 5 };
  const slots = EC.allocate(p, b);
  assert.equal(slots.slots, 10);
  assert.equal(slots.occupied, 6);
  assert.equal(slots.free, 4);
  p.electric.racks[b].rows = 1;
  assert.equal(EC.allocate(p, b).overflow.length, 1);
  Object.assign(c, { ib: 12, iz: 10, isc: 7 });
  Object.assign(EC.protector(p, c), { rated: 13, i2: 16, icn: 6 });
  assert.ok(EC.checks(p, c).comparisons.every((x) => x.known && !x.ok));
});

// Prosty adapter DOM pozwala sprawdzić formularze i wycenę bez uruchamiania przeglądarki.
function view(p) {
  const dom = {},
    el = (id) =>
      (dom[id] ??= {
        showModal() {
          this.open = true;
        },
      });
  const env = {
    EC,
    $: el,
    safe: (v) => String(v ?? ''),
    dec: (n) => String(n),
    ico: () => '',
    round: (n) => n,
    tx: (id, s) => {
      el(id).textContent = s;
    },
    spec: { e: { types: { R: 'Rozdzielnica', D: 'Odbiornik', O: 'Punkt świetlny' } } },
    lastChange: () => -1,
  };
  const api = vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, 'electric.js'), 'utf8') + '\nElec',
    env,
  );
  api.init();
  env.current = p;
  const open = (act) => el('electric').onclick({ target: { closest: () => ({ dataset: { e: act } }) } });
  return {
    api,
    el,
    open,
    screen: (v) => {
      api.render(v);
      return el('electric').innerHTML;
    },
  };
}
test('Puste widoki i wycena nie generują konfiguracji ani przykładowych pozycji', () => {
  const p = empty(),
    { api, screen } = view(p);
  assert.equal(api.items().length, 0);
  for (const v of ['cab', 'list', 'tree']) {
    assert.match(screen(v), /Ustaw rozdzielnicę/);
    assert.doesNotMatch(screen(v), /\d+ W\b|\d+ mod\.|\d+ × \d+/);
  }
  p.layers.e.push(board());
  const raw = JSON.stringify(p);
  assert.match(screen('cab'), /Uzupełnij dane rozdzielnicy/);
  assert.doesNotMatch(screen('cab'), /class="rail"|Wolne miejsca/);
  assert.equal(api.items()[0].label, 'Rozdzielnica');
  assert.equal(JSON.stringify(p), raw);
  let panel = '';
  api.addPanel(
    { insertAdjacentHTML: (_, html) => (panel = html), querySelectorAll: () => [] },
    p.layers.e[0],
  );
  assert.doesNotMatch(panel, /0 W\b/);
  assert.match(panel, /Brak danych o mocy/);
});
test('Nowe formularze nie wstawiają wymiarów, napięcia, fazy ani rodzaju aparatu', () => {
  const p = empty([board()]);
  const { screen, el, open, api } = view(p);
  screen('cab');
  open('editR');
  for (const k of ['rows', 'cols'])
    assert.match(el('eFields').innerHTML, new RegExp('name="' + k + '"[^>]*value=""'));
  open('newD');
  assert.match(el('eFields').innerHTML, /value="" selected>Wybierz funkcję/);
  open('newC');
  for (const k of ['volts', 'pf', 'extra', 'spare'])
    assert.match(el('eFields').innerHTML, new RegExp('name="' + k + '"[^>]*value=""'));
  assert.equal(el('ec-phase').onchange, undefined);
  assert.equal(p.electric.circuits.length, 0);
  assert.equal(p.electric.devices.length, 0);
  p.electric.racks[b] = { rows: 3, cols: 10 };
  assert.match(screen('cab'), /Szyny DIN · 3 × 10/);
  assert.equal(api.items()[0].label, 'Rozdzielnica · 3 × 10 mod.');
});

test('Nieuzupełniony obwód nie wyświetla fikcyjnego zera, istniejące aparaty pozostają dostępne bez wymiarów szyn', () => {
  const { p } = connected();
  const { screen } = view(p);
  assert.doesNotMatch(screen('list'), /\b0 (?:W|V|A|m|%)\b/);
  p.layers.e[1].watts = 0;
  assert.match(screen('list'), /0 W/);
  p.electric.devices.push({ id: 'Q42', kind: 'RCBO', b, width: 3, circuit: cid });
  const cabinet = screen('cab');
  assert.match(cabinet, /Q42/);
  assert.doesNotMatch(cabinet, /Wolne miejsca|class="rail"/);
});
