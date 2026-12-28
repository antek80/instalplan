/* Obliczenia bilansu i połączeń. Funkcje niezależne od DOM, jednostki SI. */
const EC = (() => {
  const sNum = (x) =>
    (typeof x === 'number' || (typeof x === 'string' && x.trim())) && Number.isFinite(Number(x))
      ? Number(x)
      : null;
  const pos = (x) => (sNum(x) > 0 ? sNum(x) : null);
  const state = (p) => p.electric,
    all = (p) => p.layers.e;
  const isPoint = (x) => !x.path,
    load = (x) => isPoint(x) && ['G', 'O', 'D'].includes(x.t);
  const pass = (x) => isPoint(x) && ['B', 'L'].includes(x.t);
  const canLink = (x) => !!x && (load(x) || pass(x));
  const boards = (p) => all(p).filter((x) => isPoint(x) && x.t === 'R');
  const point = (p, id) => all(p).find((x) => x.id === id && isPoint(x));
  const circuit = (p, id) => state(p).circuits.find((c) => c.id === id);
  const device = (p, id) => state(p).devices.find((d) => d.id === id);
  const protector = (p, c) =>
    state(p).devices.find((d) => d.circuit === c.id && d.b === c.b && ['MCB', 'RCBO'].includes(d.kind));
  const onBoard = (p, b) => state(p).devices.filter((d) => d.b === b);
  const layout = (p, b) => state(p).racks[b] || { rows: null, cols: null, network: '', info: '' };
  const links = (p, c) => all(p).filter((x) => x.path && x.cid === c.id);
  const numId = (lst, pref) =>
    pref +
    String(
      1 +
        lst.reduce(
          (z, x) =>
            x.id.startsWith(pref) && /^\d+$/.test(x.id.slice(pref.length))
              ? Math.max(z, +x.id.slice(pref.length))
              : z,
          0,
        ),
    ).padStart(2, '0');
  function pathSize(path) {
    let sum = 0;
    for (let i = 1; i < path.length; i++)
      sum += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    return sum;
  }
  function graph(p, c) {
    const nodes = all(p).filter((x) => isPoint(x) && (x.id === c.b || x.cid === c.id));
    const map = new Map(nodes.map((n) => [n.id, n]));
    const adj = new Map(nodes.map((n) => [n.id, []]));
    const edges = links(p, c),
      bad = [];
    for (const z of edges) {
      if (!adj.has(z.from) || !adj.has(z.to)) {
        bad.push(z.id);
        continue;
      }
      adj.get(z.from).push([z.to, z]);
      adj.get(z.to).push([z.from, z]);
    }
    const found = new Set(),
      routes = new Map(),
      lengths = new Map();
    if (map.has(c.b)) {
      found.add(c.b);
      routes.set(c.b, []);
      lengths.set(c.b, 0);
      for (const id of found) {
        for (const [to, z] of adj.get(id)) {
          if (found.has(to)) continue;
          found.add(to);
          routes.set(to, [...routes.get(id), z.id]);
          lengths.set(to, lengths.get(id) + pathSize(z.path));
        }
      }
    }
    const loose = nodes.filter((n) => !found.has(n.id));
    return { nodes, edges, found, routes, lengths, loose, bad };
  }
  function calculation({ power, phase, volts, pf, missing = 0 }) {
    if (
      missing ||
      sNum(power) === null ||
      power < 0 ||
      !['L1', 'L2', 'L3', '3'].includes(phase) ||
      !pos(volts) ||
      !pos(pf) ||
      pf > 1
    )
      return null;
    return power / (volts * pf * (phase === '3' ? Math.sqrt(3) : 1));
  }
  function balance(p, c) {
    const g = graph(p, c),
      members = g.nodes.filter((n) => n.id !== c.b),
      loads = members.filter(load);
    const known = loads.filter((x) => sNum(x.watts) !== null && x.watts >= 0),
      missing = loads.length - known.length;
    const power = known.length ? known.reduce((n, x) => n + Number(x.watts), 0) : null;
    const current = loads.length ? calculation({ ...c, power, missing }) : null;
    const broken = g.loose.length + g.bad.length;
    const len =
      pos(p.ratio) && g.edges.length
        ? pos(g.edges.reduce((n, x) => n + pathSize(x.path), 0) * p.ratio)
        : null;
    const longest = len !== null && !broken ? Math.max(...g.lengths.values()) * p.ratio : null;
    const extra = Math.max(0, sNum(c.extra) || 0),
      spare = Math.max(0, sNum(c.spare) || 0);
    const material = len === null || broken ? null : (len + extra) * (1 + spare / 100);
    return {
      g,
      members,
      loads,
      known,
      missing,
      power,
      current,
      len,
      longest,
      broken,
      material,
      extra,
      spare,
    };
  }
  function aggregate(p, b) {
    const circuits = p.electric.circuits.filter((c) => c.b === b);
    const info = circuits.map((c) => ({ c, ...balance(p, c) })),
      phase = [null, null, null];
    let total = null,
      noPhase = null,
      missing = 0,
      broken = 0,
      material = null,
      missingCable = 0;
    for (const v of info) {
      missing += v.missing;
      broken += v.broken;
      if (v.material === null) missingCable++;
      else material = (material ?? 0) + v.material;
      if (v.power === null) continue;
      total = (total ?? 0) + v.power;
      const f = v.c.phase;
      if (f === '3') phase.forEach((s, i) => (phase[i] = (s ?? 0) + v.power / 3));
      else if (['L1', 'L2', 'L3'].includes(f)) {
        const j = +f[1] - 1;
        phase[j] = (phase[j] ?? 0) + v.power;
      } else noPhase = (noPhase ?? 0) + v.power;
    }
    const free = all(p).filter((x) => canLink(x) && !x.cid);
    return { circuits, info, phase, total, noPhase, missing, broken, material, missingCable, free };
  }
  function allocate(p, b) {
    const rack = layout(p, b);
    if (!Number.isInteger(rack.rows) || rack.rows < 1 || !Number.isInteger(rack.cols) || rack.cols < 1) {
      return { rack, plan: [], overflow: [], slots: null, occupied: null, free: null, needed: null };
    }
    const slots = rack.cols * rack.rows;
    const modules = onBoard(p, b);
    const plan = Array.from({ length: rack.rows }, () => []),
      overflow = [];
    let row = 0,
      used = 0,
      needed = 0;
    for (const d of modules) {
      const w = d.width;
      needed += w;
      if (!Number.isInteger(w) || w < 1 || w > rack.cols) {
        overflow.push(d);
        continue;
      }
      if (used + w > rack.cols) {
        row++;
        used = 0;
      }
      if (row >= rack.rows) {
        overflow.push(d);
        continue;
      }
      plan[row].push({ d, start: used + 1, end: used + w });
      used += w;
    }
    const occupied = plan.flat().reduce((n, s) => n + s.d.width, 0);
    return { rack, plan, overflow, slots, occupied, free: slots - occupied, needed };
  }
  function checks(p, c) {
    const out = [],
      d = protector(p, c),
      fi = d?.kind === 'MCB' ? device(p, d.fi) : d?.kind === 'RCBO' ? d : null;
    const { loads, missing, broken, known, current, len } = balance(p, c);
    if (!loads.length) out.push('Nie podłączono odbiorników.');
    if (missing) out.push('Uzupełnij moc punktów bez odbiornika (' + missing + ').');
    if (broken) out.push('Część punktów nie ma ciągłej trasy do rozdzielnicy.');
    if (len === null) out.push(p.ratio ? 'Brak połączonej trasy.' : 'Brak skali rzutu.');
    if (!c.phase || !pos(c.volts) || !pos(c.pf) || c.pf > 1) out.push('Uzupełnij fazy, napięcie i PF grupy.');
    if (!c.cable || !c.mat || !pos(c.area) || !pos(c.cores)) out.push('Brakuje danych przewodu.');
    if (!c.install) out.push('Opisz sposób ułożenia, temperaturę, grupowanie i obciążone żyły.');
    if (!layout(p, c.b).network) out.push('Brak układu sieci w danych rozdzielnicy.');
    if (!d) out.push('Nie wskazano aparatu nadprądowego.');
    if (d && (!pos(d.rated) || !d.curve || !pos(d.icn))) out.push('Brakuje parametrów członu nadprądowego.');
    if (!fi) out.push('Nie określono ochrony różnicowej. Zweryfikuj wymagania obwodu.');
    else if (!fi.rcdType || !pos(fi.delta) || !pos(fi.rated))
      out.push('Brak typu RCD, jego prądu znamionowego lub różnicowego.');
    const ib = pos(c.ib),
      iz = pos(c.iz),
      inn = pos(d?.rated),
      i2 = pos(d?.i2),
      isc = pos(c.isc),
      icn = pos(d?.icn);
    const comparisons = [
      {
        label: 'IB ≤ In ≤ Iz',
        known: !!(ib && inn && iz),
        ok: ib && inn && iz ? ib <= inn && inn <= iz : null,
      },
      { label: 'I₂ ≤ 1,45 × Iz', known: !!(i2 && iz), ok: i2 && iz ? i2 <= 1.45 * iz : null },
      { label: 'Icn ≥ Ik max', known: !!(icn && isc), ok: icn && isc ? icn >= isc : null },
    ];
    return { out, comparisons };
  }
  function cable(c) {
    return [
      c.cable,
      c.mat,
      c.cores && c.area ? c.cores + ' × ' + String(c.area).replace('.', ',') + ' mm²' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function prepare(p) {
    p.electric ??= {};
    p.electric.circuits ??= [];
    p.electric.devices ??= [];
    p.electric.racks ??= {};
    return p;
  }
  return {
    sNum,
    pos,
    all,
    load,
    pass,
    canLink,
    boards,
    point,
    circuit,
    device,
    protector,
    onBoard,
    layout,
    links,
    numId,
    pathSize,
    graph,
    calculation,
    balance,
    aggregate,
    allocate,
    checks,
    cable,
    prepare,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EC;
