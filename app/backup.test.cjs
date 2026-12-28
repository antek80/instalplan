const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');
const EC = require('./ecalc.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const core = read('project.js');
const parts = core.slice(core.search(/const spec\s*=/), core.indexOf('function notify('));
const state = vm.runInNewContext(
  read('project-data.js') + '\n' + parts + '\n' + read('backup.js') + '\n;({startScreen,projects,Backup})',
  { EC, uid: () => 'copy1' },
);
const get = () => {
  const p = EC.prepare(structuredClone(state.startScreen()));
  p.layers.e.push(
    { id: 'R01', t: 'R', x: 10, y: 15, note: '' },
    { id: 'D01', t: 'D', x: 40, y: 25, note: '', cid: 'OB-01', watts: 640 },
    {
      id: 'E01',
      t: 'E',
      cid: 'OB-01',
      from: 'R01',
      to: 'D01',
      path: [
        [10, 15],
        [40, 25],
      ],
      note: '',
    },
  );
  p.electric.circuits.push({ id: 'OB-01', b: 'R01', name: 'Sprzęt', phase: 'L2' });
  p.electric.devices.push({ id: 'Q01', kind: 'MCB', b: 'R01', width: 1, circuit: 'OB-01' });
  p.layers.r.push({ id: 'N01', t: 'N', note: '', x: 70, y: 20 });
  return {
    ...p,
    id: 'user1',
    name: 'Dom',
    title: 'Rzut',
    ref: 'P-001',
    saved: Date.now(),
    scope: ['e', 'r', 'h'],
    active: 'r',
    quote: {
      title: 'Łazienka • 3',
      rows: [{ label: 'Osprzęt', kind: 'material', src: { id: 'g1' }, price: '330,45' }],
      omitted: [],
    },
    energy: { pump: { picked: { id: 'p0', inside: 'a', outside: 'b' }, air: '-7' } },
  };
};
const string = (p) => JSON.stringify({ format: 'HYDROTECH', version: 1, project: p, underlay: null });
test('Kopia z aktualnym czasem w milisekundach, parametrami i wyceną', async () => {
  const p = get(),
    result = await state.Backup.parse(string(p));
  assert.equal(result.saved, p.saved);
  assert.equal(result.id, 'copy1');
  assert.equal(result.quote.rows[0].price, '330,45');
  assert.equal(result.active, 'r');
  assert.equal(EC.aggregate(result, 'R01').total, 640);
  assert.equal(result.energy.pump.picked.id, 'p0');
});
test('Ponowne wczytanie pliku nie powiela numerów projektu i oferty ani nie zmienia oryginału', async (t) => {
  const original = get();
  original.quote.number = 'K-17';
  const copy = await state.Backup.parse(string(original));
  assert.equal(state.Backup.numberCopy(copy), false);
  assert.equal(copy.ref, 'P-001');
  assert.equal(copy.quote.number, 'K-17');
  t.after(() => state.projects.clear());
  state.projects.set(original.id, original);
  state.projects.set('archive', { ref: 'Inny', archived: true, quote: { number: 'O-P-002' } });
  assert.equal(state.Backup.numberCopy(copy), true);
  assert.equal(copy.ref, 'P-003');
  assert.equal(copy.quote.number, 'O-P-003');
  assert.equal(copy.name, 'Dom (kopia)');
  assert.equal(copy.quote.rows[0].price, '330,45');
  assert.equal(original.ref, 'P-001');
  assert.equal(original.name, 'Dom');
  assert.equal(original.quote.number, 'K-17');
  const other = get();
  other.quote.number = 'Własny numer';
  assert.equal(state.Backup.numberCopy(other), false);
  assert.equal(other.quote.number, 'Własny numer');
});
test('Zajęty niestandardowy numer oferty bez konfliktu numeru projektu', (t) => {
  t.after(() => state.projects.clear());
  const copy = get();
  copy.quote.number = 'O-P-001';
  state.projects.set('X', { ref: 'X', quote: { number: 'O-P-001' } });
  state.projects.set('Y', { ref: 'Y', quote: { number: 'O-P-001-2' } });
  assert.equal(state.Backup.numberCopy(copy), true);
  assert.equal(copy.ref, 'P-001');
  assert.equal(copy.quote.number, 'O-P-001-3');
});
test('Znaki specjalne nie usuwają opisu użytkownika', async () => {
  const p = get();
  p.layers.e[0].note = 'Ściana 1 < 2 • 5\"';
  const result = await state.Backup.parse(string(p));
  assert.equal(result.layers.e[0].note, p.layers.e[0].note);
});
test('Uszkodzony plik lub nieznany format nie zastępuje projektu', async () => {
  const p = get();
  p.layers.e[0].x = -1;
  await assert.rejects(state.Backup.parse(string(p)));
  const evil = get();
  evil.electric.devices[0].width = 0;
  await assert.rejects(state.Backup.parse(string(evil)));
  const bad = get();
  bad.layers.r[0].id = 'nieznane';
  await assert.rejects(state.Backup.parse(string(bad)));
  await assert.rejects(state.Backup.parse('{}'));
});
test('Start nie tworzy ani nie zapisuje dokumentu, skali, wyceny lub punktów', () => {
  const p = EC.prepare(structuredClone(state.startScreen()));
  assert.equal(state.projects.size, 0);
  assert.equal(p.id, '');
  assert.equal(p.name, '');
  assert.equal(p.saved, 0);
  assert.equal(p.ratio, null);
  assert.deepEqual(p.layers, { e: [], h: [], r: [] });
  assert.deepEqual(p.electric, { circuits: [], devices: [], racks: {} });
  for (const field of ['file', 'quote', 'vent', 'energy', 'heat', 'hybrid'])
    assert.equal(p[field], undefined);
});
test('Odczyt obecnego formatu i zgodność z poprzednią wersją', async () => {
  const payload = JSON.parse(string(get()));
  payload.format = 'INSTALPLAN';
  assert.equal((await state.Backup.parse(JSON.stringify(payload))).name, 'Dom');
  payload.version = 2;
  await assert.rejects(state.Backup.parse(JSON.stringify(payload)));
});

test('Kopia odrzuca metadane prywatnego magazynu i nieprawidłowe punkty pracy', async () => {
  for (const extra of [{_cloud: {}}, {_storage: {}}, {energy: {pump: {points: 'zły format'}}}]) {
    await assert.rejects(state.Backup.parse(string({...get(), ...extra})));
  }
});
