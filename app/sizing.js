const Sizing = (() => {
  const { value: v, flag, grid, box, sub, stat, hero, btn, actions, ref, table } = Study;
  function render(el) {
    Study.mount(
      el,
      'pump',
      'Automatyczny dobór pompy',
      'Porównanie mocy grzewczej przy projektowej temperaturze powietrza i zadanej temperaturze wody.',
      ({ p, field: f, choice, draw, save }) => {
        const s = p.sizing || Design.pumpDefaults(p),
          sources = {
            rooms: 'OZC pomieszczeń',
            house: 'Z wymiarów domu',
            heat: 'Gotowe współczynniki U',
            direct: 'Moc z projektu OZC',
          },
          phases = { 1: '1 faza', 3: '3 fazy' },
          supply = { 35: 'W35 · 35 °C', 55: 'W55 · 55 °C' };
        function main() {
          return (
            '<div class="st-cols"><div class="st-stack">' +
            box(
              'Warunki doboru',
              choice(s, 'source', 'Źródło obciążenia CO', sources) +
                (s.source === 'direct'
                  ? grid(
                      f(s, 'power', 'Moc CO z projektu', 'kW'),
                      f(s, 'temp', 'Temperatura zewnętrzna', '°C'),
                    )
                  : actions(btn('edit', 'Otwórz dane obliczeń'))) +
                grid(
                  choice(s, 'supply', 'Zasilanie instalacji', supply),
                  choice(s, 'phase', 'Zasilanie elektryczne', { any: 'Wszystkie', ...phases }),
                ) +
                grid(f(s, 'reserve', 'Zapas mocy CO', '%'), f(s, 'extra', 'Dodatkowa moc', 'kW')) +
                choice(s, 'dhw', 'Przygotowanie ciepłej wody', {
                  off: 'Tylko CO lub ręczny dodatek',
                  auto: 'CO i CWU z danych domu',
                }) +
                (s.dhw === 'auto'
                  ? grid(
                      f(s, 'hours', 'Czas pracy na CWU', 'h/dobę'),
                      f(s, 'storage', 'Temperatura zasobnika', '°C'),
                      f(s, 'loss', 'Straty zasobnika i cyrkulacji', '%'),
                    ) +
                    sub(
                      'Uzupełnij pobór w „Stratach ciepła”. CO pracuje przez pozostałe godziny doby. Moc CWU sprawdzamy osobno przy W55 dla zasobnika poniżej 55 °C. Nie dodawaj ponownie CWU w polu dodatkowej mocy.',
                    ) +
                    actions(btn('water', 'Otwórz dane CWU'))
                  : sub(
                      'Cel CO = obciążenie × (1 + zapas) + dodatkowa moc. Dla samego CO możesz zostawić oba pola na 0.',
                    )),
            ) +
            '</div><div id="winner" aria-live="polite"></div></div><div id="candidates"></div>' +
            box(
              'Własne modele · ' + s.own.length,
              sub(
                'Możesz porównać urządzenia innych producentów. Wpisz wartości z karty dla dokładnie tej samej pary temperatur. Zmiana warunków wyłączy niepasujący wpis.',
              ) +
                s.own
                  .map(
                    (m, i) =>
                      '<div class="st-part"><div class="st-between"><b>Karta ' +
                      (i + 1) +
                      '</b>' +
                      btn('drop-' + i, 'Usuń') +
                      '</div>' +
                      grid(
                        f(m, 'name', 'Producent i model', '', 'model' + i, true),
                        choice(m, 'phase', 'Prąd', phases, 'phase' + i),
                      ) +
                      grid(
                        f(m, 'temp', 'Powietrze', '°C', 'temp' + i),
                        choice(m, 'supply', 'Woda', supply, 'supply' + i),
                        f(m, 'output', 'Moc CO', 'kW', 'output' + i),
                        f(m, 'cop', 'COP', '', 'cop' + i),
                        s.dhw === 'auto'
                          ? f(m, 'dhwPower', 'Moc przy W55 i tej samej temperaturze', 'kW', 'dhwPower' + i)
                          : '',
                      ) +
                      '</div>',
                  )
                  .join('') +
                actions(btn('add', '+ Własna pompa')),
            ) +
            box(
              'Jak czytać wynik',
              sub(
                'Wybieramy najmniejszą moc pokrywającą cel w jednym punkcie pracy. Przy remisie pierwszeństwo ma wyższy COP. Porównanie zakłada pokrycie całej mocy bez grzałki. Nie weryfikuje minimalnej modulacji, taktowania, hałasu, defrostu, dostępności modelu ani czasu ładowania przez konkretną wężownicę. Przed zakupem sprawdź kartę, instalację i dobór z projektantem.',
              ) +
                sub(
                  'Aquarea J, K, L i M. Tabele W35 i W55 od −20 do +7 °C, wybrane jednostki od −25 °C. Pomiędzy punktami interpolacja liniowa, poza zakresem tylko własna karta.',
                ) +
                ref(
                  'https://www.panasonicproclub.com/uploads/LT/catalogues/AQUAREA_GEN_26_LR.pdf#page=123',
                  'Panasonic 2026 · s. 123, 126–127, 129–131',
                ),
            )
          );
        }
        function refresh() {
          const a = Design.ranking(p, s),
            w = a.winner;
          const name = w ? safe(w.name) : 'Brak dopasowania';
          const saved = p.energy?.pump;
          $('winner').innerHTML = box(
            'Wynik doboru',
            hero('Cel przy ' + v(a.outside, '°C') + ' / W' + safe(s.supply), v(a.target, 'kW', 3)) +
              stat('Obciążenie CO', v(a.kw, 'kW', 3)) +
              (s.dhw === 'auto'
                ? a.water.add === null
                  ? flag('Sprawdź dane CWU, temperaturę zasobnika i godziny pracy.')
                  : stat('Energia CWU z uwzględnieniem strat', v(a.water.energy, 'kWh/dobę')) +
                    stat('Dostępna woda po zmieszaniu', v(a.water.litres, 'l')) +
                    stat('Wymagana moc CWU', v(a.water.power, 'kW', 3)) +
                    stat('Zwiększenie mocy CO na czas przerwy', v(a.water.add, 'kW', 3)) +
                    (w ? stat('Moc pompy przy W55', v(w.hot, 'kW', 3)) : '')
                : '') +
              (w
                ? '<h4>' +
                  name +
                  '</h4>' +
                  stat('Moc grzewcza', v(w.capacity, 'kW', 3)) +
                  (w.data
                    ? '<details><summary>Sprawdź punkty pracy</summary>' +
                      table(
                        ['Powietrze', 'Moc W35', 'COP', 'Moc W55', 'COP'],
                        w.data.map(([t, h, c, h55, c55]) => [
                          v(t, '°C'),
                          v(h, 'kW'),
                          v(c),
                          v(h55, 'kW'),
                          v(c55),
                        ]),
                      ) +
                      '</details>'
                    : '') +
                  stat('Nadwyżka względem celu', v(w.delta, 'kW', 3)) +
                  stat('COP', v(w.cop, '', 3)) +
                  sub(
                    (w.m
                      ? 'Dane wpisane ręcznie'
                      : w.interpolated
                        ? 'Szacunek między punktami katalogowymi'
                        : 'Punkt z katalogu') +
                      ' · ' +
                      phases[w.phase],
                  ) +
                  actions(btn('use', 'Zastosuj w projekcie', true)) +
                  sub(
                    'Zastąpi model i punkty pracy w „Pompa i energia”. Zachowa roczne zużycie i SPF do ponownej weryfikacji. W wycenie odśwież pozycje przez „Z projektu”.',
                  )
                : flag(
                    a.target === null
                      ? 'Uzupełnij wybrane źródło mocy, temperaturę i dodatki. Zapas 0–100%, dodatkowa moc 0–100 kW.'
                      : 'Brak modelu spełniającego warunki. Sprawdź tabelę lub dodaj własną kartę.',
                  )) +
              (saved?.loadSource === 'design' && Design.stale(p, saved)
                ? flag('Poprzedni dobór jest nieaktualny. W projekcie pozostaje wcześniej wybrany model.')
                : ''),
          );
          $('candidates').innerHTML = box(
            'Porównanie modeli',
            table(
              ['Model', 'Fazy', 'Moc CO', ...(s.dhw === 'auto' ? ['Moc W55'] : []), 'COP', 'Bilans', 'Ocena'],
              a.rows.map((r) => [
                safe(r.name || 'Brak nazwy') + (r.m ? ' · własny' : ''),
                safe(r.phase),
                v(r.capacity, 'kW', 3),
                ...(s.dhw === 'auto' ? [v(r.hot, 'kW', 3)] : []),
                v(r.cop, '', 3),
                v(r.delta, 'kW', 3),
                r === w ? '<b class="st-good">Propozycja</b>' : r.reason || 'Pokrywa cel',
              ]),
            ) +
              sub(
                'Bilans oznacza moc urządzenia pomniejszoną o cel. Brak danych nie jest traktowany jako zerowa moc.',
              ),
          );
        }
        function click(k) {
          if (k === 'water') {
            p.heatMode = 'house';
            save();
            navigate('heat');
            return;
          }
          if (k === 'edit') {
            if (s.source !== 'rooms') p.heatMode = s.source === 'house' ? 'house' : 'manual';
            save();
            navigate(s.source === 'rooms' ? 'ozc' : 'heat');
            return;
          }
          if (k === 'use') {
            const match = Design.selected(p, s);
            if (!match) return;
            p.energy ??= {};
            p.energy.pump = { ...p.energy.pump, ...match.pump };
            save();
            navigate('pump');
            notify('Zapisano model. Sprawdź parametry roczne i wycenę.');
            return;
          }
          if (k === 'add') {
            if (s.own.length >= 100) return notify('Limit 100 własnych pomp.');
            s.own.push({
              name: '',
              phase: s.phase === '3' ? '3' : '1',
              supply: s.supply,
              temp: String(Design.demand(p, s).outside ?? ''),
              output: '',
              cop: '',
            });
          } else if (k.startsWith('drop-')) s.own.splice(Number(k.slice(5)), 1);
          save();
          draw();
          if (k === 'add') el.querySelector('[data-field="model' + (s.own.length - 1) + '"]').focus();
        }
        return {
          main,
          refresh,
          click,
          changed(o, k) {
            if (k === 'dhw') {
              s.hours ??= '2';
              s.loss ??= '0';
              s.storage ??= '50';
            }
          },
          commit: () => (p.sizing = s),
        };
      },
    );
  }
  return { render };
})();
