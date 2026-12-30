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
                  f(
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
              'Od ścian odejmij okna i drzwi. Wspólną ścianę lub strop między pokojami wpisz tylko raz. Dla gruntu podaj U efektywne po korektach do zewnętrznej różnicy temperatur.',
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
              grid(
                f(s, 'outside', 'Temperatura zewnętrzna', '°C'),
                f(s, 'recovery', 'Odzysk zimą · 0 bez odzysku', '%'),
              ) +
                sub(
                  'Sprawdź ogrzewany metraż każdego piętra. Dla nieogrzewanego wpisz 0. Dane początkowe pochodzą z zakładki „Straty ciepła”.',
                ) +
                grid(...levels.map((l, i) => f(s.targets, i, safe(Levels.name(l)), 'm²', 'target' + i))),
            ) +
            box('Dane pokoju', roomForm(rooms[index]), 'st-editor') +
            '</div><div class="st-stack"><div id="roomTotal" aria-live="polite"></div><div id="roomList"></div></div></div>' +
            '<div id="roomReport"></div>' +
            box(
              'Zakres obliczeń',
              sub(
                'Bilans stacjonarny. Przenikanie liczymy jako Σ(A × U × ΔT), mostki jako Σ(ψ × L × ΔT) + Σ(χ × ΔT). Wentylacja mechaniczna to 0,34 × [V̇ × (1 − η) + n × kubatura] × ΔT. Odzysk dotyczy powietrza zewnętrznego, przepływy między pokojami nie są wyznaczane. Dogrzewanie liczymy jednocześnie we wszystkich pokojach. Przegrody wspólne bilansujemy po obu stronach. Ujemną moc odbiornika ograniczamy do zera.',
              ) +
                sub(
                  'Do weryfikacji projektanta pozostają warunki klimatyczne, efektywne straty do gruntu, mostki, strumienie powietrza i dogrzewanie. Kalkulator nie poświadcza zgodności z PN-EN 12831-1 ani jej załącznikiem krajowym.',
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
              tx('part' + i, v(b.rows[index].parts.find((part) => part.j === i)?.watts, 'W', 1));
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
          if (k === 'kind') {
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
                ['Temperatura zewnętrzna °C', b.outside],
                ['Odzysk %', Design.num(s.recovery)],
                columns,
                ...b.rows.map(record),
                ['Moc budynku kW', b.kw],
                [],
                ['Pokój', 'Rodzaj wentylacji', 'Efektywny strumień m³/h', 'Infiltracja 1/h'],
                ...b.rows.map((a, i) => [
                  a.name,
                  rooms[i].vent === 'natural' ? 'Naturalna' : 'Mechaniczna',
                  a.effective,
                  a.rate,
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
                  a.parts.map(({ j, watts }) => {
                    const part = rooms[i].parts[j];
                    return [
                      a.name,
                      Design.names[part.kind],
                      part.kind === 'point' ? 1 : Design.num(part.size),
                      Design.num(part.u),
                      part.kind === 'zone'
                        ? Design.num(part.to)
                        : part.kind === 'inside'
                          ? b.rows.find((row) => row.id === part.peer).temp
                          : b.outside,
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
            for (const x of rooms) x.parts = x.parts.filter((a) => a.kind !== 'inside' || a.peer !== r.id);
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
