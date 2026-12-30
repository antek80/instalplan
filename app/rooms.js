const Rooms = (() => {
  const { value: v, flag, grid, box, sub, stat, hero, btn, actions, ref, table, csv } = Study;
  function render(el) {
    Study.mount(
      el,
      'plot',
      'OZC pomieszczeń',
      'Wprowadź przegrody i przepływy dla każdego pomieszczenia. Wyniki w watach i kilowatach.',
      ({ p, field: f, choice, draw, save }) => {
        const levels = Levels.all(p),
          s = p.ozc || Design.defaults(p),
          rooms = s.rooms;
        let index = 0;
        for (let i = s.targets.length; i < levels.length; i++) s.targets.push(p.house?.['area' + i] ?? '');
        const floorNames = Object.fromEntries(levels.map((l, i) => [i, Levels.name(l)]));

        const baseU = (k) =>
          ({
            wall: House.calculate(p).wallU,
            window: p.house?.windowsU,
            door: p.house?.doorU,
            roof: p.house?.roofU,
          })[k];
        const climate = {
          '': 'Własne temperatury',
          ...Object.fromEntries(
            Object.entries(Design.climates).map(([z, [t]]) => [z, 'Strefa ' + z + ' · ' + t + ' °C']),
          ),
        };
        function slabForm() {
          if (!rooms.some((r) => r.parts.some((a) => a.kind === 'slab'))) return '';
          return box(
            'Płyta na gruncie',
            sub(
              'Jedna wspólna płyta. Pole obliczamy z powierzchni oznaczonych „Grunt · z geometrii płyty”. Podaj obwód odsłonięty, opór warstw bez oporów powierzchniowych oraz parametry gruntu z projektu.',
            ) +
              grid(
                f(s, 'perimeter', 'Obwód zewnętrzny', 'm'),
                f(s, 'thickness', 'Grubość ściany', 'cm'),
                f(s, 'soil', 'λ gruntu', 'W/(m·K)'),
                f(s, 'resistance', 'Opór warstw R', 'm²K/W'),
                f(s, 'depth', 'Zagłębienie', 'm'),
                f(s, 'edge', 'Mostek krawędzi ψ', 'W/(m·K)'),
                f(s, 'water', 'Korekta wód gruntowych'),
                f(s, 'variation', 'Korekta sezonowa'),
              ) +
              sub(
                'Dla posadzki na poziomie terenu wpisz 0 m. Mostek krawędzi wpisz tylko raz. Współczynniki 1 oznaczają brak korekt. Ściany piwnicy rozlicz oddzielnie. Parametry wymagają potwierdzenia.',
              ) +
              '<div id="slabResult"></div>',
          );
        }
        function layers(a, i) {
          const method = choice(
            a,
            'uMode',
            'Przenikanie',
            { '': 'Gotowe U', layers: 'Oblicz z warstw' },
            'mode' + i,
          );
          if (a.uMode !== 'layers') return method + f(a, 'u', 'U', 'W/(m²·K)', 'u' + i);
          return (
            method +
            grid(f(a, 'rsi', 'Rsi', 'm²K/W', 'rsi' + i), f(a, 'rse', 'Rse', 'm²K/W', 'rse' + i)) +
            sub('Podaj grubość i λ dla każdej warstwy jednorodnej. Pozostałe pary zostaw puste.') +
            [1, 2, 3, 4, 5]
              .map((n) =>
                grid(
                  f(a, 'cm' + n, 'Warstwa ' + n, 'cm', 'cm' + i + '_' + n),
                  f(a, 'lambda' + n, 'λ', 'W/(m·K)', 'lambda' + i + '_' + n),
                ),
              )
              .join('') +
            f(a, 'correction', 'Poprawka ΔU', 'W/(m²·K)', 'correction' + i)
          );
        }

        function roomForm(r) {
          if (!r)
            return (
              sub(
                'Zacznij od pierwszego ogrzewanego pomieszczenia. Wartości U z formularza domu zostaną skopiowane przy dodaniu przegrody.',
              ) + actions(btn('add', '+ Dodaj pomieszczenie', true))
            );
          const peers = {
            '': 'Wybierz pokój',
            ...Object.fromEntries(
              rooms.filter((x) => x !== r).map((x) => [x.id, x.name + ' · ' + floorNames[x.level]]),
            ),
          };
          const parts = r.parts
            .map((a, i) => {
              const k = a.kind;
              return (
                '<div class="st-part"><div class="st-between"><b>Pozycja ' +
                (i + 1) +
                ' <span id="part' +
                i +
                '"></span></b>' +
                btn('remove-' + i, 'Usuń') +
                '</div>' +
                grid(
                  choice(a, 'kind', 'Rodzaj', Design.names, 'kind' + i),
                  k === 'point'
                    ? ''
                    : f(
                        a,
                        'size',
                        k === 'bridge' ? 'Długość' : 'Pole netto',
                        k === 'bridge' ? 'm' : 'm²',
                        'size' + i,
                      ),
                  k === 'slab'
                    ? sub('Parametry wspólnej płyty ustawisz nad danymi pokoju.')
                    : ['wall', 'roof', 'floor', 'inside', 'zone'].includes(k)
                      ? layers(a, i)
                      : f(
                          a,
                          'u',
                          k === 'point' ? 'χ' : k === 'bridge' ? 'ψ' : k === 'ground' ? 'U efektywne' : 'U',
                          k === 'point' ? 'W/K' : k === 'bridge' ? 'W/(m·K)' : 'W/(m²·K)',
                          'u' + i,
                        ),
                  k === 'zone'
                    ? f(a, 'to', 'Temperatura strefy', '°C', 'to' + i)
                    : k === 'inside'
                      ? choice(a, 'peer', 'Drugi pokój', peers, 'peer' + i)
                      : '',
                ) +
                '</div>'
              );
            })
            .join('');
          return (
            '<div class="st-between"><b>Pomieszczenie ' +
            (index + 1) +
            ' z ' +
            rooms.length +
            '</b>' +
            actions(btn('clone', 'Powiel'), btn('drop', 'Usuń pokój')) +
            '</div>' +
            grid(
              f(r, 'name', 'Nazwa', '', 'roomName', true),
              choice(r, 'level', 'Kondygnacja', floorNames),
              f(r, 'temp', 'Temperatura', '°C'),
            ) +
            grid(
              f(r, 'area', 'Powierzchnia', 'm²'),
              f(r, 'height', 'Wysokość · domyślnie ' + v(Levels.height(levels[r.level]), 'm'), 'm'),
              f(r, 'boost', 'Dogrzewanie po przerwie', 'W/m²'),
            ) +
            grid(
              choice(r, 'vent', 'Wentylacja', { mechanical: 'Mechaniczna', natural: 'Naturalna' }),
              choice(r, 'infiltration', 'Infiltracja', {
                direct: 'Krotność w projekcie',
                n50: 'Z próby szczelności n50',
              }),
            ) +
            grid(
              f(
                r,
                'flow',
                r.vent === 'natural' ? 'Wymagana wymiana minimalna' : 'Powietrze zewnętrzne przed odzyskiem',
                'm³/h',
              ),
              r.infiltration === 'n50'
                ? f(r, 'n50', 'Szczelność n50', '1/h') +
                    grid(f(r, 'shield', 'Osłonięcie e', ''), f(r, 'eps', 'Wsp. wysokości ε', ''))
                : f(r, 'leak', 'Infiltracja', '1/h'),
            ) +
            (r.vent === 'mechanical' && rooms.length > 1
              ? grid(
                  choice(r, 'airFrom', 'Dopływ z pokoju', { ...peers, '': 'Brak transferu' }),
                  r.airFrom ? f(r, 'transferFlow', 'Strumień z pokoju', 'm³/h') : '',
                ) + sub('Wpisz powietrze transferowe osobno, bez doliczania go do nawiewu zewnętrznego.')
              : '') +
            (r.infiltration === 'n50'
              ? sub(
                  'Metoda z materiałów PWr (2006). Infiltracja = 2 × n50 × e × ε. Podaj współczynniki z projektu.',
                )
              : '') +
            sub(
              (r.vent === 'natural'
                ? 'Dla wentylacji naturalnej liczymy większy z dwóch strumieni, minimalnego i infiltracji. Odzysk nie działa.'
                : 'Odzysk dotyczy tylko wentylacji mechanicznej. Wpisz infiltrację nieuwzględnioną w pozostałych danych.') +
                ' Przy ciągłym ogrzewaniu dogrzewanie wynosi 0 W/m².',
            ) +
            '<h4>Przegrody i mostki</h4>' +
            sub(
              'Od ścian odejmij okna i drzwi. Wspólną ścianę lub strop między pokojami wpisz tylko raz. Dla gruntu wybierz gotowe U efektywne lub obliczenia z geometrii wspólnej płyty.',
            ) +
            parts +
            actions(
              btn('part', '+ Przegroda', true),
              btn('bridge', '+ Mostek'),
              btn('add', '+ Pomieszczenie'),
            )
          );
        }
        function main() {
          return (
            '<div class="st-cols"><div class="st-stack">' +
            box(
              'Warunki projektowe',
              sub(
                'Bilans projektowy do weryfikacji. Pełnej zgodności z PN-EN 12831-1 i polskim załącznikiem nie potwierdzono.',
              ) +
                choice(s, 'climate', 'Strefa klimatyczna w Polsce', climate) +
                grid(
                  f(s, 'mean', 'Średnia roczna do gruntu', '°C'),
                  f(s, 'location', 'Miejscowość lub stacja', '', 'location', true),
                ) +
                sub(
                  'Wybór strefy wstawia wartości orientacyjne. Sprawdź lokalizację na mapie i dostosuj temperatury do projektu.',
                ) +
                ref(
                  'https://www.viessmann.edu.pl/wp-content/uploads/GE__AJT_13_05_2026.pdf#page=63',
                  'Mapa stref',
                ) +
                grid(
                  f(s, 'outside', 'Temperatura zewnętrzna', '°C'),
                  f(s, 'recovery', 'Odzysk zimą · 0 bez odzysku', '%'),
                ) +
                sub(
                  'Sprawdź ogrzewany metraż każdego piętra. Dla nieogrzewanego wpisz 0. Dane początkowe pochodzą z zakładki „Straty ciepła”.',
                ) +
                grid(...levels.map((l, i) => f(s.targets, i, safe(Levels.name(l)), 'm²', 'target' + i))),
            ) +
            slabForm() +
            box('Dane pokoju', roomForm(rooms[index]), 'st-editor') +
            '</div><div class="st-stack"><div id="roomTotal" aria-live="polite"></div><div id="roomList"></div></div></div>' +
            '<div id="roomReport"></div>' +
            box(
              'Zakres obliczeń',
              sub(
                'Bilans stacjonarny. Przenikanie liczymy jako Σ(A × U × ΔT), mostki jako Σ(ψ × L × ΔT) + Σ(χ × ΔT). Wentylacja mechaniczna to 0,34 × [V̇ × (1 − η) + n × kubatura] × ΔT. Odzysk dotyczy powietrza zewnętrznego, transfery między pokojami dodają 0,34 × V̇ × różnica temperatur w pokoju odbierającym. Dogrzewanie liczymy jednocześnie we wszystkich pokojach. Przegrody wspólne bilansujemy po obu stronach. Ujemną moc odbiornika ograniczamy do zera.',
              ) +
                sub(
                  'Do weryfikacji projektanta pozostają warunki klimatyczne, efektywne straty do gruntu, mostki, strumienie powietrza i dogrzewanie. Kalkulator nie poświadcza zgodności z PN-EN 12831-1 ani jej załącznikiem krajowym.',
                ) +
                sub(
                  'Grunt: B′ = 2A/P. Straty wynikają z U płyty, korekt wód i sezonu oraz różnicy między temperaturą pokoju a średnią roczną. U z warstw = 1/(Rsi + Σd/λ + Rse) + ΔU.',
                ) +
                ref(
                  'https://www.users.fs.cvut.cz/~zmrhavla/EE/07_EE_Heating_Load.pdf#page=33',
                  'ČVUT · przenikanie do gruntu',
                ) +
                ref(
                  'https://ios.edu.pl/wp-content/uploads/2018/02/WIELOWARIANTOWA-ANALIZA.pdf#page=56',
                  'IOŚ · parametry stref',
                ) +
                ref('https://sklep.pkn.pl/pn-en-12831-1-2017-08e.html', 'PKN · zakres normy') +
                ' · ' +
                ref(
                  'https://wis.pwr.edu.pl/d/TGBUXFA1dbQ1kAERqX08TEEYEUXJuCx8NBzFDHUQDAz0GFUB4SBs_RQpZEHpSVwFPFh5Rcm4dAUBFZxFuDxNYd1IDTzY/cw_2_straty_ciepla_9.pdf',
                  'PWr · składowe strat (wydanie 2006)',
                ),
            )
          );
        }
        const columns = [
          'Pomieszczenie',
          'Piętro',
          'm²',
          'm³',
          '°C',
          'Przenikanie W',
          'Mostki W',
          'Wymiana wewn. W',
          'Powietrze W',
          'Dogrzewanie W',
          'Odbiornik W',
        ];
        function record(a) {
          return [
            a.name,
            floorNames[a.level],
            a.area,
            a.volume,
            a.temp,
            a.fabric,
            a.bridge,
            a.internal,
            a.air,
            a.extra,
            a.watts,
          ];
        }
        function refresh() {
          const b = Design.balance(p, s),
            ok = b.kw !== null;
          if ($('slabResult'))
            $('slabResult').innerHTML = b.slab
              ? stat('Powierzchnia płyty', v(b.slab.area, 'm²')) +
                stat('Wymiar B′', v(b.slab.B, 'm')) +
                stat('U gruntu', v(b.slab.ug, 'W/(m²·K)', 3)) +
                stat('Po korektach do średniej rocznej', v(b.slab.u, 'W/(m²·K)', 3))
              : flag('Uzupełnij dane płyty.');
          $('roomTotal').innerHTML = box(
            'Obciążenie cieplne',
            hero('CO przy ' + v(b.outside, '°C'), v(b.kw, 'kW', 3)) +
              b.floors
                .map((a) =>
                  stat(
                    safe(a.name),
                    v(a.area) + ' / ' + v(a.target, 'm²') + (ok ? ' · ' + v(a.watts, 'W', 1) : ''),
                  ),
                )
                .join('') +
              (ok
                ? stat('Straty przez przegrody', v(b.fabric, 'W', 1)) +
                  stat('Mostki', v(b.bridge, 'W', 1)) +
                  stat('Wentylacja i infiltracja', v(b.air, 'W', 1)) +
                  stat('Dogrzewanie', v(b.extra, 'W', 1)) +
                  stat('Moc jednostkowa', v((1000 * b.kw) / b.area, 'W/m²', 1)) +
                  actions(btn('rank', 'Dobierz pompę', true), btn('csv', 'Pobierz CSV'))
                : flag(b.errors.slice(0, 5).map(safe).join('<br>'))),
          );
          $('roomList').innerHTML = box(
            'Pomieszczenia · ' + rooms.length,
            b.rows
              .map(
                (a, i) =>
                  '<button type="button" class="st-room" aria-pressed="' +
                  (i === index) +
                  '" data-study="select-' +
                  i +
                  '"><span>' +
                  safe(a.name) +
                  '<small>' +
                  safe(floorNames[a.level]) +
                  ' · ' +
                  v(a.area, 'm²') +
                  '</small></span><b>' +
                  v(a.watts, 'W', 1) +
                  '</b></button>',
              )
              .join('') +
              (ok ? '' : sub('Wartości w pokojach są częściowe do czasu uzupełnienia całego domu.')) +
              actions(btn('add', '+ Dodaj pokój')),
          );
          if (rooms[index])
            rooms[index].parts.forEach((a, i) => {
              const pos = b.rows[index].parts.find((part) => part.j === i);
              tx(
                'part' + i,
                v(pos?.watts, 'W', 1) + (a.uMode === 'layers' ? ' · U = ' + v(pos?.u, 'W/(m²·K)', 3) : ''),
              );
            });
          $('roomReport').innerHTML = ok
            ? box(
                'Bilans pomieszczeń',
                table(
                  columns,
                  b.rows.map((a) => record(a).map((x) => (typeof x === 'number' ? v(x, '', 2) : safe(x)))),
                ) +
                  sub(
                    'Wymiana wewnętrzna ma przeciwne znaki po każdej stronie przegrody. Moc budynku pomija ten przepływ.',
                  ),
              )
            : '';
        }
        function changed(o, k) {
          if (k === 'climate' && Object.hasOwn(Design.climates, s.climate))
            [s.outside, s.mean] = Design.climates[s.climate];
          if (k === 'outside' || k === 'mean') {
            s.climate = '';
            el.querySelector('[data-field=climate]').value = '';
          }
          if (k === 'vent' && o.vent === 'natural') o.airFrom = '';
          if (k === 'uMode' && o.uMode === 'layers') {
            o.rsi ??= o.kind === 'roof' ? 0.1 : o.kind === 'floor' ? 0.17 : 0.13;
            o.rse ??= o.kind === 'inside' ? 0.13 : 0.04;
            o.correction ??= 0;
          }
          if (k === 'kind') {
            o.uMode = '';
            if (o.kind === 'slab') {
              s.perimeter ??= p.house?.perimeter0 ?? '';
              s.thickness ??= p.house?.wall ?? '';
              s.depth ??= 0;
              s.edge ??= 0;
              s.water ??= 1;
              s.variation ??= 1;
            }
            const u = baseU(o.kind);
            o.u = u == null ? '' : String(Math.round(Number(String(u).replace(',', '.')) * 1e6) / 1e6);
            o.size = '';
            o.to = '';
            o.peer = '';
          }
          if (k === 'level') o.level = Number(o.level);
        }
        function click(key) {
          const [act, n] = key.split('-'),
            r = rooms[index];
          if (act === 'rank') {
            p.sizing = { ...(p.sizing || Design.pumpDefaults(p)), source: 'rooms' };
            save();
            navigate('sizing');
            return;
          }
          if (act === 'csv') {
            const b = Design.balance(p, s);
            if (b.kw !== null)
              csv('OZC', [
                ['Stacja', s.location, 'Strefa', s.climate, 'Średnia roczna °C', s.mean],
                ...(b.slab
                  ? [['Płyta m²', b.slab.area, 'B′ m', b.slab.B, 'Ug', b.slab.ug, 'U po korektach', b.slab.u]]
                  : []),
                ['Temperatura zewnętrzna °C', b.outside],
                ['Odzysk %', Design.num(s.recovery)],
                columns,
                ...b.rows.map(record),
                ['Moc budynku kW', b.kw],
                [],
                [
                  'Pokój',
                  'Rodzaj wentylacji',
                  'Efektywny strumień m³/h',
                  'Infiltracja 1/h',
                  'Transfer z pokoju',
                  'm³/h',
                  'W transferu',
                ],
                ...b.rows.map((a, i) => [
                  a.name,
                  rooms[i].vent === 'natural' ? 'Naturalna' : 'Mechaniczna',
                  a.effective,
                  a.rate,
                  rooms.find((r) => r.id === rooms[i].airFrom)?.name || '',
                  rooms[i].airFrom ? Design.num(rooms[i].transferFlow) : 0,
                  a.transfer,
                ]),
                [],
                [
                  'Pokój',
                  'Przegroda',
                  'Ilość m², m lub szt.',
                  'U, ψ lub χ',
                  'Temperatura po drugiej stronie °C',
                  'W',
                ],
                ...b.rows.flatMap((a, i) =>
                  a.parts.map(({ j, watts, u, to }) => {
                    const part = rooms[i].parts[j];
                    return [
                      a.name,
                      Design.names[part.kind],
                      part.kind === 'point' ? 1 : Design.num(part.size),
                      u,
                      to,
                      watts,
                    ];
                  }),
                ),
              ]);
            return;
          }
          if (act === 'add' || act === 'clone') {
            if (rooms.length >= 300) return notify('Limit 300 pomieszczeń.');
            const room =
              act === 'clone'
                ? {
                    ...structuredClone(r),
                    airFrom: '',
                    name: r.name.slice(0, 60) + ' (kopia)',
                    parts: structuredClone(r.parts.filter((x) => x.kind !== 'inside')),
                  }
                : {
                    name: 'Pokój ' + (rooms.length + 1),
                    level: r?.level ?? Levels.index(p),
                    vent: 'mechanical',
                    infiltration: 'direct',
                    temp: p.house?.inside ?? '20',
                    area: '',
                    height: '',
                    flow: '',
                    leak: '',
                    boost: '0',
                    parts: [],
                  };
            room.id = uid();
            rooms.push(room);
            index = rooms.length - 1;
          } else if (act === 'drop') {
            if (!confirm('Usunąć pokój i jego wspólne przegrody?')) return;
            rooms.splice(index, 1);
            for (const x of rooms) {
              x.parts = x.parts.filter((a) => a.kind !== 'inside' || a.peer !== r.id);
              if (x.airFrom === r.id) x.airFrom = '';
            }
            index = Math.max(0, index - 1);
          } else if (act === 'part' || act === 'bridge') {
            if (r.parts.length >= 250) return notify('Limit 250 pozycji na pokój.');
            const part = { kind: act === 'bridge' ? 'bridge' : 'wall' };
            changed(part, 'kind');
            r.parts.push(part);
          } else if (act === 'remove') r.parts.splice(Number(n), 1);
          else if (act === 'select') index = Number(n);
          save();
          draw();
          if (act === 'part' || act === 'bridge')
            [...el.querySelectorAll('.st-part')].at(-1)?.scrollIntoView({ block: 'nearest' });
          else if (['add', 'clone', 'select'].includes(act))
            el.querySelector('.st-editor').scrollIntoView({ block: 'nearest' });
        }
        return { main, refresh, changed, click, commit: () => (p.ozc = s) };
      },
    );
  }
  return { render };
})();
