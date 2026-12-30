// Sieć grawitacyjna. Współrzędne w obrębie kondygnacji, przepływy w l/s.
// https://mediahub.wavin.com/m/2956a083e4f814c3/original/-ENG-AS-Technical-manual.pdf#page=23
const Network = (() => {
  const appliances = {
    basin: ['Umywalka / bidet', 0.5, 40],
    shower: ['Prysznic bez korka', 0.6, 50],
    tub: ['Wanna', 0.8, 50],
    sink: ['Zlew', 0.8, 50],
    washer: ['Pralka do 6 kg', 0.8, 50],
    dishwasher: ['Zmywarka', 0.8, 50],
    wc: ['WC 6 l', 2, 80],
    large: ['WC 9 l', 2.5, 100],
  };
  const stacks = {
    60: [0.5, 0.7],
    70: [1.5, 2],
    80: [2, 2.6],
    90: [2.7, 3.5],
    100: [4, 5.2],
    125: [5.8, 7.6],
    150: [9.85, 12.4],
  };
  function capacity(bore, slope, n) {
    if (!(bore > 0 && slope > 0 && n > 0)) return null;
    const d = bore / 1000;
    return (((1000 * Math.PI * d * d) / 8) * (d / 4) ** (2 / 3) * Math.sqrt(slope / 100)) / n;
  }
  const risers = (p) =>
    Levels.links(p)
      .filter((l) => l.type === 'KA')
      .map((l) => {
        const [top, bottom] = Levels.index(l.a.f) > Levels.index(l.b.f) ? [l.a, l.b] : [l.b, l.a];
        return { top, bottom, offset: l.horizontal, link: p.risers[l.i] };
      });
  function parts(p) {
    const lines = [],
      points = [],
      vertical = risers(p),
      ends = new Set(vertical.flatMap((r) => [r.top.point.id, r.bottom.point.id]));
    for (const f of Levels.all(p))
      for (const z of f.layers.h) {
        if (z.path && z.t === 'KA') lines.push({ f, z });
        if (!z.path && (z.t === 'K' || Levels.network(z) === 'drain' || ends.has(z.id)))
          points.push({ f, z });
      }
    return { lines, points, vertical };
  }
  function analyse(p) {
    const cfg = p.sewer || {},
      k = Design.num(cfg.frequency ?? 0.5, 0.1, 2),
      n = Design.num(cfg.roughness ?? 0.011, 0.005, 0.1);
    const { lines, points, vertical } = parts(p),
      nodes = new Map(),
      edges = [],
      errors = new Set(),
      notes = new Set();
    const base = Levels.elevations(p);
    const add = (id, text) => errors.add(id + ' · ' + text);
    const num = Design.num;
    const get = (f, x, y) => {
      const key = Levels.index(f) + ':' + x.toFixed(5) + ',' + y.toFixed(5);
      if (!nodes.has(key))
        nodes.set(key, { x, y, f, key, in: [], out: [], du: 0, max: 0, continuous: 0, min: 0, marker: null });
      return nodes.get(key);
    };
    const id = (a) => a.marker?.id || a.out[0]?.id || a.in[0]?.id || Levels.name(a.f);
    const connect = (e) => {
      edges.push(e);
      e.a.out.push(e);
      e.b.in.push(e);
    };
    if (!k || !n) add('Parametry', 'Sprawdź współczynniki K i n');
    if (!lines.length && !vertical.length) add('Sieć', 'Brak przewodów KA');
    let outlets = 0,
      sources = 0;
    for (const { f, z } of points) {
      const a = get(f, z.x, z.y);
      if (a.marker) add(z.id, 'Nakłada się na punkt ' + a.marker.id);
      a.marker = z;
      const type = z.kaRole || '';
      if (type === 'outlet') {
        outlets++;
        a.end = true;
        continue;
      }
      if (type === 'junction') continue;
      if (Object.hasOwn(appliances, type)) {
        [, a.du, a.min] = appliances[type];
        a.max = a.du;
      } else if (type === 'custom') {
        const highest = num(z.kaMax, 0, 100),
          du = num(z.kaDu, 0, 10000),
          min = num(z.kaMin, 10, 1000),
          q = num(z.kaFlow, 0, 1000);
        if (
          du === null ||
          highest === null ||
          highest > du ||
          (du > 0 && !highest) ||
          !min ||
          q === null ||
          du + q <= 0
        )
          add(z.id, 'Uzupełnij DU, przepływ stały i minimalne DN');
        else {
          a.du = du;
          a.max = highest;
          a.min = min;
          a.continuous = q;
        }
      } else {
        add(z.id, 'Określ rolę punktu');
        continue;
      }
      sources++;
    }
    // Na odcinku prostym wyłącznie jawny punkt sieci tworzy trójnik.
    const markers = new Map();
    for (const a of nodes.values()) {
      if (!markers.has(a.f)) markers.set(a.f, []);
      markers.get(a.f).push(a);
    }
    for (const list of markers.values()) list.sort((a, b) => a.x - b.x);
    function* between(f, x1, x2) {
      const arr = markers.get(f) || [],
        start = Math.min(x1, x2) - 1e-5,
        end = Math.max(x1, x2) + 1e-5;
      let lo = 0,
        hi = arr.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid].x < start) lo = mid + 1;
        else hi = mid;
      }
      for (let i = lo; i < arr.length && arr[i].x <= end; i++) yield arr[i];
    }
    for (const { f, z } of lines) {
      const c = Drain.check(z, f.ratio),
        dn = num(z.kaDN, 10, 1000),
        d = num(z.kaBore, 5, 1200);
      if (!c.ok) add(z.id, c.message);
      if (c.assumed) notes.add(z.id + ' · interpolowane rzędne (' + c.assumed + ')');
      if (!Number.isInteger(dn) || !d) add(z.id, 'Podaj DN i średnicę wewnętrzną');
      if (d && dn && (d > dn * 1.25 || d < dn * 0.5)) add(z.id, 'Sprawdź zgodność średnicy wewnętrznej z DN');
      for (let i = 1; i < z.path.length; i++) {
        const a = get(f, ...z.path[i - 1]),
          b = get(f, ...z.path[i]),
          seg = c.segments[i - 1];
        const dx = b.x - a.x,
          dy = b.y - a.y,
          len2 = dx * dx + dy * dy;
        const cuts = [
          { node: a, t: 0 },
          { node: b, t: 1 },
        ];
        for (const node of between(f, a.x, b.x)) {
          if (node === a || node === b || !len2) continue;
          const t = ((node.x - a.x) * dx + (node.y - a.y) * dy) / len2;
          if (t > 0 && t < 1 && Math.hypot(node.x - a.x - t * dx, node.y - a.y - t * dy) < 1e-5)
            cuts.push({ node, t });
        }
        cuts.sort((x, y) => x.t - y.t);
        const elevation = (t) => (c.z ? c.z[i - 1] + t * (c.z[i] - c.z[i - 1]) : undefined);
        for (let j = 1; j < cuts.length; j++) {
          const start = cuts[j - 1],
            end = cuts[j];
          connect({
            a: start.node,
            b: end.node,
            dn,
            d,
            id: z.id + ' / ' + i + (cuts.length > 2 ? '.' + j : ''),
            route: z,
            vector: [dx, dy],
            from: elevation(start.t),
            to: elevation(end.t),
            slope: seg?.slope,
            length: seg ? seg.length * (end.t - start.t) : undefined,
            cap: capacity(d, seg?.slope, n),
            issue: seg?.issue,
          });
        }
      }
    }
    for (const { top, bottom, offset, link } of vertical) {
      const a = get(top.f, top.point.x, top.point.y),
        b = get(bottom.f, bottom.point.x, bottom.point.y);
      const dn = num(link.kaDN),
        label = top.point.id + ' ↓ ' + bottom.point.id;
      const cap = stacks[dn]?.[link.kaVent === 'swept' ? 1 : 0];
      if (!cap) add(label, 'Wybierz DN pionu');
      if (!['standard', 'swept'].includes(link.kaVent)) add(label, 'Potwierdź wentylację główną i typ wlotu');
      if (offset === null) add(label, 'Ustaw skalę na obu kondygnacjach');
      else if (offset > 0.01)
        add(
          label,
          'Przesunięcie pionu o ' + Number(offset.toFixed(3)) + ' m. Narysuj osobny odcinek poziomy',
        );
      connect({ a, b, id: label, dn, cap, vertical: true, top, bottom });
    }
    if (!sources) add('Sieć', 'Brak określonych przyborów');
    if (!outlets) add('Sieć', 'Oznacz punkt końcowy jako odpływ z budynku');
    const queue = [];
    for (const a of nodes.values()) {
      const who = id(a);
      if (a.end && a.out.length) add(who, 'Odpływ ma dalszy przewód. Sprawdź kierunek');
      if (!a.end && !a.out.length) add(who, 'Brak drogi odpływu. Sprawdź połączenie końca');
      if (a.out.length > 1) add(who, 'Rozgałęzienie w kierunku odpływu. Sprawdź kierunki');
      if (!a.in.length && !a.du && !a.continuous) add(who, 'Brak dopływu lub odłączony punkt');
      if (!a.in.length) queue.push(a);
      a.left = a.in.length;
      const incoming = a.in.filter((e) => !e.vertical && Number.isFinite(e.to));
      const downstream = a.out.find((e) => !e.vertical);
      a.invert = downstream?.from ?? (incoming.length ? Math.min(...incoming.map((e) => e.to)) : a.marker?.z);
      for (const e of incoming)
        if (Number.isFinite(downstream?.from)) {
          if (e.to + 0.001 < downstream.from)
            add(who, 'Podniesienie dna na połączeniu ' + e.id + ' → ' + downstream.id);
          if (e.to > downstream.from + 0.001)
            notes.add(who + ' · uskok dna na połączeniu ' + e.id + ' → ' + downstream.id);
        }
    }
    for (let i = 0; i < queue.length; i++) {
      const a = queue[i];
      for (const e of a.out) {
        const b = e.b;
        if (e.vertical) {
          e.drop = 100 * (base[Levels.index(a.f)] - base[Levels.index(b.f)]) + a.invert - b.invert;
          if (!Number.isFinite(e.drop) || e.drop <= 0) add(e.id, 'Nieprawidłowe wysokości pionu');
        }
        if (e.dn && e.dn < a.min) add(e.id, 'Redukcja średnicy lub za małe DN. Minimum DN ' + a.min);
        e.du = a.du;
        e.q = k ? Math.max(a.max, k * Math.sqrt(a.du)) + a.continuous : null;
        if (e.q > 0 && e.cap > 0 && e.q > e.cap + 1e-8) add(e.id, 'Przekroczona przepustowość');
        if (e.issue) add(e.id, e.issue);
        if (!e.vertical) {
          const prev = a.in.length === 1 ? a.in[0] : null;
          const carry = prev && !prev.vertical && prev.route.approach === e.route.approach;
          e.run = (carry ? prev.run : 0) + (e.length || 0);
          e.origin = carry ? prev.origin : e.from;
          e.bends = carry ? prev.bends : 0;
          if (carry) {
            const cross = (u, v) => u[0] * v[1] - u[1] * v[0],
              dot = (u, v) => u[0] * v[0] + u[1] * v[1];
            e.bends +=
              (Math.abs(Math.atan2(cross(prev.vector, e.vector), dot(prev.vector, e.vector))) * 2) / Math.PI;
          }
          const dry = e.route.approach === 'dry';
          if (dry || e.route.approach === 'vented') {
            if (e.run > (dry ? 4 : 10) + 1e-6) add(e.id, 'Za długie podejście');
            if (e.origin - e.to > (dry ? 100 : 300)) add(e.id, 'Za duża różnica wysokości podejścia');
            if (dry && e.bends > 3.00001) add(e.id, 'Zmiany kierunku przekraczają łącznie 270°');
            if (a.in.length > 1 || a.in.some((x) => x.vertical))
              add(e.id, 'Dla przewodu zbiorczego ustaw wymagania projektu');
          }
        }
        if (a.out.length === 1) {
          b.du += a.du;
          b.max = Math.max(b.max, a.max);
          b.continuous += a.continuous;
          b.min = Math.max(b.min, a.min, e.dn || 0);
        }
        if (!--b.left) queue.push(b);
      }
    }
    for (const a of nodes.values()) if (a.left) add(id(a), 'Pętla lub przewód za pętlą');
    return { edges, errors: [...errors], notes: [...notes], sources, outlets, points, lines, vertical };
  }
  return { analyse, parts, capacity, appliances, stacks };
})();
