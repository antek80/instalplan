'use strict';
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const assert = require('node:assert/strict'),
  test = require('node:test');
const { Design, Drain } = vm.runInNewContext(
  ['levels', 'house', 'heat', 'design', 'drain']
    .map((n) => fs.readFileSync(path.join(__dirname, n + '.js'), 'utf8'))
    .join('\n;\n') + '\n;({Design,Drain})',
);
const near = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-8, x + ' ≈ ' + y);
function fixture() {
  const common = { area: 20, flow: 50, leak: 0.1, boost: 0, level: 0 };
  return {
    height: 2.5,
    ozc: {
      outside: -20,
      recovery: 80,
      targets: [40],
      rooms: [
        {
          ...common,
          name: 'Salon',
          id: 's',
          temp: 20,
          parts: [
            { kind: 'wall', size: 30, u: 0.25 },
            { kind: 'window', size: 6, u: 1 },
            { kind: 'bridge', size: 10, u: 0.1 },
            { kind: 'point', u: 0.25 },
          ],
        },
        {
          ...common,
          name: 'Łazienka',
          id: 'b',
          temp: 24,
          parts: [
            { kind: 'inside', peer: 's', size: 10, u: 1.5 },
            { kind: 'ground', size: 20, u: 0.2 },
            { kind: 'zone', size: 10, u: 0.5, to: 8 },
          ],
        },
      ],
    },
  };
}
test('Bilans pokojów i odbiorników w W. Przegroda wspólna nie podnosi mocy budynku', () => {
  const p = fixture(),
    b = Design.balance(p);
  assert.equal(b.errors.length, 0);
  near(b.rows[0].fabric, 540);
  near(b.rows[1].fabric, 256);
  near(b.bridge, 50);
  near(b.rows[0].internal, -60);
  near(b.rows[1].internal, 60);
  near(b.air, 0.34 * 15 * 84);
  near(b.kw, (846 + 0.34 * 15 * 84) / 1000);
  near(b.rows[0].watts, 540 + 50 - 60 + 0.34 * 15 * 40);
});
test('Dwie kondygnacje, dogrzewanie, kubatura oraz zmiana wysokości tylko jednego piętra', () => {
  const p = fixture();
  p.floors = [{ level: 1, height: 3 }];
  p.ozc.targets = [20, 20];
  Object.assign(p.ozc.rooms[1], { level: 1, boost: '5,5' });
  const b = Design.balance(p);
  near(b.volume, 110);
  near(b.extra, 110);
  near(b.rows[1].effective, 16);
  near(b.floors[1].watts, 256 + 60 + 110 + 16 * 0.34 * 44);
});
test('Wentylacja naturalna bierze większy strumień. n50 z poprawkami działa bez ponownego odzysku', () => {
  const p = fixture(),
    r = p.ozc.rooms[0];
  Object.assign(r, { vent: 'natural', infiltration: 'n50', n50: 3, eps: 1.2, shield: 0.1, flow: 25 });
  near(Design.balance(p).rows[0].effective, 36);
  r.flow = 60;
  near(Design.balance(p).rows[0].effective, 60);
  delete r.shield;
  assert.equal(Design.balance(p).kw, null);
});
test('Błędne powierzchnie, zdublowana wymiana, brak danych oraz nieznane pokoje blokują dobór', () => {
  for (const bad of [
    (s) => (s.targets[0] = 45),
    (s) => (s.rooms[0].area = 0),
    (s) => (s.rooms[1].parts[0].peer = 'z'),
    (s) => (s.rooms[1].parts[0].peer = 'b'),
    (s) => s.rooms[0].parts.push({ kind: 'inside', size: 10, u: 1.5, peer: 'b' }),
    (s) => (s.rooms[0].parts[0].u = ''),
    (s) => (s.recovery = 101),
    (s) => (s.rooms[1].flow = -1),
  ]) {
    const p = fixture();
    bad(p.ozc);
    assert.equal(Design.balance(p).kw, null);
    assert.equal(Design.ranking(p).winner, undefined);
  }
});
function pick(patch = {}) {
  return { ...Design.pumpDefaults({}), power: 5.9, temp: -20, ...patch };
}
test('Dobór wg mocy przy mrozie, nie mocy nominalnej. W55, fazy i rezerwa zmieniają ranking', () => {
  const winner = (s) => Design.ranking({}, pick(s)).winner;
  assert.match(winner({}).name, /MDC09/);
  near(winner({}).capacity, 6.43);
  assert.match(winner({ supply: '55' }).name, /UDZ12/);
  assert.equal(winner({ phase: '3' }).phase, '3');
  assert.match(winner({ reserve: 10 }).name, /WDG09/);
  assert.match(winner({ extra: 4 }).name, /WXG12/);
  assert.equal(winner({ power: 17 }), undefined);
});
test('Tabela katalogowa interpoluje równolegle moc i COP. Brak ekstrapolacji', () => {
  const data = Design.catalog['WH-MDC05J3E5'];
  near(Design.point(data, -17.5, '35').capacity, 4.58);
  near(Design.point(data, -17.5, '35').cop, 2.175);
  near(Design.point(data, -20, '55').capacity, 3.43);
  assert.equal(Design.point(data, -22, '35'), null);
  assert.equal(Design.point(data, 8, '35'), null);
  assert.equal(Design.point(data, -7, '40'), null);
});
test('Karta indywidualna wymaga tej samej pary temperatur. Nie dopisuje sztucznych punktów pracy', () => {
  const own = [{ name: 'PC', temp: -24, output: 6.1, cop: 2, phase: '1', supply: '35' }];
  const s = pick({ temp: -24, own });
  const item = Design.selected({}, s);
  assert.equal(item.design.name, 'PC');
  assert.equal(item.pump.air, '');
  assert.equal(Object.keys(item.pump.points).length, 0);
  assert.notEqual(Design.selected({}, { ...s, temp: -22 }).design.name, 'PC');
  assert.notEqual(Design.selected({}, { ...s, supply: '55' }).design.name, 'PC');
  assert.equal(Design.selected({}, { ...s, temp: -26 }), null);
});
test('Zmiana obliczeń OZC unieważnia wybrany model i ponowny dobór bez danych', () => {
  const p = fixture();
  p.sizing = Design.pumpDefaults(p);
  const { pump } = Design.selected(p);
  assert.ok(!Design.stale(p, pump));
  assert.equal(Object.keys(pump.points).length, 6);
  p.height = 3;
  assert.ok(Design.stale(p, pump));
  p.ozc.rooms.pop();
  assert.equal(Design.selected(p), null);
});
const pathKA = {
  t: 'KA',
  path: [
    [0, 0],
    [300, 0],
    [300, 400],
  ],
  approach: 'dry',
};
test('Profil kanalizacji interpoluje po długości poziomej z załamaniem', () => {
  const c = Drain.check({ ...pathKA, inverts: ['10', '', '-4'] }, 0.01);
  near(c.z[1], 4);
  near(c.length, 7);
  near(c.slope, 2);
  near(c.limit, 3);
  near(c.segments[0].slope, 2);
  near(c.segments[1].slope, 2);
  assert.equal(c.assumed, 1);
  assert.ok(c.ok);
});
test('Dobry średni spadek nie maskuje fragmentu pod górę, odcinka poziomego ani przekroczenia maksimum', () => {
  for (const [middle, problem] of [
    [-5, 'Przeciwspadek'],
    [-4, 'Bez spadku'],
    [-3, 'Za mały'],
  ]) {
    const c = Drain.check({ ...pathKA, inverts: [10, middle, -4] }, 0.01);
    near(c.slope, 2);
    assert.equal(c.segments[1].issue, problem);
    assert.ok(!c.ok);
  }
  assert.equal(
    Drain.check({ ...pathKA, inverts: [10, 4, -4], maxGrade: '1,9' }, 0.01).segments[0].issue,
    'Za duży',
  );
});
test('Progi dla dwóch rodzajów podejść, pozycje graniczne i własne wymagania', () => {
  const r = { ...pathKA, inverts: [3.5, '', 0] };
  assert.ok(!Drain.check(r, 0.01).ok);
  r.approach = 'vented';
  assert.ok(Drain.check(r, 0.01).ok);
  r.approach = 'custom';
  r.minGrade = '0,5';
  r.maxGrade = '0,5';
  assert.ok(Drain.check(r, 0.01).ok);
  r.maxGrade = '.4';
  assert.ok(!Drain.check(r, 0.01).ready);
});
test('Brak skali, rzędnych i puste odcinki nie dają pozytywnej oceny', () => {
  for (const inverts of [
    [0, '', ''],
    ['', 0, 1],
    [0, 'NaN', 1],
    ['0', -1001, -12],
  ])
    assert.equal(Drain.check({ ...pathKA, inverts }, 0.01).ready, false);
  assert.equal(Drain.check({ ...pathKA, inverts: [5, 3, 0] }, null).ok, false);
  assert.equal(
    Drain.check(
      {
        ...pathKA,
        inverts: [5, 3, 0],
        path: [
          [0, 0],
          [0, 0],
          [0, 1],
        ],
      },
      1,
    ).ok,
    false,
  );
});
