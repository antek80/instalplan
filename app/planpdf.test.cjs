const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs'),
  vm = require('node:vm');
const source = ['plan-tables', 'planpdf']
  .map((name) => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8'))
  .join('\n');
const api = vm.runInNewContext(source + '\n;PlanPDF');
const project = { w: 1240, h: 890, ratio: 0.01 };
test('Rzeczywista skala A3 1:50 zachowuje szerokość 248 mm i odcinek 3 m ma 60 mm', () => {
  const g = api.layout(project, { scale: 50 });
  assert(g.ok);
  assert.equal(g.orientation, 'landscape');
  assert.equal(g.drawW, 248);
  assert.equal(g.drawH, 178);
  assert.equal(g.denom, 50);
  const ctrl = api.scaleBar(g.denom, 62);
  assert.equal(ctrl.mm, 60);
  assert.equal(ctrl.m, 3);
});
test('Wydruk blokuje niewykalibrowaną lub zbyt dużą skalę i dopasowuje pionowy PDF', () => {
  assert(!api.layout(project, { scale: 20 }).ok);
  assert(!api.layout({ ...project, ratio: null }, { scale: 100 }).ok);
  const p = api.layout({ w: 1000, h: 1999, ratio: null }, {});
  assert.equal(p.orientation, 'portrait');
  assert.equal(p.denom, null);
  assert(p.ok);
  assert(p.drawW <= p.availW + 0.01 && p.drawH <= p.availH + 0.01);
  assert.equal(api.scaleBar(null), null);
});
test('Zmiana liczby pikseli po ponownej kalibracji nie zmienia skali wydruku', () => {
  const a = api.layout({ ...project, ratio: 0.005, w: 2480, h: 1780 }, { scale: 50 });
  const b = api.layout(project, { scale: 50 });
  assert(a.ok && b.ok);
  assert.equal(a.drawW, b.drawW);
  assert.equal(a.drawH, b.drawH);
  assert.equal(a.left, b.left);
});
function drawing() {
  const marks = { rect: [], image: [], route: [], point: [], text: [] },
    noop = () => {};
  const doc = {
    addImage: (...v) => marks.image.push(v),
    circle: (...v) => marks.point.push(v),
    lines: (...v) => marks.route.push(v),
    addPage: noop,
  };
  for (const key of [
    'setLineCap',
    'setLineJoin',
    'setLineDashPattern',
    'setDrawColor',
    'setFillColor',
    'setLineWidth',
  ])
    doc[key] = () => doc;
  const context = {
    Reports: {
      colors: { white: '#ffffff' },
      docFor: () => ({
        doc,
        W: 420,
        H: 297,
        lines: (v) => [v],
        many: noop,
        text: (v) => marks.text.push(v),
        line: noop,
        measure: () => 4,
        rect: (...v) => marks.rect.push(v),
        box: noop,
        logo: noop,
        footer: noop,
      }),
    },
    spec: { h: { name: 'Hydraulika' } },
    tone: () => '#175da4',
    nameOf: (branch, z) => (z.t === 'P' ? 'Pobór' : 'Trasa'),
    dec: String,
    dashed: () => false,
    lengthOf: () => 100,
    Quote: require('./quote.js'),
    getQuoteItems: () => [],
  };
  const plan = vm.runInNewContext(source + '\n;PlanPDF', context);
  const p = {
    ...project,
    ratio: null,
    name: 'Projekt',
    ref: 'P-01',
    title: 'Piętro',
    scope: ['e', 'h'],
    layers: { h: [], e: [{ id: 'G-1', t: 'G', x: 10, y: 15 }] },
  };
  const options = plan.meta(p, ['h']);
  return { marks, p, plan, options, context };
}
test('Brak pliku pomija poprzedni obraz i rysuje tylko punkty oraz linie wybranej warstwy', () => {
  const { marks, p, plan, options } = drawing();
  p.layers.h.push(
    { id: 'P-9', t: 'P', x: 250, y: 300 },
    {
      id: 'ZW-5',
      t: 'ZW',
      path: [
        [250, 300],
        [350, 300],
      ],
    },
  );
  const g = plan.layout(p, options),
    f = g.frame;
  plan.generate(p, ['h'], options, { kind: 'JPEG', src: 'stary obraz' });
  assert.ok(
    marks.rect.some(
      ([x, y, w, h, color]) => x === f.x && y === f.y && w === f.w && h === f.h && color === '#ffffff',
    ),
  );
  assert.deepEqual(marks.image, []);
  assert.equal(marks.route.length, 2); // Biały obrys oraz kolor jednej trasy.
  const [segments, x, y] = marks.route[1];
  assert.equal(x, g.left + 250 * g.mm);
  assert.equal(y, g.top + 300 * g.mm);
  assert.equal(segments.length, 1);
  assert.equal(segments[0][0], 100 * g.mm);
  assert.equal(marks.point.length, 2); // Zewnętrzny okrąg oraz środek jednego punktu.
  assert.equal(marks.point[0][0], x);
  assert.equal(marks.point[0][1], y);
  assert.ok(marks.text.includes('P-9'));
  assert.ok(marks.text.includes('ZW-5'));
  assert.ok(!marks.text.includes('G-1'));
  assert.ok(!marks.text.includes('Brak punktów i tras'));
});
test('Wczytany przez użytkownika obraz trafia na arkusz dokładnie raz', () => {
  const { marks, p, plan, options } = drawing();
  p.file = {};
  assert.throws(() => plan.generate(p, ['h'], options, null), /podkładu/);
  const art = { kind: 'JPEG', src: 'dane pliku użytkownika' };
  plan.generate(p, ['h'], options, art);
  assert.equal(marks.image.length, 1);
  assert.equal(marks.image[0][0], art.src);
  assert.equal(marks.image[0][1], art.kind);
  assert.equal(marks.point.length, 0);
  assert.equal(marks.route.length, 0);
});
test('Zapis pustego arkusza przez okno eksportu nie wymaga pliku ani dostępu do obrazów', async () => {
  const { marks, p, plan, context } = drawing();
  const fields = {},
    field = (id) =>
      (fields[id] ??= {
        value: '',
        options: [],
        reset() {},
        showModal() {
          this.open = true;
        },
        close() {
          this.open = false;
        },
      });
  let saved = 0;
  const noop = () => {};
  Object.assign(context, {
    $: field,
    tx: (id, value) => {
      field(id).textContent = value;
    },
    viewName: 'plan',
    current: p,
    visible: () => ['h'],
    cancel: noop,
    Elec: { clearFocus: noop },
    paint: noop,
    persist: noop,
  });
  context.Reports.save = () => {
    saved++;
  };
  plan.init();
  field('print').onclick();
  assert.equal(field('pdfOptions').open, true);
  await field('makePdf').onsubmit({ preventDefault: noop });
  assert.equal(saved, 1, field('pdfWarn').textContent);
  assert.equal(field('pdfOptions').open, false);
  assert.equal(marks.image.length, 0);
  assert.equal(marks.point.length, 0);
  assert.equal(marks.route.length, 0);
});
test('A3 · można pobrać sam rzut, sam wykaz lub osobną listę zakupów i zapamiętać wybór', async () => {
  const { marks, p, plan, context } = drawing(),
    fields = {};
  p.layers.h.push({ t: 'P', id: 'P01', x: 10, y: 15, note: 'Punkt 1' });
  const field = (id) =>
    (fields[id] ??= {
      value: '',
      options: [],
      reset() {},
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    });
  const noop = () => {};
  Object.assign(context, {
    $: field,
    tx: (id, value) => {
      field(id).textContent = value;
    },
    viewName: 'plan',
    current: p,
    visible: () => ['h'],
    cancel: noop,
    Elec: { clearFocus: noop },
    paint: noop,
    persist: noop,
    getQuoteItems: () => [
      { branch: 'h', qty: 1, unit: 'szt.', id: 'hy-P', ref: 'P01', label: 'Punkt poboru' },
    ],
  });
  context.Reports.save = noop;
  plan.init();
  field('print').onclick();
  assert.ok(field('pdfItems').checked && field('pdfMaterials').checked);
  for (const [a, b] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ]) {
    marks.text = [];
    field('pdfItems').checked = a;
    field('pdfMaterials').checked = b;
    await field('makePdf').onsubmit({ preventDefault: noop });
    assert.equal(marks.text.includes('Wykaz punktów i tras'), a);
    assert.equal(marks.text.includes('Materiały do zakupu'), b);
    field('print').onclick();
    assert.equal(field('pdfItems').checked, a);
    assert.equal(field('pdfMaterials').checked, b);
  }
});
test('Druk z przeglądarki · załączniki zawierają dane jako tekst i znikają po zamknięciu druku', () => {
  const { p, plan, context } = drawing(),
    fields = {},
    noop = () => {};
  const element = (tag) => ({
    tag,
    style: {},
    children: [],
    textContent: '',
    value: '',
    options: [],
    reset: noop,
    classList: { toggle: noop, remove: noop },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    appendChild(n) {
      this.children.push(n);
      n.remove = () => this.children.splice(this.children.indexOf(n), 1);
    },
  });
  const field = (id) => (fields[id] ??= element('div'));
  p.layers.h.push({ t: 'P', id: 'P01', x: 5, y: 2, note: '<wpis w opisie>' });
  p.quote = {
    buyer: 'Dane prywatne',
    rows: [
      { kind: 'material', label: 'Zawór', ref: 'M1', qty: '3,25', unit: 'kpl.', price: '34,00' },
      { kind: 'labor', label: 'Praca przy montażu', qty: '1', unit: 'h', price: '12,00' },
    ],
  };
  let after,
    called = false;
  const dump = (el) => [el.textContent, ...el.children.flatMap(dump)];
  Object.assign(context, {
    $: field,
    tx: (id, v) => {
      field(id).textContent = v;
    },
    viewName: 'plan',
    current: p,
    visible: () => p.scope,
    cancel: noop,
    Elec: { clearFocus: noop, color: () => '' },
    paint: noop,
    persist: noop,
    document: { createElement: element },
    window: {
      addEventListener(type, fn) {
        assert.equal(type, 'afterprint');
        after = fn;
      },
      print() {
        called = true;
        const txt = dump(field('workspace')).join(' ');
        assert.match(txt, /Wykaz punktów i tras.*<wpis w opisie>.*Materiały do zakupu.*Zawór.*3,25 kpl\./);
        assert.doesNotMatch(txt, /Dane prywatne|34,00|Praca przy montażu/);
      },
    },
  });
  p.scope = ['h'];
  plan.init();
  field('print').onclick();
  field('browserPrint').onclick();
  assert.ok(called);
  after();
  assert.equal(field('workspace').children.length, 0);
});
