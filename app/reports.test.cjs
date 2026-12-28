const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const quote = require('./quote.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f));
const script = (f) => read(f).toString('utf8');
const sandbox = {
  pdfRegular: read('lib/Lato-Regular.ttf').toString('base64'),
  pdfBold: read('lib/Lato-Bold.ttf').toString('base64'),
  $: (id) => ({ src: 'data:image/png;base64,' + read('assets/logo.png').toString('base64') }),
  atob,
  btoa,
  console,
  URL,
  Blob,
  TextDecoder,
  TextEncoder,
};
const context = vm.createContext(sandbox);
vm.runInContext(script('lib/jspdf.umd.min.js'), context);
// Obserwacja tekstów i grafiki bez dekodowania skompresowanych, osadzonych fontów.
const JsPDF = context.jspdf.jsPDF;
context.jspdf = {
  jsPDF: function (options) {
    const pdf = new JsPDF(options);
    pdf.trace = { text: [], addImage: [] };
    for (const name of Object.keys(pdf.trace)) {
      const fn = pdf[name];
      pdf[name] = function (...args) {
        pdf.trace[name].push(args);
        return fn.apply(this, args);
      };
    }
    return pdf;
  },
};
const reports = vm.runInContext(script('reports.js') + '\n;Reports', context);
function make(n) {
  const p = { id: 'X', ref: 'P-062', name: 'Projekt 1', title: 'Piętro' };
  const live = quote.catalog([]),
    q = quote.makeQuote(p, live, new Date(2026, 11, 27));
  Object.assign(q, {
    vendor: 'Wykonawca',
    buyer: 'Odbiorca',
    buyerInfo: 'Pole pierwsze\nPole drugie',
    vendorInfo: 'Dział zamówień\nOddział',
    title: 'Wentylacja z odzyskiem ciepła',
    valid: '2027-01-30',
    scope: 'Dostawa materiałów, prowadzenie kanałów, podłączenie i regulacja strumieni powietrza.',
    outside: 'Prace budowlane i odtworzenie powierzchni.',
    terms: 'Wartości w złotych.',
  });
  const names = [
    'Centrala wentylacyjna z odzyskiem ciepła',
    'Anemostat nawiewny, wykończenie białe',
    'Anemostat wywiewny z regulacją',
    'Skrzynka rozprężna i podejścia elastyczne',
    'Rozdzielacz strefowy do kanałów okrągłych',
    'Pomiary i regulacja instalacji',
  ];
  for (let i = 0; i < n; i++)
    q.rows.push({
      ...quote.manual(i % 6 === 5 ? 'labor' : 'material'),
      qty: i % 6 === 1 ? '5' : i % 6 === 2 ? '3' : '1',
      price: i % 6 === 0 ? '8790' : '152,75',
      ref: 'N' + String(i + 1).padStart(2, '0'),
      label: names[i % 6],
    });
  return { p, q, live };
}
function verify(label, n, update) {
  const { p, q, live } = make(n);
  if (update) update(q, p);
  const model = quote.analyze(q, live),
    doc = reports.quote(p, q, model, quote);
  const printed = doc.trace.text.map(([v]) => v).join('\n');
  assert.doesNotMatch(printed, /przykład|\baster\b|\bdemo\b/i);
  assert.match(printed, model.draft ? /Wycena robocza/ : /Oferta/);
  assert.equal(doc.trace.addImage.length, doc.getNumberOfPages());
  assert.ok(doc.trace.addImage.every((a) => a[6] === 'logo'));
  const bytes = Buffer.from(doc.output('arraybuffer'));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert(bytes.length > 20000);
  assert.equal(doc.getNumberOfPages(), (bytes.toString('latin1').match(/\/Type \/Page\b/g) || []).length);
  if (process.env.INSTALPLAN_TEST_PDFS)
    fs.writeFileSync(path.join(process.env.INSTALPLAN_TEST_PDFS, label + '.pdf'), bytes);
  return doc.getNumberOfPages();
}
test('Pełna oferta A4 z logo i polskimi znakami na jednej stronie', () => {
  assert.equal(verify('oferta', 6), 1);
});
test('Długa wycena po migracji zachowuje stopki i dane oferty na kolejnych stronach', () => {
  assert(
    verify('oferta-dluga', 52, (q, p) => {
      p.example = true;
    }) >= 3,
  );
});
test('Wersja robocza obejmuje bardzo długie oznaczenia oraz braki danych', () => {
  assert(
    verify('oferta-braki', 7, (q) => {
      q.rows[0].ref = 'G07, '.repeat(380);
      q.rows[2].price = '';
      q.buyer = '';
      q.terms = 'Zażółć gęślą jaźń. '.repeat(36);
    }) >= 2,
  );
});
test('Brak klienta i pozycji pozostaje wyraźnie oznaczony na pustym wydruku A4', () => {
  const p = { id: 'aster', name: 'Projekt', ref: 'P-01' },
    live = quote.catalog([]);
  const q = quote.makeQuote(p, live);
  const doc = reports.quote(p, q, quote.analyze(q, live), quote);
  const printed = doc.trace.text.map(([v]) => v).join('\n');
  assert.match(printed, /Wycena robocza/);
  assert.match(printed, /InstalPlan/);
  assert.match(printed, /Do uzupełnienia/);
  assert.match(printed, /Brak pozycji/);
  assert.doesNotMatch(printed, /przykład|\baster\b|\bdemo\b/i);
  assert.ok(doc.output('arraybuffer').byteLength > 20000);
});
test('W pustym PDF A3 jedyną grafiką rastrową jest logo', () => {
  const plan = vm.runInNewContext(script('plan-tables.js') + '\n' + script('planpdf.js') + '\n;PlanPDF', {
    Reports: reports,
    spec: { h: { name: 'Hydraulika' } },
    Quote: quote,
    getQuoteItems: () => [],
  });
  const p = {
    id: 'aster',
    example: true,
    name: 'Projekt',
    title: 'Piętro',
    ref: 'P-01',
    w: 1024,
    h: 768,
    scope: ['h'],
    layers: { h: [] },
  };
  const doc = plan.generate(p, ['h'], plan.meta(p, ['h']), null);
  assert.equal(doc.trace.addImage.length, 1);
  assert.equal(doc.trace.addImage[0][6], 'logo');
  const printed = doc.trace.text.map(([v]) => v).join('\n');
  assert.match(printed, /Brak punktów i tras/);
  assert.doesNotMatch(printed, /przykład|\baster\b|\bdemo\b/i);
  assert.ok(doc.output('arraybuffer').byteLength > 20000);
});
test('A3 pionowo · długi wykaz i zakupy zachowują końce opisów, nagłówki, wymiary oraz numerację stron', () => {
  const nodes = Array.from({ length: 36 }, (_, i) => ({
    t: 'P',
    id: 'P' + (i + 1),
    x: 50 + i * 12,
    y: 100,
    note: 'Opis elementu ' + i + ' ' + 'Dłuższa notatka pomiarowa. '.repeat(i === 4 ? 33 : 4) + 'KONIEC' + i,
  }));
  const p = {
    name: 'Rozbudowa',
    title: 'Kondygnacja',
    ref: 'P-178',
    scope: ['h'],
    w: 800,
    h: 1250,
    layers: { h: nodes },
    quote: {
      rows: Array.from({ length: 44 }, (_, i) => ({
        kind: 'material',
        ref: 'REF' + i,
        label: 'Wspornik stalowy model ' + i,
        qty: '1,125',
        unit: 'kpl.',
      })),
      buyer: 'PRIVATE-BUYER',
    },
  };
  const plan = vm.runInNewContext(script('plan-tables.js') + '\n' + script('planpdf.js') + '\n;PlanPDF', {
    Reports: reports,
    spec: { h: { name: 'Hydraulika', tone: '#113355' } },
    tone: () => '#113355',
    nameOf: () => 'Punkt poboru',
    Quote: quote,
    getQuoteItems: () => [],
  });
  const doc = plan.generate(p, ['h'], { ...plan.meta(p, ['h']), orientation: 'portrait' }, null);
  const pages = doc.getNumberOfPages(),
    printed = doc.trace.text.map(([v]) => v).join('\n');
  assert.ok(pages >= 5);
  for (let i = 0; i < nodes.length; i++) assert.ok(printed.includes('KONIEC' + i));
  assert.match(printed, /Wspornik stalowy model 43/);
  assert.doesNotMatch(printed, /PRIVATE-BUYER/);
  assert.equal((printed.match(/Model i parametry|Materiał i model/g) || []).length, pages - 1);
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    assert.ok(Math.abs(doc.internal.pageSize.getWidth() - 297) < 0.1);
    assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 420) < 0.1);
    assert.ok(printed.includes(i + ' / ' + pages));
  }
  assert.ok(doc.trace.text.every(([, x, y]) => x >= 10 && x <= 287 && y > 5 && y < 415));
  assert.ok(doc.output('arraybuffer').byteLength > 20000);
});
module.exports = { reports, context };
