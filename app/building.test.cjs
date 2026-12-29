'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const Levels = require('./levels.js'),
  Heat = require('./heat.js'),
  PointEdit = require('./point-edit.js'),
  ProjectData = require('./project-data.js');
const House = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'house.js'), 'utf8') + '\nHouse', {
  Heat,
  Levels,
});
const near = (x, v) => assert.ok(Number.isFinite(x) && Math.abs(v - x) < 1e-8, x + ' ≈ ' + v);
const home = () => ({
  ref: 'P-001',
  name: 'Dom',
  title: 'Rzut',
  scope: ['h'],
  w: 1200,
  h: 800,
  ratio: 0.01,
  layers: { e: [], h: [{ id: 'P01', t: 'P', x: 200, y: 300, z: 90 }], r: [] },
  electric: { circuits: [], devices: [], racks: {} },
  house: {
    area0: 80,
    perimeter0: 36,
    count0: 6,
    window0: '2,0',
    doors0: 2,
    area1: 70,
    perimeter1: 34,
    count1: 5,
    windowMode1: 'total',
    windowsTotal1: 10,
    doors1: 0,
    wall: 24,
    lambda: 0.8,
    insulation: 15,
    insulationLambda: 0.04,
    windowsU: 0.9,
    doorU: 1.1,
    roofArea: 80,
    roofU: 0.16,
    bridge: 10,
    ground: 20,
    inside: 20,
    outside: -20,
    exchanges: 0.5,
    recovery: 80,
    vent: 'yes',
    leakage: 0.1,
    annual: 60,
    people: 4,
    litres: 35,
    baths: 7,
    tubLitres: 100,
    cold: 10,
    hot: 40,
    bath: 'yes',
    emitter: 'floor',
    supply: '35',
  },
});
const duplex = () => {
  const p = home();
  p.height = 2.8;
  Levels.add(p, 'Poddasze', null, true);
  return p;
};
test('Powierzchnie otworów, ściana warstwowa, kubatura oraz moc dwóch kondygnacji', () => {
  const p = duplex(),
    r = House.calculate(p);
  near(r.area, 150);
  near(r.count, 11);
  near(r.windowsArea, 22);
  near(r.doorArea, 2);
  near(r.wallArea, 168.6);
  near(r.volume, 413);
  near(r.wallU, 1 / 4.22);
  near(r.air, 82.6);
  near(r.result.kw, (168.6 / 4.22 + 22 * 0.9 + 2 * 1.1 + 80 * 0.16 + 10 + 20 + 0.34 * 82.6) * 0.04);
  near(r.result.yearly, 9000);
  Levels.swap(p, 1);
  near(House.calculate(p).result.kw, r.result.kw);
});
test('Rekuperacja nie usuwa strat infiltracji, wyłączenie ignoruje zapisaną sprawność', () => {
  const p = duplex();
  p.house.recovery = 100;
  near(House.calculate(p).air, 41.3);
  p.house.vent = 'no';
  near(House.calculate(p).air, 247.8);
  p.house.insulation = 0;
  delete p.house.insulationLambda;
  near(House.calculate(p).wallU, 1 / 0.47);
});
test('Niepełne dane, ułamkowa liczba okien i nadmiar otworów blokują przeniesienie', () => {
  for (const patch of [
    { lambda: 0 },
    { count0: '1,5' },
    { doors0: 115 },
    { area1: '' },
    { leakage: '' },
    { windowsTotal1: '' },
    { vent: '' },
    { insulationLambda: -1 },
  ]) {
    const p = duplex();
    Object.assign(p.house, patch);
    const pump = {};
    assert.equal(House.transfer(p, p.house, pump, false), false);
    assert.deepEqual(pump, {});
  }
  const p = home();
  Object.assign(p.house, { count0: 0, window0: '', windowsU: '', doors0: 0, doorU: '' });
  assert.ok(House.calculate(p).result.transfer);
});
test('Wanna wpływa na zużycie i wstępną pojemność. Własny zbiornik ma pierwszeństwo', () => {
  const p = home(),
    w = House.hotWater(p.house);
  near(w.tank, 300);
  near(w.daily, 240);
  near(w.annual, 3051.4);
  p.house.bath = 'no';
  near(House.hotWater(p.house).daily, 140);
  near(House.hotWater(p.house).tank, 200);
  p.house.tank = 250;
  near(House.hotWater(p.house).tank, 250);
  p.house.hot = 5;
  assert.equal(House.hotWater(p.house).annual, null);
});
test('Pompa otrzymuje osobne CO i CWU, a zmiana wysokości dezaktualizuje wynik', () => {
  const p = duplex(),
    pump = { dhw: '30' };
  assert.ok(House.transfer(p, p.house, pump, false));
  assert.equal(pump.dhw, '30');
  assert.equal(pump.supply, '35');
  assert.equal(pump.co, '9000');
  const first = pump.loads['-7'];
  p.house.emitter = 'radiators';
  p.house.supply = '55';
  assert.ok(House.transfer(p, p.house, pump, true));
  assert.equal(pump.supply, '55');
  assert.equal(pump.loads['-7'], first);
  assert.equal(pump.dhw, '3051.4');
  p.height = 3;
  assert.match(
    House.pumpNote(p, pump, (x) => x),
    /zmieniły/,
  );
});
test('Starsze punkty otrzymują domyślną instalację, można nadpisać ją ręcznie', () => {
  for (const [t, f] of [
    ['PC', 'heating'],
    ['M', 'heating'],
    ['K', 'drain'],
    ['P', 'water'],
    ['CW', 'water'],
    ['ZW', 'water'],
    ['KA', 'drain'],
    ['CO', 'heating'],
  ]) {
    assert.ok(Levels.shown({ t }, f));
    assert.ok(Levels.shown({ t }, 'all'));
  }
  assert.equal(Levels.shown({ t: 'P', system: 'drain' }, 'water'), false);
});
test('Wspólny punkt odniesienia i dwa przeliczniki skali zachowują położenie pionu', () => {
  const p = duplex(),
    f = p.floors[0],
    source = p.layers.h[0];
  p.origin = [100, 100];
  f.origin = [300, 100];
  f.ratio = 0.02;
  const end = Levels.connect(p, source, f, 'ZW');
  assert.deepEqual([end.x, end.y, end.id, end.z], [350, 200, 'P02', 90]);
  near(Levels.links(p)[0].length, 3.1);
  end.x += 30;
  end.y += 40;
  end.z = 120;
  const l = Levels.links(p)[0];
  near(l.vertical, 3.4);
  near(l.horizontal, 1);
  near(l.length, 4.4);
  assert.throws(() => Levels.connect(p, source, f, 'ZW', end.id));
  Levels.connect(p, source, f, 'CW', end.id);
  Levels.swap(p, 1);
  near(Levels.links(p)[0].length, 4.4);
  p.ratio = null;
  assert.equal(Levels.links(p)[0].length, null);
});
test('Podkłady, wysokości i identyfikatory pozostają przy właściwym piętrze', () => {
  const p = duplex();
  p.file = 'A';
  const next = Levels.add(p, 'Drugie', { file: 'C', title: 'Rzut', w: 300, h: 400 });
  next.slab = 0.18;
  Levels.swap(p, 2);
  assert.equal(p.file, 'C');
  assert.equal(p.floorFiles[0], 'A');
  assert.deepEqual(Levels.elevations(p), [0, 3.1, 6.1]);
  Levels.swap(p, 1);
  assert.equal(p.file, undefined);
  Levels.swap(p, 0);
  assert.equal(p.file, 'A');
  assert.equal(p.floorFiles[2], 'C');
});
test('Walidacja kopii wykrywa urwane połączenia, duplikaty punktów i błędne piętra', () => {
  const p = duplex();
  Levels.connect(p, p.layers.h[0], p.floors[0], 'KA');
  ProjectData.validate(p, {});
  for (const mutate of [
    (x) => (x.risers[0].to = 'P99'),
    (x) => x.risers.push({ ...x.risers[0] }),
    (x) => (x.floors[0].layers.h[0].id = 'P01'),
    (x) => (x.level = 5),
    (x) => (x.slab = -1),
    (x) => (x.origin = [9999, 50]),
    (x) => (x.layers.h[0].z = '90'),
  ]) {
    const x = structuredClone(p);
    mutate(x);
    assert.throws(() => ProjectData.validate(x, {}));
  }
});
test('Wysokość w cm dopuszcza spadek poniżej posadzki i polski separator', () => {
  assert.equal(PointEdit.parse('z', '-12,5').value, -12.5);
  assert.equal(PointEdit.parse('z', '').value, null);
  for (const bad of ['12cm', '-1001', '10001', '1e3']) assert.ok(PointEdit.parse('z', bad).error);
});
