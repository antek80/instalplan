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
                sub(
                  'Wymagana moc = CO × (1 + zapas) + dodatkowa moc. Wpisz tylko dodatki z projektu, np. na przygotowanie CWU. Dla samego CO pozostaw oba pola na 0.',
                ),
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
                      ) +
                      '</div>',
                  )
                  .join('') +
                actions(btn('add', '+ Własna pompa')),
            ) +
            box(
              'Jak czytać wynik',
              sub(
                'Wybieramy najmniejszą moc pokrywającą cel w jednym punkcie pracy. Przy remisie pierwszeństwo ma wyższy COP. Porównanie zakłada pokrycie całej mocy bez grzałki. Nie weryfikuje minimalnej modulacji, taktowania, hałasu, defrostu, dostępności modelu ani wydajności CWU. Przed zakupem sprawdź kartę, instalację i dobór z projektantem.',
              ) +
                sub(
                  'Katalog historyczny Panasonic Aquarea J. Dla W35 i W55 użyto mocy HC i COP przy −20, −15, −7, +2 i +7 °C. Między punktami interpolujemy liniowo. Poza tabelą wymagamy własnej karty.',
                ) +
                ref(
                  'https://www.panasonicproclub.com/uploads/LT/catalogues/Aquarea_2022-2023_EN.pdf#page=57',
                  'Panasonic 2022–2023 · MDC i MXC',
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
              (w
                ? '<h4>' +
                  name +
                  '</h4>' +
                  stat('Moc grzewcza', v(w.capacity, 'kW', 3)) +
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
              ['Model', 'Fazy', 'Moc CO', 'COP', 'Bilans', 'Ocena'],
              a.rows.map((r) => [
                safe(r.name || 'Brak nazwy') + (r.m ? ' · własny' : ''),
                safe(r.phase),
                v(r.capacity, 'kW', 3),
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
        return { main, refresh, click, commit: () => (p.sizing = s) };
      },
    );
  }
  return { render };
})();
