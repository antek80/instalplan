/* Straty ciepła jednej strefy. Współczynniki w W/K i strumień efektywny w m³/h. */
const Heat = (() => {
  const parts = [
    ['wall', 'Ściany netto'],
    ['windows', 'Okna'],
    ['door', 'Drzwi'],
    ['roof', 'Dach lub strop'],
    ['other', 'Pozostałe zewnętrzne'],
  ];
  const entries = [
    ['inside', 'Wewnątrz', '°C', 8, 40],
    ['outside', 'Na zewnątrz', '°C', -65, 7],
    ['air', 'Efektywny strumień', 'm³/h', 0.001, 100000],
    ['bridge', 'Mostki cieplne', 'W/K', 0, 10000],
    ['ground', 'Grunt i strefy nieogrzewane', 'W/K', 0, 10000],
    ['area', 'Powierzchnia ogrzewana', 'm²', 0.1, 50000],
    ['annual', 'Ciepło na CO z dokumentacji', 'kWh/(m²·rok)', 0, 3000],
    ...parts.flatMap(([k, t]) => [
      [k + 'Area', t, 'm²', 0, 50000],
      [k + 'U', 'U · ' + t, 'W/(m²·K)', 0.001, 30],
    ]),
  ];
  const know = Object.fromEntries(entries.map(([k, t, u, a, b]) => [k, { t, u, a, b }]));
  const temp = [-7, 2, 7];
  const state = (p) => ({ ...p.heat });
  const raw = (v) => String(v ?? '').trim();
  function read(k, v) {
    if (!Object.hasOwn(know, k)) return null;
    const { a, b } = know[k],
      s = raw(v).replace(',', '.').replace('−', '-');
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return null;
    const n = Number(s);
    return n >= a && n <= b ? n : null;
  }
  function calc(s) {
    const n = (k) => read(k, s[k]),
      loss = [],
      missing = [];
    for (const key of ['inside', 'outside', 'air', 'bridge', 'ground'])
      if (n(key) === null) missing.push(know[key].t);
    for (const [key, title] of parts) {
      const area = n(key + 'Area'),
        u = n(key + 'U');
      if (area === null || (area > 0 && u === null)) missing.push(title);
      loss.push({ key, title, h: area === 0 ? 0 : area !== null && u !== null ? area * u : null });
    }
    if (!loss.some((x) => x.h > 0) && !missing.length)
      missing.push('co najmniej jedna przegroda o powierzchni powyżej zera');
    const inside = n('inside'),
      outside = n('outside'),
      air = n('air'),
      area = n('area'),
      annual = n('annual');
    const hv = air !== null ? 0.34 * air : null;
    const ht =
      loss.every((x) => x.h !== null) && n('bridge') !== null && n('ground') !== null
        ? loss.reduce((v, p) => v + p.h, 0) + n('bridge') + n('ground')
        : null;
    const h = !missing.length ? ht + hv : null;
    const load = (t) => (h !== null ? (h * (inside - t)) / 1000 : null);
    const kw = load(outside);
    const loads = Object.fromEntries(temp.map((t) => [String(t), load(t)]));
    const yearly = area !== null && annual !== null ? area * annual : null;
    return {
      loss,
      missing,
      ht,
      hv,
      h,
      kw,
      inside,
      outside,
      area,
      annual,
      yearly,
      loads,
      transfer: h !== null && Object.values(loads).every((z) => z >= 0 && z <= 1000),
      specific: kw !== null && area !== null ? (1000 * kw) / area : null,
    };
  }
  const str = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  function copy(s, pump, annual = false) {
    const r = calc(s);
    if (!r.transfer) return false;
    if (annual && (r.yearly === null || r.yearly > 1e7)) return false;
    pump.loads = Object.fromEntries(temp.map((t) => [String(t), str(r.loads[t])]));
    pump.loadSource = 'estimate';
    if (annual) pump.co = str(r.yearly);
    return true;
  }
  function stale(s, pump) {
    if (pump.loadSource !== 'estimate') return false;
    const r = calc(s);
    return !r.transfer || temp.some((t) => str(r.loads[t]) !== pump.loads?.[t]);
  }
  const url =
    'https://wis.pwr.edu.pl/d/TGBUXFA1dbQ1kAERqX08TEEYEUXJuCx8NBzFDHUQDAz0GFUB4SBs_RQpZEHpSVwFPFh5Rcm4dAUBFZxFuDxNYd1IDTzY/cw_2_straty_ciepla_9.pdf#page=1';
  function render(el, ui, energy) {
    const { card, heading, row, stat, line, note, val, chart, methods, link, act } = ui;
    const p = current,
      s = state(p);
    function field(key, short = false) {
      const { t, u, a, b } = know[key],
        invalid = !!raw(s[key]) && read(key, s[key]) === null;
      return (
        '<label class="en-field"><span>' +
        (short ? 'U' : t) +
        '</span><span class="en-control"><input type="text" inputmode="' +
        (a < 0 ? 'text' : 'decimal') +
        '" autocomplete="off" maxlength="15" aria-label="' +
        t +
        '" aria-invalid="' +
        invalid +
        '" data-loss="' +
        key +
        '" placeholder="—" value="' +
        safe(s[key]) +
        '"><span>' +
        u +
        '</span></span><small class="en-error"' +
        (invalid ? '' : ' hidden') +
        '>Zakres od ' +
        dec(a, 3) +
        ' do ' +
        dec(b, 3) +
        '.</small></label>'
      );
    }
    const input = card(
      'Warunki obliczeń',
      'Podaj temperaturę obliczeniową dla lokalizacji domu i temperaturę wewnętrzną.',
      row(field('inside') + field('outside')) +
        '<div class="en-divider"></div><h3>Przegrody zewnętrzne</h3><p class="en-sub">U podaj z dokumentacji. Odejmij okna i drzwi od powierzchni ścian. Dla pominiętej pozycji wpisz 0 m².</p>' +
        '<div class="th-parts">' +
        parts.map(([k]) => row(field(k + 'Area') + field(k + 'U', true))).join('') +
        '</div>' +
        '<div class="en-divider"></div><h3>Pozostałe straty</h3>' +
        row(field('bridge') + field('ground')) +
        '<p class="en-sub">Podaj gotowe współczynniki strat z projektu. Uwzględnij grunt i strefy nieogrzewane po korekcie. Wpisz 0 tylko przy świadomym pominięciu.</p>' +
        field('air') +
        '<p class="en-sub">Uwzględnij infiltrację i działanie odzysku ciepła w warunkach zimowych. Nie sumuj nawiewu z wywiewem.</p>',
    );
    const annualFields = card(
      'Roczne ciepło na ogrzewanie',
      'Opcjonalnie podaj osobno wskaźnik użytkowy na samo ogrzewanie z dokumentacji domu, bez CWU, oraz odpowiednią powierzchnię.',
      row(field('area') + field('annual')) + '<div data-annual-out></div>',
    );
    const result = () => {
      const r = calc(s),
        ready = r.transfer;
      const annualOK = r.yearly !== null && r.yearly <= 1e7;
      const label = r.outside === null ? '' : ' przy ' + dec(r.outside, 2) + ' °C';
      const points =
        r.kw === null
          ? ''
          : temp.map((t) => stat((t > 0 ? '+' : '') + t + ' °C', val(r.loads[t], 'kW', 2))).join('');
      return card(
        'Straty ciepła domu',
        'Uproszczony bilans jednej strefy na potrzeby wstępnej rozmowy o ogrzewaniu.',
        '<div class="th-primary"><span>Moc grzewcza CO' +
          label +
          '</span><b>' +
          val(r.kw, 'kW', 2) +
          '</b></div>' +
          (r.missing.length ? note('Uzupełnij pola — ' + r.missing.join(', ') + '.', true) : '') +
          line('Współczynnik strat ogółem', val(r.h, 'W/K')) +
          (r.specific === null ? '' : line('Na powierzchnię ogrzewaną', val(r.specific, 'W/m²', 1))) +
          chart(r.ht, r.hv, 'Przenikanie', 'Wentylacja', 'W/K') +
          '<div class="en-divider"></div><h3>Porównanie z pompą</h3><p class="en-sub">Szacowane obciążenie budynku przy trzech temperaturach powietrza dla pompy ciepła.</p>' +
          (points ? '<div class="en-stats">' + points + '</div>' : '') +
          (ready
            ? '<div class="en-actions">' +
              act('transfer', 'Przenieś 3 moce do pomp ' + ico('arrow')) +
              '</div>' +
              '<p class="en-sub">Zastąpi trzy obciążenia w zakładce „Pompa i energia”. Pozostałe wartości zostaną zachowane.</p>'
            : r.kw !== null
              ? note('Wartość przekracza zakres porównania z pompą. Sprawdź wielkości i jednostki.', true)
              : '') +
          (ready && annualOK
            ? '<div class="en-actions">' +
              act('transferAll', 'Przenieś moce i ' + dec(r.yearly, 1) + ' kWh/rok CO', 'en-quiet') +
              '</div>'
            : '') +
          note(
            'Wynik nie zastępuje pełnego OZC. Przy innej temperaturze projektowej trzeba sprawdzić wydajność urządzenia w danych producenta dla tego punktu. Nie doliczono mocy na potrzeby CWU.',
          ),
        'en-output',
      );
    };
    el.innerHTML =
      '<div class="en-shell en-heat">' +
      heading(
        'plot',
        'Straty ciepła',
        'Oblicz wstępnie moc dla całego domu i przekaż obciążenia do porównania pomp.',
      ) +
      '<div class="en-grid"><div>' +
      input +
      '</div><div class="th-right"><div data-heat-result aria-live="polite"></div>' +
      annualFields +
      '</div></div>' +
      methods(
        'H = suma (A × U) dla przegród do otoczenia + H mostków + H gruntu i stref po korekcie + 0,34 × efektywny strumień powietrza [m³/h]. Moc CO [kW] = H × (temperatura wewnętrzna − zewnętrzna) / 1000. Założono stałe H i jedną temperaturę wnętrza. Pominięto zyski ciepła i dogrzewanie po przerwie. Roczne ciepło CO liczymy osobno jako powierzchnię razy podany wskaźnik.',
        link(url, 'Politechnika Wrocławska · składowe strat ciepła'),
      ) +
      '</div>';
    function refreshHeat() {
      const r = calc(s);
      el.querySelector('[data-heat-result]').innerHTML = result();
      el.querySelector('[data-annual-out]').innerHTML =
        line('Potrzeby cieplne CO', val(r.yearly, 'kWh/rok', 1)) +
        (r.yearly > 1e7 ? note('Ilość ciepła poza zakresem kalkulatora rocznego.', true) : '');
    }
    refreshHeat();
    el.onchange = null;
    el.oninput = (e) => {
      const f = e.target,
        k = f.dataset.loss;
      if (p !== current || !Object.hasOwn(know, k)) return;
      const bad = !!raw(f.value) && read(k, f.value) === null;
      f.setAttribute('aria-invalid', String(bad));
      f.closest('label').querySelector('.en-error').hidden = !bad;
      s[k] = f.value;
      p.heat = s;
      refreshHeat();
      persist();
    };
    el.onclick = (e) => {
      const action = e.target.closest('button[data-en-do]')?.dataset.enDo;
      if (p !== current || !['transfer', 'transferAll'].includes(action)) return;
      if (!copy(s, energy.pump, action === 'transferAll')) return;
      p.heat = s;
      p.energy = energy;
      persist();
      navigate('pump');
      notify('Wczytano obciążenia domu do porównania pomp.');
    };
  }
  return { calc, read, state, copy, stale, render };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Heat;
