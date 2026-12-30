const DrainView = (() => {
  const { value: v, flag, grid, box, sub, stat, hero, btn, actions, ref, table } = Study;
  function chart(a) {
    const low = a.z.reduce((x, y) => Math.min(x, y)),
      high = a.z.reduce((x, y) => Math.max(x, y)),
      span = Math.max(1, high - low);
    const x = (i) => 36 + (460 * a.d[i]) / a.length,
      y = (i) => 35 + (116 * (high - a.z[i])) / span;
    return (
      '<svg class="st-chart" viewBox="0 0 532 208" role="img" aria-label="Profil dna rury od początku do końca">' +
      [35, 93, 151]
        .map((h) => '<path d="M36 ' + h + 'H496" stroke="#cfdee3" stroke-dasharray="4 4"/>')
        .join('') +
      a.segments
        .map(
          (seg, i) =>
            '<line x1="' +
            x(i) +
            '" y1="' +
            y(i) +
            '" x2="' +
            x(i + 1) +
            '" y2="' +
            y(i + 1) +
            '" stroke="' +
            (seg.issue && seg.issue !== 'Brak kryterium' ? '#bc4024' : '#7050a6') +
            '" stroke-width="5"/>',
        )
        .join('') +
      a.z
        .map(
          (z, i) =>
            '<circle cx="' +
            x(i) +
            '" cy="' +
            y(i) +
            '" r="5" stroke="#483576" stroke-width="2" fill="white"/>' +
            (!i || i === a.z.length - 1 || (a.z.length < 10 && x(i) - x(i - 1) > 40 && x(i + 1) - x(i) > 40)
              ? '<text x="' +
                x(i) +
                '" y="' +
                (y(i) - 13) +
                '" text-anchor="' +
                (!i ? 'start' : i === a.z.length - 1 ? 'end' : 'middle') +
                '">' +
                v(z, 'cm', 2) +
                '</text>'
              : ''),
        )
        .join('') +
      '<text x="36" y="188">1 · początek</text><text x="266" y="188" text-anchor="middle">' +
      v(a.length, 'm') +
      ' →</text><text x="496" y="188" text-anchor="end">' +
      a.z.length +
      ' · koniec</text></svg>'
    );
  }
  function render(el) {
    Study.mount(
      el,
      'route',
      'Spadki kanalizacji',
      'Kontrola odcinków grawitacyjnych na skalibrowanym rzucie. Rzędne dna podaj w centymetrach względem posadzki.',
      ({ p, field: f, choice, save, draw }) => {
        const lines = p.layers.h.filter((z) => z.path && z.t === 'KA');
        const pick = { id: lines.find((x) => x.id === focusId)?.id || lines[0]?.id || '' };
        let route, draft, heights;
        function load() {
          route = lines.find((x) => x.id === pick.id);
          if (!route) return;
          draft = {
            approach: route.approach || 'custom',
            minGrade: route.minGrade ?? '',
            maxGrade: route.maxGrade ?? '',
          };
          heights = route.path.map((_, i) => route.inverts?.[i] ?? '');
        }
        load();
        function commit() {
          if (!route) return;
          Object.assign(route, draft, { inverts: heights.slice() });
        }
        function main() {
          const start = route
            ? grid(
                choice(
                  pick,
                  'id',
                  'Trasa · ' + safe(Levels.name(p)),
                  Object.fromEntries(lines.map((r) => [r.id, r.id + (r.note ? ' · ' + r.note : '')])),
                  'drainId',
                ),
                choice(draft, 'approach', 'Rodzaj przewodu', {
                  custom: 'Wymagania projektu',
                  dry: 'Podejście niewentylowane',
                  vented: 'Podejście wentylowane',
                }),
              ) +
              (draft.approach !== 'custom'
                ? sub(
                    'Minimum dla wskazanego podejścia według tabeli 6 Wavin wynosi ' +
                      v(Drain.minimum(draft), '%') +
                      '. Sprawdź układ instalacji i zakres stosowania. Dla innych przewodów wybierz wymagania projektu.',
                  )
                : '') +
              grid(
                draft.approach === 'custom' ? f(draft, 'minGrade', 'Wymagane minimum', '%') : '',
                f(draft, 'maxGrade', 'Maksimum · opcjonalne', '%'),
              ) +
              '<h4>Rzędne dna w kierunku przepływu</h4>' +
              sub(
                'Punkt 1 to początek rysowania. Ujemna rzędna leży poniżej posadzki. Puste załamania interpolujemy po długości. Wpisz pomiary, aby wykryć lokalny przeciwspadek.',
              ) +
              '<div class="st-map">' +
              mini(route) +
              '</div>' +
              grid(
                ...heights.map((_, i) =>
                  f(
                    heights,
                    i,
                    'P' +
                      (i + 1) +
                      (i === 0 ? ' · początek' : i === heights.length - 1 ? ' · koniec' : ' · załamanie'),
                    'cm',
                    'invert' + i,
                  ),
                ),
              ) +
              actions(
                btn('reverse', 'Odwróć kierunek'),
                btn('fill', 'Wyznacz koniec z minimum'),
                btn('plan', 'Pokaż na rzucie'),
              )
            : sub('Na tym piętrze nie ma trasy KA. Narysuj ją od przyboru w stronę odpływu i ustaw skalę.') +
              actions(btn('new', 'Narysuj kanalizację', true));
          return (
            '<div class="st-cols">' +
            box('Przewód na piętrze', start + actions(btn('network', 'Sprawdź całą sieć KA'))) +
            '<div id="drainResult" aria-live="polite"></div></div><div id="drainList"></div>' +
            box(
              'Kryteria i ograniczenia',
              sub(
                'Spadek [%] = różnica rzędnych dna [cm] / długość w rzucie [m]. W profilu pion jest powiększony. Tabela i 3D korzystają z tych samych rzędnych. Bez profilu 3D używa stałej wysokości trasy. Wycena nadal podaje długości w rzucie.',
              ) +
                sub(
                  'Tutaj sprawdzisz profil trasy. W zakładce „Sieć KA” połączysz obliczenia dla wszystkich pięter, sprawdzisz piony, średnice i obciążenia.',
                ) +
                ref(
                  'https://mediahub.wavin.com/asset/1d07e17b-5b6a-484a-8c17-18cdbd91c5cc/Systemy-kanalizacji-wewnetrznej-Katalog-produktow.pdf#page=18',
                  'Wavin · tabela 6',
                ) +
                ' · ' +
                ref('https://sklep.pkn.pl/pn-en-12056-2-2002p.html', 'PKN · PN-EN 12056-2'),
            )
          );
        }
        function mini(r) {
          const a = r.path,
            xx = a.map((p) => p[0]),
            yy = a.map((p) => p[1]),
            left = Math.min(...xx),
            top = Math.min(...yy),
            w = Math.max(...xx) - left,
            h = Math.max(...yy) - top,
            k = Math.min(440 / (w || 0.01), 120 / (h || 0.01));
          const xy = a.map(([x, y]) => [266 + (x - left - w / 2) * k, 88 + (y - top - h / 2) * k]);
          return (
            '<svg class="st-chart" viewBox="0 0 532 176" role="img" aria-label="Widok z góry z numerami punktów"><polyline points="' +
            xy.map((t) => t.join(',')).join(' ') +
            '" fill="none" stroke="#7350aa" stroke-width="4"/>' +
            xy
              .map(
                ([x, y], i) =>
                  '<circle cx="' +
                  x +
                  '" cy="' +
                  y +
                  '" r="13" fill="' +
                  (!i ? '#007665' : '#49366d') +
                  '"/><text x="' +
                  x +
                  '" y="' +
                  (y + 5) +
                  '" text-anchor="middle" fill="white">' +
                  (i + 1) +
                  '</text>',
              )
              .join('') +
            '</svg>'
          );
        }
        function refresh() {
          if (route) {
            const c = Drain.check(route, p.ratio);
            $('drainResult').innerHTML = box(
              'Profil · ' + safe(route.id),
              hero('Średni spadek', v(c.slope, '%', 3)) +
                flag(safe(c.message), c.ok) +
                stat('Długość pozioma', v(c.length, 'm', 3)) +
                stat('Obniżenie dna', v(c.drop, 'cm', 3)) +
                stat('Rzędna końca przy minimum', v(c.limit, 'cm', 3)) +
                (c.z
                  ? chart(c) +
                    (c.assumed
                      ? sub('Liczba interpolowanych załamań: ' + c.assumed + '. Pomiar może zmienić wynik.')
                      : '') +
                    table(
                      ['Odcinek', 'Długość', 'Obniżenie', 'Spadek', 'Ocena'],
                      c.segments.map((a, i) => [
                        i + 1 + ' → ' + (i + 2),
                        v(a.length, 'm', 3),
                        v(a.drop, 'cm', 3),
                        v(a.slope, '%', 3),
                        a.issue ? '<b class="st-bad">' + a.issue + '</b>' : 'W zakresie',
                      ]),
                    )
                  : sub('Wymagane są obie rzędne końcowe (−1000 do 10 000 cm) oraz skala planu.')),
            );
          }
          const rows = Levels.all(p).flatMap((l) =>
            l.layers.h
              .filter((x) => x.t === 'KA' && x.path)
              .map((x) => {
                const c = Drain.check(x, l.ratio);
                return [
                  safe(Levels.name(l)),
                  safe(x.id),
                  v(c.length, 'm'),
                  v(c.min, '%'),
                  v(c.slope, '%', 3),
                  '<span class="' + (c.ok ? 'st-good' : 'st-bad') + '">' + safe(c.message) + '</span>',
                ];
              }),
          );
          $('drainList').innerHTML = rows.length
            ? box(
                'Kontrola wszystkich pięter',
                sub('Aby edytować inną kondygnację, przełącz piętro na rzucie.') +
                  table(['Piętro', 'Trasa', 'Długość', 'Min.', 'Średnio', 'Stan'], rows),
              )
            : '';
        }
        function click(k) {
          if (k === 'network') return navigate('network');
          if (k === 'new') {
            navigate('plan');
            FloorUI.activate('drain', true);
            prepare('line');
            return;
          }
          if (k === 'plan') {
            FloorUI.activate('drain', true);
            goToItem('h', route.id);
            return;
          }
          if (k === 'reverse') {
            remember();
            route.path.reverse();
            heights.reverse();
          }
          if (k === 'fill') {
            const c = Drain.check(route, p.ratio);
            if (!Number.isFinite(c.limit) || c.limit < -1000 || c.limit > 10000)
              return notify('Sprawdź skalę, minimum i początkową rzędną.');
            if (
              String(heights.at(-1)).trim() &&
              !confirm('Zastąpić końcową rzędną? Wpisane rzędne pośrednie pozostaną bez zmian.')
            )
              return;
            remember();
            heights[heights.length - 1] = String(Math.floor(c.limit * 1e6 + 1e-8) / 1e6);
          }
          save();
          draw();
        }
        let editing = null;
        return {
          main,
          refresh,
          commit,
          click,
          changed: (o, k, v, input) => {
            if (o === pick) {
              load();
              editing = null;
              return;
            }
            if (editing !== input) {
              remember();
              editing = input;
              input.onblur = () => (editing = null);
            }
          },
        };
      },
    );
  }
  return { render };
})();
