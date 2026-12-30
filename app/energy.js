// InstalPlan • Each project owns its inputs. Calculated values are always derived.
const Energy = (() => {
  const knownPipes = { ZW: 'Zimna woda', CW: 'Ciepła woda', CO: 'Ogrzewanie' };
  // Saturated liquid water, rounded density [kg/m³] and kinematic viscosity [mm²/s].
  const water = {
    10: [999.69, 1.308],
    20: [998.19, 1.005],
    30: [995.61, 0.8013],
    40: [992.17, 0.6583],
    50: [987.99, 0.5537],
    60: [983.16, 0.4748],
  };
  const limits = {
    bore: [1, 500],
    rough: [0, 5],
    len: [0.001, 10000],
    vertical: [0, 10000],
    rate: [0.001, 5000],
    speed: [0.001, 50],
    heat: [0.001, 1000],
    delta: [0.1, 100],
    output: [0.001, 1000],
    cop: [0.01, 30],
    load: [0, 1000],
    co: [0, 1e7],
    dhw: [0, 1e7],
    spaceFactor: [0.1, 20],
    waterFactor: [0.1, 20],
    extras: [0, 1e7],
    house: [0, 1e7],
    external: [0, 1e7],
    goal: [1, 300],
    yield1: [1, 4000],
    wp: [1, 2000],
    roof: [0, 5000, true],
  };
  const raw = (s) => String(s ?? '').trim();
  function number(s, key) {
    const t = raw(s).replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(t)) return null;
    const n = Number(t),
      [min, max, integer] = limits[key];
    return n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
  }
  const ok = (n) => Number.isFinite(n);
  const read = (data, key) => number(data[key], key);
  // Pliki w wersji 1 mogą zawierać parę oznaczeń jednostek zamiast nazwy.
  function modelName(m) {
    if (!m) return '';
    const name =
      typeof m === 'string'
        ? m
        : [m.inside, m.outside].filter((x) => typeof x === 'string' && x.trim()).join(' + ');
    return name.trim().slice(0, 100);
  }
  const pointKey = (p) => p.air + '_' + p.supply;
  const scoped = (key) => current.scope.includes(key);
  const pipeList = () =>
    current.layers.h.filter((p) => p && Array.isArray(p.path) && Object.hasOwn(knownPipes, p.t));
  const defaults = () => ({
    hydro: { source: '', pipes: {} },
    pump: { air: '', supply: '', loads: {}, preview: null, picked: null },
    pv: { mode: '', picked: null },
  });
  function state() {
    const d = defaults();
    const old = current.energy || {};
    const result = {
      hydro: { ...d.hydro, ...old.hydro, pipes: { ...old.hydro?.pipes } },
      pump: { ...d.pump, ...old.pump, loads: { ...(old.pump?.loads || d.pump.loads) } },
      pv: { ...d.pv, ...old.pv },
    };
    if (!['-7', '2', '7'].includes(result.pump.air)) result.pump.air = '';
    if (!['35', '55'].includes(result.pump.supply)) result.pump.supply = '';
    if (!['included', 'annual', 'manual'].includes(result.pv.mode)) result.pv.mode = '';
    return result;
  }
  function getPipe(h) {
    const key = 'pipe_' + h.source;
    const defaultPipe = { mode: 'rate', temp: '' };
    return (h.pipes[key] = { ...defaultPipe, ...h.pipes[key] });
  }
  function measured(route, ratio) {
    if (!ok(ratio) || ratio <= 0 || !route || route.path.length < 2) return null;
    let m = 0;
    for (let i = 1; i < route.path.length; i++) {
      const a = route.path[i - 1],
        b = route.path[i];
      m += Math.hypot(b[0] - a[0], b[1] - a[1]) * ratio;
    }
    return ok(m) && m > 0 ? m : null;
  }
  // Pressure drop only for a full, constant-bore pipe. Do not extrapolate in transition.
  function hydroCalc(p, plan) {
    const add = read(p, 'vertical');
    const length = plan === undefined ? read(p, 'len') : ok(plan) && ok(add) ? plan + add : null;
    const bore = read(p, 'bore'),
      rough = read(p, 'rough');
    const diameter = bore === null ? null : bore / 1000;
    const area = diameter === null ? null : (Math.PI * diameter ** 2) / 4;
    const [rho, nu] = Object.hasOwn(water, p.temp) ? water[p.temp] : [];
    let flow = null;
    if (p.mode === 'speed') {
      const speed = read(p, 'speed');
      if (speed && area) flow = area * speed;
    } else if (p.mode === 'heat') {
      const heat = read(p, 'heat'),
        delta = read(p, 'delta');
      if (heat && delta && rho) flow = (heat * 1000) / (rho * 4186 * delta);
    } else if (p.mode === 'rate') {
      const rate = read(p, 'rate');
      if (rate) flow = rate / 60000;
    }
    const velocity = flow && area ? flow / area : null;
    const re = velocity && nu ? (velocity * diameter) / (nu * 1e-6) : null;
    const relative = rough !== null && bore ? rough / bore : null;
    const transition = re !== null && re >= 2000 && re <= 4000;
    let friction = null;
    if (re && re < 2000) friction = 64 / re;
    if (re > 4000 && re <= 1e8 && velocity <= 50 && relative !== null && relative <= 0.05) {
      friction = 0.25 / Math.log10(relative / 3.7 + 5.74 / re ** 0.9) ** 2;
    }
    const perM = friction ? (friction * rho * velocity ** 2) / (2 * diameter) : null;
    return {
      length,
      bore,
      flow,
      rate: flow ? flow * 60000 : null,
      m3h: flow ? flow * 3600 : null,
      velocity,
      re,
      transition,
      relative,
      perM,
      loss: perM && length ? (perM * length) / 1000 : null,
      volume: area && length ? area * length * 1000 : null,
    };
  }
  function pumpCalc(p) {
    const model = modelName(p.preview) || null;
    const point = p.air && p.supply ? p.points?.[pointKey(p)] : null;
    const output = number(point?.output, 'output'),
      cop = number(point?.cop, 'cop');
    const load = p.air ? number(p.loads?.[p.air], 'load') : null;
    return {
      model,
      load,
      output,
      cop,
      input: output && cop ? output / cop : null,
      difference: output && load !== null ? output - load : null,
    };
  }
  function annualCalc(p) {
    const use = (heat, factor) => (heat === 0 ? 0 : heat && factor ? heat / factor : null);
    const co = use(read(p, 'co'), read(p, 'spaceFactor'));
    const dhw = use(read(p, 'dhw'), read(p, 'waterFactor'));
    const extra = read(p, 'extras');
    return { co, dhw, extra, total: [co, dhw, extra].every(ok) ? co + dhw + extra : null };
  }
  function pvCalc(v, annual) {
    const house = read(v, 'house'),
      wp = read(v, 'wp'),
      goal = read(v, 'goal'),
      yield1 = read(v, 'yield1');
    const extra =
      v.mode === 'included'
        ? 0
        : v.mode === 'annual'
          ? annual
          : v.mode === 'manual'
            ? read(v, 'external')
            : null;
    const all = ok(house) && ok(extra) ? house + extra : null;
    const target = ok(all) && goal ? (all * goal) / 100 : null;
    const cap = raw(v.roof) === '' ? undefined : read(v, 'roof');
    const perPanel = wp && yield1 ? (wp * yield1) / 1000 : null;
    const estimated = ok(target) && perPanel ? target / perPanel : null;
    // Suppress round-off at an exact multiple without rounding the underlying consumption.
    const need = ok(estimated) ? Math.ceil(estimated - Number.EPSILON * estimated * 4) : null;
    const count = ok(need) && cap !== null ? Math.min(need, cap ?? Infinity) : null;
    const kwp = ok(count) ? (count * wp) / 1000 : null;
    const production = ok(kwp) ? kwp * yield1 : null;
    return {
      wp,
      extra,
      all,
      target,
      cap,
      need,
      count,
      kwp,
      production,
      remaining: ok(production) ? Math.max(0, target - production) : null,
    };
  }

  // Do wyceny trafiają tylko rury powiązane z rzutem. Odcinek ręczny służy obliczeniom.
  function pipeRows() {
    const groups = new Map();
    for (const level of current.floors?.length ? Levels.all(current) : [current])
      for (const node of level.layers.h) {
        if (!node.path) continue;
        const waterPipe = Object.hasOwn(knownPipes, node.t);
        const params = waterPipe ? current.energy?.hydro?.pipes?.['pipe_' + node.id] || {} : {};
        const bore = read(params, 'bore');
        const add = raw(params.vertical) ? read(params, 'vertical') : 0;
        const invalid = add === null || (raw(params.bore) && bore === null);
        const id = 'hy-' + node.t + (waterPipe ? '-d' + (invalid ? 'check-' + node.id : (bore ?? 'x')) : '');
        const name = waterPipe ? knownPipes[node.t] : 'Kanalizacja';
        const size = bore === null ? '' : 'Ø wew. ' + dec(bore, 6) + ' mm';
        if (!groups.has(id))
          groups.set(id, {
            id,
            label: 'Przewód · ' + name + (size ? ' · ' + size : ''),
            size,
            branch: 'h',
            unit: 'm',
            refs: [],
            plan: 0,
            extra: 0,
            parts: [],
            problem: invalid
              ? 'Sprawdź średnicę i dodatkową długość dla ' + node.id + ' w zakładce „Przepływ w rurach”.'
              : '',
          });
        const g = groups.get(id),
          length = measured(node, level.ratio);
        g.refs.push(node.id);
        g.parts.push({ id: node.id, length, extra: add });
        if (length === null) g.plan = null;
        else if (g.plan !== null) g.plan += length;
        if (add !== null) g.extra += add;
      }
    return [...groups.values()].map(({ plan, extra, refs, problem, ...row }) => {
      const qty = problem || plan === null ? null : plan + extra;
      return {
        ...row,
        qty,
        planQty: plan,
        ref: refs.join(', '),
        ...(problem ? { problem } : {}),
        ...(extra > 0 && qty !== null
          ? { detail: dec(plan, 3) + ' m z rzutu + ' + dec(extra, 3) + ' m poza rzutem' }
          : {}),
      };
    });
  }
  function items() {
    const rows = [];
    const model = modelName(current.energy?.pump?.picked);
    if (scoped('h') && model) {
      rows.push({
        id: 'energy-pump-' + model,
        ...(current.energy.pump.loadSource === 'design' && Design.stale(current, current.energy.pump)
          ? { problem: 'Dobór pompy jest nieaktualny. Ponownie zastosuj model lub wybierz go ręcznie.' }
          : {}),
        label: 'Pompa ciepła · ' + model,
        unit: 'kpl.',
        qty: 1,
        branch: 'h',
      });
    }
    const pv = current.energy?.pv?.picked,
      wp = number(pv?.wp, 'wp'),
      qty = number(pv?.qty, 'roof');
    if (scoped('e') && wp && qty > 0) {
      rows.push({
        id: 'energy-pv-' + wp,
        label: 'Moduł fotowoltaiczny ' + dec(wp, 3) + ' Wp',
        unit: 'szt.',
        qty,
        branch: 'e',
      });
    }
    return rows;
  }

  // Rendering helpers. Numeric fields accept a comma and keep uncommitted text on reload.
  const fmt = (n, d = 2) =>
    !ok(n) ? '—' : n > 0 && n < 0.5 * 10 ** -d ? '&lt; ' + dec(10 ** -d, d) : dec(n, d);
  const val = (n, unit = '', d = 2) =>
    fmt(n, d) + (ok(n) && unit ? ' <span class="en-unit">' + unit + '</span>' : '');
  const link = (url, caption) =>
    '<a class="en-link" href="' +
    safe(url) +
    '" target="_blank" rel="noopener noreferrer">' +
    caption +
    ico('out') +
    '</a>';
  const act = (action, caption, cls = '') =>
    '<button type="button" class="en-btn ' + cls + '" data-en-do="' + action + '">' + caption + '</button>';

  const airName = (t) => (Number(t) < 0 ? '−' + Math.abs(t) : '+' + t);
  function heading(icon, title, text) {
    return (
      '<div class="en-heading"><div class="en-symbol">' +
      ico(icon) +
      '</div><div><h2>' +
      title +
      '</h2><p>' +
      text +
      '</p></div></div>'
    );
  }
  const card = (title, text, body, cls = '') =>
    '<div class="en-box ' +
    cls +
    '"><h3>' +
    title +
    '</h3>' +
    (text ? '<p class="en-sub">' + text + '</p>' : '') +
    body +
    '</div>';
  const row = (body) => '<div class="en-row">' + body + '</div>';
  const stat = (caption, value) =>
    '<div class="en-stat"><span>' + caption + '</span><strong>' + value + '</strong></div>';
  const line = (caption, value) =>
    '<div class="en-line"><span>' + caption + '</span><b>' + value + '</b></div>';
  const note = (text, warn = false) =>
    '<div class="en-note' + (warn ? ' en-warn' : '') + '">' + ico('info') + '<span>' + text + '</span></div>';
  const methods = (text, refs) =>
    '<details class="en-method"><summary>Jak liczymy i z jakich źródeł korzystamy</summary><div><p>' +
    text +
    '</p><div class="en-refs">' +
    refs +
    '</div></div></details>';
  const mount = (name, body, cls = '') =>
    '<div class="' +
    cls +
    '" data-en-live="' +
    name +
    '" aria-live="polite" aria-atomic="true">' +
    body +
    '</div>';
  const opt = (key, name, value) =>
    '<option value="' +
    safe(key) +
    '"' +
    (String(key) === String(value) ? ' selected' : '') +
    '>' +
    safe(name) +
    '</option>';
  function choose(key, title, value, opts) {
    return (
      '<label class="en-field"><span>' +
      title +
      '</span><select data-en-k="' +
      key +
      '">' +
      (Array.isArray(opts) ? opts.map((o) => opt(o[0], o[1], value)).join('') : opts) +
      '</select></label>'
    );
  }
  function invalid(val, key) {
    if (!raw(val) || number(val, key) !== null) return '';
    const [a, b, integer] = limits[key];
    return (
      (integer ? 'Podaj liczbę całkowitą od ' : 'Podaj wartość od ') + dec(a, 3) + ' do ' + dec(b, 3) + '.'
    );
  }
  function field(data, key, title, unit, slot = '') {
    const msg = invalid(data[key], key);
    return (
      '<label class="en-field"><span>' +
      title +
      '</span><span class="en-control"><input type="text" inputmode="' +
      (limits[key][2] ? 'numeric' : 'decimal') +
      '" autocomplete="off" maxlength="16" data-en-k="' +
      key +
      '" value="' +
      safe(data[key]) +
      '" aria-invalid="' +
      !!msg +
      '" placeholder="' +
      (slot || '—') +
      '"><span>' +
      unit +
      '</span></span><small class="en-error"' +
      (msg ? '' : ' hidden') +
      '>' +
      msg +
      '</small></label>'
    );
  }
  function chart(a, b, captionA, captionB, unit) {
    const max = Math.max(a || 0, b || 0, 1e-9);
    const bar = (n, caption, col) =>
      '<div class="en-bar"><div>' +
      caption +
      '<b>' +
      val(n, unit) +
      '</b></div>' +
      '<i aria-hidden="true"><i style="width:' +
      (ok(n) ? (n / max) * 100 : 0) +
      '%;background:' +
      col +
      '"></i></i></div>';
    return (
      '<div class="en-bars">' + bar(a, captionA, 'var(--en-accent)') + bar(b, captionB, '#57807d') + '</div>'
    );
  }
  function pipeDiagram(x) {
    return (
      '<svg class="en-pipe" viewBox="0 0 430 112" aria-hidden="true">' +
      '<rect x="3" y="23" width="424" height="66" rx="4" fill="#dbeefe"/>' +
      '<path d="M3 22H427 M3 90H427" stroke="#698a9f" stroke-width="8"/>' +
      '<path d="M3 26H427 M3 86H427" stroke="#135d91" stroke-width="2"/>' +
      '<g fill="none" stroke="#165e9f" stroke-width="2"><path d="M22 28v56m-5-49 5-7 5 7m-10 42 5 7 5-7"/>' +
      '<path d="M155 56h54l-9-7m9 7-9 7m30-7h54l-9-7m9 7-9 7m30-7h54l-9-7m9 7-9 7"/></g>' +
      '<text font-size="16" font-weight="600" x="36" y="61" fill="#114869">' +
      (x.bore ? 'Ø ' + fmt(x.bore, 3) + ' mm' : 'Średnica') +
      '</text></svg>'
    );
  }
  function hydroResult(h, p) {
    const route = pipeList().find((i) => i.id === h.source);
    const plan = h.source ? measured(route, current.ratio) : undefined;
    const x = hydroCalc(p, plan);
    const missing = [];
    if (plan === null)
      missing.push(
        route
          ? 'Ustaw skalę na rzucie lub wybierz długość ręczną.'
          : 'Tej trasy już nie ma. Wybierz inny odcinek.',
      );
    if (!x.velocity) missing.push('Uzupełnij średnicę wewnętrzną i dane przepływu.');
    if (!Object.hasOwn(water, p.temp))
      missing.push(
        p.mode === 'heat'
          ? 'Wybierz temperaturę wody do obliczenia przepływu.'
          : 'Wybierz temperaturę wody do obliczenia oporów.',
      );
    if (x.velocity > 50 || x.re > 1e8)
      missing.push('Parametry poza zakresem obliczeń strat. Sprawdź średnicę i jednostki przepływu.');
    else if (x.transition)
      missing.push('Przepływ przejściowy. Dla Re od 2000 do 4000 pomijamy obliczenie strat.');
    else if (x.re > 4000 && x.relative === null)
      missing.push('Podaj chropowatość bezwzględną rury, aby obliczyć straty.');
    else if (x.re > 4000 && x.relative > 0.05)
      missing.push('Stosunek chropowatości do średnicy przekracza zakres kalkulatora 0,05.');
    if (!x.length && plan !== null)
      missing.push(
        h.source
          ? 'Podaj dodatkową długość poza rzutem lub wpisz 0.'
          : 'Podaj długość, aby obliczyć objętość i stratę na odcinku.',
      );
    return card(
      'Wyniki odcinka',
      route
        ? safe(route.id) + ' · ' + knownPipes[route.t] + ' · ' + fmt(plan, 3) + ' m na rzucie'
        : 'Przewód wypełniony wodą',
      pipeDiagram(x) +
        '<div class="en-stats">' +
        stat('Przepływ', val(x.rate, 'l/min', 3)) +
        stat('Prędkość średnia', val(x.velocity, 'm/s', 3)) +
        stat('Strata liniowa', val(x.loss, 'kPa', 3)) +
        '</div>' +
        line('Przepływ godzinowy', val(x.m3h, 'm³/h', 4)) +
        line('Długość całkowita', val(x.length, 'm', 3)) +
        line('Objętość wody', val(x.volume, 'l', 3)) +
        line('Opory na metr', val(x.perM, 'Pa/m', 2)) +
        line(
          'Liczba Reynoldsa',
          fmt(x.re, 0) +
            (x.re ? ' · ' + (x.transition ? 'przejściowy' : x.re < 2000 ? 'laminarny' : 'turbulentny') : ''),
        ) +
        (missing.length
          ? note(missing.join(' '), true)
          : note(
              'Wynik obejmuje tarcie w rurze. Do oceny instalacji potrzebne są jeszcze straty miejscowe, różnice wysokości i warunki zasilania.',
            )),
      'en-output',
    );
  }
  function hydroView(s) {
    const h = s.hydro,
      p = getPipe(h),
      routes = pipeList();
    const sources = [
      ['', 'Długość wpisana ręcznie'],
      ...routes.map((i) => {
        const n = measured(i, current.ratio);
        return [i.id, i.id + ' · ' + knownPipes[i.t] + ' · ' + (n ? dec(n, 3) + ' m' : 'brak skali')];
      }),
    ];
    if (h.source && !routes.some((r) => r.id === h.source))
      sources.push([h.source, 'Usunięta trasa · ' + h.source]);
    const mode = choose('mode', 'Dane do obliczeń', p.mode, [
      ['rate', 'Znam przepływ'],
      ['speed', 'Znam prędkość'],
      ['heat', 'Znam moc cieplną i różnicę temperatur'],
    ]);
    const controls =
      p.mode === 'heat'
        ? row(field(p, 'heat', 'Moc cieplna', 'kW') + field(p, 'delta', 'Różnica temperatur', 'K'))
        : p.mode === 'speed'
          ? field(p, 'speed', 'Prędkość średnia', 'm/s')
          : field(p, 'rate', 'Przepływ', 'l/min');
    const fields =
      choose('source', 'Odcinek', h.source, sources) +
      row(
        field(p, 'bore', 'Średnica wewnętrzna', 'mm') +
          (h.source
            ? field(p, 'vertical', 'Dodatkowo poza rzutem', 'm')
            : field(p, 'len', 'Długość rury', 'm')),
      ) +
      mode +
      controls +
      row(
        choose('temp', 'Temperatura wody', p.temp, [
          ['', 'Wybierz'],
          ...Object.keys(water).map((t) => [t, t + ' °C']),
        ]) + field(p, 'rough', 'Chropowatość rury', 'mm'),
      ) +
      '<p class="en-sub">Użyj średnicy wewnętrznej i chropowatości z karty rury. ' +
      (h.source
        ? 'Wycena grupuje rury według rodzaju i średnicy. Dolicza wpisaną długość poza rzutem. Puste pole oznacza w wycenie sam rzut.'
        : 'Odcinek ręczny służy tylko do obliczeń. Wybierz trasę z rzutu, aby uwzględnić jej parametry w wycenie.') +
      '</p>';
    return (
      heading(
        'h',
        'Przepływ w rurach',
        'Sprawdź odcinek instalacji wodnej lub grzewczej o stałej średnicy.',
      ) +
      '<div class="en-grid">' +
      card('Parametry przewodu', '', fields) +
      mount('hydro', hydroResult(h, p)) +
      '</div>' +
      methods(
        'Długość z planu to suma odcinków po kalibracji, powiększona o wpisany dodatek. Pole przekroju A = πd²/4, przepływ Q = A × v i objętość V = A × L. Dla ogrzewania wodnego Q [m³/s] = moc [W] / (ρ × 4186 × ΔT), przy stałym cieple właściwym wody 4186 J/(kg·K). ' +
          'W układzie SI Re = vd/ν, a spadek ciśnienia Δp = f × (L/d) × ρv²/2. Dla Re poniżej 2000 stosujemy f = 64/Re, powyżej 4000 przybliżenie Swamee i Jaina. Kalkulator pomija stratę przy prędkości powyżej 50 m/s, Re powyżej 10⁸ lub chropowatości względnej powyżej 0,05 dla ruchu turbulentnego. ' +
          'Przyjmujemy gęstość i lepkość kinematyczną ciekłej wody w stanie nasycenia jako przybliżenie. Obliczenia dotyczą przepływu ustalonego i pomijają glikol, opory kształtek, urządzeń i wysokość statyczną. Odpływy grawitacyjne są wyłączone.',
        link(
          'https://openstax.org/books/college-physics-2e/pages/12-section-summary',
          'OpenStax · przepływ',
        ) +
          link('https://www.caleffi.com/pl-pl/blog/co-z-ta-moca', 'Caleffi · obieg grzewczy') +
          link(
            'https://www.epa.gov/sites/default/files/2020-05/documents/epanet_userss_manual_2.2.0.pdf#page=32',
            'EPA · EPANET 2.2',
          ) +
          link(
            'https://www.sfwmd.gov/sites/default/files/documents/era-444_0.pdf#page=9',
            'SFWMD · współczynnik tarcia',
          ) +
          link('https://srd.nist.gov/JPCRD/jpcrd243.pdf#page=6', 'NIST · właściwości wody'),
      )
    );
  }
  function modelSummary(p) {
    const name = modelName(p.preview),
      picked = modelName(p.picked);
    const add =
      name && name !== picked
        ? act(
            'pickPump',
            (picked ? 'Zmień model w projekcie' : 'Wybierz do projektu') + ico('check'),
            'en-main',
          )
        : '';
    return (
      '<div class="en-actions">' +
      add +
      (picked ? act('dropPump', 'Usuń z projektu', 'en-quiet') : '') +
      '</div>' +
      '<p class="en-sub">' +
      (picked ? 'W projekcie · ' + safe(picked) : 'Dodaj model do wyceny po wpisaniu jego nazwy.') +
      '</p>'
    );
  }
  function pumpResult(p) {
    const x = pumpCalc(p);
    if (
      (x.output === null || x.cop === null) &&
      p.loadSource === 'design' &&
      !p.air &&
      p.selection &&
      !Design.stale(current, p)
    ) {
      const d = Design.selected(current).design;
      return card(
        'Punkt projektowy · A' + dec(d.outside) + ' / W' + safe(d.supply),
        safe(d.name),
        line('Moc pompy', val(d.capacity, 'kW', 3)) +
          line('COP', val(d.cop, '', 3)) +
          line('Wymagana moc', val(d.target, 'kW', 3)) +
          line('Nadwyżka', val(d.capacity - d.target, 'kW', 3)) +
          note('Masz dane dla jednego punktu pracy. Pozostałe wartości możesz uzupełnić z karty producenta.'),
        'en-output',
      );
    }
    if (x.output === null || x.cop === null)
      return card(
        'Punkt pracy',
        '',
        '<div class="en-empty">' +
          ico('pump') +
          '<p>Wybierz temperatury powietrza i wody, a następnie wpisz moc oraz COP z karty pompy.</p></div>',
        'en-output',
      );
    const condition = 'A' + airName(p.air) + ' / W' + p.supply;
    const equal = Math.abs(x.difference) < 1e-8;
    const balance =
      x.difference === null
        ? 'Podaj obciążenie przy ' + airName(p.air) + ' °C, aby porównać je z mocą pompy.'
        : equal
          ? 'Moce są równe w tym punkcie.'
          : 'W tym punkcie moc pompy jest o ' +
            val(Math.abs(x.difference), 'kW', 3) +
            (x.difference < 0 ? ' niższa' : ' wyższa') +
            ' od obciążenia.';
    const points = ['-7', '2', '7']
      .map((t) => {
        const { output: q, cop: c, input } = pumpCalc({ ...p, air: t });
        return (
          '<tr' +
          (t === p.air ? ' class="en-current"' : '') +
          '><th scope="row">' +
          airName(t) +
          ' °C</th><td>' +
          fmt(q) +
          '</td><td>' +
          fmt(c) +
          '</td><td>' +
          fmt(input) +
          '</td></tr>'
        );
      })
      .join('');
    return card(
      'Punkt pracy · ' + condition,
      safe(x.model || 'Dane z karty urządzenia'),
      '<div class="en-stats">' +
        stat('Moc grzewcza', val(x.output, 'kW')) +
        stat('COP', fmt(x.cop)) +
        stat('Pobór mocy ≈', val(x.input, 'kW')) +
        '</div>' +
        chart(x.output, x.load, 'Pompa ciepła', 'Obciążenie domu', 'kW') +
        note(balance, x.difference < 0) +
        '<table class="en-table"><caption>Porównanie dla wody ' +
        p.supply +
        ' °C</caption><thead><tr><th>Powietrze</th>' +
        '<th>Ciepło, kW</th><th>COP</th><th>Pobór, kW</th></tr></thead><tbody>' +
        points +
        '</tbody></table>' +
        '<p class="en-sub">Wstępne porównanie. Dobór wymaga sprawdzenia warunków projektowych domu. Pobór w tym punkcie nie określa maksymalnego poboru ani zabezpieczeń.</p>',
      'en-output',
    );
  }
  function annualResult(p) {
    const a = annualCalc(p);
    return card(
      'Zużycie energii elektrycznej',
      '',
      '<div class="en-big"><span>Pompa i podane dodatki</span><strong>' +
        val(a.total, 'kWh/rok', 1) +
        '</strong></div>' +
        line('Ogrzewanie', val(a.co, 'kWh/rok', 1)) +
        line('Ciepła woda użytkowa', val(a.dhw, 'kWh/rok', 1)) +
        line('Dodatki poza SPF', val(a.extra, 'kWh/rok', 1)) +
        (a.total === null
          ? note(
              'Podaj potrzeby cieplne, odpowiednie SPF i dodatkowe zużycie prądu. Przy braku dodatków lub pominięciu funkcji wpisz 0 kWh.',
              true,
            )
          : note(
              'Bilans wynika z podanych sprawności sezonowych. Samo przełączenie modelu lub temperatury nie zmienia rocznego zużycia.',
            )) +
        (scoped('e')
          ? '<div class="en-actions">' + act('pv', 'Otwórz bilans PV' + ico('arrow'), 'en-quiet') + '</div>'
          : ''),
      'en-output',
    );
  }
  function originNote(p) {
    if (p.loadSource === 'design') {
      if (Design.stale(current, p))
        return note(
          'Dane doboru zmieniły się. Przelicz model w zakładce „Dobór pompy” przed użyciem wyceny.',
          true,
        );
      const { design: d } = Design.selected(current);
      return note(
        'Dobór dla ' +
          dec(d.outside) +
          ' °C / W' +
          safe(d.supply) +
          ' · obciążenie ' +
          dec(d.kw, 3) +
          ' kW · cel ' +
          dec(d.target, 3) +
          ' kW · moc pompy ' +
          dec(d.capacity, 3) +
          ' kW.' +
          (d.water ? ' CWU przy W55 · wymagane ' + dec(d.water.power, 3) + ' kW, dostępne ' + dec(d.hot, 3) + ' kW.' : '') +
          ' Sprawdź wartości roczne i SPF dla nowego modelu.',
      );
    }
    if (p.loadSource === 'house') return House.pumpNote(current, p, note);
    if (p.loadSource !== 'estimate') return '';
    return Heat.stale(Heat.state(current), p)
      ? note(
          'Zmieniono dane strat ciepła. Przenieś ponownie trzy obciążenia lub wpisz wartości z dokumentacji.',
          true,
        )
      : note('Obciążenia pochodzą z uproszczonego bilansu strat ciepła. Potwierdź moc w projekcie.');
  }
  function pumpView(s) {
    const p = s.pump,
      point = p.points?.[pointKey(p)] || {};
    const controls =
      '<label class="en-field"><span>Model pompy</span><span class="en-control"><input type="text" data-en-k="model" maxlength="100" placeholder="Producent i oznaczenie" value="' +
      safe(modelName(p.preview)) +
      '"></span></label>' +
      mount('model', modelSummary(p)) +
      '<div class="en-divider"></div>' +
      row(
        choose('air', 'Powietrze zewnętrzne', p.air, [
          ['', 'Wybierz'],
          ...['-7', '2', '7'].map((t) => [t, airName(t) + ' °C']),
        ]) +
          choose('supply', 'Woda na zasilaniu', p.supply, [
            ['', 'Wybierz'],
            ['35', '35 °C'],
            ['55', '55 °C'],
          ]),
      ) +
      (p.air && p.supply
        ? row(field(point, 'output', 'Moc grzewcza', 'kW') + field(point, 'cop', 'COP', '')) +
          '<p class="en-sub">Wpisz parametry dla wybranej pary temperatur. Po zmianie modelu sprawdź wszystkie punkty pracy.</p>'
        : '') +
      (p.air
        ? field({ load: p.loads[p.air] }, 'load', 'Obciążenie domu przy ' + airName(p.air) + ' °C', 'kW')
        : ['-7', '2', '7']
            .filter((t) => raw(p.loads[t]))
            .map((t) =>
              line('Obciążenie przy ' + airName(t) + ' °C', val(number(p.loads[t], 'load'), 'kW', 3)),
            )
            .join('')) +
      '<p class="en-sub">Każda temperatura powietrza ma osobne obciążenie. Wpisz je z obliczeń lub użyj zakładki „Straty ciepła”.</p>' +
      '<div data-origin>' +
      originNote(p) +
      '</div><div class="en-actions">' +
      act('sizing', 'Dobierz pompę', 'en-main') +
      act('heat', 'Oblicz straty ciepła domu', 'en-quiet') +
      '</div>';
    const yearly =
      row(field(p, 'co', 'Ciepło na ogrzewanie', 'kWh/rok') + field(p, 'spaceFactor', 'SPF ogrzewania', '')) +
      row(field(p, 'dhw', 'Ciepło na CWU', 'kWh/rok') + field(p, 'waterFactor', 'SPF dla CWU', '')) +
      field(p, 'extras', 'Dodatkowe zużycie prądu poza SPF', 'kWh/rok') +
      '<p class="en-sub">Podaj ciepło dostarczane przez pompę. Dolicz tylko prąd nieuwzględniony w SPF, np. dla grzałki. Dla niewykorzystywanej funkcji wpisz 0 kWh.</p>';
    return (
      heading('pump', 'Pompa ciepła', 'Sprawdź moc w wybranych warunkach i oszacuj roczne zużycie prądu.') +
      '<div class="en-grid">' +
      card('Model i warunki pracy', '', controls) +
      mount('point', pumpResult(p)) +
      card(
        'Roczne zapotrzebowanie na ciepło',
        'SPF oznacza stosunek dostarczonego ciepła do energii elektrycznej zużytej w ciągu roku.',
        yearly,
      ) +
      mount('annual', annualResult(p)) +
      '</div>' +
      methods(
        'A oznacza temperaturę powietrza, W oznacza temperaturę wody na zasilaniu. Pobór mocy ≈ moc grzewcza / COP. Wynik może różnić się od danych producenta przez zaokrąglenia. Brakujące punkty pozostają puste. ' +
          'Roczne zużycie energii elektrycznej [kWh] = ciepło na ogrzewanie / SPF ogrzewania + ciepło na CWU / SPF dla CWU + dodatki poza SPF. Dobierz SPF dla tego samego zakresu co zużycie ciepła, z pomiaru lub obliczeń sezonowych. ' +
          'Wskaźniki są założeniami użytkownika. Przy zmianie urządzenia sprawdź je ponownie.',
        link(
          'https://www.ofgem.gov.uk/sites/default/files/docs/2021/04/easy_guide_to_heat_pumps_final_2021_0.pdf#page=3',
          'Ofgem · COP i SPF',
        ),
      )
    );
  }
  function modulesIllustration(count) {
    if (!count) return '';
    const boxes = Math.min(count, 24);
    let modules = '';
    for (let i = 0; i < boxes; i++) {
      const col = i % 12,
        r = Math.floor(i / 12);
      modules +=
        '<g transform="translate(' +
        (col * 36 + 4) +
        ',' +
        (r * 48 + 3) +
        ')"><rect width="31" height="43" rx="2" fill="#204b65"/>' +
        '<path d="M10 1v41 M21 1v41 M1 11h29 M1 22h29 M1 32h29" stroke="#719caf" stroke-width=".8"/></g>';
    }
    return (
      '<div class="en-array" aria-hidden="true"><svg viewBox="0 0 436 ' +
      (boxes > 12 ? 98 : 50) +
      '">' +
      modules +
      '</svg>' +
      (count > 24 ? '<b>+ ' + (count - 24) + '</b>' : '') +
      '</div>'
    );
  }
  function pvResult(p, pump) {
    const x = pvCalc(p, annualCalc(pump).total);
    const chosen = p.picked;
    const same = chosen && x.count === chosen.qty && x.wp === chosen.wp;
    const building = !p.mode
      ? 'Zużycie domu'
      : p.mode === 'included'
        ? 'Wpisana energia ogółem'
        : 'Pozostałe zużycie domu';
    const warning = !p.mode
      ? 'Wybierz sposób uwzględnienia pompy ciepła.'
      : x.cap === null
        ? 'Podaj całkowitą liczbę miejsc lub pozostaw pole puste.'
        : x.extra === null && p.mode === 'annual'
          ? 'Brakuje bilansu pompy. Uzupełnij roczne zapotrzebowanie i SPF lub podaj zużycie ręcznie.'
          : x.count === null
            ? 'Uzupełnij zużycie, cel roczny, uzysk i moc modułu.'
            : x.need > 5000 && x.count > 5000
              ? 'Liczba przekracza zakres kalkulatora domowego. Sprawdź jednostki i uzysk.'
              : x.count < x.need
                ? 'Limit miejsc obniża produkcję. Do celu brakuje ' + val(x.remaining, 'kWh/rok', 1) + '.'
                : x.count === 0
                  ? 'Cel roczny wynosi 0 kWh.'
                  : x.cap === undefined
                    ? 'Brak limitu z dachu. Zweryfikuj, ile modułów zmieści się na połaci.'
                    : '';
    const save =
      x.count > 0 && x.count <= 5000 && !same
        ? act(
            'pickPV',
            (chosen ? 'Zmień liczbę lub moc w wycenie' : 'Dodaj moduły do wyceny') + ico('check'),
            'en-main',
          )
        : '';
    const pickedText = chosen
      ? '<p class="en-sub">Do wyceny · ' +
        fmt(number(chosen.qty, 'roof'), 0) +
        ' × ' +
        fmt(number(chosen.wp, 'wp'), 3) +
        ' Wp' +
        (same ? '' : ' · zapisany wariant różni się od bieżącego') +
        '</p>'
      : '';
    return card(
      'Bilans roczny',
      '',
      line(building, val(p.mode ? read(p, 'house') : null, 'kWh', 1)) +
        line('Pompa ciepła', p.mode === 'included' ? 'Bez doliczania' : val(x.extra, 'kWh', 1)) +
        line('Zużycie razem', val(x.all, 'kWh', 1)) +
        chart(x.production, x.target, 'Produkcja po limicie', 'Cel produkcji', 'kWh') +
        '<div class="en-stats">' +
        stat('Do celu', val(x.need, 'szt.', 0)) +
        stat('Po limicie', val(x.count, 'szt.', 0)) +
        stat('Moc instalacji', val(x.kwp, 'kWp', 3)) +
        '</div>' +
        modulesIllustration(x.count) +
        (warning ? note(warning, true) : '') +
        '<p class="en-sub">Roczna produkcja nie określa autokonsumpcji ani rachunku. Licznik modułów pomija geometrię dachu, konstrukcję i ograniczenia falownika.</p>' +
        '<div class="en-actions">' +
        save +
        (chosen ? act('dropPV', 'Usuń z wyceny', 'en-quiet') : '') +
        '</div>' +
        pickedText,
      'en-output',
    );
  }
  function pvView(s) {
    const p = s.pv;
    const modes = [
      ['', 'Wybierz sposób rozliczenia'],
      ['included', 'Wpisuję całość bez doliczania pompy'],
    ];
    if (scoped('h') || p.mode === 'annual') modes.push(['annual', 'Dolicz z bilansu pompy w projekcie']);
    modes.push(['manual', 'Dolicz osobno podane zużycie pompy']);
    const data =
      choose('pvMode', 'Jak uwzględnić pompę ciepła', p.mode, modes) +
      (p.mode
        ? field(p, 'house', p.mode === 'included' ? 'Całe zużycie domu' : 'Zużycie domu bez pompy', 'kWh/rok')
        : '') +
      (p.mode === 'manual'
        ? field(p, 'external', 'Zużycie prądu przez pompę', 'kWh/rok')
        : p.mode === 'annual'
          ? line('Z bilansu pompy', val(annualCalc(s.pump).total, 'kWh/rok', 1)) +
            (scoped('h')
              ? act('pump', 'Sprawdź dane pompy' + ico('arrow'), 'en-quiet')
              : '<p class="en-sub">Korzystasz z bilansu zapisanej branży hydraulicznej.</p>')
          : '') +
      '<p class="en-sub">Podaj roczne zużycie odbiorników w domu. Przy istniejącej fotowoltaice sam pobór z sieci może zaniżać tę wartość.</p>' +
      '<div class="en-divider"></div><h3>Założenia fotowoltaiki</h3>' +
      row(field(p, 'goal', 'Cel względem zużycia', '%') + field(p, 'wp', 'Moc jednego modułu', 'Wp')) +
      field(p, 'yield1', 'Roczny uzysk z 1 kWp', 'kWh/kWp') +
      '<p class="en-sub">W PVGIS ustaw 1 kWp, lokalizację, nachylenie, kierunek i straty. Wpisz wynik roczny po stratach.</p>' +
      '<div class="en-refs">' +
      link(
        'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en',
        'Serwis PVGIS',
      ) +
      '</div>' +
      field(p, 'roof', 'Limit modułów na dachu · opcjonalny', 'szt.', 'Bez limitu') +
      '<p class="en-sub">Wprowadź liczbę miejsc z projektu rozmieszczenia. Po zmianie modułu zweryfikuj limit.</p>';
    return (
      heading('sun', 'Fotowoltaika', 'Porównaj roczny cel produkcji z liczbą modułów dostępną na dachu.') +
      '<div class="en-grid">' +
      card('Zużycie energii elektrycznej', '', data) +
      mount('solar', pvResult(p, s.pump)) +
      '</div>' +
      methods(
        'Cel roczny [kWh] = zużycie × procent celu / 100. Liczba modułów = cel / (moc modułu [Wp] / 1000 × uzysk z 1 kWp), zaokrąglona w górę. ' +
          'Po zastosowaniu limitu liczba modułów × moc [Wp] / 1000 daje moc instalacji [kWp]. Szacowana produkcja = moc instalacji × uzysk jednostkowy. ' +
          'Metoda zakłada wspólny uzysk dla całej instalacji. Wpisany uzysk uwzględnia już straty. Obliczenia odbywają się na urządzeniu, bez pobierania danych pogodowych. ' +
          'Różnice sezonowe i godzinowe wymagają osobnej analizy.',
        link(
          'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/pvgis-5-user-manual_en',
          'Komisja Europejska · instrukcja PVGIS',
        ),
      )
    );
  }
  // The totals for a whole house and for a house excluding the pump are independent inputs.
  function setMode(p, next) {
    if ((p.mode === 'included') !== (next === 'included')) {
      [p.house, p.otherHouse] = [p.otherHouse ?? '', p.house ?? ''];
    }
    p.mode = next;
  }
  function render(el, view) {
    const project = current;
    const s = state(),
      h = s.hydro,
      p = s.pump,
      v = s.pv;
    if (view === 'heat') {
      const ui = { card, heading, row, stat, line, note, val, chart, methods, link, act };
      if (current.heatMode === 'manual' || (!current.heatMode && current.heat)) {
        Heat.render(el, ui, s);
        const tabs = document.createElement('div');
        tabs.className = 'house-tabs';
        tabs.innerHTML =
          '<button type="button">Z wymiarów domu</button><button type="button" aria-pressed="true">Gotowe współczynniki U</button>';
        tabs.firstElementChild.onclick = () => {
          current.heatMode = 'house';
          persist();
          navigate('heat');
        };
        el.querySelector('.en-heading').after(tabs);
      } else House.render(el, ui, s);
      return;
    }
    const redraw = (key, button = false) => {
      const open = el.querySelector('.en-method')?.open;
      el.innerHTML =
        '<div class="en-shell en-' +
        view +
        '">' +
        (view === 'hydro' ? hydroView(s) : view === 'pump' ? pumpView(s) : pvView(s)) +
        '</div>';
      if (open) el.querySelector('.en-method').open = true;
      if (key) {
        const match = button ? '[data-en-do="' + key + '"]' : '[data-en-k="' + key + '"]';
        (el.querySelector(match) || el.querySelector('select'))?.focus({ preventScroll: true });
      }
    };
    const save = () => {
      current.energy = s;
      persist();
    };
    const update = (name, body) => {
      el.querySelector('[data-en-live="' + name + '"]').innerHTML = body;
    };
    redraw();
    el.oninput = (e) => {
      const input = e.target,
        key = input.dataset.enK;
      if (current !== project || input.tagName !== 'INPUT') return;
      if (view === 'pump' && p.loadSource === 'design' && ['model', 'output', 'cop', 'load'].includes(key)) {
        p.loadSource = 'manual';
        el.querySelector('[data-origin]').innerHTML = note(
          'Zmieniono dane ręcznie. Sprawdź zgodność z doborem i wyceną.',
          true,
        );
      }
      if (view === 'pump' && key === 'model') {
        p.preview = input.value;
        update('model', modelSummary(p));
        update('point', pumpResult(p));
        save();
        return;
      }
      if (!Object.hasOwn(limits, key)) return;
      const error = invalid(input.value, key);
      input.setAttribute('aria-invalid', String(!!error));
      const msg = input.closest('label').querySelector('.en-error');
      msg.textContent = error;
      msg.hidden = !error;
      if (view === 'hydro') {
        const pipe = getPipe(h);
        pipe[key] = input.value;
        update('hydro', hydroResult(h, pipe));
      } else if (view === 'pump') {
        if (key === 'output' || key === 'cop') {
          if (!p.air || !p.supply) return;
          p.points ??= {};
          p.points[pointKey(p)] = { ...p.points[pointKey(p)], [key]: input.value };
          update('point', pumpResult(p));
        } else if (key === 'load') {
          if (!p.air) return;
          p.loads[p.air] = input.value;
          if (['estimate', 'house'].includes(p.loadSource)) {
            p.loadSource = 'manual';
            el.querySelector('[data-origin]').innerHTML = '';
          }
          update('point', pumpResult(p));
        } else {
          p[key] = input.value;
          update('annual', annualResult(p));
        }
      } else {
        v[key] = input.value;
        update('solar', pvResult(v, p));
      }
      save();
    };
    el.onchange = (e) => {
      const input = e.target,
        key = input.dataset.enK,
        value = input.value;
      if (current !== project || input.tagName !== 'SELECT' || !key) return;
      if (key === 'source') h.source = value;
      else if (key === 'mode' || key === 'temp') getPipe(h)[key] = value;
      else if (key === 'air' || key === 'supply') p[key] = value;
      else if (key === 'pvMode') setMode(v, value);
      else return;
      save();
      redraw(key);
    };
    el.onclick = (e) => {
      const action = e.target.closest('button[data-en-do]')?.dataset.enDo;
      if (!action || current !== project) return;
      if (action === 'sizing' || action === 'heat' || action === 'pv' || action === 'pump') {
        navigate(action);
        return;
      }
      let focus, text;
      if (action === 'pickPump' && modelName(p.preview) && scoped('h')) {
        p.picked = modelName(p.preview);
        focus = 'dropPump';
        text = 'Pompa zapisana w projekcie. Sprawdź zmiany w wycenie.';
      } else if (action === 'dropPump') {
        p.picked = null;
        focus = 'pickPump';
        text = 'Usunięto pompę z projektu. Sprawdź zmiany w wycenie.';
      } else if (action === 'pickPV' && scoped('e')) {
        const x = pvCalc(v, annualCalc(p).total);
        if (!x.count || x.count > 5000) return;
        v.picked = { wp: x.wp, qty: x.count };
        focus = 'dropPV';
        text = 'Zapisano moduły do wyceny.';
      } else if (action === 'dropPV') {
        v.picked = null;
        focus = 'pickPV';
        text = 'Usunięto moduły z projektu. Sprawdź zmiany w wycenie.';
      } else return;
      save();
      redraw(focus, true);
      notify(text);
    };
  }
  return { render, items, pipeRows, modelName };
})();
