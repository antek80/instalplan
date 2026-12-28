/* Schematy energii są niezależne od fizycznych połączeń przewodów i rur. */
const Hybrid = (() => {
  const sources = {
    heat: 'https://www.caleffi.com/pl-pl/schematy/instalacja-hybrydowa-z-kot%C5%82em-i-pomp%C4%85-ciep%C5%82a-z-funkcj%C4%85-grzania-i-ch%C5%82odzenia-oraz-przygotowaniem-ciep%C5%82ej-wody-u%C5%BCytkowej-4001',
    solar:
      'https://www.fronius.com/en/~/downloads/Solar%20Energy/Operating%20Instructions/42%2C0426%2C0552%2CPL.pdf#page=26',
  };
  const shapes = {
    pc: 'M3 6h26v19H3zM6 25v3m20-3v3M21 6v19M12 22a6.5 6.5 0 1 1 .01 0M12 9v13m-6-6h12m6-4h2m-2 4h2',
    boiler: 'M6 3h20v26H6zM6 23h20M16 20c-5 0-5-5-4-7 1-2 2-2 2-6 2 2 3 2 4 5l2-2c3 7 0 10-4 10Zm-3 6h6',
    store: 'M8 7c0-5 16-5 16 0v18c0 5-16 5-16 0zM8 8c0 4 16 4 16 0M3 13h5m-5 9h5m16-9h5m-5 9h5',
    floor: 'M4 28V4h24v24H11M7 25V8h16v13H11v-9h8v5h-4',
    home: 'M2 14 16 3l14 11M6 12v16h20V12M13 28V17h6v11',
    panel: 'M7 5h18l5 18H2zM5 14h22M13 5l-2 18M19 5l2 18M16 23v5m-6 0h12',
    battery: 'M7 6h18v23H7zM12 6V3h8v3M11 12h10M11 17h10M11 22h10',
    inverter: 'M4 4h24v24H4zM4 28 28 4M8 10h8m-8 3h5m3 9c2-7 4 6 8-2',
    grid: 'M8 29 16 3l8 26M4 12h24M7 7h18M10 19l11 6m1-6-11 6M5 12v4m22-4v4',
  };
  const devIcon = (name) =>
    '<svg width="37" height="37" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    shapes[name] +
    '"/></svg>';
  function block(type, title, note, mark = '') {
    return (
      '<div class="hy-unit ' +
      mark +
      '">' +
      devIcon(type) +
      '<b>' +
      safe(title) +
      '</b><small>' +
      safe(note) +
      '</small></div>'
    );
  }
  function connect(both = false, label = '') {
    return (
      '<div class="hy-flow"><small>' +
      safe(label) +
      '</small><svg aria-hidden="true" viewBox="0 0 80 20" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width="2.1" d="M4 10h72M67 3l9 7-9 7' +
      (both ? 'M13 3l-9 7 9 7' : '') +
      '"/></svg></div>'
    );
  }
  function graph(state) {
    const selection = current.energy?.pump?.picked;
    const model = selection ? Energy.modelName(selection) : '';
    const heat = state.type === 'heat',
      pv = current.energy?.pv?.picked,
      solarActive = current.scope.includes('e') && pv,
      heatActive = current.scope.includes('h') && model;
    const pc = heatActive ? model : 'Model do ustalenia',
      panels = solarActive ? pv.qty + ' × ' + dec(pv.wp) + ' Wp' : 'Liczba do ustalenia';
    const cooperation =
      state.heat?.mode === 'alternate'
        ? 'Praca naprzemienna'
        : state.heat?.mode === 'parallel'
          ? 'Praca równoległa możliwa wg założeń'
          : 'Współpraca do ustalenia';
    const display = heat
      ? '<div class="hy-row">' +
        block('pc', 'Pompa ciepła', pc) +
        connect(false, 'Ciepło') +
        block('store', 'Bufor', state.heat.buffer || 'Rozdział obiegów', 'hy-core') +
        connect(false, 'Ciepło') +
        block('floor', state.heat.zone || 'Ogrzewanie', 'Odbiorniki w domu') +
        '</div>' +
        '<div class="hy-row hy-secondary">' +
        block('boiler', 'Kocioł', state.heat.boiler || 'Drugie źródło') +
        connect(false, 'Ciepło') +
        '<div class="hy-join"><b>Do tego samego bufora</b><small>' +
        cooperation +
        '</small></div></div>'
      : '<div class="hy-row">' +
        block('panel', 'Moduły PV', panels) +
        connect(false, 'DC') +
        block('inverter', 'Falownik', state.solar.inverter || 'Hybrydowy', 'hy-core') +
        connect(true, 'AC') +
        block('home', 'Instalacja domu', state.solar.loads || 'Odbiorniki') +
        '</div>' +
        '<div class="hy-row hy-secondary">' +
        (state.solar.battery
          ? block('battery', 'Magazyn', state.solar.storage || 'Pojemność do ustalenia') + connect(true, 'DC')
          : '<div></div><div></div>') +
        '<div class="hy-join"><b>' +
        safe(state.solar.battery ? 'Wymiana z falownikiem' : 'Praca bez magazynu') +
        '</b><small>Przepływ przez instalację AC domu</small></div>' +
        connect(true, 'AC') +
        block('grid', 'Sieć', state.solar.grid || 'Punkt pomiarowy') +
        '</div>';
    return '<div class="hy-graph" data-kind="' + state.type + '">' + display + '</div>';
  }
  const field = (k, title, val, ph) =>
    '<label class="formlabel">' +
    safe(title) +
    '<input type="text" data-hy="' +
    k +
    '" maxlength="55" placeholder="' +
    safe(ph) +
    '" value="' +
    safe(val || '') +
    '"></label>';
  function render(el) {
    const project = current;
    el.onclick = null;
    el.oninput = null;
    const canHeat = current.scope.includes('h'),
      canSun = current.scope.includes('e');
    if (!canHeat && !canSun) {
      el.innerHTML =
        '<div class="eEmpty"><h2>Układy hybrydowe</h2><p>Dodaj Hydraulikę lub Elektrykę w zakresie projektu, aby utworzyć schemat.</p><button class="btn green" data-hy-scope>Zmień zakres</button></div>';
      el.querySelector('[data-hy-scope]').onclick = () => choose(current);
      return;
    }
    const s = current.hybrid || {};
    const types = [
      ['heat', 'Pompa i kocioł', canHeat],
      ['solar', 'PV i magazyn', canSun],
    ].filter((t) => t[2]);
    const active = types.some(([k]) => k === s.type);
    el.onclick = (e) => {
      if (project !== current) return;
      const type = e.target.closest('[data-hytab]')?.dataset.hytab;
      if (types.some(([k]) => k === type)) {
        if (type === s.type) return;
        s.type = type;
        s[type] ??= type === 'solar' ? { battery: true } : {};
        project.hybrid = s;
        persist();
        render(el);
        el.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
      } else if (active && e.target.closest('#hyGo')) navigate(s.type === 'heat' ? 'pump' : 'pv');
    };
    if (!active) {
      el.innerHTML =
        '<div class="hy-head"><h2>Schemat funkcjonalny</h2></div><p class="hy-key">Wybierz układ, aby otworzyć schemat i opisać urządzenia.</p>' +
        '<div class="hy-start">' +
        types
          .map(
            ([k, t]) =>
              '<button type="button" data-hytab="' +
              k +
              '">' +
              devIcon(k === 'heat' ? 'pc' : 'panel') +
              '<span><b>' +
              t +
              '</b><small>' +
              (k === 'heat'
                ? 'Źródła ciepła ze wspólnym buforem'
                : 'Falownik z opcjonalnym magazynem energii') +
              '</small></span>' +
              ico('arrow') +
              '</button>',
          )
          .join('') +
        '</div>';
      return;
    }
    const heat = s.type === 'heat',
      model = s[s.type] || {};
    const state = { ...s, [s.type]: model };
    const tabs = types
      .map(
        ([k, t]) => '<button data-hytab="' + k + '" aria-pressed="' + (s.type === k) + '">' + t + '</button>',
      )
      .join('');
    const controls = heat
      ? field('boiler', 'Kocioł', model.boiler, 'Model lub opis') +
        field('buffer', 'Bufor', model.buffer, 'Nazwa lub pojemność') +
        field('zone', 'Odbiorniki ciepła', model.zone, 'Opis odbiorników') +
        '<label class="formlabel">Współpraca źródeł<select data-hy="mode"><option value="">Wybierz tryb</option><option value="alternate" ' +
        (model.mode === 'alternate' ? 'selected' : '') +
        '>Naprzemiennie</option><option value="parallel" ' +
        (model.mode === 'parallel' ? 'selected' : '') +
        '>Dopuszczona praca równoległa</option></select></label>'
      : field('inverter', 'Falownik', model.inverter, 'Model lub opis') +
        '<label class="hy-toggle"><input data-hy="battery" type="checkbox" ' +
        (model.battery ? 'checked' : '') +
        '>Uwzględnij magazyn</label>' +
        (model.battery ? field('storage', 'Magazyn energii', model.storage, 'Model lub pojemność') : '') +
        field('loads', 'Odbiorniki', model.loads, 'Opis odbiorników') +
        field('grid', 'Punkt pomiarowy', model.grid, 'Opis punktu');
    el.innerHTML =
      '<div class="hy-head"><h2>Schemat funkcjonalny</h2><div class="hy-tabs">' +
      tabs +
      '</div></div><div class="hy-cols"><div><div id="hyGraph">' +
      graph(state) +
      '</div><p class="hy-key">' +
      (heat
        ? 'Strzałki pokazują przekazywanie ciepła. Pompa i kocioł pracują na wspólny bufor.'
        : 'Strzałki pokazują kierunki przepływu energii. Wymiana z siecią zależy od warunków przyłączenia i konfiguracji falownika.') +
      '</p>' +
      '<p class="hy-remarks" id="hyRemarks"></p><p class="hy-legal">Koncepcja do omówienia. Pominięto szczegóły sterowania, zabezpieczenia i połączenia montażowe. Projekt wykonawczy wymaga weryfikacji zgodności urządzeń i dokumentacji producentów.</p></div>' +
      '<aside class="hy-box"><h3>Opis układu</h3>' +
      controls +
      '<label class="formlabel">Uwagi do schematu<textarea data-hy="remarks" rows="2" maxlength="400">' +
      safe(model.remarks || '') +
      '</textarea></label>' +
      '<button class="btn green sm" id="hyGo">' +
      (heat ? 'Wybierz pompę' : 'Oblicz liczbę paneli') +
      ico('arrow') +
      '</button>' +
      '<a href="' +
      sources[s.type] +
      '" target="_blank" rel="noopener">' +
      (heat ? 'Schemat Caleffi 4.001' : 'Dokumentacja Fronius') +
      ' ↗</a></aside></div>';
    tx('hyRemarks', model.remarks || '');
    el.oninput = (e) => {
      if (project !== current || !e.target.dataset.hy) return;
      const k = e.target.dataset.hy;
      model[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      s[s.type] = model;
      persist();
      if (k === 'battery') {
        render(el);
        return;
      }
      $('hyGraph').innerHTML = graph(s);
      tx('hyRemarks', model.remarks || '');
    };
  }
  return { render };
})();
