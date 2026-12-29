// Rekuperacja. Wszystkie wielkości wejściowe są własnością bieżącego projektu.
const Vent = (() => {
  const kinds = { rigid: 'Sztywny', semi: 'Półsztywny', flex: 'Elastyczny' };
  const names = {
    N: 'Nawiew',
    W: 'Wywiew',
    J: 'Centrala wentylacyjna',
    C: 'Czerpnia',
    WY: 'Wyrzutnia',
    S: 'Skrzynka rozprężna',
    NA: 'Nawiew',
    WYV: 'Wywiew',
  };
  const spw =
    'https://www.wentylacja.org.pl/upload/files/GT_domy_jednorodzinne/WytyczneSPW-Rekuperacja-2024-Z-II.pdf';
  const list = () => current.layers.r;
  const fmt = (n, d = 2) =>
    !Number.isFinite(n)
      ? '—'
      : Math.abs(n) > 0 && Math.abs(n) < 0.5 * 10 ** -d
        ? n.toExponential(2).replace('.', ',')
        : dec(n, d);
  const signed = (n) => (n == null ? '—' : (n > 0 ? '+' : '') + fmt(n));
  const delta = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 1e10) / 1e10);
  const kind = (i) => (Object.hasOwn(kinds, i.ductType) ? i.ductType : '');
  const role = (i) =>
    i.t === 'NA' || i.t === 'N' ? 've-in' : i.t === 'WYV' || i.t === 'W' ? 've-out' : 've-unit';
  const rows = (t) => list().filter((i) => !i.path && i.t === t);
  const paths = () => list().filter((i) => i.path);
  const order = (a, b) => a.id.localeCompare(b.id, 'pl', { numeric: true });

  // Brak pomiaru to null. Świadomie wpisane zero jest wynikiem pomiaru.
  function number(value, field = 'flow') {
    let n = value;
    if (typeof n !== 'number') {
      const s = String(value ?? '')
        .trim()
        .replace(',', '.');
      if (!s) return null;
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return NaN;
      n = Number(s);
    }
    if (!Number.isFinite(n) || n < 0) return NaN;
    if (field === 'parallel' && (!Number.isSafeInteger(n) || n <= 0)) return NaN;
    if (field === 'diameter' && n <= 0) return NaN;
    return n;
  }
  function read(i, k) {
    const v = number(i[k], k);
    return Number.isFinite(v) ? v : null;
  }
  function total(group, key) {
    const values = group.map((i) => read(i, key)).filter((v) => v != null);
    const sum = values.reduce((a, b) => a + b, 0);
    return {
      count: values.length,
      all: group.length,
      sum: values.length === group.length && group.length ? sum : null,
    };
  }
  function balance() {
    const n = rows('N'),
      w = rows('W');
    return ['flow', 'measured'].map((key) => {
      const a = total(n, key),
        b = total(w, key);
      return { key, a, b, left: a.all + b.all - a.count - b.count, diff: delta(a.sum, b.sum) };
    });
  }
  function geometry(i, ratio = current.ratio) {
    if (!(Number.isFinite(ratio) && ratio > 0)) return null;
    if (
      !Array.isArray(i.path) ||
      i.path.length < 2 ||
      !i.path.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    )
      return null;
    const m = lengthOf(i.path) * ratio;
    return Number.isFinite(m) && m > 0 ? m : null;
  }
  function duct(i, ratio = current.ratio) {
    const length = geometry(i, ratio),
      n = read(i, 'parallel'),
      d = read(i, 'diameter'),
      q = read(i, 'flow');
    const area = d && n ? n * Math.PI * (d / 2000) ** 2 : null; // m² łącznie
    const v = q != null && area ? q / (3600 * area) : null;
    return {
      length,
      n,
      d,
      q,
      area,
      velocity: Number.isFinite(v) ? v : null,
      metres: length && n ? length * n : null,
    };
  }

  // Identyfikator grupy cenowej nie zależy od liczby ani kolejności elementów.
  function refs(group) {
    const ids = group
        .slice()
        .sort(order)
        .map((i) => i.id),
      result = [];
    for (let i = 0; i < ids.length; i++) {
      const first = ids[i],
        m = /^([A-Z]+)(\d+)$/.exec(first);
      let end = i;
      if (m)
        while (
          end + 1 < ids.length &&
          ids[end + 1] === m[1] + String(+m[2] + end - i + 1).padStart(m[2].length, '0')
        )
          end++;
      if (end > i + 1) {
        result.push(first + '–' + ids[end]);
        i = end;
      } else result.push(first);
    }
    return result.join(', ');
  }
  function items(project = current) {
    const groups = new Map();
    for (const i of project.layers.r) {
      const d = i.path ? duct(i, project.ratio) : null;
      const id =
        'r-' +
        i.t +
        (d ? '-' + (kind(i) || 'other') + '-' + (d.d ?? 'unknown') : i.t === 'J' ? '-' + i.id : '');
      if (!groups.has(id)) {
        let label = names[i.t] || i.t;
        const size = d?.d ? 'Ø wew. ' + fmt(d.d, 6) + ' mm' : '';
        if (d)
          label =
            'Kanał · ' +
            label.toLowerCase() +
            ' · ' +
            (kinds[kind(i)]?.toLowerCase() || 'typ do ustalenia') +
            ' · ' +
            (size || 'brak średnicy');
        if (i.t === 'J' && i.model) label += ' · ' + i.model;
        groups.set(id, {
          id,
          label,
          size,
          unit: d ? 'm' : 'szt.',
          qty: 0,
          branch: 'r',
          source: [],
          parts: [],
        });
      }
      const g = groups.get(id);
      g.source.push(i);
      if (d) g.parts.push({ id: i.id, length: d.length, parallel: d.n, type: kinds[kind(i)] || '' });
      if (d && d.n === null)
        g.hint = 'Uzupełnij liczbę równoległych przewodów w zakładce „Kanały” lub wpisz łączną ilość.';
      g.qty = g.qty == null || (d && d.metres == null) ? null : g.qty + (d ? d.metres : 1);
    }
    return [...groups.values()].map(({ source, ...g }) => ({
      ...g,
      ref: refs(source),
      ...(g.parts.length
        ? {
            planQty: g.parts.every((x) => x.length !== null)
              ? g.parts.reduce((s, x) => s + x.length, 0)
              : null,
          }
        : {}),
    }));
  }

  const link = (url, caption) =>
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${caption}${ico('out')}</a>`;
  const jump = (i) =>
    `<button type="button" class="ve-id ${role(i)}" data-ve-item="${safe(i.id)}" title="Pokaż na rzucie" aria-label="Pokaż ${safe(i.id)} na rzucie">${safe(i.id)}${ico('out')}</button>`;
  const to = (view, label, icon = 'arrow') =>
    `<button class="ve-go" type="button" data-ve-go="${view}">${label}${ico(icon)}</button>`;
  const value = (i, k) => i[k] ?? '';
  const decimalText = (n) =>
    typeof n === 'number'
      ? n.toLocaleString('pl-PL', { maximumFractionDigits: 10, useGrouping: false })
      : String(n ?? '').replace('.', ',');
  const plain = (i, k) =>
    k === 'ductType'
      ? kinds[kind(i)] || 'Nie podano'
      : k === 'date'
        ? String(i[k] || '')
            .split('-')
            .reverse()
            .join('.')
        : value(i, k);
  function field(i, k, label, mode = 'decimal', placeholder = '—') {
    const target = i?.id ?? '',
      obj = i || current.vent || {};
    const numeric = ['decimal', 'numeric'].includes(mode);
    const attr = `data-ve-id="${safe(target)}" data-ve-key="${k}" aria-label="${safe((target ? target + ' · ' : '') + label)}" autocomplete="off"`;
    const shown = numeric ? decimalText(value(obj, k)) : value(obj, k);
    const editor =
      mode === 'select'
        ? `<select ${attr}><option value="">Nie podano</option>${Object.entries(kinds)
            .map(([v, s]) => `<option value="${v}"${kind(obj) === v ? ' selected' : ''}>${s}</option>`)
            .join('')}</select>`
        : `<input type="${mode === 'date' ? 'date' : 'text'}" ${attr} ${numeric ? `inputmode="${mode}"` : ''} maxlength="${numeric ? 10 : k === 'remarks' ? 240 : 80}" placeholder="${safe(placeholder)}" value="${safe(shown)}">`;
    return `<span class="ve-control${numeric ? ' ve-num' : ''}">${editor}<span class="ve-paper">${safe(numeric ? shown : plain(obj, k)) || '—'}</span></span>`;
  }
  const labeled = (i, k, label, mode, placeholder) =>
    `<label class="ve-label">${label}${field(i, k, label, mode, placeholder)}</label>`;
  const sectionName = (title, n) => `<h3>${title} <span class="ve-count">${n}</span></h3>`;
  const empty = (message) =>
    `<div class="ve-empty"><p>${message}</p>${to('plan', 'Otwórz rzut', 'plan')}</div>`;
  const top = (title, note, cta) =>
    `<div class="ve-head"><div><h2>${title}</h2><p>${note}</p></div>${cta}</div>`;
  const direction = (i, separator = '') =>
    `<span class="ve-direction ${role(i)}">${names[i.t] || safe(i.t)}</span>${separator}`;

  function flowSummary() {
    const stats = balance();
    const cell = (g) =>
      g.sum != null ? fmt(g.sum) : g.all ? `<span class="ve-faint">${g.count} z ${g.all}</span>` : '—';
    const row = (s, label) =>
      `<div class="ve-metric"><strong>${label}</strong><b>${cell(s.a)}</b><b>${cell(s.b)}</b><b>${signed(s.diff)}</b></div>`;
    const [plan, measured] = stats;
    const noSide = !plan.a.all || !plan.b.all;
    const help = noSide
      ? 'Bilans wymaga obu rodzajów punktów na rzucie.'
      : plan.left || measured.left
        ? `Brakuje wpisów · projekt ${plan.left} · pomiary ${measured.left}. Suma pojawi się po uzupełnieniu całej grupy.`
        : 'Wszystkie punkty mają wpisy. Dodatnia różnica oznacza przewagę nawiewu.';
    return `<div class="ve-metric ve-key"><span>m³/h</span><span class="ve-in">Nawiew</span><span class="ve-out">Wywiew</span><span>N − W</span></div>
      ${row(plan, 'Projekt')}${row(measured, 'Pomiar')}<p class="ve-status">${help}</p>`;
  }
  function flowPanel(t) {
    const group = rows(t).sort(order);
    return `<article class="ve-box ${role({ t })}">
      <div class="ve-title">${sectionName(names[t], group.length)}<small>m³/h</small></div>
      ${
        group.length
          ? `<div class="ve-row ve-flow ve-caption"><span>Punkt</span><span>Projekt</span><span>Pomiar</span><span>Zmiana</span></div>
      ${group
        .map(
          (i) => `<div class="ve-row ve-flow" data-ve-row="${safe(i.id)}">
      <div class="ve-point">${jump(i)}<span>${safe(i.note) || 'Bez opisu'}</span></div>
      ${field(i, 'flow', 'Projekt w m³/h')}${field(i, 'measured', 'Pomiar w m³/h')}
      <span class="ve-result" data-ve-diff>${signed(delta(read(i, 'measured'), read(i, 'flow')))}</span></div>`,
        )
        .join('')}`
          : empty('Dodaj na rzucie punkt typu „' + names[t] + '”.')
      }</article>`;
  }
  function units() {
    const units = rows('J').sort(order),
      other = list()
        .filter((i) => !i.path && !['J', 'N', 'W'].includes(i.t))
        .sort(order);
    if (!units.length && !other.length) return '';
    return `<article class="ve-box ve-body"><h3>Centrale i osprzęt</h3>
      ${units
        .map(
          (
            i,
          ) => `<div class="ve-equip"><div class="ve-point">${jump(i)}<span>${safe(i.note) || 'Centrala'}</span></div>
        ${labeled(i, 'model', 'Model centrali', 'text', 'Wpisz model')}
        ${labeled(i, 'supplyFlow', 'Nawiew [m³/h]')}${labeled(i, 'supplyPa', 'Spręż N [Pa]')}
        ${labeled(i, 'extractFlow', 'Wywiew [m³/h]')}${labeled(i, 'extractPa', 'Spręż W [Pa]')}</div>`,
        )
        .join('')}
      ${units.length ? '<p>Opcjonalne założenia punktu pracy z charakterystyki centrali. Bilans obejmuje tylko punkty N i W. Zestawienie nie potwierdza doboru urządzenia.</p>' : ''}
      ${other.length ? `<div class="ve-other">${other.map((i) => `<div>${jump(i)}${direction(i)} ${safe(i.note)}</div>`).join('')}</div>` : ''}</article>`;
  }
  function flows() {
    const hasPoints = rows('N').length + rows('W').length > 0;
    return `${top('Bilans powietrza', 'Strumienie w m³/h · różnica bilansu to nawiew minus wywiew.', to('ducts', 'Sprawdź kanały', 'route'))}
      ${
        hasPoints
          ? `<div class="ve-box ve-summary" data-ve-summary role="status">${flowSummary()}</div>
      <div class="ve-pair">${flowPanel('N')}${flowPanel('W')}</div>
      <p class="ve-hint">Zmiana = pomiar − projekt. Puste pole oznacza brak danych. Wpisz pomiary dla jednego trybu pracy.</p>`
          : empty(
              'Bilans wymaga punktów nawiewu i wywiewu. Dodaj je na rzucie, aby wpisać strumienie i pomiary.',
            )
      }
      <article class="ve-box ve-body"><h3>Dane protokołu pomiarów</h3><div class="ve-record">
      ${labeled(null, 'date', 'Data pomiaru', 'date')}${labeled(null, 'operator', 'Osoba wykonująca pomiar', 'text', 'Imię i nazwisko')}
      ${labeled(null, 'instrument', 'Przyrząd i numer', 'text', 'Model i numer seryjny')}${labeled(null, 'mode', 'Tryb pracy centrali', 'text', 'Wpisz tryb pracy')}
      </div>${labeled(null, 'remarks', 'Uwagi', 'text', 'Warunki pomiaru i uwagi do regulacji')}</article>
      ${units()}
      <details class="ve-info"><summary>Jak odczytać bilans i skąd pochodzą dane</summary>
      <p>Wartości projektu są wspólne z rzutem. Wyniki pomiarów wprowadza osoba wykonująca pomiar. Licznik „z” wskazuje liczbę uzupełnionych punktów. Zero jest wartością. Brak wpisu wstrzymuje obliczenie sumy dla danej grupy.</p>
      <p>Obie grupy są sumowane oddzielnie. N − W opisuje różnicę strumieni dla całej warstwy, również gdy na rzucie jest więcej niż jedna centrala. Ocena instalacji wymaga sprawdzenia projektu i rzeczywistych warunków pracy.</p>
      ${link(spw + '#page=53', 'Stowarzyszenie Polska Wentylacja · zestawienie pomiarów, zał. 2')}${link(spw + '#page=37', 'SPW · charakterystyki centrali, s. 37')}</details>
      <div class="ve-paper ve-sign">Karta robocza pomiarów · wymaga weryfikacji osoby wykonującej pomiar.<span>Podpis ...................................................................</span></div>`;
  }

  function ductSummary() {
    const all = paths().map(duct);
    const metres = (k) =>
      !all.length || all.some((d) => d[k] == null) ? '—' : fmt(all.reduce((s, d) => s + d[k], 0)) + ' m';
    const counts = all.filter((d) => d.velocity != null).length;
    return `<div><span>Trasy w rzucie</span><b>${metres('length')}</b></div>
      <div><span>Łącznie rur</span><b>${metres('metres')}</b></div>
      <div><span>Odcinki z obliczoną prędkością</span><b>${counts ? counts + ' z ' + all.length : '—'}</b></div>`;
  }
  const output = (caption, k, n) =>
    `<span class="ve-output"><span>${caption}</span><b data-ve-val="${k}">${fmt(n)}</b></span>`;
  const areaCM = (d) => (d.area == null ? null : d.area * 10000);
  function route(i) {
    const d = duct(i);
    return `<div class="ve-row ve-duct" data-ve-row="${safe(i.id)}"><div class="ve-point">${jump(i)}${direction(i)}${i.note ? `<small>${safe(i.note)}</small>` : ''}</div>
      ${labeled(i, 'ductType', 'Typ kanału', 'select')}
      ${labeled(i, 'diameter', 'Ø wew. [mm]')}${labeled(i, 'parallel', 'Rury [szt.]', 'numeric')}
      ${labeled(i, 'flow', 'Łącznie [m³/h]')}
      ${output('Trasa [m]', 'length', d.length)}${output('Rury [m]', 'metres', d.metres)}
      ${output('Pole [cm²]', 'area', areaCM(d))}${output('Prędkość [m/s]', 'velocity', d.velocity)}</div>`;
  }
  function ducts() {
    const all = paths().sort(order);
    const heading = top(
      'Kanały okrągłe',
      'Długości z rzutu · strumień całego odcinka wpisujesz ręcznie.',
      to('flows', 'Sprawdź bilans', 'r'),
    );
    if (!all.length) return heading + empty('Narysuj trasę nawiewu lub wywiewu na warstwie rekuperacji.');
    return `${heading}
      <div class="ve-box ve-totals" data-ve-summary role="status">${ductSummary()}</div>
      ${all.some((i) => geometry(i) == null) ? `<div class="ve-notice">Brakuje skali lub wymiaru odcinka. Długości tych tras pozostaną puste również w wycenie. ${to('plan', 'Sprawdź skalę', 'ruler')}</div>` : ''}
      <article class="ve-box"><div class="ve-title">${sectionName('Odcinki na rzucie', all.length)}${to('plan', 'Otwórz rzut', 'plan')}</div>
      <div class="ve-row ve-duct ve-caption"><span>Odcinek</span><span>Typ kanału</span><span>Ø wew.<br>mm</span><span>Rury<br>szt.</span><span>Łącznie<br>m³/h</span><span>Trasa<br>m</span><span>Rury<br>m</span><span>Pole<br>cm²</span><span>Prędkość<br>m/s</span></div>${all.map(route).join('')}</article>
      <p class="ve-hint">Podaj liczbę równoległych rur na każdej trasie, aby obliczyć metraż do wyceny. Do obliczenia prędkości wpisz też średnicę wewnętrzną i łączny strumień. Pole oznacza sumę przekrojów. Kreska oznacza brak danych.</p>
      <p class="ve-hint">Rysunek 2D nie uwzględnia pionów, kształtek ani zapasu. Każdy odcinek jest liczony osobno. Sprawdź wspólne fragmenty przed wyceną.</p>
      <details class="ve-info"><summary>Wzory, założenia i źródła</summary>
      <p>Trasa to suma długości narysowanych odcinków po kalibracji. Metry rur do wyceny = długość trasy × liczba rur n. Rodzaj i średnica rozdzielają pozycje wyceny.</p>
      <p>Dla n jednakowych rur o średnicy wewnętrznej d w mm łączne pole A = n × π × (d / 2000)² w m². W tabeli podajemy cm², przy czym 1 m² = 10 000 cm². Średnia prędkość v = Q / (3600 × A) w m/s, gdzie Q to wpisany strumień w m³/h.</p>
      <p>Założono równy podział strumienia. Przy rozgałęzieniu rozdziel trasy w miejscu zmiany strumienia. Moduł nie wyznacza połączeń, oporów, hałasu ani doboru średnic.</p>
      ${link('https://www.viessmann.edu.pl/wp-content/uploads/Rekuperacja_dom__Projekt.pdf#page=13', 'Szkoła Viessmann · prędkość w kanale, s. 13')}
      ${link('https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/mass-flow-rate/', 'NASA Glenn · przepływ i pole przekroju')}
      ${link(spw + '#page=31', 'SPW · ograniczenia szacowania strat ciśnienia, s. 31')}</details>`;
  }

  function render(el, view) {
    const project = current,
      isDuct = view === 'ducts';
    el.innerHTML = isDuct ? ducts() : flows();
    const owner = (f) => (f.dataset.veId ? list().find((i) => i.id === f.dataset.veId) : current.vent);
    const validField = (f) => project === current && f?.dataset?.veKey;
    function update(f) {
      if (!validField(f)) return;
      const key = f.dataset.veKey;
      const numeric = !!f.getAttribute('inputmode');
      const v = numeric ? number(f.value, key) : f.value;
      if (Number.isNaN(v)) {
        const msg =
          key === 'parallel'
            ? 'Wpisz całkowitą liczbę rur od 1.'
            : key === 'diameter'
              ? 'Wpisz średnicę większą od zera.'
              : 'Wpisz zero lub liczbę dodatnią.';
        f.setAttribute('aria-invalid', 'true');
        f.setCustomValidity(msg);
        if (!f.parentElement.querySelector('.ve-problem'))
          f.parentElement.insertAdjacentHTML(
            'beforeend',
            '<small role="alert" class="ve-problem">' +
              msg +
              ' Wynik dotyczy ostatniego poprawnego wpisu.</small>',
          );
        return;
      }
      f.removeAttribute('aria-invalid');
      f.setCustomValidity('');
      f.parentElement.querySelector('.ve-problem')?.remove();
      if (!f.dataset.veId) current.vent ??= {};
      const obj = owner(f);
      if (!obj || obj[key] === v) return;
      if (f.dataset.veId && !f.dataset.veDirty && typeof remember === 'function') remember();
      f.dataset.veDirty = '1';
      obj[key] = v;
      f.nextElementSibling.textContent = (numeric ? decimalText(v) : plain(obj, key)) || '—';
      const row = f.closest('[data-ve-row]');
      if (row) {
        if (isDuct) {
          const d = duct(obj);
          row
            .querySelectorAll('[data-ve-val]')
            .forEach(
              (x) => (x.textContent = fmt(x.dataset.veVal === 'area' ? areaCM(d) : d[x.dataset.veVal])),
            );
        } else
          row.querySelector('[data-ve-diff]').textContent = signed(
            delta(read(obj, 'measured'), read(obj, 'flow')),
          );
        el.querySelector('[data-ve-summary]').innerHTML = isDuct ? ductSummary() : flowSummary();
      }
      persist();
    }
    el.oninput = el.onchange = (e) => update(e.target);
    const leave = (e) => {
      const f = e.target;
      if (!validField(f)) return;
      delete f.dataset.veDirty;
      if (f.getAttribute('aria-invalid') === 'true') {
        notify(f.validationMessage + ' Przywrócono ostatnią wartość.');
        f.setCustomValidity('');
        f.removeAttribute('aria-invalid');
        f.parentElement.querySelector('.ve-problem')?.remove();
      }
      if (f.getAttribute('inputmode')) f.value = decimalText(value(owner(f) || {}, f.dataset.veKey));
    };
    el.querySelectorAll('[data-ve-key]').forEach((f) => (f.onblur = leave));
    el.onkeydown = (e) => {
      if (e.key === 'Enter' && validField(e.target) && e.target.getAttribute('inputmode')) {
        e.preventDefault();
        if (!e.target.reportValidity()) return;
        const controls = Array.from(el.querySelectorAll('input[inputmode]'));
        const next = controls[controls.indexOf(e.target) + 1];
        if (next) next.focus();
        else e.target.blur();
      }
    };
    el.onclick = (e) => {
      const button = e.target.closest('button');
      if (project !== current || !button) return;
      if (button.dataset.veItem) goToItem('r', button.dataset.veItem);
      if (button.dataset.veGo) navigate(button.dataset.veGo);
    };
  }
  return { render, items };
})();
