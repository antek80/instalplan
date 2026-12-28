const assert = require('node:assert/strict');
const test = require('node:test');
const geom = require('./geometry.js');
test('Ponownie użyty numer rury nie dziedziczy metrów i średnicy. Cofnięcie przywraca tylko usunięty odcinek', () => {
  const item = {
    id: 'CW01',
    path: [
      [0, 0],
      [10, 0],
    ],
  };
  const h = {
    source: 'CW01',
    pipes: { pipe_CW01: { bore: '20', vertical: '2' }, pipe_ZW01: { bore: '16' }, pipe_: { len: '8' } },
  };
  const p = { energy: { hydro: h }, layers: { h: [item] } };
  const deletion = { layer: [item], pipe: geom.removePipe(p, item.id) };
  p.layers.h = [];
  assert.equal(h.source, '');
  assert.equal(h.pipes.pipe_CW01, undefined);
  // Dodanie i cofnięcie nowej trasy o tym samym oznaczeniu.
  p.layers.h = [
    {
      id: 'CW01',
      path: [
        [8, 10],
        [30, 20],
      ],
    },
  ];
  h.pipes.pipe_CW01 = { bore: '32' };
  h.source = 'CW01';
  h.pipes.pipe_ZW01.bore = '22';
  geom.undoPipes(p, { layer: [] });
  p.layers.h = [];
  assert.equal(h.pipes.pipe_CW01, undefined);
  assert.equal(h.source, '');
  geom.undoPipes(p, deletion);
  assert.deepEqual(h.pipes.pipe_CW01, { bore: '20', vertical: '2' });
  assert.equal(h.source, 'CW01');
  assert.equal(h.pipes.pipe_ZW01.bore, '22');
  assert.equal(h.pipes.pipe_.len, '8');
});
test('Sprzątnięcie osieroconych ustawień pozwala rozpocząć pracę również bez obliczeń hydraulicznych', () => {
  const p = { layers: { h: [] } };
  assert.equal(geom.removePipe(p, 'CO01'), null);
  geom.undoPipes(p, { layer: [] });
  assert.equal(p.energy, undefined);
  p.energy = { hydro: { source: 'CO01', pipes: { pipe_CO01: { bore: '16' } } } };
  geom.removePipe(p, 'CO01');
  assert.deepEqual(p.energy.hydro, { source: '', pipes: {} });
});
test('Przesunięcie gniazda aktualizuje obie trasy do niego podłączone i nie zmienia innego obwodu', () => {
  const a = { id: 'G02', x: 10, y: 15, cid: 'OB-01', watts: 750 };
  const e = {
      to: 'G02',
      from: 'R01',
      path: [
        [1, 2],
        [5, 7],
        [10, 15],
      ],
    },
    f = {
      from: 'G02',
      to: 'G03',
      path: [
        [10, 15],
        [20, 23],
      ],
    };
  const other = {
    from: 'G04',
    to: 'G05',
    path: [
      [10, 15],
      [85, 39],
    ],
  };
  const list = [a, e, f, other];
  assert(!geom.move(list, a, [5, 7]));
  assert.equal(a.x, 10);
  assert(geom.move(list, a, [21, 29]));
  assert.deepEqual(e.path, [
    [1, 2],
    [5, 7],
    [21, 29],
  ]);
  assert.deepEqual(f.path[0], [21, 29]);
  assert.deepEqual(other.path[0], [10, 15]);
  assert.equal(a.watts, 750);
  assert.equal(a.cid, 'OB-01');
});
test('Nawiew i przypięty kanał pozostają połączone w czasie korekty', () => {
  const a = { id: 'N01', x: 210, y: 314 },
    k = {
      path: [
        [13, 18],
        [210, 314],
      ],
    },
    b = { id: 'N02', x: 70, y: 54 };
  const list = [a, b, k];
  assert.deepEqual(geom.snapped(list, [200, 314], 15), [210, 314]);
  assert.deepEqual(geom.snapped(list, [190, 314], 15), [190, 314]);
  assert(!geom.move(list, a, [70, 54]));
  assert(geom.move(list, a, [99, 190]));
  assert.deepEqual(k.path[1], [99, 190]);
});
test('Węzły pośrednie można dodać, przesunąć i usunąć bez rozłączania końców obwodu', () => {
  const line = {
    from: 'R01',
    to: 'O01',
    path: [
      [0, 0],
      [20, 0],
    ],
  };
  assert.deepEqual(geom.handles(line), [{ i: 1, pt: [10, 0], add: true }]);
  assert(!geom.reshape(line, 0, false, [9, 8]));
  assert(!geom.reshape(line, 1, false, [9, 8]));
  assert(geom.reshape(line, 1, true, [12, 6]));
  assert(geom.reshape(line, 1, false, [11, 7]));
  assert(!geom.removeCorner(line, 2));
  assert(geom.removeCorner(line, 1));
  assert.deepEqual(line.path, [
    [0, 0],
    [20, 0],
  ]);
});
