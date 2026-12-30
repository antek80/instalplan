const NetworkView = (() => {
  const { value: v, flag, grid, box, sub, stat, hero, btn, actions, ref, table, csv } = Study;
  function render(el) {
    Study.mount(
      el,
      'route',
      'Sieć kanalizacyjna',
      'Od przyborów przez piony do odpływu. Sprawdź każdy odcinek na wszystkich kondygnacjach.',
      ({ p, field, choice, save, draw }) => {
        const settings = { frequency: '0,5', roughness: '0,011', ...p.sewer };
        const roles = {
          '': 'Wybierz rolę',
          junction: 'Węzeł / pion',
          outlet: 'Odpływ z budynku',
          ...Object.fromEntries(
            Object.entries(Network.appliances).map(([id, [label, du]]) => [
              id,
              label + ' · ' + v(du) + ' DU',
            ]),
          ),
          custom: 'Własne obciążenie',
        };
        const head = (f, z) =>
          '<h4>' + safe(z.id) + ' · ' + safe(Levels.name(f)) + (z.note ? ' · ' + safe(z.note) : '') + '</h4>';
        const columns = [
          'Odcinek',
          'Od',
          'Do',
          'DN',
          'Spadek / pion',
          'Σ DU',
          'Q [l/s]',
          'Limit [l/s]',
          'Stan',
        ];
        function main() {
          const { points, lines, vertical } = Network.parts(p);
          const fields = points
            .map(
              ({ f, z }) =>
                '<div class="st-part">' +
                head(f, z) +
                choice(z, 'kaRole', 'Funkcja punktu', roles, 'role' + z.id) +
                (z.kaRole === 'custom'
                  ? grid(
                      field(z, 'kaDu', 'Suma DU', '', 'du' + z.id),
                      field(z, 'kaFlow', 'Dopływ stały', 'l/s', 'flow' + z.id),
                      field(z, 'kaMin', 'Minimalne DN', '', 'min' + z.id),
                    ) +
                    sub('Dla wielu przyborów w jednym punkcie wpisz największą jednostkę osobno.') +
                    field(z, 'kaMax', 'Największa DU', '', 'max' + z.id)
                  : '') +
                '</div>',
            )
            .join('');
          return (
            '<div class="st-cols"><div class="st-stack">' +
            box(
              'Dane sieci',
              grid(
                field(settings, 'frequency', 'Współczynnik K'),
                field(settings, 'roughness', 'Manning n'),
              ) +
                sub(
                  'Kontrola wstępna. Zweryfikuj wentylację i przepustowość z projektantem. Sprawdź współczynniki dla sposobu użytkowania i materiału rur. Trasy KA rysuj zgodnie z przepływem. Łącz je we wspólnych wierzchołkach. Na prostym odcinku trójnik wymaga punktu K leżącego na osi rury. Samo skrzyżowanie linii nie tworzy połączenia.',
                ) +
                actions(btn('profiles', 'Edytuj spadki'), btn('ends', 'Dodaj punkty na wolnych końcach')),
            ) +
            box(
              'Punkty i odpływy',
              fields || sub('Dodaj punkt kanalizacji na rzucie lub utwórz punkty na końcach tras.'),
            ) +
            '</div><div class="st-stack"><div id="netState" aria-live="polite"></div>' +
            (vertical.length
              ? box(
                  'Piony',
                  vertical
                    .map(
                      ({ top, bottom, link }, i) =>
                        '<div class="st-part"><h4>' +
                        safe(top.point.id) +
                        ' ↓ ' +
                        safe(bottom.point.id) +
                        '</h4>' +
                        grid(
                          choice(
                            link,
                            'kaDN',
                            'DN pionu',
                            {
                              '': 'Wybierz',
                              ...Object.fromEntries(Object.keys(Network.stacks).map((d) => [d, 'DN ' + d])),
                            },
                            'stack' + i,
                          ),
                          choice(
                            link,
                            'kaVent',
                            'Wentylacja główna',
                            { '': 'Niepotwierdzona', standard: 'Wlot zwykły', swept: 'Wlot łagodny' },
                            'vent' + i,
                          ),
                        ) +
                        '</div>',
                    )
                    .join(''),
                )
              : '') +
            box(
              'Przewody poziome',
              lines
                .map(
                  ({ f, z }) =>
                    '<div class="st-part">' +
                    head(f, z) +
                    grid(
                      field(z, 'kaDN', 'DN nominalne', '', 'dn' + z.id),
                      field(z, 'kaBore', 'Średnica wewnętrzna', 'mm', 'bore' + z.id),
                    ) +
                    actions(btn('profile-' + z.id, 'Sprawdź profil ' + safe(z.id))) +
                    '</div>',
                )
                .join('') || sub('Brak tras KA.'),
            ) +
            '</div></div><div id="netReport"></div>' +
            box(
              'Metoda i ograniczenia',
              sub(
                'Przepływ obliczeniowy to większa z wartości K × √ΣDU i największej DU, powiększona o dopływy stałe. Poziomy sprawdzamy przesiewowo wzorem Manninga dla połowy przekroju i spadku dna. Dla pionów z wentylacją główną stosujemy tabelę 11 Wavin. Kierunek pionu biegnie z wyższego piętra na niższe.',
              ) +
                sub(
                  'Na podejściach kontrolujemy też długość, obniżenie i zmiany kierunku. Sprawdź rzeczywiste kształtki, wentylację, ciśnienia, cofkę i warunki miejscowe. Wynik wymaga weryfikacji projektanta. Brak obliczeń sieci tłocznych i deszczowych.',
                ) +
                ref(
                  'https://mediahub.wavin.com/m/2956a083e4f814c3/original/-ENG-AS-Technical-manual.pdf#page=23',
                  'Wavin AS+ · tabele 3–6 i 11',
                ) +
                ref(
                  'https://www.epa.gov/sites/default/files/2015-07/documents/appendix-b-hydrology-calibration.pdf#page=5',
                  'EPA · wzór Manninga',
                ),
            )
          );
        }
        function rows(a) {
          return a.edges.map((e) => [
            e.id,
            e.a.marker?.id || '·',
            e.b.marker?.id || '·',
            e.dn ?? '—',
            e.vertical ? v(e.drop, 'cm') : v(e.slope, '%', 3),
            v(e.du),
            v(e.q, '', 3),
            v(e.cap, '', 3),
            e.issue ||
              (!e.cap || !(e.q > 0)
                ? 'Do sprawdzenia'
                : e.q > e.cap + 1e-8
                  ? 'Przeciążenie'
                  : 'Q w zakresie'),
          ]);
        }
        function refresh() {
          const a = Network.analyse(p),
            list = (items) =>
              items.slice(0, 30).map(safe).join('<br>') + (items.length > 30 ? '<br>Pełna lista w CSV.' : '');
          $('netState').innerHTML = box(
            'Kontrola całego domu',
            hero('Problemy do rozwiązania', String(a.errors.length)) +
              stat('Przybory / odpływy', a.sources + ' / ' + a.outlets) +
              stat('Trasy / piony', a.lines.length + ' / ' + a.vertical.length) +
              (a.errors.length
                ? flag(list(a.errors))
                : !a.notes.length
                  ? flag('Sieć ciągła. Sprawdzone przepływy mieszczą się w limitach.', true)
                  : '') +
              (a.notes.length ? flag(list(a.notes)) : '') +
              actions(btn('netCsv', 'Pobierz raport CSV', true)),
          );
          $('netReport').innerHTML = a.edges.length
            ? box(
                'Obciążenia po połączeniu tras',
                table(
                  columns,
                  rows(a).map((r) => r.map(safe)),
                ) + sub('Wyniki są częściowe, dopóki w sieci występują błędy.'),
              )
            : '';
        }
        function click(k) {
          if (k === 'profiles') return navigate('grades');
          const a = Network.analyse(p);
          if (k.startsWith('profile-')) {
            const route = a.lines.find((r) => r.z.id === k.slice(8));
            if (!route) return;
            if (route.f !== p) FloorUI.change(Levels.index(route.f));
            focusId = route.z.id;
            navigate('grades');
            return;
          }
          if (k === 'netCsv')
            return csv('Kanalizacja', [
              columns,
              ...rows(a),
              [],
              ['Problemy'],
              ...a.errors.map((t) => [t]),
              ['Uwagi'],
              ...a.notes.map((t) => [t]),
            ]);
          if (k === 'ends') {
            const ends = new Set(
              a.edges.flatMap((e) => [e.a, e.b]).filter((x) => !x.marker && (!x.in.length || !x.out.length)),
            );
            if (!ends.size) return notify('Wszystkie wolne końce mają już punkty.');
            if (
              !confirm('Dodać punkty kanalizacji na wszystkich wolnych końcach? Liczba punktów: ' + ends.size)
            )
              return;
            for (const x of ends)
              x.f.layers.h.push({
                id: Levels.nextId(p, 'h', 'K'),
                x: x.x,
                y: x.y,
                t: 'K',
                note: '',
                system: 'drain',
                z: x.invert ?? 0,
              });
            save();
            draw();
          }
        }
        return {
          main,
          refresh,
          click,
          commit: () => {
            p.sewer = settings;
          },
        };
      },
    );
  }
  return { render };
})();
