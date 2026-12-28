const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const { parse, display } = require('./point-edit.js');
const code = fs.readFileSync(require.resolve('./point-edit.js'), 'utf8');

function fixture(branch, item) {
  const current = { id: 'projekt', layers: { [branch]: [item] } };
  const warning = { hidden: true },
    status = { hidden: false },
    undo = { disabled: true },
    option = { value: item.id };
  const field = (id) => ({
    id,
    value: '',
    setCustomValidity(v) {
      this.validationMessage = v;
    },
    getAttribute(k) {
      return this[k];
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    removeAttribute(k) {
      delete this[k];
    },
    blur() {
      form.onfocusout({ target: this });
    },
  });
  const fields = { note: field('note'), eWatts: field('eWatts'), flow: field('flow') };
  const title = {},
    node = {
      querySelector: () => title,
      setAttribute(k, v) {
        this[k] = v;
      },
    };
  const els = { undo, pickItem: { selectedOptions: [option] }, drawing: { querySelector: () => node } };
  const form = { isConnected: true, querySelector: (k) => (k === '[data-edit-error]' ? warning : status) };
  const saved = [],
    historyList = [],
    toasts = [],
    power = [];
  const ctx = {
    current,
    mode: 'select',
    focusId: item.id,
    active: branch,
    viewName: 'plan',
    historyList,
    persist: () => saved.push(structuredClone(item)),
    remember: () => {
      const previous = structuredClone(item);
      historyList.push(previous);
      return previous;
    },
    nameOf: () => item.t,
    Elec: { updatePower: (n) => power.push(n.watts) },
    $: (k) => els[k],
    notify: (s) => toasts.push(s),
  };
  const api = vm.runInNewContext(code + '\nPointEdit', ctx);
  api.bind(form, item, branch);
  const type = (id, v, composition = false) => {
    const target = fields[id];
    target.value = v;
    form.oninput({ target, isComposing: composition });
  };
  return {
    ctx,
    form,
    fields,
    type,
    saved,
    toasts,
    power,
    undo,
    historyList,
    title,
    option,
    node,
    warning,
    status,
  };
}
test('Wpisanie mocy od razu aktualizuje obwód, nie rusza kursora i tworzy jeden krok cofania', () => {
  const item = { id: 'G01', t: 'G', watts: 900 },
    f = fixture('e', item);
  for (const s of ['1', '12', '123', '123,', '123,5']) f.type('eWatts', s);
  assert.equal(item.watts, 123.5);
  assert.equal(f.fields.eWatts.value, '123,5');
  assert.deepEqual(f.power, [1, 12, 123, 123.5]);
  assert.equal(f.saved.at(-1).watts, 123.5);
  assert.equal(f.historyList.length, 1);
  assert.equal(f.historyList[0].watts, 900);
  assert.equal(f.undo.disabled, false);
  f.form.onchange({ target: f.fields.eWatts });
  assert.equal(f.saved.length, 4);
  f.fields.eWatts.blur();
  f.type('eWatts', '0');
  assert.equal(item.watts, 0);
  assert.equal(f.historyList.length, 2);
  f.type('eWatts', '');
  assert.equal(f.saved.at(-1).watts, null);
});
test('Opis odcinka od razu jest w projekcie, na liście i w opisie SVG. Odłączone pola nie zapisują do innego projektu', () => {
  const item = {
      id: 'ZW05',
      t: 'ZW',
      path: [
        [1, 2],
        [5, 7],
      ],
      note: '',
    },
    f = fixture('h', item);
  f.type('note', 'n', true);
  assert.equal(f.saved.length, 0);
  f.type('note', '  Przyłącze <A> & B  ');
  assert.equal(f.saved[0].note, 'Przyłącze <A> & B');
  assert.equal(f.title.textContent, 'ZW05 · ZW · Przyłącze <A> & B');
  assert.equal(f.node['aria-label'], f.title.textContent);
  assert.equal(f.option.textContent, f.title.textContent);
  f.ctx.viewName = 'quote';
  f.type('note', 'nowy');
  f.ctx.viewName = 'plan';
  f.form.isConnected = false;
  f.type('note', 'kolejny');
  f.form.isConnected = true;
  f.ctx.current = { id: 'obcy' };
  f.type('note', 'inny');
  assert.equal(f.saved.length, 1);
  assert.equal(item.note, 'Przyłącze <A> & B');
});
test('Ujemna lub uszkodzona liczba nie zastępuje poprawnego strumienia. Po wyjściu pole pokazuje zapisaną wartość', () => {
  const z = { id: 'N01', t: 'N', note: '', flow: 78 },
    f = fixture('r', z);
  f.type('flow', '60.25');
  f.type('flow', '-1');
  assert.equal(z.flow, 60.25);
  assert.equal(f.warning.hidden, false);
  assert.equal(f.status.hidden, true);
  f.type('flow', '1.2.3');
  f.fields.flow.blur();
  assert.equal(f.saved.length, 1);
  assert.equal(f.fields.flow.value, '60,25');
  assert.equal(f.status.hidden, false);
  assert.equal(f.toasts.length, 1);
  f.type('flow', '');
  f.type('flow', ',5');
  assert.equal(z.flow, 0.5);
  f.fields.flow.blur();
  assert.equal(f.fields.flow.value, '0,5');
  f.type('note', 'Spiżarnia');
  assert.equal(f.historyList.length, 3);
  assert.equal(z.note, 'Spiżarnia');
});
test('Granice pól liczbowych i przecinek nie zamieniają braku danych na zero', () => {
  assert.equal(parse('watts', '100000000').value, 1e8);
  for (const s of ['100000001', '1e9', 'NaN', '-1', '1,2,3', '3 kW', 'Infinity'])
    assert.ok(parse('watts', s).error);
  assert.equal(parse('flow', ' ').value, null);
  assert.equal(parse('flow', '0').value, 0);
  assert.equal(display(0.0000001), '0,0000001');
  assert.equal(display(null), '');
});
