// Te same wiersze zasilają wektorowy PDF i arkusze w druku przeglądarki.
const PlanTables = (() => {
  const parts = (values) => values.filter(Boolean).join(' · ');
  const metres = (n) => (Number.isFinite(n) ? dec(n, 3) + ' m' : '');
  const number = (s, unit) => {
    const raw = String(s ?? '')
        .trim()
        .replace(',', '.'),
      n = Number(raw);
    return raw && Number.isFinite(n) && n >= 0 ? dec(n, 3) + ' ' + unit : '';
  };
  function elements(p, branches, records, raw) {
    const routes = new Map(),
      products = new Map(raw.map((s) => [s.id, s]));
    for (const s of raw) for (const part of s.parts || []) routes.set(s.branch + '-' + part.id, { s, part });
    const pump = raw.find((s) => s.id.startsWith('energy-pump-'));
    const pv = raw.find((s) => s.id.startsWith('energy-pv-'));
    const circuits = new Map((p.electric?.circuits || []).map((c) => [c.id, c]));
    function parameters(b, z) {
      const route = routes.get(b + '-' + z.id);
      if (b === 'h') {
        if (z.t === 'PC') return pump?.ref === z.id ? pump.label : 'Model do ustalenia';
        if (!route) return '';
        const { s, part } = route;
        return parts([
          s.size || (!s.id.startsWith('hy-KA') && 'Brak średnicy'),
          part.extra > 0 && '+' + metres(part.extra) + ' poza rzutem',
          s.problem && 'Sprawdź dane rury',
        ]);
      }
      if (b === 'r') {
        if (z.t === 'J') return z.model || 'Model do ustalenia';
        const flow = number(z.flow, 'm³/h'),
          measured = number(z.measured, 'm³/h');
        if (!route) return parts([flow && 'Projekt ' + flow, measured && 'Pomiar ' + measured]);
        const { s, part } = route;
        return parts([
          part.type,
          part.parallel
            ? part.parallel + ' × ' + (s.size || 'brak średnicy')
            : parts([s.size, 'Brak liczby przewodów']),
          flow,
        ]);
      }
      const circuit = circuits.get(z.cid);
      if (z.path)
        return circuit
          ? parts([EC.cable(circuit) || 'Brak danych przewodu', z.from && z.to && z.from + ' – ' + z.to])
          : 'Szkic bez obwodu';
      if (z.t === 'R') return products.get('el-' + z.id)?.label.replace(/^Rozdzielnica( · )?/, '');
      if (z.t === 'PV' && pv) return pv.label;
      if (z.t === 'F' && products.get('el-pt-F')?.qty === 1) return p.hybrid?.solar?.inverter;
      return parts([number(z.watts, 'W'), circuit?.phase]);
    }
    const rows = [...records]
      .sort(
        (a, b) =>
          branches.indexOf(a.b) - branches.indexOf(b.b) ||
          Number(!!a.z.path) - Number(!!b.z.path) ||
          a.z.id.localeCompare(b.z.id, 'pl', { numeric: true }),
      )
      .map(({ z, b, label, color }) => ({
        color,
        values: [
          z.id,
          spec[b].name + ' · ' + label,
          z.cid || '—',
          parts([
            parameters(b, z),
            z.t === 'KA' && z.inverts ? Drain.caption(z, p.ratio) : z.z != null && 'H = ' + dec(z.z) + ' cm',
            ...(p.risers || [])
              .filter((l) => b === 'h' && (l.from === z.id || l.to === z.id))
              .map((l) => l.type + ' ↕ ' + (l.to === z.id ? l.from : l.to)),
          ]) || '—',
          z.note || '—',
          z.path ? (p.ratio ? metres(lengthOf(z.path) * p.ratio) : 'Brak skali') : '—',
        ],
      }));
    return {
      title: 'Wykaz punktów i tras',
      key: 'items',
      rows,
      summary:
        'Długości na rzucie są mierzone w poziomie, bez pionów, zapasu i mnożenia przez liczbę przewodów.',
      columns: ['Kod', 'Branża i rodzaj', 'Obwód', 'Model i parametry', 'Opis', 'Na rzucie'],
      widths: [8, 21, 10, 31, 20, 10],
      bold: [0, 2, 5],
      right: [5],
    };
  }
  function method(s) {
    if (!s) return 'Pozycja ręczna z wyceny';
    if (s.detail) return s.detail;
    if (s.review === 'sketch') return 'Szkic uwzględniony w wycenie';
    if (s.review === 'hybrid') return 'Ze schematu hybrydowego';
    if (s.id.startsWith('el-cable-')) {
      return (
        parts([
          s.extra > 0 && '+' + metres(s.extra) + ' poza rzutem',
          s.spare > 0 && 'zapas ' + dec(s.spare, 3) + '%',
        ]) || 'Suma odcinków obwodu'
      );
    }
    if (s.branch === 'r' && s.parts?.length) {
      const factors = new Set(s.parts.map((x) => x.parallel));
      if (factors.has(null)) return 'Brak liczby przewodów';
      if (factors.size !== 1) return 'Suma tras z uwzględnieniem liczby przewodów';
      const n = s.parts[0].parallel;
      return n === 1 ? 'Jeden przewód na trasę' : 'Długość trasy × ' + n;
    }
    if (s.id.startsWith('energy-pv-')) return 'Dobór z bilansu PV';
    if (s.id.startsWith('energy-pump-')) return 'Dobór pompy ciepła';
    return s.unit === 'm' ? 'Długość z rzutu' : '';
  }
  function purchase(p, branches, raw) {
    const byId = new Map(raw.map((s) => [s.id, s]));
    const { rows: items, review, excluded, unassigned, stale } = Quote.purchaseRows(p, raw, branches);
    const order = [...branches, ''];
    const rows = items
      .sort((a, b) => order.indexOf(a.branch) - order.indexOf(b.branch))
      .map((item) => {
        const s = byId.get(item.id);
        const length = s?.review === 'sketch' ? s.qty : s?.planQty;
        const sizeMissing = s && (s.id.endsWith('-dx') || s.id.endsWith('-unknown'));
        const qty = item.qty ? item.qty + ' ' + item.unit : '—';
        const issue = item.issue || (sizeMissing && 'Uzupełnij średnicę');
        const note = parts([
          issue || method(s),
          item.manual && item.qty && 'Ilość ręczna z wyceny',
          item.changed && 'Porównaj z wyceną',
        ]);
        return {
          color: spec[item.branch]?.tone,
          warning: !!(issue || item.changed),
          values: [
            spec[item.branch]?.name || 'Dodatkowe',
            item.ref || '—',
            item.label,
            metres(length) || (s?.unit === 'm' && !p.ratio ? 'Brak skali' : '—'),
            qty,
            note || '—',
          ],
        };
      });
    const notes = [
      excluded && 'Pominięte w wycenie · ' + excluded,
      review && 'Szkice i urządzenia do decyzji · ' + review,
      unassigned && 'Pozycje ręczne tylko przy wszystkich branżach · ' + unassigned,
      stale && 'Nieaktualne pozycje wyceny · ' + stale,
    ].filter(Boolean);
    return {
      title: p.floors?.length ? 'Materiały do zakupu · wszystkie kondygnacje' : 'Materiały do zakupu',
      key: 'materials',
      rows,
      notes,
      summary:
        'Ilości uwzględniają dodatkowe odcinki, zapas przewodów, kanały równoległe i ręczne korekty z wyceny.',
      columns: [
        'Branża',
        'Oznaczenia',
        'Materiał i model',
        'Na rzucie',
        'Do zakupu',
        'Sposób obliczenia i uwagi',
      ],
      widths: [12, 14, 31, 10, 11, 22],
      bold: [0, 4],
      right: [3, 4],
      highlight: 4,
    };
  }
  function build(p, branches, records, raw) {
    return [elements(p, branches, records, raw), purchase(p, branches, raw)];
  }
  return { build };
})();
