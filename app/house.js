// Wstępny bilans jednej strefy. Wymiary z formularza nie są mierzone z bitmapy.
const House = (() => {
  const limits = {
    area: [0.01, 50000],
    perimeter: [0, 10000],
    height: [0.5, 20],
    count: [0, 5000, true],
    window: [0.001, 500],
    windowsTotal: [0.001, 50000],
    doors: [0, 5000],
    wall: [0.1, 300],
    lambda: [0.001, 10],
    insulation: [0, 200],
    insulationLambda: [0.001, 10],
    exchanges: [0.001, 50],
    leakage: [0, 50],
    recovery: [0, 100],
    people: [1, 1000, true],
    litres: [0, 2000],
    baths: [0, 300],
    tubLitres: [1, 2000],
    cold: [0, 35],
    hot: [1, 90],
    tank: [1, 50000],
    checkOutput: [0.01, 1000],
  };
  const n = (key, value) => {
    if (!limits[key]) return Heat.read(key, value);
    const v = String(value ?? '')
      .trim()
      .replace(',', '.');
    const [min, max, integer] = limits[key];
    return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v) && +v >= min && +v <= max && (!integer || Number.isInteger(+v))
      ? +v
      : null;
  };
  const complete = (...values) => values.every(Number.isFinite);
  function hotWater(s) {
    const get = (k) => n(k, s[k]),
      people = get('people'),
      litres = get('litres'),
      cold = get('cold'),
      hot = get('hot');
    const bath = s.bath === 'yes',
      hasChoice = bath || s.bath === 'no';
    const suggested = hasChoice ? (bath ? 300 : 200) : null;
    const tank = String(s.tank ?? '').trim() ? get('tank') : suggested;
    const baths = bath ? get('baths') : 0,
      size = bath && baths !== 0 ? get('tubLitres') : 0;
    const daily =
      hasChoice && complete(people, litres, baths, size) ? people * litres + (size * baths) / 7 : null;
    const annual =
      complete(daily, cold, hot) && hot > cold ? (4.18 * daily * (hot - cold) * 365) / 3600 : null;
    return { suggested, tank, daily, annual };
  }
  function calculate(p, s = p.house || {}) {
    const get = (k) => n(k, s[k]),
      levels = Levels.all(p);
    const geom = levels.map((f) => {
      const i = Levels.index(f),
        v = (k) => n(k, s[k + i]);
      const area = v('area'),
        height = Levels.height(f),
        perimeter = v('perimeter'),
        count = v('count'),
        doors = v('doors');
      const windows =
        count === 0
          ? 0
          : count === null
            ? null
            : s['windowMode' + i] === 'total'
              ? v('windowsTotal')
              : v('window') !== null
                ? count * v('window')
                : null;
      const gross = complete(height, perimeter) ? height * perimeter : null;
      const net = complete(gross, windows, doors) ? gross - windows - doors : null;
      return {
        area,
        height,
        count,
        windows,
        doors,
        net,
        volume: complete(area, height) ? area * height : null,
      };
    });
    const sum = (k) =>
      geom.every((g) => Number.isFinite(g[k])) ? geom.reduce((total, g) => total + g[k], 0) : null;
    const area = sum('area'),
      volume = sum('volume'),
      windowsArea = sum('windows'),
      doorArea = sum('doors');
    const conflict = geom.some((g) => g.net !== null && g.net < 0);
    const wallArea = conflict ? null : sum('net');
    const d = get('wall'),
      lambda = get('lambda'),
      ins = get('insulation'),
      iso = get('insulationLambda');
    const wallU =
      complete(d, lambda, ins) && (ins === 0 || iso !== null)
        ? 1 / (0.13 + d / 100 / lambda + (ins ? ins / 100 / iso : 0) + 0.04)
        : null;
    const ach = get('exchanges'),
      leak = get('leakage'),
      recovery = s.vent === 'yes' ? get('recovery') : s.vent === 'no' ? 0 : null;
    const air = complete(volume, ach, leak, recovery) ? volume * (ach * (1 - recovery / 100) + leak) : null;
    const form = {
      inside: s.inside,
      outside: s.outside,
      area,
      wallArea,
      wallU,
      windowsArea,
      windowsU: s.windowsU,
      doorArea,
      doorU: s.doorU,
      roofArea: s.roofArea,
      roofU: s.roofU,
      bridge: s.bridge,
      ground: s.ground,
      otherArea: 0,
      air,
      annual: s.annual,
    };
    const result = Heat.calc(form);
    if (area === null || area > 50000 || wallU === null || conflict) {
      result.transfer = false;
      result.kw = null;
    }
    return {
      form,
      result,
      volume,
      area,
      wallU,
      windowsArea,
      doorArea,
      wallArea,
      air,
      conflict,
      dhw: hotWater(s),
      count: sum('count'),
    };
  }
  const emitters = { floor: 'Ogrzewanie podłogowe', radiators: 'Grzejniki', mixed: 'Układ mieszany' };
  function transfer(p, s, pump, includeWater) {
    const r = calculate(p, s);
    if (!r.result.transfer || !Object.hasOwn(emitters, s.emitter) || !['35', '55'].includes(s.supply))
      return false;
    if (includeWater && !(r.dhw.annual !== null && r.dhw.annual <= 1e7)) return false;
    if (!Heat.copy(r.form, pump, false)) return false;
    pump.loadSource = 'house';
    pump.supply = s.supply;
    if (r.result.yearly !== null && r.result.yearly <= 1e7)
      pump.co = String(Math.round(r.result.yearly * 10) / 10);
    if (includeWater) pump.dhw = String(Math.round(r.dhw.annual * 10) / 10);
    pump.houseInputs = signature(p);
    return true;
  }
  function signature(p) {
    return JSON.stringify([p.house, Levels.all(p).map((f) => Levels.height(f))]);
  }
  function pumpNote(p, pump, note) {
    if (pump.loadSource !== 'house') return '';
    if (!p.house || signature(p) !== pump.houseInputs || !calculate(p).result.transfer)
      return note('Dane domu zmieniły się. Przenieś ponownie wyniki z zakładki „Straty ciepła”.', true);
    const r = calculate(p),
      s = p.house;
    return note(
      safe(emitters[s.emitter] || 'Instalacja') +
        ' · CO przy ' +
        dec(r.result.outside) +
        ' °C: ' +
        dec(r.result.kw) +
        ' kW. ' +
        (r.dhw.tank ? 'Zasobnik do sprawdzenia: ' + dec(r.dhw.tank) + ' l. ' : '') +
        'Porównaj z kartą pompy przy projektowej temperaturze zasilania.',
    );
  }
  function render(el, ui, energy) {
    const { row, card, heading, line, chart, note, val, act, link, methods } = ui;
    const p = current,
      s = p.house || {},
      levels = Levels.all(p);

    function field(key, label, unit, index = '', fallback = '') {
      const id = key + index,
        f = key === 'height' ? PointEdit.display(Levels.height(levels[index])) : (s[id] ?? '');
      const invalid = !!String(f).trim() && n(key, f) === null;
      return (
        '<label class="en-field"><span>' +
        label +
        '</span><span class="en-control"><input data-house="' +
        id +
        '" data-kind="' +
        key +
        '" inputmode="' +
        (key === 'outside' ? 'text' : 'decimal') +
        '" type="text" autocomplete="off" maxlength="14" placeholder="' +
        safe(fallback || '—') +
        '" aria-invalid="' +
        invalid +
        '" value="' +
        safe(f) +
        '"><span>' +
        unit +
        '</span></span></label>'
      );
    }
    function pick(key, label, values, defaultKey = '') {
      return (
        '<label class="en-field"><span>' +
        label +
        '</span><select data-select="' +
        key +
        '">' +
        (defaultKey ? '' : '<option value="">Wybierz</option>') +
        Object.entries(values)
          .map(
            ([v, t]) =>
              '<option value="' +
              v +
              '"' +
              ((s[key] || defaultKey) === v ? ' selected' : '') +
              '>' +
              t +
              '</option>',
          )
          .join('') +
        '</select></label>'
      );
    }
    const yesNo = { no: 'Nie', yes: 'Tak' };
    const f = field;
    const group = (title, body) => '<h4>' + title + '</h4>' + body;
    const panel = (name) => '<div id="' + name + '" class="calc-sub"></div>';
    const renderInputs = () => {
      const dims = levels
        .map((floor, i) =>
          group(
            safe(Levels.name(floor)),
            row(f('area', 'Powierzchnia ogrzewana', 'm²', i) + f('height', 'Wysokość pomieszczeń', 'm', i)) +
              row(
                f('perimeter', 'Długość ścian zewnętrznych', 'm', i) +
                  f('doors', 'Drzwi zewnętrzne łącznie', 'm²', i),
              ) +
              row(
                f('count', 'Liczba okien', 'szt.', i) +
                  pick(
                    'windowMode' + i,
                    'Powierzchnia okien',
                    { mean: 'Średnia na okno', total: 'Suma na piętrze' },
                    'mean',
                  ),
              ) +
              (s['windowMode' + i] === 'total'
                ? f('windowsTotal', 'Łączna powierzchnia okien', 'm²', i)
                : f('window', 'Średnia powierzchnia okna', 'm²', i)),
          ),
        )
        .join('');
      return (
        card(
          '1. Kondygnacje i otwory',
          'Wpisz wymiary części ogrzewanej. Podaj średnią powierzchnię okna lub sumę powierzchni okien na piętrze. Wpisz 0, jeśli na piętrze nie ma okien lub drzwi.',
          dims +
            panel('geometrySummary') +
            '<p class="en-sub">Wysokość jest wspólna dla obliczeń i widoku 3D. Kolejne piętra dodasz na rzucie.</p>',
        ) +
        card(
          '2. Ściany i dach',
          'Podaj grubości i współczynniki przewodzenia ciepła λ z kart materiałów. Brak izolacji oznacz jako 0 cm.',
          row(f('wall', 'Grubość muru', 'cm') + f('lambda', 'λ muru', 'W/(m·K)')) +
            row(
              f('insulation', 'Ocieplenie elewacji', 'cm') + f('insulationLambda', 'λ ocieplenia', 'W/(m·K)'),
            ) +
            panel('wallSummary') +
            row(f('windowsU', 'U okien', 'W/(m²·K)') + f('doorU', 'U drzwi', 'W/(m²·K)')) +
            row(
              f('roofArea', 'Dach lub strop zewnętrzny', 'm²') + f('roofU', 'U dachu lub stropu', 'W/(m²·K)'),
            ) +
            row(f('bridge', 'Mostki cieplne', 'W/K') + f('ground', 'Grunt i strefy nieogrzewane', 'W/K')) +
            '<p class="en-sub">Mostki i grunt podaj po korektach z projektu. Zero oznacza świadome pominięcie strat. Nie doliczaj stropu między ogrzewanymi piętrami.</p>',
        ) +
        card(
          '3. Wentylacja i ogrzewanie',
          'Podaj temperatury obliczeniowe dla domu i miejscowości.',
          row(f('inside', 'Wewnątrz', '°C') + f('outside', 'Na zewnątrz', '°C')) +
            row(
              pick('vent', 'Rekuperacja', yesNo) +
                (s.vent === 'yes' ? f('recovery', 'Sprawność zimą', '%') : ''),
            ) +
            row(f('exchanges', 'Wymiana wentylacyjna', '1/h') + f('leakage', 'Infiltracja', '1/h')) +
            '<p class="en-sub">Odzysk dotyczy tylko wentylacji. Jeśli wymiana zawiera już infiltrację, unikaj podwójnego liczenia.</p>' +
            row(
              pick('emitter', 'Rodzaj ogrzewania', emitters) +
                pick('supply', 'Punkt porównania pompy', { 35: 'W35 · 35 °C', 55: 'W55 · 55 °C' }),
            ) +
            '<p class="en-sub">W35 i W55 to punkty z kart pomp. Potwierdź wybór dla odbiorników w projekcie. Rodzaj ogrzewania nie zmienia strat budynku.</p>' +
            row(
              f('annual', 'Roczne CO z dokumentacji', 'kWh/(m²·rok)') +
                f('checkOutput', 'Moc pompy w warunkach projektu', 'kW'),
            ) +
            '<p class="en-sub">Dwa ostatnie pola są opcjonalne. Podaj moc oddawaną przez pompę przy wybranej temperaturze zewnętrznej i zasilaniu.</p>',
        ) +
        card(
          '4. Ciepła woda użytkowa',
          'Wszystkie litry dotyczą wody o temperaturze użycia. Kąpiele w wannie doliczamy osobno do podstawowego zużycia.',
          row(f('people', 'Liczba osób', 'os.') + f('litres', 'Na osobę bez kąpieli w wannie', 'l/dobę')) +
            row(
              pick('bath', 'Czy będzie wanna?', yesNo) +
                f(
                  'tank',
                  'Własny zasobnik',
                  'l',
                  '',
                  s.bath === 'yes' ? '300' : s.bath === 'no' ? '200' : '',
                ),
            ) +
            (s.bath === 'yes'
              ? row(f('baths', 'Kąpiele całego domu', 'na tydz.') + f('tubLitres', 'Woda na kąpiel', 'l'))
              : '') +
            row(f('cold', 'Zimna woda', '°C') + f('hot', 'Woda w punkcie poboru', '°C')) +
            '<p class="en-sub">200 l bez wanny i 300 l z wanną to wstępne warianty. Sprawdź szczytowy pobór, temperaturę magazynowania i czas ponownego nagrzania. Wpisana pojemność ma pierwszeństwo.</p>',
        )
      );
    };
    function refresh() {
      const r = calculate(p, s),
        h = r.result,
        w = r.dhw;
      const invalidHeight = el.querySelector('input[data-kind="height"][aria-invalid="true"]');
      const ready = h.transfer && !invalidHeight;
      const validEmitter = Object.hasOwn(emitters, s.emitter) && ['35', '55'].includes(s.supply);
      const set = (key, html) => {
        el.querySelector('#' + key).innerHTML = html;
      };
      set(
        'geometrySummary',
        'Dom: <b>' +
          val(r.area, 'm²') +
          '</b> · Kubatura: <b>' +
          val(invalidHeight ? null : r.volume, 'm³') +
          '</b><br>Okna: ' +
          val(r.count, 'szt.') +
          ' · ' +
          val(r.windowsArea, 'm²') +
          ' · Drzwi: ' +
          val(r.doorArea, 'm²'),
      );
      set(
        'wallSummary',
        r.conflict
          ? 'Otwory przekraczają pole ścian na kondygnacji. Sprawdź wymiary.'
          : 'Ściany netto: <b>' +
              val(r.wallArea, 'm²') +
              '</b> · U ściany: <b>' +
              val(r.wallU, 'W/(m²·K)', 3) +
              '</b>',
      );
      const result = ready ? val(h.kw, 'kW') : '—';
      const missing = [...h.missing];
      if (!r.area || r.area > 50000) missing.unshift('powierzchnia ogrzewana');
      if (!r.wallU) missing.unshift('mur i izolacja');
      if (invalidHeight) missing.unshift('wysokość');
      if (r.conflict) missing.unshift('pole otworów');
      const power = n('checkOutput', s.checkOutput);
      const status =
        ready && validEmitter && power !== null
          ? note(
              (power >= h.kw ? 'Nadwyżka' : 'Niedobór') +
                ' mocy w podanym punkcie: ' +
                val(Math.abs(power - h.kw), 'kW') +
                ' (tylko CO).',
              power < h.kw,
            )
          : '';
      set(
        'buildingResults',
        card(
          'Bilans domu',
          'Jedna strefa ogrzewana · wynik wstępny',
          '<div class="th-primary"><span>Moc CO' +
            (h.outside !== null ? ' przy ' + dec(h.outside) + ' °C' : '') +
            '</span><b>' +
            result +
            '</b></div>' +
            (ready
              ? ''
              : note(
                  'Sprawdź dane: ' + ([...new Set(missing)].join(', ') || 'zakres obliczeń') + '.',
                  true,
                )) +
            line('Powierzchnia ogrzewana', val(r.area, 'm²')) +
            line('Strumień po odzysku i infiltracji', val(invalidHeight ? null : r.air, 'm³/h')) +
            (ready
              ? chart(h.ht, h.hv, 'Przenikanie', 'Wentylacja', 'W/K') +
                line('Moc na m²', val(h.specific, 'W/m²'))
              : '') +
            line('Energia na CO z dokumentacji', val(h.yearly, 'kWh/rok', 0)) +
            status +
            '<div class="en-divider"></div><h3>Ciepła woda</h3>' +
            line('Średni pobór', val(w.daily, 'l/dobę', 1)) +
            line('Energia na CWU', val(w.annual, 'kWh/rok', 0)) +
            line('Zasobnik do sprawdzenia', val(w.tank, 'l', 0)) +
            (w.daily !== null && w.annual === null
              ? note('Temperatura w punkcie poboru musi być wyższa niż temperatura zimnej wody.', true)
              : '') +
            (w.tank && s.bath === 'yes' && n('tubLitres', s.tubLitres) > w.tank
              ? note(
                  'Pobór na kąpiel przekracza pojemność zbiornika. Sprawdź ilość dostępnej wody po zmieszaniu.',
                  true,
                )
              : '') +
            (ready && !validEmitter
              ? note('Wybierz odbiorniki i punkt pracy do porównania z pompą.', true)
              : '') +
            (ready && validEmitter
              ? '<div class="en-actions">' +
                act('autoSize', 'Dobierz pompę', 'en-main') +
                act('sendHeat', 'Przenieś CO do pompy', 'en-quiet') +
                (w.annual !== null && w.annual <= 1e7
                  ? act('sendBoth', 'Przenieś CO i CWU', 'en-quiet')
                  : '') +
                '</div><p class="en-sub">Przeniesiesz obciążenia dla −7, +2 i +7 °C oraz wybrane zasilanie. Roczne CO zastąpimy tylko po podaniu wskaźnika. CWU jest osobnym bilansem energii.</p>'
              : '') +
            note(
              'Wynik nie zastępuje OZC ani doboru pompy. Nie doliczono mocy na przygotowanie CWU do mocy CO.',
            ),
          'en-output',
        ),
      );
    }
    function draw() {
      el.innerHTML =
        '<div class="en-shell en-heat">' +
        heading(
          'plot',
          'Dom i pompa ciepła',
          'Oblicz straty dla całego domu. Wybierz sposób wprowadzania danych.',
        ) +
        '<div class="house-tabs"><button type="button" aria-pressed="true">Z wymiarów domu</button><button type="button" data-en-do="manual">Gotowe współczynniki U</button></div>' +
        '<div class="building-grid en-grid"><div>' +
        renderInputs() +
        '</div><div class="home-out" id="buildingResults" aria-live="polite"></div></div>' +
        methods(
          'Ściany netto = suma długości ścian zewnętrznych × wysokość na każdej kondygnacji, pomniejszona o okna i drzwi. U = 1 / (0,13 + d muru / λ muru + d izolacji / λ izolacji + 0,04), grubości w metrach. To model jednorodny bez korekt łączników. Strumień efektywny = kubatura × [wymiana × (1 − odzysk) + infiltracja]. Moc CO = (Σ AU + mostki + grunt + 0,34 × strumień) × różnica temperatur / 1000. Energia CWU = 4,18 × litry/dobę × różnica temperatur × 365 / 3600, bez strat zasobnika i cyrkulacji.',
          link(
            'https://kurtz.zut.edu.pl/fileadmin/BE/Przyklady_obliczen_1.pdf#page=2',
            'ZUT · opór cieplny',
          ) +
            link(
              'https://www.bathnes.gov.uk/sites/default/files/2024-12/Version%202%20SAP%20adjustment%20methodology%20final.pdf#page=26',
              'SAP · wentylacja',
            ) +
            link(
              'https://data.london.gov.uk/download/2l1l3/fc721bf8-5a9c-4744-a79c-bb9638d5baac/Revised%20Energy%20Strategy.pdf#page=42',
              'SAP · energia CWU',
            ),
        ) +
        '</div>';
      refresh();
    }
    draw();
    el.oninput = (e) => {
      const input = e.target,
        { house: key, kind } = input.dataset;
      if (!key || current !== p) return;
      const v = n(kind, input.value);
      const invalid = v === null && (kind === 'height' || !!input.value.trim());
      input.setAttribute('aria-invalid', String(invalid));
      if (kind === 'height') {
        if (!invalid) levels[Number(key.slice(6))].height = v;
        input.onblur = () => {
          if (input.getAttribute('aria-invalid') === 'true') {
            input.value = PointEdit.display(Levels.height(levels[Number(key.slice(6))]));
            input.setAttribute('aria-invalid', 'false');
            refresh();
            notify('Wysokość musi mieć od 0,5 do 20 m. Przywrócono ostatnią poprawną wartość.');
          }
        };
      } else s[key] = input.value;
      p.house = s;
      refresh();
      persist();
    };
    el.onchange = (e) => {
      const k = e.target.dataset.select;
      if (!k || current !== p) return;
      s[k] = e.target.value;
      if (k === 'emitter') s.supply = { floor: '35', radiators: '55' }[s.emitter] || '';
      p.house = s;
      persist();
      draw();
    };
    el.onclick = (e) => {
      const action = e.target.closest('button[data-en-do]')?.dataset.enDo;
      if (!action || p !== current) return;
      if (action === 'autoSize') {
        p.sizing = { ...(p.sizing || Design.pumpDefaults(p)), source: 'house', supply: s.supply };
        persist();
        navigate('sizing');
        return;
      }
      if (action === 'manual') {
        p.heatMode = 'manual';
        persist();
        navigate('heat');
        return;
      }
      if (['sendHeat', 'sendBoth'].includes(action) && transfer(p, s, energy.pump, action === 'sendBoth')) {
        p.energy = energy;
        persist();
        navigate('pump');
        notify('Wczytano obciążenia z bilansu domu.');
      }
    };
  }
  return { calculate, hotWater, render, transfer, pumpNote };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = House;
