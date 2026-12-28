'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const source = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');
const script = source('vent.js');
const point = (id, extra = {}) => ({ id, t: id.replace(/\d+$/, ''), note: '', ...extra });
const route = (id, extra = {}) =>
  point(id, {
    path: [
      [0, 0],
      [3, 4],
      [3, 9],
    ],
    ...extra,
  });
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Prosty adapter zdarzeń do publicznego API widoku, bez zależności DOM.
function fixture(r = [], ratio = 0.5) {
  const c = {
    current: { layers: { r }, ratio },
    saved: 0,
    back: 0,
    visits: [],
    notes: [],
    safe: (s) =>
      String(s ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;'),
    ico: () => '',
    dec: (n, d = 2) => n.toLocaleString('pl-PL', { maximumFractionDigits: d }),
    lengthOf: (path) =>
      path.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0),
    notify: (t) => c.notes.push(t),
    persist: () => ++c.saved,
    remember: () => ++c.back,
    goToItem: (b, id) => c.visits.push([b, id]),
    navigate: (v) => c.visits.push(v),
  };
  const api = vm.runInNewContext(script + '\nVent', c);
  const summary = {},
    diff = {},
    fields = new Map(),
    outputs = ['length', 'metres', 'area', 'velocity'].map((veVal) => ({ dataset: { veVal } }));
  const row = { querySelector: () => diff, querySelectorAll: () => outputs };
  const el = {
    querySelector: () => summary,
    querySelectorAll: () => Array.from(fields.values()),
    set innerHTML(html) {
      this.html = html;
      fields.clear();
      for (const [, id, key] of html.matchAll(/data-ve-id="([^"]*)" data-ve-key="([^"]+)"/g)) {
        const attrs = {
          inputmode: ['model', 'mode', 'remarks', 'operator', 'instrument', 'date', 'ductType'].includes(key)
            ? ''
            : 'decimal',
        };
        fields.set(id + '-' + key, {
          dataset: { veId: id, veKey: key },
          value: '',
          nextElementSibling: {},
          setAttribute: (a, v) => (attrs[a] = v),
          getAttribute: (a) => attrs[a],
          removeAttribute: (a) => delete attrs[a],
          parentElement: { querySelector: () => null, insertAdjacentHTML() {} },
          setCustomValidity(v) {
            this.validationMessage = v;
          },
          closest: () => (id && ['N', 'W', 'NA', 'WYV'].includes(id.replace(/\d+$/, '')) ? row : null),
        });
      }
    },
  };
  const edit = (id, key, value) => {
    const f = fields.get(id + '-' + key);
    assert.ok(f, 'Brak pola ' + id + ' / ' + key);
    f.value = value;
    el.oninput({ target: f });
    el.onchange({ target: f });
    return f;
  };
  return {
    api,
    c,
    el,
    edit,
    render: (view) => api.render(el, view),
    summary,
    diff,
    out: () => outputs.map((o) => o.textContent),
  };
}

test('Wycena uwzględnia wyłącznie jawne wpisy jeszcze przed otwarciem modułu', () => {
  const r = [
    point('N11'),
    point('N12'),
    point('N13'),
    point('W15'),
    point('J07'),
    route('NA32', { parallel: 1 }),
    route('WYV24', { parallel: 2 }),
  ];
  const before = JSON.stringify(r),
    { api, render, el } = fixture(r);
  const costs = api.items();
  for (const [ref, n] of [
    ['N11–N13', 3],
    ['W15', 1],
    ['J07', 1],
    ['NA32', 5],
    ['WYV24', 10],
  ]) {
    const entry = costs.find((i) => i.ref === ref);
    assert.equal(entry.qty, n);
    assert.equal(entry.branch, 'r');
  }
  const m = costs.filter((i) => i.unit === 'm');
  assert.equal(m.length, 2);
  assert.ok(m.every((i) => i.qty > 0));
  assert.equal(new Set(costs.map((i) => i.id)).size, costs.length);
  render('flows');
  for (const i of r.filter((i) => !i.path)) assert.ok(el.html.includes('data-ve-item="' + i.id + '"'));
  render('ducts');
  for (const i of r.filter((i) => i.path)) assert.ok(el.html.includes('data-ve-item="' + i.id + '"'));
  assert.equal(JSON.stringify(r), before);
});

test('Bilans bez domniemanych odczytów, zero, pomiar i zmiana projektu', () => {
  const group = [
    point('N01', { flow: 10 }),
    point('N04'),
    point('W02', { flow: 15 }),
    point('J03', { flow: 999 }),
    route('NA02', { flow: 100 }),
  ];
  const { render, el, edit, c, diff, summary } = fixture(group);
  render('flows');
  assert.ok(plain(el.html).includes('Projekt 1 z 2 15 — Pomiar 0 z 2 0 z 1 —'));
  edit('N04', 'flow', '6,5');
  assert.equal(group[1].flow, 6.5);
  assert.match(plain(summary.innerHTML), /Projekt 16,5 15 \+1,5/);
  assert.equal(diff.textContent, '—');
  const measured = edit('N04', 'measured', '0');
  measured.onblur({ target: measured });
  assert.equal(diff.textContent, '-6,5');
  edit('N01', 'measured', '9.5');
  edit('W02', 'measured', '13');
  assert.match(plain(summary.innerHTML), /Pomiar 9,5 13 -3,5/);
  edit('N04', 'measured', '');
  assert.equal(group[1].measured, null);
  assert.match(plain(summary.innerHTML), /Pomiar 1 z 2 13 —/);
  edit('J03', 'model', 'Model 1');
  edit('', 'instrument', 'Miernik A');
  assert.equal(c.current.vent.instrument, 'Miernik A');
  assert.equal(group[3].model, 'Model 1');
  assert.equal(c.saved, 7);
  assert.equal(c.back, 6);
});

