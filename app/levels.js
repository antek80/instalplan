// Aktywna kondygnacja zajmuje główne pola dokumentu, tak jak w projektach 1.0.
const Levels = (() => {
  const fields = [
    'level',
    'levelName',
    'height',
    'slab',
    'origin',
    'w',
    'h',
    'ratio',
    'layers',
    'electric',
    'fileName',
    'title',
    'paper',
    'vent',
  ];
  const index = (f) => f.level ?? 0;
  const name = (f) => f.levelName || (index(f) ? 'Piętro ' + index(f) : 'Parter');
  const height = (f) => f.height ?? 2.7;
  const slab = (f) => f.slab ?? 0.3;
  const all = (p) => [p, ...(p.floors || [])].sort((a, b) => index(a) - index(b));
  const photo = (p, f) => (p === f ? p.file : p.floorFiles?.[index(f)]);
  const origin = (f) => f.origin || [f.w / 2, f.h / 2];
  const scale = (f, other) => (f.ratio && other.ratio ? f.ratio / other.ratio : other.w / f.w);
  function project(f, other, x, y) {
    const [sx, sy] = origin(f),
      [dx, dy] = origin(other),
      k = scale(f, other);
    return [dx + (x - sx) * k, dy + (y - sy) * k];
  }
  const round = (n) => Math.round(n * 1e6) / 1e6;
  function elevations(p) {
    let z = 0;
    return all(p).map((f) => {
      const base = z;
      z = round(z + height(f) + slab(f));
      return base;
    });
  }
  function swap(p, level) {
    if (level === index(p)) return;
    const dest = p.floors.find((f) => index(f) === level);
    if (!dest) throw Error('Nieznana kondygnacja');
    const previous = { level: index(p) };
    const images = (p.floorFiles ??= {});
    if (p.file) images[index(p)] = p.file;
    delete p.file;
    if (images[level]) p.file = images[level];
    delete images[level];
    for (const k of fields) {
      if (Object.hasOwn(p, k)) previous[k] = p[k];
      if (Object.hasOwn(dest, k)) p[k] = dest[k];
      else delete p[k];
    }
    p.floors = p.floors.filter((f) => f !== dest).concat(previous);
  }
  function add(p, label, plan, copyFrame = false) {
    const floors = (p.floors ??= []);
    if (floors.length >= 19) throw Error('Do 20 kondygnacji');
    p.level ??= 0;
    const level = floors.length + 1;
    const f = {
      level,
      levelName: label,
      title: plan?.title || 'Rzut',
      w: plan?.w ?? (copyFrame ? p.w : 1240),
      h: plan?.h ?? (copyFrame ? p.h : 890),
      ratio: copyFrame ? p.ratio : null,
      layers: { e: [], h: [], r: [] },
      electric: { circuits: [], devices: [], racks: {} },
    };
    if (copyFrame && p.origin) f.origin = p.origin.slice();
    if (plan?.file) {
      (p.floorFiles ??= {})[level] = plan.file;
      f.fileName = plan.fileName;
    }
    floors.push(f);
    return f;
  }
  const networks = { water: 'Woda', heating: 'Ogrzewanie', drain: 'Kanalizacja' };
  const defaults = {
    ZW: 'water',
    CW: 'water',
    CO: 'heating',
    KA: 'drain',
    K: 'drain',
    PC: 'heating',
    M: 'heating',
    P: 'water',
    Z: 'water',
    U: 'water',
  };
  const network = (z) => z.system || defaults[z.t];
  const shown = (z, filter) => filter === 'all' || network(z) === filter;
  function nextId(p, b, type) {
    let n = 0;
    for (const f of all(p))
      for (const item of f.layers[b])
        if (item.t === type) n = Math.max(n, Number(item.id.match(/\d+$/)?.[0] || 0));
    return type + String(n + 1).padStart(2, '0');
  }
  const zOf = (a) => (a.z ?? 0) / 100;
  function links(p) {
    const points = new Map(),
      base = elevations(p);
    for (const f of all(p))
      for (const point of f.layers.h)
        if (!point.path) points.set(point.id, { f, point, z: base[index(f)] + zOf(point) });
    return (p.risers || []).map((link, i) => {
      const a = points.get(link.from),
        b = points.get(link.to);
      const vertical = Math.abs(a.z - b.z);
      const xy = project(a.f, b.f, a.point.x, a.point.y);
      const horizontal =
        a.f.ratio && b.f.ratio ? Math.hypot(xy[0] - b.point.x, xy[1] - b.point.y) * b.f.ratio : null;
      return {
        ...link,
        i,
        a,
        b,
        vertical,
        horizontal,
        length: horizontal === null ? null : round(vertical + horizontal),
      };
    });
  }
  function connect(p, source, target, type, existing) {
    if (!target || target === p || !Object.hasOwn(defaults, type) || !['ZW', 'CW', 'CO', 'KA'].includes(type))
      throw Error('Wybierz kondygnację i przewód.');
    let dest = target.layers.h.find((x) => !x.path && x.id === existing);
    if (!dest) {
      if (existing) throw Error('Wybierz punkt docelowy.');
      const [x, y] = project(p, target, source.x, source.y);
      if (x < 0 || y < 0 || x > target.w || y > target.h)
        throw Error('Punkt poza arkuszem. Zmień wyrównanie lub wybierz istniejący punkt.');
      dest = {
        id: nextId(p, 'h', source.t),
        t: source.t,
        note: source.note || '',
        x,
        y,
        z: source.z ?? 0,
        system: defaults[type],
      };
      target.layers.h.push(dest);
    }
    const list = (p.risers ??= []);
    if (
      list.some(
        (l) => l.type === type && [l.from, l.to].includes(source.id) && [l.from, l.to].includes(dest.id),
      )
    )
      throw Error('To połączenie już istnieje.');
    list.push({ from: source.id, to: dest.id, type });
    return dest;
  }
  return {
    index,
    name,
    height,
    slab,
    all,
    origin,
    scale,
    project,
    photo,
    elevations,
    swap,
    add,
    networks,
    defaults,
    network,
    shown,
    nextId,
    links,
    connect,
    zOf,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Levels;
