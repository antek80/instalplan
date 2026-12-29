const test = require('node:test');
const assert = require('node:assert/strict');
const { gestures, nearest } = require('./plan-touch.js');

function hand(zoom = 1) {
  const log = [],
    point = [0.38, 0.8];
  const { down, move, end, click } = gestures({
    getZoom: () => zoom,
    at: (mid) => {
      log.push(['at', ...mid]);
      return point;
    },
    scale: (z, p, mid) => {
      zoom = z;
      log.push(['scale', z, ...p, ...mid]);
    },
    pan: (x, y) => {
      if (x || y) log.push(['pan', x, y]);
    },
    done: () => log.push(['done']),
  });
  const event = (type, pointerId, clientX, clientY, pointerType = 'touch') => ({
    type,
    pointerId,
    clientX,
    clientY,
    pointerType,
    target: {},
  });
  return {
    log,
    down: (...args) => down(event('pointerdown', ...args)),
    move: (...args) => move(event('pointermove', ...args)),
    up: (...args) => end(event('pointerup', ...args)),
    cancel: (id) => end(event('pointercancel', id)),
    click(detail = 1) {
      let blocked = 0;
      click({
        detail,
        preventDefault() {
          blocked++;
        },
        stopImmediatePropagation() {
          blocked++;
        },
      });
      return blocked === 0;
    },
  };
}
test('Dotyk · drobne drżenie dłoni nie przesuwa rzutu i pozwala dodać punkt', () => {
  const h = hand();
  h.down(1, 2, 6);
  h.move(1, 5, 10);
  h.up(1, 6, 9);
  assert.deepEqual(h.log, []);
  assert.ok(h.click());
});
test('Dotyk · przeciągnięcie ani przerwanie gestu nie dodaje węzła trasy', () => {
  const h = hand(2);
  h.down(2, 20, 40);
  h.move(2, 22, 44);
  h.move(2, 28, 44);
  h.up(2, 47, 25);
  assert.deepEqual(h.log, [['pan', -8, -4], ['pan', -19, 19], ['done']]);
  assert.equal(h.click(), false);
  assert.ok(h.click(0));
  h.down(1, 50, 45);
  h.cancel(1);
  assert.equal(h.click(), false);
  h.down(1, 50, 45);
  h.up(1, 50, 45);
  assert.ok(h.click());
});
test('Dotyk · zmiana rozstawu i przesunięcie środka zachowują kotwicę, potem działa jeden palec', () => {
  const h = hand(2);
  h.down(1, 10, 40);
  h.down(2, 110, 40);
  h.move(2, 160, 40);
  h.up(2, 210, 40);
  assert.equal(h.click(), false);
  h.move(1, 11, 45);
  h.up(1, 11, 45);
  assert.equal(h.click(), false);
  assert.deepEqual(h.log, [
    ['at', 60, 40],
    ['scale', 3, 0.38, 0.8, 85, 40],
    ['scale', 4, 0.38, 0.8, 110, 40],
    ['pan', -1, -5],
    ['done'],
  ]);
});
test('Dotyk · granice powiększenia, powrót do myszy i anulowanie drugiego palca', () => {
  const h = hand();
  h.down(1, 20, 5);
  h.down(2, 40, 5);
  h.move(2, 400, 5);
  h.move(2, 20, 5);
  h.cancel(2);
  h.up(1, 20, 5);
  assert.deepEqual(
    h.log.filter((e) => e[0] === 'scale').map((e) => e[1]),
    [12, 1],
  );
  assert.equal(h.click(), false);
  h.down(3, 10, 10, 'mouse');
  h.move(3, 24, 16, 'mouse');
  h.up(3, 24, 16, 'mouse');
  assert.ok(h.click());
  assert.deepEqual(h.log.at(-1), ['done']);
});
test('Dotyk · najbliższy punkt przed trasą, aktywna warstwa przed sąsiednią, tolerancja w pikselach', () => {
  const groups = [
    [
      'h',
      [
        {
          id: 'CW01',
          path: [
            [0, 0],
            [0, 0],
            [100, 0],
            [100, 100],
          ],
        },
        { id: 'PC01', x: 10, y: 15 },
      ],
    ],
    [
      'e',
      [
        { id: 'G01', x: 10, y: 15 },
        { id: 'G02', x: 50, y: 10 },
      ],
    ],
  ];
  assert.deepEqual(nearest(groups, [10, 0], 1), { id: 'PC01', owner: 'h' });
  assert.deepEqual(nearest(groups, [50, 0], 1), { id: 'G02', owner: 'e' });
  assert.deepEqual(nearest(groups, [10, 0], 0.25), { id: 'CW01', owner: 'h' });
  assert.deepEqual(nearest(groups, [110, 90], 1), { id: 'CW01', owner: 'h' });
  assert.equal(nearest(groups, [110, 90], 0.5), null);
  assert.equal(nearest(groups, [100, 118], 1), null);
});
test('Seria · zapis każdego punktu, cofanie w obrębie serii i powrót do zwykłego dodawania', () => {
  const fs = require('node:fs'),
    vm = require('node:vm');
  const src = fs.readFileSync(require.resolve('./project.js'), 'utf8');
  const handlers = src.slice(src.indexOf('function lastChange()'), src.indexOf('function onPlan('));
  const fields = {},
    saved = [],
    noop = () => {},
    field = (id) => (fields[id] ??= { dataset: {}, setAttribute: noop });
  const current = { id: 'p', layers: { h: [{ id: 'P01', t: 'P', x: 10, y: 12 }] } };
  const ctx = {
    current,
    active: 'h',
    mode: 'select',
    focusId: null,
    pending: [],
    historyList: [],
    viewName: 'plan',
    Levels: require('./levels.js'),
    PointEdit: require('./point-edit.js'),
    spec: require('./project-data.js').spec,
    structuredClone,
    $: field,
    $$: () => [],
    tx: (k, v) => (field(k).textContent = v),
    persist: () => saved.push(current.layers.h.map((p) => p.id).join('/')),
    Elec: { clearWire: noop },
    EditPlan: { on: () => false },
    PlanTouch: { showBoard: noop },
    fit: noop,
    renderPanel: noop,
    paint: noop,
    updateNav: noop,
    notify: noop,
  };
  const controls = vm.runInNewContext(handlers + '\n;({start,pushItem,undo})', ctx);
  controls.start('marker', 'P', true);
  assert.ok(field('endSeries').hidden);
  controls.pushItem({ x: 30, y: 30 });
  controls.pushItem({ x: 40, y: 40 });
  assert.equal(ctx.mode, 'marker');
  assert.ok(!field('endSeries').hidden);
  controls.undo();
  assert.equal(ctx.mode, 'marker');
  assert.equal(field('undo').disabled, false);
  field('endSeries').onclick();
  assert.equal(ctx.focusId, 'P02');
  assert.equal(ctx.mode, 'select');
  controls.start('marker', 'P');
  controls.pushItem({ x: 60, y: 60 });
  assert.equal(ctx.focusId, 'P03');
  assert.equal(ctx.mode, 'select');
  assert.deepEqual([...saved], ['P01/P02', 'P01/P02/P03', 'P01/P02', 'P01/P02/P03']);
});