test('Wielokrotne kanały i zmiany skali, średnicy, typu i strumienia', () => {
  const ducts = [route('NA01'), route('NA04')],
    { edit, render, api, c, out } = fixture(ducts);
  assert.equal(api.items()[0].qty, null);
  assert.equal(api.items()[0].ref, 'NA01, NA04');
  render('ducts');
  edit('NA04', 'parallel', '1');
  assert.equal(api.items()[0].qty, null);
  edit('NA01', 'parallel', '2');
  assert.equal(api.items()[0].qty, 15);
  edit('NA01', 'diameter', '100');
  assert.deepEqual(out(), ['5', '10', '157,08', '—']);
  edit('NA01', 'flow', '180');
  assert.deepEqual(out(), ['5', '10', '157,08', '3,18']);
  edit('NA01', 'flow', '0');
  assert.equal(out()[3], '0');
  edit('NA04', 'diameter', '100');
  assert.equal(api.items().length, 1);
  edit('NA01', 'ductType', 'rigid');
  assert.equal(api.items().length, 2);
  assert.match(api.items()[0].label, /sztywny .*100 mm/);
  const key = api.items()[0].id;
  c.current.ratio = 0.1;
  assert.equal(api.items().find((i) => i.id === key).qty, 2);
  c.current.ratio = null;
  assert.ok(api.items().every((i) => i.qty === null));
  c.current.ratio = 0.5;
  ducts[0].path = [
    [1, 1],
    [1, 1],
  ];
  assert.equal(api.items()[0].qty, null);
});

test('Brak liczby rur pozostawia prędkość, pole i metraż pustymi, także po wyczyszczeniu liczby', () => {
  const r = [route('NA15', { diameter: 80, flow: 90 })];
  const { render, api, edit, el, out } = fixture(r);
  render('ducts');
  assert.match(el.html, /data-ve-key="parallel"[^>]+value=""/);
  assert.equal(api.items()[0].qty, null);
  edit('NA15', 'parallel', '1');
  assert.deepEqual(out(), ['5', '5', '50,27', '4,97']);
  edit('NA15', 'parallel', '');
  assert.deepEqual(out(), ['5', '—', '—', '—']);
  assert.equal(api.items()[0].qty, null);
  assert.equal(r[0].parallel, null);
});

test('Pusta warstwa nie generuje wyników ani danych protokołu', () => {
  const { render, api, el, c } = fixture([], null);
  const before = JSON.stringify(c.current);
  for (const view of ['flows', 'ducts']) {
    render(view);
    assert.doesNotMatch(el.html, /data-ve-summary|0 z 0|0 m³|0 m\/s|data-ve-item|value="[0-9]/);
    assert.ok(el.html.includes('data-ve-go="plan"'));
    assert.equal(api.items().length, 0);
    assert.equal(JSON.stringify(c.current), before);
    assert.equal(c.saved, 0);
  }
});

test('Błędne wartości nie zastępują zapisanych parametrów', () => {
  const group = [route('WYV05', { parallel: 3, diameter: 62.5, flow: 15 })],
    { edit, render, c } = fixture(group);
  render('ducts');
  for (const [key, value] of [
    ['parallel', '0'],
    ['parallel', '1,5'],
    ['diameter', '0'],
    ['diameter', '-1'],
    ['flow', 'x'],
    ['flow', '-1'],
    ['flow', 'Infinity'],
    ['flow', '3e2'],
  ]) {
    const f = edit('WYV05', key, value);
    assert.equal(f.getAttribute('aria-invalid'), 'true');
    f.onblur({ target: f });
    assert.equal(f.value, String(group[0][key]).replace('.', ','));
  }
  assert.equal(c.saved, 0);
  assert.equal(c.notes.length, 8);
});

test('Nawigacja według symbolu, bezpieczeństwo opisów i pusty projekt', () => {
  const { render, el, c, api } = fixture([
    point('C22', { note: '<img onerror=alert()>' }),
    point('N01', { note: '<script>' }),
  ]);
  render('flows');
  assert.doesNotMatch(el.html, /<img|<script>/);
  assert.match(el.html, /&lt;script&gt;/);
  const click = (dataset) => el.onclick({ target: { closest: () => ({ dataset }) } });
  click({ veItem: 'C22' });
  click({ veGo: 'ducts' });
  assert.deepEqual(c.visits, [['r', 'C22'], 'ducts']);
  c.current = { layers: { r: [] }, ratio: null };
  click({ veItem: 'N01' });
  assert.equal(c.visits.length, 2);
  render('flows');
  assert.equal(api.items().length, 0);
  assert.match(el.html, /Bilans wymaga/);
  render('ducts');
  assert.match(el.html, /Narysuj trasę/);
});
