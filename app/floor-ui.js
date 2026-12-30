const FloorUI = (() => {
  let filter = 'all',
    marks = true,
    overlay = null,
    ghostURLs = new Map(),
    aligning = false,
    owner = null;
  const options = (levels, selected) =>
    levels
      .map(
        (f) =>
          '<option value="' +
          Levels.index(f) +
          '"' +
          (selected === Levels.index(f) ? ' selected' : '') +
          '>' +
          safe(Levels.name(f)) +
          '</option>',
      )
      .join('');
  const nodes = (b, f = current) =>
    b === 'h' ? f.layers.h.filter((z) => (marks || z.path) && Levels.shown(z, filter)) : f.layers[b];
  const shown = (b, z) => b !== 'h' || ((marks || !!z.path) && Levels.shown(z, filter));
  const metres = (n) => dec(n, 2) + ' m';
  const opt = (key, label) => '<option value="' + key + '">' + safe(label) + '</option>';
  function release() {
    for (const url of ghostURLs.values()) URL.revokeObjectURL(url);
    ghostURLs.clear();
  }
  function reset(p) {
    if (owner === p) return;
    release();
    owner = p;
    overlay = null;
    aligning = false;
    filter = 'all';
    marks = true;
  }
  function bar() {
    const plan = viewName === 'plan',
      hydro = plan && visible().includes('h');
    $('floorbar').hidden = !plan;
    $('systems').hidden = !hydro;
    if (!plan) {
      $('floorHint').hidden = true;
      return;
    }
    const levels = Levels.all(current),
      others = levels.filter((f) => f !== current);
    $('levelSelect').innerHTML = options(levels, Levels.index(current));
    $('levelAdd').disabled = levels.length >= 20;
    $('overlayBox').hidden = $('originPick').hidden = !others.length;
    $('overlay').innerHTML =
      opt('', 'Wyłącz') +
      (others.length > 1 ? opt('all', 'Wszystkie piętra') : '') +
      options(others, overlay);
    if (overlay === 'all') $('overlay').value = 'all';
    $('showMarks').checked = marks;
    for (const button of $$('[data-net]'))
      button.setAttribute('aria-pressed', String(filter === button.dataset.net));
    $('originPick').textContent = aligning ? 'Anuluj wyrównanie' : 'Wyrównaj';
    const ghosts = others.filter((f) => overlay === 'all' || Levels.index(f) === overlay);
    const hint = aligning
      ? 'Wskaż na aktywnym rzucie wspólny punkt odniesienia, np. narożnik klatki schodowej. Powtórz na pozostałych piętrach.'
      : ghosts.length
        ? 'Podgląd: ' +
          (overlay === 'all' ? 'wszystkie piętra' : Levels.name(ghosts[0])) +
          ' · ' +
          (ghosts.some((g) => !g.ratio) || !current.ratio
            ? 'Brak wspólnej skali. Ustaw skalę na każdym rzucie.'
            : !current.origin || ghosts.some((g) => !g.origin)
              ? 'Użyj „Wyrównaj” na każdym rzucie, aby wskazać wspólny punkt.'
              : 'Rzuty wyrównane według punktów odniesienia.')
        : '';
    $('floorHint').hidden = !hint;
    tx('floorHint', hint);
    tx('wRef', [...new Set([current.ref, Levels.name(current), current.title])].join(' · '));
  }
  function change(level, id = null) {
    const prev = Levels.index(current);
    if (level === prev) return;
    if (mode !== 'select' && pending.length) {
      notify('Najpierw zakończ albo anuluj rysowanie.');
      bar();
      return;
    }
    if (overlay === level) overlay = prev;
    aligning = false;
    historyList = [];
    release();
    Levels.swap(current, level);
    if (current.energy?.hydro) current.energy.hydro.source = '';
    current.active = active;
    choose(current);
    $('openPlan').click();
    if (id) {
      pick(id);
      centerSelected();
    }
  }
  function activate(net, points = marks) {
    filter = net;
    marks = points;
    if (active === 'h' && focusId && !nodes('h').some((z) => z.id === focusId)) focusId = null;
    bar();
  }
  function filterBy(net, points) {
    if (EditPlan.on()) cancel();
    if (mode === 'line' && active === 'h' && net !== 'all' && Levels.defaults[toolType] !== net) {
      notify('Zakończ trasę lub anuluj ją przed zmianą instalacji.');
      bar();
      return;
    }
    if (mode === 'marker' && active === 'h' && (!points || (net !== 'all' && net !== $('pointSystem').value)))
      cancel();
    activate(net, points);
    paint();
    renderPanel();
  }
  function reveal(b, id) {
    if (b !== 'h') return;
    const z = current.layers.h.find((x) => x.id === id);
    if (z && !shown(b, z)) activate('all', true);
  }
  function placeOrigin(x, y) {
    if (!aligning) return false;
    if (x >= 0 && y >= 0 && x <= current.w && y <= current.h) {
      current.origin = [x, y];
      aligning = false;
      bar();
      paint();
      persist();
      renderPanel();
      notify('Zapisano punkt odniesienia · ' + Levels.name(current));
    }
    return true;
  }
  function ghost() {
    const ghosts = (current.floors || []).filter((x) => overlay === 'all' || Levels.index(x) === overlay);
    const factor = current.w / 1240,
      at = current.origin;
    let svg = '';
    for (const f of ghosts) {
      const file = Levels.photo(current, f);
      if (file && !ghostURLs.has(file)) ghostURLs.set(file, URL.createObjectURL(file));
      const [x, y] = Levels.project(f, current, 0, 0),
        k = Levels.scale(f, current);
      svg +=
        '<g pointer-events="none" aria-hidden="true" class="underLevel" transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        k +
        ')">';
      if (file)
        svg +=
          '<image opacity=".34" href="' +
          ghostURLs.get(file) +
          '" width="' +
          f.w +
          '" height="' +
          f.h +
          '"/>';
      svg +=
        '<rect x="0" y="0" width="' +
        f.w +
        '" height="' +
        f.h +
        '" stroke="#6087a7" stroke-width="' +
        (2 * factor) / k +
        '" stroke-dasharray="10 8" fill="none"/>';
      for (const b of visible())
        for (const z of nodes(b, f)) {
          const color = b === 'h' ? hydroColor(z) : spec[b].tone;
          svg += z.path
            ? '<polyline points="' +
              z.path.map((p) => p.join(',')).join(' ') +
              '" fill="none" stroke="' +
              color +
              '" opacity=".42" stroke-width="' +
              (6 * factor) / k +
              '" stroke-dasharray="8 5"/>'
            : '<circle cx="' +
              z.x +
              '" cy="' +
              z.y +
              '" r="' +
              (14 * factor) / k +
              '" fill="' +
              color +
              '" opacity=".27"/>';
        }
      svg += '</g>';
    }
    if (at && (ghosts.length || aligning))
      svg +=
        '<g class="underLevel" pointer-events="none" transform="translate(' +
        at.join(' ') +
        ') scale(' +
        factor +
        ')" stroke="#cd510e" stroke-width="3" fill="none"><circle r="11"/><path d="M-19 0H19M0-19V19"/></g>';
    return svg;
  }
  function hydroColor(z) {
    return z.path
      ? tone('h', z.t)
      : { drain: '#7255a3', heating: '#a33b55', water: '#175da4' }[Levels.network(z)];
  }
  function badges() {
    if (!visible().includes('h') || !marks || !current.risers?.length) return '';
    const marker = new Set();
    for (const l of current.risers)
      if (filter === 'all' || filter === Levels.defaults[l.type]) {
        marker.add(l.from);
        marker.add(l.to);
      }
    return nodes('h')
      .filter((z) => marker.has(z.id))
      .map(
        (z) =>
          '<g pointer-events="none" transform="translate(' +
          z.x +
          ' ' +
          z.y +
          ') scale(' +
          current.w / 1240 +
          ')"><circle r="25" fill="none" stroke="#007968" stroke-width="3" stroke-dasharray="6 4"/><text y="46" font-size="21" font-weight="700" fill="#007968" text-anchor="middle" stroke="white" stroke-width="4" paint-order="stroke">↕</text></g>',
      )
      .join('');
  }
  function pointForm(b, z) {
    if (z.t === 'KA' && z.inverts && Drain.check(z, current.ratio).z)
      return '<p class="note sp8">Wysokość trasy w 3D wynika z profilu dna.</p>';
    const select =
      b === 'h' && !z.path
        ? '<label class="formlabel">Instalacja<select id="editSystem">' +
          Object.entries(Levels.networks)
            .map(([v, n]) => opt(v, n))
            .join('') +
          '</select></label>'
        : '';
    return (
      select +
      '<label class="formlabel">Wysokość od posadzki [cm]<input type="text" inputmode="decimal" maxlength="10" id="altitude" placeholder="0" value="' +
      safe(PointEdit.display(z.z)) +
      '"></label>'
    );
  }
  function lengths(z) {
    return Levels.links(current)
      .filter((l) => l.to === z.id || l.from === z.id)
      .map((l) => {
        const other = l.from === z.id ? l.b : l.a;
        return (
          '<div class="piping"><b>' +
          safe(l.type) +
          ' ↕ ' +
          safe(Levels.name(other.f)) +
          ' · ' +
          safe(other.point.id) +
          '</b><small>' +
          metres(l.vertical) +
          ' w pionie' +
          (l.horizontal === null
            ? ' · sprawdź skale'
            : l.horizontal > 0.001
              ? ' + ' + metres(l.horizontal) + ' w poziomie'
              : '') +
          '</small><button type="button" data-jump="' +
          l.i +
          '">Przejdź</button><button type="button" data-cut="' +
          l.i +
          '">Rozłącz</button></div>'
        );
      })
      .join('');
  }
  function updateLengths() {
    const z = current.layers.h.find((x) => x.id === focusId);
    if ($('pipeLinks') && z) $('pipeLinks').innerHTML = lengths(z);
  }
  function bind(b, z) {
    if (b !== 'h' || z.path) return;
    $('editSystem').value = Levels.network(z);
    $('editSystem').onchange = (e) => {
      remember();
      z.system = e.target.value;
      if (filter !== 'all') activate(z.system, true);
      refresh();
    };
    const pane = document.createElement('div');
    pane.innerHTML =
      '<button class="btn sm light sp12" id="connectLevel">↕ Połącz z piętrem</button><div id="pipeLinks"></div>';
    $('inspect').append(pane);
    updateLengths();
    $('connectLevel').onclick = () => {
      if (!current.floors?.length) {
        notify('Najpierw dodaj drugą kondygnację.');
        return;
      }
      const target = () => current.floors.find((f) => f.level === Number($('riserFloor').value));
      tx('riserSource', Levels.name(current) + ' · ' + z.id + ' · ' + nameOf('h', z));
      $('riserType').innerHTML = Object.entries(spec.h.traces)
        .map(([t, n]) => opt(t, n))
        .join('');
      $('riserType').value = { water: 'ZW', heating: 'CO', drain: 'KA' }[Levels.network(z)];
      $('riserFloor').innerHTML = options(
        Levels.all(current).filter((f) => f !== current),
        Levels.index(current) + 1,
      );
      const load = () => {
        const f = target();
        $('riserEnd').innerHTML =
          opt('', 'Nowy punkt w tym samym miejscu') +
          f.layers.h
            .filter((i) => !i.path)
            .map((i) => opt(i.id, i.id + ' · ' + nameOf('h', i) + ' ' + (i.note || '')))
            .join('');
        tx(
          'riserNote',
          (!current.ratio || !f.ratio
            ? 'Bez skali obu planów położenie jest poglądowe. Wycena długości wymaga kalibracji. '
            : '') +
            'Nowy punkt przejmie wysokość nad posadzką. Przy przesunięciu doliczamy odcinek poziomy na piętrze docelowym.',
        );
      };
      $('riserFloor').onchange = load;
      load();
      $('riserError').hidden = true;
      $('riserForm').onsubmit = (e) => {
        e.preventDefault();
        const f = target();
        let end;
        try {
          end = Levels.connect(current, z, f, $('riserType').value, $('riserEnd').value);
        } catch (error) {
          $('riserError').hidden = false;
          tx('riserError', error.message);
          return;
        }
        $('riserDialog').close();
        filter = 'all';
        marks = true;
        overlay = Levels.index(current);
        change(f.level, end.id);
        notify('Połączono ' + z.id + ' ↕ ' + end.id);
      };
      $('riserDialog').showModal();
    };
    $('pipeLinks').onclick = (e) => {
      const { cut, jump } = e.target.dataset;
      if (cut !== undefined) {
        remember();
        current.risers.splice(Number(cut), 1);
        refresh();
        notify('Rozłączono piętra. Oba punkty pozostają na planach.');
      }
      if (jump !== undefined) {
        const l = Levels.links(current)[Number(jump)],
          other = l.from === z.id ? l.b : l.a;
        filter = 'all';
        marks = true;
        change(other.f.level, other.point.id);
      }
    };
  }
  function setup() {
    $('levelName').value = Levels.name(current);
    $('levelHeight').value = dec(Levels.height(current));
    $('levelSlab').value = dec(Levels.slab(current));
    $('levelError').hidden = true;
    $('resetOrigin').hidden = !current.origin;
    tx(
      'levelInfo',
      'Poziom posadzki: ' +
        metres(Levels.elevations(current)[Levels.index(current)]) +
        '. Wysokość pomieszczeń i stropu wyznacza poziom kolejnej kondygnacji.',
    );
    $('levelDialog').showModal();
  }
  function init() {
    $('levelSelect').onchange = (e) => change(Number(e.target.value));
    $('levelAdd').onclick = () => createForm(null, false, true);
    $('levelEdit').onclick = setup;
    $('levelForm').onsubmit = (e) => {
      e.preventDefault();
      const read = (id) => {
        const s = $(id).value.trim().replace(',', '.');
        return /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
      };
      const h = read('levelHeight'),
        s = read('levelSlab'),
        name = $('levelName').value.trim();
      if (!(h >= 0.5 && h <= 20 && s >= 0 && s <= 3 && name)) {
        tx('levelError', 'Podaj nazwę, wysokość od 0,5 do 20 m i strop od 0 do 3 m.');
        $('levelError').hidden = false;
        return;
      }
      Object.assign(current, { height: h, slab: s, levelName: name });
      $('levelDialog').close();
      bar();
      refresh();
    };
    $('resetOrigin').onclick = () => {
      delete current.origin;
      $('levelDialog').close();
      bar();
      refresh();
    };
    $('originPick').onclick = () => {
      cancel();
      aligning = !aligning;
      bar();
      paint();
    };
    $('overlay').onchange = (e) => {
      overlay = e.target.value === '' ? null : e.target.value === 'all' ? 'all' : Number(e.target.value);
      release();
      bar();
      paint();
    };
    $('show3d').onclick = () => Scene.open(filter, marks);
    for (const btn of $$('[data-net]')) btn.onclick = () => filterBy(btn.dataset.net, marks);
    $('showMarks').onchange = (e) => filterBy(filter, e.target.checked);
  }
  return {
    bar,
    hydroColor,
    activate,
    filter: () => filter,
    reset,
    nodes,
    shown,
    reveal,
    change,
    placeOrigin,
    ghost,
    badges,
    pointForm,
    bind,
    updateLengths,
    init,
    stopAlign() {
      aligning = false;
    },
  };
})();
