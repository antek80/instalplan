const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const assert = require('node:assert/strict'),
  test = require('node:test');
const { Network, Levels, Design } = vm.runInNewContext(
  ['levels', 'house', 'heat', 'design', 'drain', 'network']
    .map((x) => fs.readFileSync(path.join(__dirname, x + '.js'), 'utf8'))
    .join('\n;') + ';({Network,Levels,Design})',
  {},
);
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-7, a + ' vs ' + b);
const slab = {
  mean: 8,
  soil: 2,
  perimeter: 40,
  thickness: 40,
  depth: 0,
  edge: 0,
  resistance: 5,
  water: 1,
  variation: 1,
};
test('Płyta na gruncie po obu stronach granicy dt = B oraz korekty', () => {
  const g = Design.ground(slab, 100);
  close(g.B, 5);
  close(g.d, 10.82);
  close(g.u, 2 / (0.457 * 5 + 10.82));
  const h = Design.ground({ ...slab, resistance: 0, edge: 0.1, water: 1.15, variation: 1.3 }, 100);
  close(h.u, ((4 / (5 * Math.PI + 0.82)) * Math.log1p((5 * Math.PI) / 0.82) + 0.04) * 1.15 * 1.3);
  assert.equal(Design.ground({ ...slab, soil: '' }, 100), null);
});
test('Warstwy i opory powierzchniowe. Niepełna para blokuje obliczenia', () => {
  const wall = { cm1: '24', lambda1: '0,8', cm2: 15, lambda2: 0.04, rsi: 0.13, rse: 0.04, correction: 0.01 };
  close(Design.layerU(wall), 1 / 4.22 + 0.01);
  assert.equal(Design.layerU({ ...wall, cm3: 2 }), null);
});
test('Bilans dwóch pokojów uwzględnia transfer i jednolitą płytę, wykrywa zbyt duży transfer', () => {
  const room = {
    area: 50,
    level: 0,
    temp: 20,
    vent: 'mechanical',
    flow: 40,
    leak: 0,
    boost: 0,
    parts: [{ kind: 'slab', size: 50 }],
  };
  const p = {
    ozc: {
      ...slab,
      targets: [100],
      outside: -20,
      recovery: 50,
      rooms: [
        { ...room, id: 'a', name: 'A' },
        { ...room, id: 'b', name: 'B', temp: 24, airFrom: 'a', transferFlow: 20, flow: 0 },
      ],
    },
  };
  const b = Design.balance(p);
  assert.equal(b.errors.length, 0);
  close(b.fabric, 100 * 14 * b.slab.u);
  close(b.air, 0.34 * (20 * 40 + 20 * 4));
  close(b.kw, (b.air + b.fabric) / 1000);
  p.ozc.rooms[1].transferFlow = 50;
  assert.equal(Design.balance(p).kw, null);
});
test('Dobór uwzględnia czas CWU, moc W55 oraz zmianę poboru i ujemne temperatury', () => {
  const p = { house: { bath: 'no', people: 4, litres: 50, cold: 10, hot: 40 } };
  const s = (p.sizing = {
    ...Design.pumpDefaults(p),
    source: 'direct',
    power: 5,
    temp: -20,
    dhw: 'auto',
    hours: 2,
    storage: 50,
    loss: 10,
  });
  const a = Design.ranking(p);
  close(a.target, (5 * 24) / 22);
  close(a.water.power, (((4.18 * 200 * 30) / 3600) * 1.1) / 2);
  assert.ok(a.winner.hot >= a.water.power);
  assert.ok(a.rows.every((r) => Number.isFinite(r.capacity)));
  const selected = Design.selected(p).pump;
  p.house.people = 7;
  assert.ok(Design.stale(p, selected));
  s.hours = '0,1';
  assert.equal(Design.ranking(p).winner, undefined);
  s.hours = 2;
  s.storage = 60;
  assert.equal(Design.ranking(p).target, null);
  s.storage = 50;
  s.temp = -24;
  assert.ok(Design.ranking(p).rows.some((r) => r.reason === 'Poza tabelą'));
  s.temp = -26;
  assert.equal(Design.ranking(p).winner, undefined);
});
const point = (id, x, kaRole) => ({ id, x, y: 0, t: 'K', z: 0, kaRole });
const route = (id, x, y, a, b) => ({
  id,
  t: 'KA',
  path: [
    [x, 0],
    [y, 0],
  ],
  inverts: [String(a), String(b)],
  minGrade: '1',
  kaDN: 100,
  kaBore: 100,
});
function project() {
  const p = {
    w: 500,
    h: 300,
    level: 0,
    ratio: 0.01,
    layers: {
      h: [point('K01', 100, 'junction'), point('K02', 300, 'outlet'), route('KA01', 100, 300, -8, -12)],
    },
  };
  const f = Levels.add(p, 'Piętro', null, true);
  f.layers.h.push(point('K03', 0, 'shower'), point('K04', 100, 'junction'), route('KA02', 0, 100, -5, -7));
  p.risers = [{ type: 'KA', from: 'K01', to: 'K04', kaDN: 100, kaVent: 'standard' }];
  return p;
}
test('Pion od wyższej kondygnacji, przepływ z piętra po zmianie aktywnego rzutu', () => {
  const p = project();
  Levels.swap(p, 1);
  const a = Network.analyse(p);
  assert.equal(a.errors.length, 0, a.errors.join());
  assert.equal(a.edges.length, 3);
  for (const e of a.edges) close(e.q, 0.6);
  const stack = a.edges.find((e) => e.vertical);
  close(stack.cap, 4);
  close(stack.drop, 301);
});
test('Zsumowane DU w węźle, dominujący przybór, przepływ ciągły i redukcja DN', () => {
  const p = project();
  p.layers.h.push(
    { ...point('K05', 0, 'custom'), kaMax: 2, kaDu: 20, kaFlow: 3, kaMin: 100 },
    route('KA03', 0, 100, -6, -8),
  );
  const a = Network.analyse(p),
    e = a.edges.find((e) => e.id.startsWith('KA01'));
  close(e.q, 0.5 * Math.sqrt(20.6) + 3);
  assert.match(a.errors.join(), /przepustowość/);
  p.layers.h[2].kaDN = 70;
  assert.match(Network.analyse(p).errors.join(), /Redukcja/);
});
test('Trójnik z punktem na prostym odcinku zmienia przepływ wyłącznie za punktem', () => {
  const p = project();
  p.layers.h.push(point('K05', 200, 'wc'));
  const a = Network.analyse(p),
    edges = a.edges.filter((e) => e.id.startsWith('KA01'));
  assert.equal(edges.length, 2);
  close(edges[0].q, 0.6);
  close(edges[1].q, 2);
  close(edges[0].to, -10);
  assert.equal(a.errors.length, 0);
});
test('Urwane połączenia, pętle, brak wentylacji, odsadzenie i przeciążony pion', () => {
  const p = project();
  p.layers.h[2].path[0][0] = 101;
  assert.match(Network.analyse(p).errors.join(), /Brak drogi/);
  p.layers.h[2].path[0][0] = 100;
  p.layers.h.push(route('KA04', 300, 100, -12, -16));
  assert.match(Network.analyse(p).errors.join(), /Pętla/);
  const q = project();
  q.risers[0].kaVent = '';
  q.risers[0].kaDN = 60;
  q.floors[0].origin = [270, 150];
  const errors = Network.analyse(q).errors.join();
  for (const pattern of [/wentylac/, /Przesunięcie/, /przepustowość/]) assert.match(errors, pattern);
});
test('Błąd rzędnych na styku tras i zbyt długie podejście z kilku przewodów', () => {
  const p = project();
  const f = p.floors[0];
  f.ratio = 0.05;
  f.layers.h[2].approach = 'dry';
  f.layers.h[2].path[1][0] = 50;
  f.layers.h[2].inverts = ['-5', '-10'];
  f.layers.h.push({ ...route('KA03', 50, 100, -9, -14), approach: 'dry' });
  const a = Network.analyse(p);
  assert.match(a.errors.join(), /Podniesienie/);
  assert.match(a.errors.join(), /Za długie/);
});
