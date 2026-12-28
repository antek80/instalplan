'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  catalog,
  decimal,
  quantity,
  money,
  manual,
  makeQuote,
  sync,
  changes,
  analyze,
  csvCell,
  supplierCSV,
  sheet,
} = require('./quote.js');
global.safe = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
global.$ = (id) => {
  assert.equal(id, 'brand');
  return { src: 'data:image/png;base64,aa' };
};
const project = { id: 'dom', name: 'Dom Jodła', title: 'Parter', ref: 'P-100' };
const fixture = { id: 'h/PP', label: 'Rura', unit: 'm', qty: 1.75, branch: 'h', ref: 'H-01' };
const at = new Date(2026, 11, 27);
const withBuyer = (live) => ({ ...makeQuote(project, live, at), vendor: 'Wykonawca', buyer: 'Klient' });
test('Nowe materiały blokują gotową ofertę do czasu włączenia lub pominięcia', () => {
  const initial = catalog([]),
    q = withBuyer(initial);
  q.rows.push({ ...manual('labor'), label: 'Montaż', qty: '1', price: '240' });
  const live = catalog([fixture]);
  assert.equal(analyze(q, initial).draft, false);
  assert.equal(analyze(q, live).draft, true);
  assert.equal(analyze(q, live).pending, 1);
  q.omitted.push(fixture.id);
  assert.equal(analyze(q, live).draft, false);
  sync(q, live, [fixture.id]);
  assert.equal(analyze(q, live).draft, true);
  q.rows[1].price = '120';
  assert.equal(analyze(q, live).draft, false);
});
test('Polskie separatory, puste dane oraz jednoznaczne zero', () => {
  for (const s of ['1 234,56', '1\u00a0234.56', '1234,56', '1\u202f234.56'])
    assert.equal(decimal(s), 123456n);
  assert.equal(decimal('0'), 0n);
  assert.equal(decimal('0,00'), 0n);
  assert.equal(decimal(' ,05 '), 5n);
  assert.equal(decimal('0.009', 3), 9n);
  for (const s of [
    null,
    undefined,
    '',
    ' ',
    '-7',
    '1e3',
    '1.2.3',
    '2,123',
    '12 34',
    '10zł',
    Infinity,
    NaN,
    '=3+9',
    '99999999999',
  ])
    assert.equal(decimal(s), null);
  assert.equal(money(null), '—');
  assert.equal(money(123n, true), '1,23\u00a0zł');
  assert.equal(quantity(10350n), '10,35');
  assert.equal(quantity(1000n), '1');
});
test('Stabilne zaokrąglenie do grosza w każdym wierszu, bez zmiennoprzecinkowej sumy', () => {
  const live = catalog([]),
    q = withBuyer(live);
  for (const qty of ['0,004', '0,005', '1,995'])
    q.rows.push({ ...manual('material'), label: 'Materiał', qty, price: '1' });
  const model = analyze(q, live);
  assert.deepEqual(
    model.rows.map((x) => x.value),
    [0n, 1n, 200n],
  );
  assert.equal(model.total, 201n);
  q.rows[0].price = '9999999999,99';
  q.rows[0].qty = '9999999999,999';
  assert.equal(analyze(q, live).rows[0].value, (999999999999n * 9999999999999n + 500n) / 1000n);
});
test('Brak domyślnych cen, rozróżnienie bezpłatnej pozycji od niewycenionej i poprawna data', () => {
  const live = catalog([fixture]),
    q = makeQuote(project, live, at);
  assert.equal(q.issued, '2026-12-27');
  assert.equal(q.number, 'O-P-100');
  assert.equal(q.rows[0].price, '');
  assert.equal(q.buyer, '');
  assert.equal(makeQuote({ ...project, id: 'aster' }, live).rows[0].price, '');
  assert.equal(analyze(q, live).total, null);
  q.rows[0].price = '0';
  const zero = analyze(q, live);
  assert.equal(zero.total, 0n);
  assert.equal(zero.incomplete, 0);
  assert.equal(zero.draft, true);
  q.buyer = 'Klient';
  q.vendor = 'Firma';
  q.valid = '2026-12-26';
  assert.match(analyze(q, live).issue, /termin/);
  q.valid = q.issued;
  assert.equal(analyze(q, live).draft, false);
  q.rows[0].price = ' ';
  assert.equal(analyze(q, live).incomplete, 1);
});
test('Materiały i robocizna są sumowane oddzielnie i łącznie', () => {
  const live = catalog([]),
    q = withBuyer(live);
  for (const [kind, qty, price] of [
    ['material', '1', '8650'],
    ['material', '1', '3910'],
    ['material', '5', '145'],
    ['material', '3', '145'],
    ['labor', '1', '4200'],
    ['labor', '1', '780'],
  ]) {
    q.rows.push({ ...manual(kind), label: 'Pozycja', qty, price });
  }
  const m = analyze(q, live);
  assert.equal(m.priced, 6);
  assert.equal(m.incomplete, 0);
  assert.equal(m.groups.material.sum, 1372000n);
  assert.equal(m.groups.labor.sum, 498000n);
  assert.equal(m.total, 1870000n);
  assert.deepEqual(JSON.parse(JSON.stringify(q)), q);
});
test('Gdy rzut nie ma skali, ilość pozostaje pusta do uzupełnienia lub pobrania', () => {
  const unknown = catalog([{ ...fixture, qty: null }]),
    q = withBuyer(unknown);
  q.rows[0].price = '7';
  const m = analyze(q, unknown);
  assert.equal(q.rows[0].qty, '');
  assert.equal(m.total, null);
  assert.match(m.rows[0].errors.qty, /Brak skali/);
  assert.match(supplierCSV(m), /;"";"m";"Brak skali/);
  const known = catalog([fixture]);
  assert.equal(sync(q, known, [fixture.id]), 1);
  assert.equal(q.rows[0].qty, '1,75');
  assert.equal(analyze(q, known).total, 1225n);
  q.rows[0].qty = '0';
  assert.equal(analyze(q, known).total, null);
});
test('Import po zmianie projektu zachowuje ceny, własne ilości i nazwy, bez duplikatów', () => {
  const initial = catalog([fixture, fixture]),
    q = withBuyer(initial);
  assert.equal(q.rows.length, 1);
  Object.assign(q.rows[0], { label: 'Rura z zapasem', qty: '2,1', price: '12,55' });
  const more = { id: 'e/PV', label: 'Panele PV', branch: 'e', ref: 'PV-1', unit: 'szt.', qty: 10 };
  const next = catalog([{ ...fixture, qty: 3, ref: 'H-02' }, more]);
  const m = analyze(q, next);
  assert.equal(m.conflicts, 1);
  assert.equal(m.draft, true);
  assert.deepEqual(
    changes(q, next).map((x) => x.change),
    ['changed', 'new'],
  );
  assert.equal(sync(q, next, [fixture.id]), 1);
  assert.equal(q.rows.length, 1);
  assert.equal(sync(q, next, [fixture.id, more.id, more.id]), 1);
  assert.equal(sync(q, next, [...next.keys()]), 0);
  assert.equal(q.rows.length, 2);
  assert.equal(q.rows[0].label, 'Rura z zapasem');
  assert.equal(q.rows[0].price, '12,55');
  assert.equal(q.rows[0].qty, '2,1');
  assert.equal(q.rows[0].ref, 'H-02');
  assert.equal(q.rows[0].src.qty, '3');
  assert.equal(q.rows[1].price, '');
  assert.equal(analyze(q, next).total, 2636n);
  assert.ok(!changes(q, next).length);
});
test('Po zmianie branży pozycja jest zachowana poza sumą, wydrukiem oraz listą materiałów', () => {
  const live = catalog([fixture]),
    q = withBuyer(live);
  q.rows[0].price = '8';
  const hidden = analyze(q, catalog([]));
  assert.equal(hidden.count, 0);
  assert.equal(hidden.stale, 1);
  assert.equal(hidden.total, null);
  assert.doesNotMatch(supplierCSV(hidden), /H-01|Rura/);
  assert.doesNotMatch(sheet(project, q, hidden), /H-01|Rura/);
  assert.equal(analyze(q, live).total, 1400n);
  q.rows = [];
  q.omitted = [fixture.id];
  assert.equal(changes(q, live)[0].change, 'excluded');
  assert.equal(sync(q, live, []), 0);
  assert.equal(q.rows.length, 0);
  assert.equal(sync(q, live, [fixture.id]), 1);
  assert.deepEqual(q.omitted, []);
});
test('CSV dla hurtowni pomija ceny, klienta i robociznę oraz neutralizuje formuły', () => {
  const live = catalog([fixture]),
    q = withBuyer(live);
  const r = q.rows[0];
  Object.assign(r, { price: '9012,78', label: '\t=HYPERLINK("test");"A"\r\nB' });
  q.rows.push({ ...manual('labor'), price: '99991', label: 'Uruchomienie' });
  q.rows.push({ ...manual('material'), price: '1111', label: 'Uchwyt' });
  const csv = supplierCSV(analyze(q, live));
  assert.ok(csv.startsWith('\ufeff"Lp."'));
  assert.equal(csv.trimEnd().split('\r\n').length, 3);
  assert.doesNotMatch(csv, /9012|99991|1111|Uruchomienie|Klient|InstalPlan/);
  assert.ok(csv.includes('"Hydraulika";"H-01";"\'=HYPERLINK(""test"");""A"" B";"1,75";"m"'));
  for (const text of ['=X', '-X', '+X', ' @X', '\t+X', '\ufeff=1+1', '\u200b＠X'])
    assert.ok(csvCell(text).startsWith('"\''));
});
test('Skład A4 zawiera oznaczenie projektu, dane robocze, bezpieczne pola HTML i poprawny stan oferty', () => {
  const live = catalog([fixture]),
    q = withBuyer(live);
  q.buyer = '<script>global</script>';
  q.vendorInfo = '<img src=x onerror=alert()>';
  q.terms = 'Zapłata & odbiór';
  assert.match(sheet(project, q, analyze(q, live)), /Wycena robocza/);
  q.rows[0].price = '8';
  const html = sheet(project, q, analyze(q, live));
  assert.match(html, /Oferta \/ O-P-100/);
  assert.match(html, /Dom Jodła/);
  assert.match(html, /H-01/);
  assert.match(html, /14,00\u00a0zł/);
  assert.doesNotMatch(html, /<script>|<img src=x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Zapłata &amp; odbiór/);
  assert.equal(sheet({ ...project, id: 'aster' }, q, analyze(q, live)), html);
  assert.equal(sheet({ ...project, id: 'copy', example: true }, q, analyze(q, live)), html);
});
test('Pusty projekt także po migracji nie tworzy klienta, pozycji, cen ani etykiet prezentacji', () => {
  const live = catalog([]);
  for (const p of [project, { ...project, id: 'aster' }, { ...project, example: true }]) {
    const q = makeQuote(p, live, at),
      model = analyze(q, live);
    assert.equal(q.buyer, '');
    assert.equal(q.buyerInfo, '');
    assert.equal(q.vendor, '');
    assert.deepEqual(q.rows, []);
    assert.equal(model.draft, true);
    assert.equal(model.total, null);
    assert.equal(model.count, 0);
    assert.equal(supplierCSV(model).trimEnd().split('\r\n').length, 1);
    const html = sheet(p, q, model);
    assert.match(html, /Wycena robocza/);
    assert.match(html, /Brak pozycji/);
    assert.match(html, /Uzupełnij dane oferty/);
    assert.doesNotMatch(html, /przykład|\baster\b|\bdemo\b/i);
  }
});
test('Integracja edytora z current, persist, polem ceny i wydrukiem z obu przycisków', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const js = readFileSync(require.resolve('./quote.js'), 'utf8');
  let saved = 0,
    beforePrint,
    printed = 0;
  const paper = {},
    summaryNode = {},
    amount = {},
    warning = {},
    dialog = {};
  const source = {
    ...fixture,
    branch: 'h',
    ref: 'CW01',
    size: 'Ø wew. 20 mm',
    label: 'Rura"><script>X</script>',
  };
  const sandbox = {
    window: {
      print() {
        printed++;
      },
      addEventListener(type, fn) {
        assert.equal(type, 'beforeprint');
        beforePrint = fn;
      },
    },
    document: { body: { classList: { contains: (cls) => cls === 'quoting' } } },
    safe: global.safe,
    $: global.$,
    ico: (k) => '<svg data-key="' + k + '"></svg>',
    persist() {
      saved++;
    },
    current: { ...project, example: true },
    getQuoteItems: () => [source],
  };
  const branch = vm.runInNewContext(js + '\nQuote;', sandbox);
  const input = {
    value: '',
    dataset: { qtField: 'price' },
    setAttribute(k, v) {
      this[k] = v;
    },
    closest: () => ({ dataset: { qtRow: '0' } }),
  };
  const liveRow = {
    querySelectorAll: () => [input],
    querySelector: (key) => ({ '.qt-error': warning, '.qt-amount strong': amount })[key],
  };
  const el = {
    hidden: false,
    querySelector: (key) =>
      ({ '.qt-paper': paper, '.qt-dialog': dialog, '.qt-totals': summaryNode, '[data-qt-row="0"]': liveRow })[
        key
      ],
  };
  branch.render(el);
  assert.equal(saved, 1);
  assert.match(el.innerHTML, /Brak danych klienta/);
  assert.match(el.innerHTML, /Hydraulika · CW01 · Ø wew\. 20 mm/);
  assert.doesNotMatch(el.innerHTML, /przykład|\baster\b|\bdemo\b/i);
  assert.match(el.innerHTML, /Rura&quot;&gt;&lt;script&gt;/);
  assert.doesNotMatch(el.innerHTML, /<script>/);
  assert.equal(sandbox.current.quote.rows.length, 1);
  input.value = '8';
  el.oninput({ target: input });
  assert.equal(saved, 2);
  assert.equal(sandbox.current.quote.rows[0].price, '8');
  assert.equal(amount.textContent, '14,00');
  const mark = summaryNode.innerHTML;
  assert.match(mark, /14,00/);
  summaryNode.innerHTML = 'existing';
  el.onchange({ target: input });
  assert.equal(saved, 3);
  assert.equal(input.value, '8,00');
  assert.equal(summaryNode.innerHTML, 'existing');
  beforePrint();
  assert.match(paper.innerHTML, /14,00\u00a0zł/);
  input.value = '10';
  el.oninput({ target: input });
  el.onclick({ target: { closest: () => ({ dataset: { qt: 'print' }, closest: () => null }) } });
  assert.equal(printed, 1);
  assert.match(paper.innerHTML, /17,50\u00a0zł/);
  branch.render(el);
  assert.equal(sandbox.current.quote.rows.length, 1);
  assert.equal(sandbox.current.quote.rows[0].price, '10');
});
