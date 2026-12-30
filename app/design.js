// Wartości w watach, metrach, godzinach i stopniach Celsjusza.
// W modelu pomieszczeń każdą wspólną przegrodę wpisuje się po jednej stronie.
const Design = (() => {
  function num(v, min = -1e6, max = 1e6) {
    const t = String(v ?? '')
      .trim()
      .replace(',', '.')
      .replace('−', '-');
    return /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(t) && Number(t) >= min && Number(t) <= max
      ? Number(t)
      : null;
  }
  const names = {
    wall: 'Ściana netto',
    window: 'Okno',
    door: 'Drzwi',
    roof: 'Dach / strop',
    floor: 'Podłoga na zewnątrz',
    ground: 'Grunt · U efektywne',
    zone: 'Strefa nieogrzewana',
    inside: 'Między pokojami',
    bridge: 'Mostek liniowy',
    point: 'Mostek punktowy',
  };
  function defaults(p) {
    const h = p.house || {};
    return {
      outside: h.outside ?? p.heat?.outside ?? '',
      recovery: h.vent === 'yes' ? (h.recovery ?? '') : h.vent === 'no' ? '0' : '',
      targets: Levels.all(p).map((_, i) => h['area' + i] ?? ''),
      rooms: [],
    };
  }
  function balance(p, s = p.ozc || defaults(p), ambient = s.outside) {
    const outside = num(ambient, -65, 7),
      recovery = num(s.recovery, 0, 100),
      errors = [];
    const levels = Levels.all(p),
      floors = levels.map((f, i) => ({
        target: num(s.targets[i], 0, 50000),
        area: 0,
        name: Levels.name(f),
        watts: 0,
      }));
    if (outside === null) errors.push('Uzupełnij temperaturę zewnętrzną (−65 do 7 °C).');
    if (recovery === null && s.rooms.some((r) => r.vent !== 'natural'))
      errors.push('Podaj odzysk 0–100%. Bez rekuperacji wpisz 0.');
    if (!s.rooms.length) errors.push('Dodaj ogrzewane pomieszczenia.');
    const rows = s.rooms.map((r, i) => {
      const name = r.name.trim() || 'Pomieszczenie ' + (i + 1),
        area = num(r.area, 0.01, 50000),
        temp = num(r.temp, 8, 40),
        flow = num(r.flow, 0, 100000),
        leak = num(r.leak, 0, 50);
      const h = String(r.height ?? '').trim()
        ? num(r.height, 0.5, 20)
        : levels[r.level]
          ? Levels.height(levels[r.level])
          : null;
      const boost = num(r.boost, 0, 500);
      const natural = r.vent === 'natural',
        fromTest = r.infiltration === 'n50';
      const n50 = num(r.n50, 0, 100),
        shield = num(r.shield, 0, 1),
        heightFactor = num(r.eps, 0.01, 10);
      const rate = fromTest
        ? [n50, shield, heightFactor].every(Number.isFinite)
          ? 2 * n50 * shield * heightFactor
          : null
        : leak;
      const valid = [area, temp, flow, rate, h, boost].every(Number.isFinite) && !!floors[r.level];
      if (!valid)
        errors.push(
          name + ' · sprawdź powierzchnię, wysokość, temperaturę, wentylację, infiltrację i dogrzewanie.',
        );
      if (floors[r.level]) floors[r.level].area += area || 0;
      const volume = area * h;
      const effective =
        valid && (natural || recovery !== null)
          ? natural
            ? Math.max(flow, rate * volume)
            : flow * (1 - recovery / 100) + rate * volume
          : null;
      const air = effective !== null && outside !== null ? 0.34 * effective * (temp - outside) : null;
      return {
        id: r.id,
        level: r.level,
        name,
        area,
        volume,
        temp,
        air,
        effective,
        rate,
        extra: area * boost,
        fabric: 0,
        bridge: 0,
        internal: 0,
        parts: [],
        valid,
      };
    });
    const map = new Map(rows.map((r) => [r.id, r]));
    let exterior = 0;
    const shared = new Set(),
      covered = new Set();
    for (const [i, r] of s.rooms.entries()) {
      const a = rows[i];
      for (const [j, part] of r.parts.entries()) {
        const k = part.kind,
          q = k === 'point' ? 1 : num(part.size, 0.0001, 1e6);
        const bridge = k === 'bridge' || k === 'point',
          u = num(part.u, bridge ? -10 : 0.0001, 100);
        const peer = k === 'inside' ? map.get(part.peer) : null;
        const to = k === 'zone' ? num(part.to, -65, 40) : k === 'inside' ? peer?.temp : outside;
        if (!Object.hasOwn(names, k) || ![q, u, to, a.temp].every(Number.isFinite) || peer === a) {
          errors.push(a.name + ' · sprawdź pozycję ' + (j + 1) + ' (' + (names[k] || 'przegroda') + ').');
          a.valid = false;
          continue;
        }
        const watts = q * u * (a.temp - to);
        if (!bridge) covered.add(a.id);
        if (peer) {
          covered.add(peer.id);
          const id = [a.id, peer.id].sort().join('/');
          if (shared.has(id + '/' + peer.id))
            errors.push(
              'Wspólna przegroda między ' +
                a.name +
                ' i ' +
                peer.name +
                ' jest wpisana po obu stronach. Wpisz wszystkie jej części w jednym pokoju.',
            );
          shared.add(id + '/' + a.id);
        }
        a.parts.push({ j, watts });
        if (peer) {
          a.internal += watts;
          peer.internal -= watts;
        } else if (bridge) a.bridge += watts;
        else {
          a.fabric += watts;
          exterior++;
        }
      }
    }
    for (const a of rows) {
      if (!covered.has(a.id))
        errors.push(a.name + ' · dodaj przegrodę lub powiąż pokój z przegrodą wspólną.');
      const net = a.fabric + a.internal + a.bridge + a.air + a.extra;
      a.watts = a.valid && a.air !== null ? Math.max(0, net) : null;
      if (floors[a.level]) floors[a.level].watts += a.watts || 0;
      if (a.valid && a.fabric + a.bridge < -1e-6 && outside === num(s.outside))
        errors.push(a.name + ' · ujemne straty zewnętrzne. Sprawdź mostki i temperatury.');
    }
    for (const f of floors)
      if (f.target === null || Math.abs(f.area - f.target) > 0.005)
        errors.push(
          f.name + ' · powierzchnia pomieszczeń musi pokrywać się z ogrzewaną powierzchnią piętra.',
        );
    if (rows.length && !exterior) errors.push('Uzupełnij przegrody zewnętrzne.');
    const sum = (k) => rows.reduce((v, r) => v + r[k], 0);
    const total = sum('fabric') + sum('bridge') + sum('air') + sum('extra');
    if (rows.length && !(sum('air') > 0)) errors.push('Sprawdź wymianę powietrza w budynku.');
    if (total <= 0 && rows.length) errors.push('Sprawdź sumę strat budynku.');
    return {
      rows,
      floors,
      errors,
      outside,
      area: sum('area'),
      volume: sum('volume'),
      fabric: sum('fabric'),
      bridge: sum('bridge'),
      air: sum('air'),
      extra: sum('extra'),
      kw: errors.length ? null : total / 1000,
    };
  }

  // Panasonic Aquarea 2022–2023. Tamb, HC35, COP35, HC55, COP55.
  // https://www.panasonicproclub.com/uploads/LT/catalogues/Aquarea_2022-2023_EN.pdf
  const catalog = {
    'WH-MDC05J3E5': [
      [-20, 4.16, 2.05, 3.43, 1.3],
      [-15, 5, 2.3, 3.7, 1.51],
      [-7, 5, 2.78, 5, 1.85],
      [2, 5, 3.57, 5, 2.27],
      [7, 5, 5.05, 5, 3.01],
    ],
    'WH-MDC07J3E5': [
      [-20, 4.66, 1.98, 4.23, 1.35],
      [-15, 5.6, 2.33, 5, 1.51],
      [-7, 6.8, 2.81, 6.3, 1.86],
      [2, 7, 3.4, 6.3, 2.16],
      [7, 7, 4.76, 7, 2.82],
    ],
    'WH-MDC09J3E5': [
      [-20, 6.43, 1.79, 4.83, 1.33],
      [-15, 7.6, 2.23, 5.6, 1.47],
      [-7, 7.5, 2.63, 7, 1.8],
      [2, 7.45, 3.13, 7, 2.12],
      [7, 9, 4.48, 8.95, 2.78],
    ],
    'WH-MXC09J3E5': [
      [-20, 9, 2.28, 7.9, 1.42],
      [-15, 9, 2.64, 9, 1.86],
      [-7, 9, 3.08, 9, 2.12],
      [2, 9, 3.81, 9, 2.54],
      [7, 9, 5.08, 9, 3.08],
    ],
    'WH-MXC12J6E5': [
      [-20, 12, 2.07, 10, 1.54],
      [-15, 12, 2.48, 10.5, 1.75],
      [-7, 12, 2.82, 12, 2],
      [2, 12, 3.53, 12, 2.42],
      [7, 12, 4.8, 12, 3.05],
    ],
    'WH-MXC09J3E8': [
      [-20, 9, 2.28, 7.9, 1.42],
      [-15, 9, 2.64, 9, 1.86],
      [-7, 9, 3.08, 9, 2.12],
      [2, 9, 3.81, 9, 2.54],
      [7, 9, 5.08, 9, 3.08],
    ],
    'WH-MXC12J9E8': [
      [-20, 12, 2.07, 9.2, 1.59],
      [-15, 12, 2.48, 11.1, 1.75],
      [-7, 12, 2.82, 12, 2],
      [2, 12, 3.53, 12, 2.42],
      [7, 12, 4.8, 12, 3.05],
    ],
    'WH-MXC16J9E8': [
      [-20, 16, 1.9, 14, 1.36],
      [-15, 16, 2.32, 16, 1.6],
      [-7, 16, 2.39, 16, 1.71],
      [2, 16, 3.1, 16, 2.07],
      [7, 16, 4.52, 16, 2.86],
    ],
  };
  function point(data, t, w) {
    if (!Number.isFinite(t) || !['35', '55'].includes(w)) return null;
    const k = w === '35' ? 1 : 3;
    const a = data.findLast((row) => row[0] <= t),
      b = data.find((row) => row[0] >= t);
    if (!a || !b) return null;
    const mix = (i) => (a === b ? a[i] : a[i] + ((b[i] - a[i]) * (t - a[0])) / (b[0] - a[0]));
    return { capacity: mix(k), cop: mix(k + 1), interpolated: a !== b };
  }
  const pumpDefaults = (p) => ({
    source: p.ozc?.rooms?.length ? 'rooms' : p.house ? 'house' : p.heat ? 'heat' : 'direct',
    supply: p.house?.supply || p.energy?.pump?.supply || '35',
    phase: 'any',
    reserve: '0',
    extra: '0',
    own: [],
  });
  function demand(p, s, t) {
    if (s.source === 'direct') return { outside: num(s.temp, -65, 7), kw: num(s.power, 0.001, 1000) };
    if (s.source === 'rooms') return balance(p, p.ozc, t);
    const h = s.source === 'house' ? House.calculate(p).result : Heat.calc(p.heat || {});
    return {
      outside: t ?? h.outside,
      kw: !h.transfer ? null : t === undefined ? h.kw : (h.h * (h.inside - t)) / 1000,
    };
  }
  function ranking(p, s = p.sizing || pumpDefaults(p)) {
    const { outside, kw } = demand(p, s),
      extra = num(s.extra, 0, 100),
      reserve = num(s.reserve, 0, 100);
    const ready =
      [outside, kw, extra, reserve].every(Number.isFinite) &&
      kw > 0 &&
      kw <= 1000 &&
      ['35', '55'].includes(s.supply) &&
      ['1', '3', 'any'].includes(s.phase);
    const target = ready ? kw * (1 + reserve / 100) + extra : null;
    const rows = Object.entries(catalog)
      .map(([name, data]) => ({ name: 'Panasonic ' + name, phase: name.endsWith('8') ? '3' : '1', data }))
      .concat(s.own.map((m, i) => ({ name: m.name.trim(), phase: m.phase, own: i, m })));
    for (const r of rows) {
      const m = r.m;
      if (
        m &&
        (!r.name ||
          num(m.temp, -65, 7) === null ||
          num(m.output, 0.001, 1000) === null ||
          num(m.cop, 0.01, 30) === null ||
          !['1', '3'].includes(m.phase) ||
          !['35', '55'].includes(m.supply))
      )
        r.reason = 'Uzupełnij kartę';
      else if (s.phase !== 'any' && s.phase !== r.phase) r.reason = 'Inne zasilanie';
      else if (!ready) r.reason = 'Brak bilansu';
      else if (m && (num(m.temp) !== outside || s.supply !== m.supply)) r.reason = 'Inny punkt pracy';
      else {
        const q = m ? { capacity: num(m.output), cop: num(m.cop) } : point(r.data, outside, s.supply);
        if (!q) r.reason = 'Poza tabelą';
        else {
          Object.assign(r, q);
          r.delta = r.capacity - target;
          if (r.delta < -1e-9) r.reason = 'Za mała moc';
        }
      }
    }
    rows.sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        (a.capacity ?? Infinity) - (b.capacity ?? Infinity) ||
        (b.cop ?? 0) - (a.cop ?? 0),
    );
    const winner = rows.find((r) => !r.reason);
    return { outside, kw, target, rows, winner };
  }
  function selected(p, s = p.sizing) {
    if (!s) return null;
    const { winner: r, outside, kw, target } = ranking(p, s);
    if (!r) return null;
    const loads = {},
      points = {};
    for (const t of [-7, 2, 7]) {
      const fixedZone =
        s.source === 'rooms' && p.ozc.rooms.some((room) => room.parts.some((a) => a.kind === 'zone'));
      const load = fixedZone && t !== outside ? null : demand(p, s, t).kw;
      if ((s.source !== 'direct' || t === outside) && load != null && load >= 0 && load <= 1000)
        loads[t] = String(Math.round(load * 1000) / 1000);
      for (const w of ['35', '55']) {
        const q = r.data ? point(r.data, t, w) : w === s.supply && t === outside ? r : null;
        if (q) points[t + '_' + w] = { output: String(q.capacity), cop: String(q.cop) };
      }
    }
    const design = {
      name: r.name,
      source: s.source,
      outside,
      supply: s.supply,
      kw,
      target,
      capacity: r.capacity,
      cop: r.cop,
      phase: r.phase,
      loads,
      points,
    };
    return {
      design,
      pump: {
        preview: r.name,
        picked: r.name,
        loads,
        points,
        air: r.data
          ? loads['-7']
            ? '-7'
            : Object.keys(loads)[0] || '-7'
          : [-7, 2, 7].includes(outside)
            ? String(outside)
            : '',
        supply: s.supply,
        loadSource: 'design',
        selection: JSON.stringify(design),
      },
    };
  }
  function stale(p, pump) {
    if (pump.loadSource !== 'design') return false;
    const currentMatch = selected(p);
    return (
      !currentMatch ||
      JSON.stringify(currentMatch.design) !== pump.selection ||
      pump.supply !== p.sizing?.supply
    );
  }
  return { num, names, defaults, balance, point, catalog, pumpDefaults, demand, ranking, selected, stale };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Design;
