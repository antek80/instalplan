/* Jeden schemat projektu dla kopii plikowej i danych lokalnych.
   Nie przyjmuje danych wykonawczych, nazw prototypu ani dowolnego HTML jako podkładu. */
const ProjectData = (() => {
  const spec = {
    e: {
      name: 'Elektryka',
      tone: '#9f5200',
      wash: '#fff1d9',
      text: 'Punkty, obwody, rozdzielnica, zabezpieczenia i fotowoltaika.',
      types: {
        G: 'Gniazdo',
        O: 'Punkt świetlny',
        R: 'Rozdzielnica',
        D: 'Odbiornik',
        L: 'Łącznik',
        B: 'Puszka',
        PV: 'Moduł PV',
        F: 'Falownik',
      },
      traces: { E: 'Przewód', EL: 'Oświetlenie' },
      links: [],
    },
    h: {
      name: 'Hydraulika',
      tone: '#175da4',
      wash: '#e5f1ff',
      text: 'Woda, kanalizacja, ogrzewanie podłogowe i pompy ciepła.',
      types: {
        P: 'Punkt poboru',
        PC: 'Pompa ciepła',
        M: 'Rozdzielacz',
        K: 'Odpływ',
        Z: 'Zasobnik',
        U: 'Urządzenie sanitarne',
      },
      traces: { ZW: 'Zimna woda', CW: 'Ciepła woda', CO: 'Ogrzewanie', KA: 'Kanalizacja' },
      links: [],
    },
    r: {
      name: 'Rekuperacja',
      tone: '#006e64',
      wash: '#def4ed',
      text: 'Centrala, trasy kanałów, nawiewy i wywiewy w pokojach.',
      types: {
        N: 'Nawiew',
        W: 'Wywiew',
        J: 'Centrala wentylacyjna',
        C: 'Czerpnia',
        WY: 'Wyrzutnia',
        S: 'Skrzynka rozprężna',
      },
      traces: { NA: 'Nawiew', WYV: 'Wywiew' },
      links: [],
    },
  };
  const keys = Object.keys(spec);
  const ok = (test) => {
    if (!test) throw Error('Nieprawidłowy plik projektu');
  };
  const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isText = (v, max = 1000) => typeof v === 'string' && v.length <= max;
  const array = (x, max = 15000) => Array.isArray(x) && x.length <= max;
  const isId = (s) => isText(s, 24) && /^[A-Z]{1,6}-?\d{1,8}$/.test(s);
  const finite = (v, min = 0, max = 1e8) => Number.isFinite(v) && v >= min && v <= max;
  const simple = (z) =>
    z == null ||
    isText(z, 20000) ||
    typeof z === 'boolean' ||
    finite(z, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  function inspect(x, depth = 0) {
    ok(depth < 20);
    if (Array.isArray(x)) {
      ok(x.length < 60000);
      x.forEach((v) => inspect(v, depth + 1));
    } else if (obj(x)) {
      const pairs = Object.entries(x);
      ok(pairs.length <= 25000);
      for (const [k, v] of pairs) {
        ok(
          isText(k, 100) &&
            !['constructor', 'prototype', '__proto__', 'toString', 'valueOf', 'hasOwnProperty'].includes(k),
        );
        inspect(v, depth + 1);
      }
    } else ok(simple(x));
  }
  function validate(p, EC, nested = false) {
    inspect(p);
    ok(
      obj(p) &&
        !Object.hasOwn(p, 'file') &&
        !Object.hasOwn(p, 'floorFiles') &&
        !Object.hasOwn(p, '_cloud') &&
        !Object.hasOwn(p, '_storage') &&
        isText(p.name, 100) &&
        p.name.trim() &&
        isText(p.ref, 100) &&
        isText(p.title, 100) &&
        obj(p.layers),
    );
    ok(
      array(p.scope, 3) && p.scope.every((b) => keys.includes(b)) && new Set(p.scope).size === p.scope.length,
    );
    ok(finite(p.w, 1, 100000) && finite(p.h, 1, 100000) && (p.ratio === null || finite(p.ratio, 1e-10, 1e7)));
    const xy = (z) => array(z, 2) && z.length === 2 && finite(z[0], 0, p.w) && finite(z[1], 0, p.h);
    for (const b of keys) {
      const arr = p.layers[b];
      ok(array(arr) && new Set(arr.map((x) => x.id)).size === arr.length);
      for (const x of arr) {
        ok(obj(x) && isId(x.id) && isText(x.t, 8) && x.id.startsWith(x.t) && isText(x.note ?? ''));
        const schema = x.path ? spec[b].traces : spec[b].types;
        ok(Object.hasOwn(schema, x.t));
        if (x.path) ok(array(x.path, 10000) && x.path.length >= 2 && x.path.every(xy));
        else ok(xy([x.x, x.y]));
        for (const [field, value] of Object.entries(x)) {
          if (field === 'inverts') {
            ok(
              b === 'h' &&
                x.t === 'KA' &&
                x.path &&
                array(value, 10000) &&
                value.length === x.path.length &&
                value.every((v) => isText(v, 32)),
            );
          } else if (field !== 'path') ok(simple(value));
          if (['cid', 'from', 'to'].includes(field)) ok(!value || isId(value));
        }
        if (x.z != null) ok(finite(x.z, -1000, 10000));
        if (x.system != null) ok(b === 'h' && !x.path && ['water', 'heating', 'drain'].includes(x.system));
        if (x.watts != null) ok(finite(x.watts));
      }
    }
    ok(
      obj(p.electric) &&
        array(p.electric.circuits, 1000) &&
        array(p.electric.devices, 3000) &&
        obj(p.electric.racks),
    );
    const hasB = (b) => isId(b) && EC.point(p, b)?.t === 'R';
    for (const [id, r] of Object.entries(p.electric.racks)) {
      ok(
        hasB(id) &&
          obj(r) &&
          Number.isInteger(r.rows) &&
          finite(r.rows, 1, 12) &&
          Number.isInteger(r.cols) &&
          finite(r.cols, 1, 48),
      );
      ok(Object.values(r).every(simple));
    }
    for (const c of p.electric.circuits) {
      ok(
        obj(c) &&
          Object.values(c).every(simple) &&
          /^OB-\d{1,8}$/.test(c.id) &&
          hasB(c.b) &&
          isText(c.name, 120) &&
          ['', '3', 'L1', 'L2', 'L3'].includes(c.phase || ''),
      );
    }
    for (const d of p.electric.devices) {
      ok(
        obj(d) &&
          Object.values(d).every(simple) &&
          isId(d.id) &&
          hasB(d.b) &&
          ['MCB', 'RCCB', 'RCBO', 'AUX', 'SPD', 'FR'].includes(d.kind),
      );
      ok(
        Number.isInteger(d.width) &&
          finite(d.width, 1, 48) &&
          (!d.fi || isId(d.fi)) &&
          (!d.circuit || isId(d.circuit)),
      );
    }
    for (const data of [p.electric.circuits, p.electric.devices])
      ok(new Set(data.map((x) => x.id)).size === data.length);
    for (const x of p.layers.e) {
      if (x.cid) {
        ok(EC.circuit(p, x.cid));
        if (x.path) ok(EC.point(p, x.from) && EC.point(p, x.to));
      }
    }
    for (const name of ['heat', 'energy', 'vent', 'hybrid', 'quote', 'paper'])
      if (p[name] != null) ok(obj(p[name]));
    if (p.energy?.pump != null) {
      const pump = p.energy.pump;
      ok(obj(pump));
      if (pump.points != null) {
        ok(obj(pump.points));
        for (const [key, point] of Object.entries(pump.points)) {
          ok(/^(?:-7|2|7)_(?:35|55)$/.test(key) && obj(point));
          ok(Object.values(point).every(simple));
        }
      }
    }
    if (p.sewer != null) ok(obj(p.sewer) && Object.values(p.sewer).every(simple));
    if (p.ozc != null) {
      const s = p.ozc;
      ok(
        obj(s) &&
          Object.entries(s).every(([k, v]) => k === 'targets' || k === 'rooms' || simple(v)) &&
          simple(s.outside) &&
          simple(s.recovery) &&
          array(s.targets, 20) &&
          s.targets.every(simple) &&
          array(s.rooms, 300),
      );
      const ids = new Set();
      for (const a of s.rooms) {
        ok(obj(a) && isText(a.name, 100) && isText(a.id, 50) && /^[a-z0-9]+$/i.test(a.id) && !ids.has(a.id));
        ids.add(a.id);
        ok(Number.isInteger(a.level) && a.level >= 0 && a.level <= (p.floors?.length || 0));
        ok(Object.entries(a).every(([k, v]) => k === 'parts' || simple(v)));
        ok(
          array(a.parts, 250) &&
            a.parts.every(
              (x) =>
                obj(x) &&
                Object.values(x).every(simple) &&
                [
                  'wall',
                  'door',
                  'window',
                  'roof',
                  'floor',
                  'ground',
                  'slab',
                  'zone',
                  'inside',
                  'point',
                  'bridge',
                ].includes(x.kind),
            ),
        );
      }
    }
    if (p.sizing != null) {
      const d = p.sizing;
      ok(
        obj(d) &&
          ['rooms', 'house', 'heat', 'direct'].includes(d.source) &&
          Object.entries(d).every(([k, v]) => k === 'own' || simple(v)),
      );
      ok(
        array(d.own, 100) &&
          d.own.every((m) => obj(m) && isText(m.name, 100) && Object.values(m).every(simple)),
      );
    }
    if (p.house != null) ok(obj(p.house) && Object.values(p.house).every(simple));
    if (p.level != null) ok(Number.isInteger(p.level) && finite(p.level, 0, 19));
    if (p.levelName != null) ok(isText(p.levelName, 56) && p.levelName.trim());
    if (p.height != null) ok(finite(p.height, 0.5, 20));
    if (p.slab != null) ok(finite(p.slab, 0, 3));
    if (p.origin != null) ok(xy(p.origin));
    if (nested) ok(!Object.hasOwn(p, 'floors') && !Object.hasOwn(p, 'risers'));
    else if (p.floors != null || p.risers != null || p.level != null) {
      const rest = p.floors ?? [];
      ok(array(rest, 19));
      const levels = new Set([p.level ?? 0]),
        points = new Map(),
        codes = new Set();
      for (const f of rest) {
        ok(obj(f) && Number.isInteger(f.level));
        validate({ ...f, ref: p.ref, name: p.name, scope: p.scope }, EC, true);
        levels.add(f.level);
      }
      ok(levels.size === rest.length + 1 && Math.max(...levels) === rest.length);
      for (const f of [p, ...rest])
        for (const x of f.layers.h) {
          ok(!codes.has(x.id));
          codes.add(x.id);
          if (!x.path) points.set(x.id, f);
        }
      ok(array(p.risers ?? [], 10000));
      const used = new Set();
      for (const link of p.risers || []) {
        ok(
          obj(link) &&
            Object.values(link).every(simple) &&
            ['ZW', 'CW', 'CO', 'KA'].includes(link.type) &&
            points.has(link.from) &&
            points.has(link.to) &&
            points.get(link.from) !== points.get(link.to),
        );
        const key = [link.type, ...[link.from, link.to].sort()].join('/');
        ok(!used.has(key));
        used.add(key);
      }
    }
    if (p.heat) ok(Object.values(p.heat).every(simple));
    if (p.quote) {
      ok(array(p.quote.rows) && array(p.quote.omitted));
      for (const r of p.quote.rows) {
        ok(obj(r) && ['material', 'labor'].includes(r.kind) && isText(r.label, 5000));
        if (r.src) ok(obj(r.src) && isText(r.src.id, 240));
      }
    }
    if (p.archived != null) ok(typeof p.archived === 'boolean');
    if (p.fileName != null) ok(isText(p.fileName, 1000));
    p.active = p.scope.includes(p.active) ? p.active : null;
    return p;
  }
  return { spec, validate, ok };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ProjectData;
