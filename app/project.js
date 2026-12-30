const $ = (id) => document.getElementById(id);
const $$ = (ss) => Array.from(document.querySelectorAll(ss));
const safe = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const tx = (id, t) => ($(id).textContent = t);
const round = (n) => Math.round(n * 100) / 100;
const dec = (n, d = 2) =>
  Number(n).toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: d });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const paths = {
  expand: 'M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  storage: 'M5 3h12l4 4v14H3V3h2 M7 3v6h9V3 M7 21v-8h10v8',
  sync: 'M20 5v5h-5M4 19v-5h5M4.6 9a8 8 0 0 1 14.85-.5M19.4 15a8 8 0 0 1-14.85.5',
  connect: 'M3 16h5v5H3zM16 3h5v5h-5zM5.5 16v-6a4 4 0 0 1 4-4H16M15 14h6m-3-3v6',
  list: 'M3 5h1m0 7H3m0 7h1M8 5h13M8 12h13M8 19h13',
  switch: 'M3 4h18v16H3zM9 4v16m6-16v16M5.5 10h1m5 3h1m5-3h1',
  tree: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  save: 'M4 4h12l4 4v12H4zM8 4v6h7V4M8 20v-6h8v6',
  more: 'M5 11h.2v1H5zM12 11h.2v1H12zm7 0h.2v1H19z',
  edit: 'M4 16 16 4a2 2 0 0 1 4 4L8 20H4zM14 6l4 4',
  archive: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  plot: 'M3 3v17h18M7 15l4-5 4 2 5-7',
  euro: 'M21 5a8.6 8.6 0 1 0 0 14M3 10h13M3 14h12',
  check: 'M5 12l4 4L19 6',
  layers: 'm2 8 10-5 10 5-10 5Zm0 4 10 5 10-5M2 16l10 5 10-5',
  plan: 'M3 3h18v18H3zM10 3v6m0 4v8m5-9h6M3 9h3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  next: 'm9 6 6 6-6 6',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  back: 'M21 12H4m6-6-6 6 6 6',
  out: 'M6 18 18 6M7 6h11v11',
  gallery: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',
  info: 'M12 21a9 9 0 1 1 .01 0M12 16v-5m0-3.5v.1',
  folder: 'M3 20V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1ZM3 10h18',
  e: 'm13.5 2-10 12H11l-1 8 10.5-13H13z',
  h: 'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM8.5 14a3.6 3.6 0 0 0 3 3.6',
  r: 'M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M4 16h10a2.5 2.5 0 1 1-2.5 2.5',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zm11-3h1',
  upload: 'M4 15v5h16v-5M12 16V4M6 10l6-6 6 6',
  pin: 'M12 22S4.5 15 4.5 9.5a7.5 7.5 0 0 1 15 0C19.5 15 12 22 12 22Zm0-9.5A3 3 0 1 0 12 6.5a3 3 0 0 0 0 6Z',
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  cursor: 'M4 3l16.5 8-7 2-2.5 7z',
  route: 'M3 15h5v5H3zM16 4h5v5h-5zM5.5 15V6.5H16',
  ruler: 'M3 16 16 3l5 5L8 21zM7 12l3 3m0-6 2 2m1-5 3 3',
  pump: 'M2 5h20v14H2zM5 19v2m14-2v2M14 5v14m3-10h2m-2 3h2M8 16a4 4 0 1 1 .01 0M8 8v8m-4-4h8',
  doc: 'M5 3h10l4 4v14H5zM14 3v6h5M9 13h6m-6 4h4',
  x: 'M6 6l12 12M6 18 18 6',
  sun: 'M12 16a4 4 0 1 1 .01 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
};
const ico = (k) =>
  '<svg aria-hidden="true" class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
$$('[data-i]').forEach((x) => x.insertAdjacentHTML('afterbegin', ico(x.dataset.i)));
$('pMark').src = $('brand').src;
const spec = ProjectData.spec;
const keys = Object.keys(spec);
const tint = (k) => '--tone:' + spec[k].tone + ';--wash:' + spec[k].wash;
const colors = {
  E: '#ae5802',
  EL: '#c17803',
  ZW: '#155ead',
  CW: '#c73d50',
  KA: '#7255a3',
  CO: '#a33b73',
  NA: '#006d95',
  WYV: '#b34a22',
  N: '#006d95',
  W: '#b34a22',
  J: '#005e55',
  PC: '#16477f',
};
const tone = (b, t) => colors[t] || spec[b].tone;
const dashed = (t) => ['EL', 'CW', 'WYV', 'KA'].includes(t);
const nameOf = (b, item) => (item.path ? spec[b].traces : spec[b].types)[item.t];
const base = () => ({ e: [], h: [], r: [] });
// Ekran startowy nie jest projektem. Do biblioteki trafia dopiero nazwany dokument.
function startScreen() {
  return {
    id: '',
    name: '',
    ref: '',
    title: '',
    w: 1240,
    h: 890,
    ratio: null,
    scope: [],
    active: null,
    layers: base(),
    saved: 0,
  };
}
let storeDb = null,
  projects = new Map(),
  current = startScreen(),
  selected = new Set(),
  multi = false,
  active = 'e',
  focusId = null;
let historyList = [],
  mode = 'select',
  toolType = '',
  pending = [],
  zoom = 1,
  underlay = '',
  noticeTimer,
  loaded = false;
function notify(t) {
  clearTimeout(noticeTimer);
  tx('alert', t);
  $('alert').hidden = false;
  noticeTimer = setTimeout(() => ($('alert').hidden = true), 2400);
}
function dbAccess(fn, mode = 'readonly') {
  return new Promise((ok, no) => {
    const t = storeDb.transaction('projects', mode);
    const a = fn(t.objectStore('projects'));
    t.oncomplete = () => ok(a.result);
    t.onabort = () => no(t.error);
    t.onerror = () => no(t.error);
  });
}
async function load() {
  let local = [];
  try {
    storeDb = await new Promise((ok, no) => {
      const q = indexedDB.open('InstalPlan-v1', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('projects', { keyPath: 'id' });
      q.onsuccess = () => ok(q.result);
      q.onerror = q.onblocked = () => no(new Error('Brak dostępu'));
    });
    local = await dbAccess((s) => s.getAll());
  } catch {
    storeDb = null;
  }
  await LocalProjects.start(local);
}
function persist() {
  return current.id ? LocalProjects.save(current) : Promise.resolve();
}
function miniature(b) {
  if (!underlay && !current.layers[b].length) return branchSymbol(b);
  const s = Math.min(1240 / current.w, 890 / current.h),
    w = current.w * s,
    h = current.h * s;
  const parts = current.layers[b]
    .map((i) => {
      const col = tone(b, i.t);
      if (i.path)
        return (
          '<polyline points="' +
          i.path.map((p) => p.map((c) => round(c * s)).join(',')).join(' ') +
          '" stroke="' +
          col +
          '" fill="none" stroke-width="14" ' +
          (dashed(i.t) ? 'stroke-dasharray="27 18"' : '') +
          ' stroke-linejoin="round" stroke-linecap="round"/>'
        );
      const main = ['J', 'PC', 'R'].includes(i.t);
      return (
        '<g transform="translate(' +
        round(i.x * s) +
        ' ' +
        round(i.y * s) +
        ')" stroke="' +
        col +
        '" stroke-width="10" fill="white">' +
        (main
          ? '<rect x="-48" y="-35" width="96" height="70" rx="8" fill="' +
            col +
            '"/><path d="' +
            (b === 'e'
              ? 'M9-21-9 3H6L-5 20'
              : b === 'r'
                ? 'M-28-15 0 15M-28 15 0-15M14-12H29M14 12H29'
                : 'M-32 0h64M0-22v44M-16-16 16 16M-16 16 16-16') +
            '" stroke="white" fill="none" stroke-width="7"/>'
          : i.t === 'W'
            ? '<rect x="-21" y="-21" width="42" height="42" rx="3"/>'
            : '<circle r="22"/>' +
              (i.t === 'O'
                ? '<path d="M-14-14 14 14M-14 14 14-14" stroke-width="6"/>'
                : '<circle fill="' + col + '" r="5"/>')) +
        '</g>'
      );
    })
    .join('');
  return (
    '<svg viewBox="-35 -30 ' +
    (w + 70) +
    ' ' +
    (h + 60) +
    '" aria-hidden="true">' +
    (underlay ? '<image width="' + w + '" height="' + h + '" opacity=".86" href="' + underlay + '"/>' : '') +
    parts +
    '</svg>'
  );
}
function initCards() {
  $('options').innerHTML = keys
    .map(
      (b) =>
        '<button class="branch" style="' +
        tint(b) +
        '" data-b="' +
        b +
        '" aria-pressed="false" aria-label="' +
        spec[b].name +
        '"><span class="check">' +
        ico('check') +
        '</span><span class="art">' +
        miniature(b) +
        '</span><span class="strip"><span class="head"><span class="tile">' +
        ico(b) +
        '</span>' +
        spec[b].name +
        '</span><span class="summary">' +
        spec[b].text +
        '</span></span></button>',
    )
    .join('');
  $$('.branch').forEach(
    (el) =>
      (el.onclick = () => {
        const b = el.dataset.b;
        if (selected.has(b)) selected.delete(b);
        else selected.add(b);
        updateScope();
      }),
  );
}
function choose(obj = startScreen()) {
  PlanTouch.exit();
  if (obj !== current) {
    historyList = [];
    zoom = 1;
  }
  FloorUI.reset(obj);
  current = obj;
  if (underlay) URL.revokeObjectURL(underlay);
  underlay = current.file ? URL.createObjectURL(current.file) : '';
  initCards();
  selected = new Set(current.scope);
  multi = false;
  focusId = null;
  pending = [];
  mode = 'select';
  $('workspace').hidden = true;
  $('choose').hidden = false;
  document.body.classList.remove('editing', 'quoting');
  $('homeNav').hidden = false;
  $('workNav').hidden = true;
  Elec.prepare(current);
  Elec.reset();
  resetNav();
  const empty = !current.id;
  $('choose').classList.toggle('noProject', empty);
  document.title = empty ? 'InstalPlan • Projekty' : current.name + ' • InstalPlan';
  tx('cName', empty ? 'Nowy projekt' : current.name);
  tx('cRef', current.ref);
  $('cRef').hidden = empty;
  $('settings').hidden = empty;
  tx('openLabel', empty ? 'Utwórz projekt' : 'Otwórz rzut');
  tx(
    'introText',
    empty
      ? 'Zaznacz branże i rozpocznij od pustego arkusza lub wgraj plan domu.'
      : 'Zaznacz jedną lub kilka branż. Wszystkie korzystają z tego samego rzutu.',
  );
  tx(
    'cFloor',
    empty
      ? 'Bez wgranego planu możesz rysować na pustym arkuszu.'
      : current.file
        ? current.title +
          '  ·  ' +
          (current.fileName?.length > 41
            ? current.fileName.slice(0, 30) + '…' + current.fileName.slice(-9)
            : current.fileName || 'Własny rzut')
        : current.title + '  ·  Bez podkładu',
  );
  $('cFloor').title = current.fileName || '';
  updateScope();
  LocalProjects.paint();
  window.scrollTo(0, 0);
}
function updateScope() {
  $$('.branch').forEach((el) => el.setAttribute('aria-pressed', selected.has(el.dataset.b)));
  const num = selected.size;
  $('all').querySelector('span').textContent = num === 3 ? 'Odznacz wszystkie' : 'Zaznacz wszystkie';
  $('openPlan').disabled = !num || !loaded;
  tx('count', num ? 'Wybrano ' + num + ' z 3' : 'Wybierz branżę');
  $('dot').classList.toggle('ready', num > 0);
  const hiddenCount = keys
    .filter((k) => !selected.has(k) && current.scope.includes(k))
    .reduce((acc, b) => acc + current.layers[b].length, 0);
  tx(
    'remember',
    hiddenCount ? 'Odznaczone instalacje pozostaną zapisane.' : 'Zakres możesz zmienić w dowolnym momencie.',
  );
}
$('all').onclick = () => {
  selected = selected.size === keys.length ? new Set() : new Set(keys);
  updateScope();
};
$('back').onclick = $('scope').onclick = () => choose(current);
$('info').onclick = () => $('aboutInfo').showModal();
$$('[data-close]').forEach((x) => (x.onclick = () => x.closest('dialog').close()));
$('openPlan').onclick = () => {
  if (!selected.size || !loaded) return;
  if (!current.id) {
    createForm(null, true);
    return;
  }
  current.scope = keys.filter((b) => selected.has(b));
  active = selected.has(current.active) ? current.active : [...selected][0];
  current.active = active;
  persist();
  $('choose').hidden = true;
  $('workspace').hidden = false;
  document.body.classList.add('editing');
  $('workNav').hidden = false;
  $('homeNav').hidden = true;
  tx('wName', current.name);
  tx('wRef', current.ref + '   ·   ' + current.title);
  const sheet = $('sheet');
  sheet.setAttribute('viewBox', '0 0 ' + current.w + ' ' + current.h);
  sheet.innerHTML =
    (underlay
      ? '<image href="' +
        underlay +
        '" width="' +
        current.w +
        '" height="' +
        current.h +
        '" preserveAspectRatio="none"/>'
      : '') + '<g id="drawing"></g>';
  zoom = 1;
  selectBranch(active);
  fit();
  window.scrollTo(0, 0);
};
function setTabs() {
  $('tabs').innerHTML =
    current.scope
      .map(
        (b) =>
          '<button class="tab" data-tab="' +
          b +
          '" style="' +
          tint(b) +
          '" aria-pressed="' +
          (active === b) +
          '">' +
          ico(b) +
          spec[b].name +
          '</button>',
      )
      .join('') +
    (current.scope.length > 1
      ? '<button class="tab stack" title="' +
        (multi ? 'Pokaż tylko aktywną branżę' : 'Pokaż razem') +
        '" aria-label="Pokaż razem" aria-pressed="' +
        multi +
        '" id="mix">' +
        ico('layers') +
        '<span>' +
        (multi ? 'Razem · ' + current.scope.length : 'Pokaż razem') +
        '</span></button>'
      : '');
  $$('#tabs [data-tab]').forEach(
    (x) =>
      (x.onclick = () => {
        selectBranch(x.dataset.tab);
        current.active = active;
        persist();
      }),
  );
  if ($('mix'))
    $('mix').onclick = () => {
      multi = !multi;
      setTabs();
      if (viewName !== 'plan') navigate('plan');
      else {
        renderPanel();
        paint();
      }
    };
}
function selectBranch(b, id = null) {
  Elec.clearFocus();
  active = b;
  focusId = id;
  pending = [];
  mode = 'select';
  Elec.clearWire();
  setTabs();
  navigate('plan');
}
function fit() {
  if ($('workspace').hidden || $('mapView').hidden) return;
  const box = $('board'),
    padding = window.innerWidth < 760 ? 16 : 31;
  const scale =
    Math.min((box.clientWidth - padding) / current.w, (box.clientHeight - padding) / current.h) * zoom;
  const sw = Math.max(1, current.w * scale),
    sh = Math.max(1, current.h * scale);
  $('sheet').style.width = sw + 'px';
  $('sheet').style.height = sh + 'px';
  $('sheetHolder').style.width = sw + padding - 2 + 'px';
  $('sheetHolder').style.height = sh + padding - 2 + 'px';
  tx('zoomLabel', Math.round(zoom * 100) + '%');
  $('in').disabled = zoom >= PlanTouch.maxZoom;
  $('out').disabled = zoom <= 1;
}
new ResizeObserver(() => {
  if ($('workspace').hidden || $('mapView').hidden) return;
  fit();
  if (PlanTouch.coarse() || EditPlan.on()) paint();
}).observe($('board'));
function setZoom(next, anchor = PlanTouch.anchor(), center = PlanTouch.center()) {
  const board = $('board');
  zoom = PlanTouch.limit(next);
  fit();
  if (zoom === 1) {
    board.scrollLeft = 0;
    board.scrollTop = 0;
    return;
  }
  const r = $('sheet').getBoundingClientRect();
  board.scrollLeft += r.left + r.width * anchor[0] - center[0];
  board.scrollTop += r.top + r.height * anchor[1] - center[1];
}
$('in').onclick = () => {
  setZoom(zoom * 1.4);
  paint();
};
$('out').onclick = () => {
  setZoom(zoom / 1.4);
  paint();
};
$('zoomLabel').onclick = () => {
  setZoom(1);
  paint();
};
function visible() {
  return multi ? [...current.scope.filter((b) => b !== active), active] : [active];
}
function itemInfo(b, i) {
  return safe(i.id + ' · ' + nameOf(b, i) + (i.note ? ' · ' + i.note : ''));
}
function lengthOf(path) {
  return path.slice(1).reduce((sum, p, j) => sum + dist(p, path[j]), 0);
}
function distanceLabel(item) {
  return current.ratio ? dec(lengthOf(item.path) * current.ratio) + ' m' : 'Brak skali';
}
function paint() {
  const factor = Math.min(current.w / 1240, current.h / 890);
  const symbolFactor =
    PlanTouch.coarse() && $('sheet').getBoundingClientRect().width
      ? Math.max(factor, 0.46 * PlanTouch.perPixel())
      : factor;
  const labels = new Map();
  let lines = '',
    points = '';
  for (const b of visible()) {
    const arr = FloorUI.nodes(b);
    for (const item of arr) {
      const { t, id } = item,
        c = b === 'e' ? Elec.color(item, tone(b, t)) : b === 'h' ? FloorUI.hydroColor(item) : tone(b, t),
        picked = b === active && id === focusId;
      const attrs =
        ' class="node' +
        (picked ? ' selected' : '') +
        (b === 'e' ? Elec.highlight(item) : '') +
        '" data-id="' +
        safe(id) +
        '" data-owner="' +
        b +
        '" tabindex="' +
        (mode === 'select' || (mode === 'wire' && b === 'e' && !item.path) ? 0 : -1) +
        '" role="button" aria-label="' +
        itemInfo(b, item) +
        '"';
      if (item.path) {
        const label = b === 'e' && item.cid ? item.cid : null;
        labels.set(label || t, { c, n: safe(label || spec[b].traces[t]), dash: dashed(t) });
        const coords = item.path.map((p) => p.join(',')).join(' ');
        const segment = (color, size, css = '', ex = '') =>
          '<polyline points="' +
          coords +
          '" stroke="' +
          color +
          '" stroke-width="' +
          size * factor +
          '" fill="none" stroke-linecap="round" stroke-linejoin="round" class="' +
          css +
          '" ' +
          ex +
          '/>';
        lines +=
          '<g' +
          attrs +
          '><title>' +
          itemInfo(b, item) +
          '</title>' +
          segment('#16394c40', 21, 'halo') +
          segment('white', 9) +
          segment(c, 5.4, '', dashed(t) ? 'stroke-dasharray="' + 14 * factor + ' ' + 9 * factor + '"' : '') +
          segment('transparent', 23) +
          (t === 'KA' && item.inverts ? Drain.overlay(item, current.ratio, factor) : '') +
          '</g>';
        continue;
      }
      const x = item.x,
        y = item.y,
        main = ['R', 'PC', 'J'].includes(t);
      const left = x > current.w - 116 * symbolFactor;
      const cap = 12 + id.length * 12.7;
      const shift = left ? -cap - 21 : 21,
        offset = y < 38 * symbolFactor ? 5 : -31;
      const label =
        '<g class="pointLabel" transform="translate(' +
        shift +
        ' ' +
        offset +
        ')"><rect x="-1" y="-1" width="' +
        (cap + 2) +
        '" height="28" fill="#ffffff" opacity=".95" rx="5"/><text x="' +
        cap / 2 +
        '" y="19" font-size="21" font-family="Consolas,monospace" font-weight="700" fill="' +
        c +
        '" text-anchor="middle">' +
        id +
        '</text></g>';
      const special = main
        ? '<rect x="-' +
          (cap / 2 + 5) +
          '" width="' +
          (cap + 10) +
          '" height="39" y="-19.5" rx="6" fill="' +
          c +
          '" stroke="white" stroke-width="3"/><text x="0" y="7" font-size="21" font-family="Consolas,monospace" font-weight="700" text-anchor="middle" fill="white">' +
          id +
          '</text>'
        : '';
      const symbol =
        t === 'W'
          ? '<rect x="-13" y="-13" width="26" height="26" rx="2" fill="white"/><path d="M-7 0H7"/>'
          : '<circle r="13.8" fill="white"/>' +
            (t === 'O'
              ? '<path d="M-9-9 9 9M-9 9 9-9" stroke-width="3.3"/>'
              : t === 'G'
                ? '<path d="M-5-5v10M5-5v10" stroke-width="4"/>'
                : '<circle r="4.3" stroke="none" fill="' + c + '"/>');
      points +=
        '<g' +
        attrs +
        ' transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        symbolFactor +
        ')"><title>' +
        itemInfo(b, item) +
        '</title><circle class="halo" r="' +
        (main ? 40 : 32) +
        '" fill="' +
        c +
        '" fill-opacity=".12" stroke="' +
        c +
        '" stroke-dasharray="6 4" stroke-width="2.5"/>' +
        (main ? special : '<g stroke="' + c + '" stroke-width="4.5">' + symbol + '</g>' + label) +
        '<circle r="28" fill="transparent"/></g>';
    }
  }
  const draft =
    mode === 'wire'
      ? Elec.preview(symbolFactor)
      : pending.length
        ? '<g data-ghost="1" pointer-events="none"><polyline points="' +
          pending.map((v) => v.join(',')).join(' ') +
          '" stroke="' +
          (mode === 'line' ? tone(active, toolType) : '#bc4289') +
          '" stroke-width="' +
          6 * factor +
          '" fill="none" stroke-dasharray="' +
          factor * 10 +
          ' ' +
          factor * 8 +
          '"/>' +
          pending
            .map(
              ([x, y]) =>
                '<circle cx="' +
                x +
                '" cy="' +
                y +
                '" r="' +
                10 * symbolFactor +
                '" stroke="#122d42" stroke-width="' +
                4 * symbolFactor +
                '" fill="white"/>',
            )
            .join('') +
          '</g>'
        : '';
  $('drawing').innerHTML =
    FloorUI.ghost() + lines + points + FloorUI.badges() + draft + EditPlan.guides(factor);
  $('sheet').classList.toggle('hasFocus', active === 'e' && Elec.isHighlighted());
  $('legend').innerHTML =
    [...labels.values()]
      .map(
        (l) =>
          '<span><span class="swatch ' +
          (l.dash ? 'broken' : '') +
          '" style="--color:' +
          l.c +
          '"></span>' +
          l.n +
          '</span>',
      )
      .join('') ||
    '<span>' +
      visible()
        .map((b) => spec[b].name)
        .join(' · ') +
      '</span>';
  tx('units', current.ratio ? 'Skala ustawiona' : 'Brak skali');
  $('inspectPoint').hidden = !focusId || mode !== 'select';
  if (focusId) tx('inspectPoint', 'Dane ' + focusId);
  tx('pTitle', current.name + ' · ' + current.title);
  tx(
    'pInfo',
    current.ref +
      '   /   ' +
      current.scope
        .filter((b) => visible().includes(b))
        .map((b) => spec[b].name)
        .join('   +   '),
  );
  tx('pDate', 'InstalPlan   •   ' + new Date().toLocaleDateString('pl-PL'));
}

function renderPanel() {
  const b = active,
    config = spec[b],
    list = FloorUI.nodes(b);
  const item = list.find((i) => i.id === focusId);
  const panel = $('panel');
  panel.style.cssText = tint(b);
  const pts = list.filter((i) => !i.path);
  $('activeHead').innerHTML =
    '<div class="flex between"><div class="flex"><span class="tile">' +
    ico(b) +
    '</span><div><h2>' +
    config.name +
    '</h2><small>Punkty: ' +
    pts.length +
    '  ·  Trasy: ' +
    (list.length - pts.length) +
    '</small></div></div></div>' +
    (multi ? '<p class="note sp8">Widać wszystkie wybrane branże. Zmiany dotyczą aktywnej warstwy.</p>' : '');
  const links = config.links;
  $('resources').hidden = !links.length;
  $('resources').innerHTML =
    '<span class="label">Powiązane materiały</span>' +
    links
      .map(
        ([href, t, icon], i) =>
          '<a class="' +
          (i ? 'sub' : 'new') +
          '" target="_blank" rel="noopener" href="' +
          href +
          '">' +
          (icon ? ico(icon) : '') +
          '<span>' +
          t +
          '</span>' +
          ico('out') +
          '</a>',
      )
      .join('');
  const inspect = $('inspect');
  let html = '';
  if (EditPlan.on()) {
    EditPlan.setPanel(inspect);
    return;
  }
  if (mode !== 'select') {
    html =
      '<div class="box"><h3>' +
      (mode === 'marker'
        ? config.types[toolType]
        : mode === 'line'
          ? config.traces[toolType]
          : 'Kalibracja') +
      '</h3><p class="note sp8">' +
      safe($('hintText').textContent) +
      '</p></div>';
    if (mode === 'wire') html = Elec.wireHelp();
    if (mode === 'line' && pending.length > 1)
      html += '<p class="sp12">Długość · ' + distanceLabel({ path: pending }) + '</p>';
    inspect.innerHTML = html;
    return;
  }
  if (list.length)
    html +=
      '<label class="formlabel">Element na rzucie<select id="pickItem"><option value="">Wybierz element…</option>' +
      [...pts, ...list.filter((i) => i.path)]
        .map(
          (i) =>
            '<option value="' +
            i.id +
            '" ' +
            (i.id === focusId ? 'selected' : '') +
            '>' +
            itemInfo(b, i) +
            '</option>',
        )
        .join('') +
      '</select></label>';
  if (!item) {
    html +=
      '<p class="note sp12">' +
      (list.length
        ? 'Dotknij symbolu lub trasy na rzucie, aby sprawdzić szczegóły.'
        : 'Ta warstwa jest pusta. Dodaj pierwszy element na swoim rzucie.') +
      '</p>' +
      '<div class="flex sp12" style="gap:8px;flex-wrap:wrap"><button class="btn sm light" id="panelPin">' +
      ico('pin') +
      'Dodaj punkt</button><button class="btn sm light" id="panelLine">' +
      ico('route') +
      'Trasa</button></div>';
    if (!current.ratio)
      html += '<button class="printlink sp12" id="scaleNow">' + ico('ruler') + 'Ustaw skalę planu</button>';
    if (b === 'r' && pts.length)
      html +=
        '<div class="box sp12"><div class="flex between"><small>Nawiewy <b>' +
        pts.filter((i) => i.t === 'N').length +
        '</b></small><small>Wywiewy <b>' +
        pts.filter((i) => i.t === 'W').length +
        '</b></small></div></div>';
  } else {
    const airflow = b === 'r' && (item.t === 'W' || item.t === 'N');
    html +=
      '<div class="flex between sp12"><div class="spaced"><span class="chip">' +
      item.id +
      '</span><h3>' +
      nameOf(b, item) +
      '</h3></div><button id="unpick" class="mini" aria-label="Odznacz element">' +
      ico('x') +
      '</button></div>' +
      (item.path ? '<p class="note sp8">Długość w rzucie · <b>' + distanceLabel(item) + '</b></p>' : '') +
      '<form id="editItem"><label class="formlabel">' +
      (item.path ? 'Opis odcinka' : 'Miejsce / opis') +
      '<input type="text" name="note" maxlength="70" id="note" placeholder="Opcjonalny opis" value="' +
      safe(item.note) +
      '"></label>' +
      FloorUI.pointForm(b, item) +
      (b === 'e' ? Elec.powerField(item) : '') +
      (airflow
        ? '<label class="formlabel">Strumień powietrza [m³/h]<input type="text" inputmode="decimal" autocomplete="off" id="flow" aria-describedby="pointWarning" maxlength="10" value="' +
          safe(PointEdit.display(item.flow)) +
          '" placeholder="Uzupełnij wartość"></label>'
        : '') +
      '<div class="flex between editActions"><div class="editStatus" data-edit-status>' +
      ico('storage') +
      '<div>Zapis automatyczny<small data-save-state>' +
      safe($('saveState').textContent) +
      '</small></div></div>' +
      '<p id="pointWarning" data-edit-error role="alert" hidden></p><button class="delete" type="button" id="removeItem">Usuń</button></div></form>' +
      '<button class="btn sm light sp12 editGeometry" id="editGeometry">' +
      ico(item.path ? 'route' : 'pin') +
      (item.path ? 'Zmień trasę' : 'Przesuń punkt') +
      '</button>';
  }
  inspect.innerHTML = html;
  if (b === 'e') Elec.addPanel(inspect, item);
  if ($('pickItem'))
    $('pickItem').onchange = (e) => {
      focusId = e.target.value || null;
      renderPanel();
      paint();
      centerSelected();
    };
  if (item) {
    $('unpick').onclick = () => pick(null);
    $('editGeometry').onclick = () => EditPlan.startEdit(item);
    $('removeItem').onclick = () => {
      if (b === 'e' && !Elec.canDelete(item)) return;
      const snapshot = remember();
      if (b === 'h' && item.path) snapshot.pipe = Geometry.removePipe(current, item.id);
      current.layers[b] = current.layers[b].filter((i) => i.id !== item.id);
      if (b === 'h' && current.risers)
        current.risers = current.risers.filter((l) => l.from !== item.id && l.to !== item.id);
      if (b === 'e') Elec.afterDelete(item);
      focusId = null;
      refresh();
      notify('Usunięto ' + item.id + ' · Możesz cofnąć zmianę');
    };
    PointEdit.bind($('editItem'), item, b);
    FloorUI.bind(b, item);
    if (b === 'h' && item.t === 'KA' && item.path) {
      const grade = document.createElement('div');
      grade.className = 'piping';
      grade.innerHTML =
        '<b>' +
        safe(Drain.caption(item, current.ratio)) +
        '</b><br><button type="button" id="checkGrade">Sprawdź spadek →</button>';
      inspect.append(grade);
      $('checkGrade').onclick = () => navigate('grades');
    }
  } else {
    $('panelPin').onclick = () => prepare('marker');
    $('panelLine').onclick = () => prepare('line');
    if ($('scaleNow')) $('scaleNow').onclick = () => start('scale');
  }
}
function centerSelected() {
  const chosen = current.layers[active].find((it) => it.id === focusId);
  if (!chosen || zoom === 1) return;
  const [x, y] = chosen.path ? chosen.path[Math.floor(chosen.path.length / 2)] : [chosen.x, chosen.y];
  const box = $('board'),
    rect = $('sheet').getBoundingClientRect(),
    v = box.getBoundingClientRect();
  box.scrollLeft += rect.left - v.left + (rect.width * x) / current.w - box.clientWidth / 2;
  box.scrollTop += rect.top - v.top + (rect.height * y) / current.h - box.clientHeight / 2;
}
function pick(id) {
  focusId = id;
  renderPanel();
  paint();
}
function lastChange() {
  return historyList.findLastIndex((x) => x.id === current.id && (x.active === active || x.scaleOnly));
}
function remember(branch = active) {
  const scaleOnly = mode === 'scale';
  historyList.push({
    id: current.id,
    risers: branch === 'h' && current.risers ? structuredClone(current.risers) : null,
    layer: scaleOnly ? null : structuredClone(current.layers[branch]),
    electric: branch === 'e' && !scaleOnly ? structuredClone(current.electric) : null,
    active: branch,
    ratio: current.ratio,
    scaleOnly,
  });
  if (historyList.length > 60) historyList.shift();
  return historyList.at(-1);
}
function refresh() {
  pending = [];
  mode = 'select';
  Elec.clearWire();
  toolbar();
  paint();
  renderPanel();
  updateNav();
  persist();
}
function undo() {
  if (mode === 'wire') {
    Elec.undoWire();
    return;
  }
  if (mode === 'marker' && series?.length) {
    const pos = lastChange(),
      last = series.at(-1);
    if (pos < 0 || current.layers[active].at(-1)?.id !== last) return;
    const [snapshot] = historyList.splice(pos, 1);
    current.layers[active] = snapshot.layer;
    series.pop();
    toolbar();
    paint();
    renderPanel();
    persist();
    return;
  }
  if (mode !== 'select') {
    if (pending.length) {
      pending.pop();
      toolbar();
      paint();
      renderPanel();
    } else cancel();
    return;
  }
  const pos = lastChange();
  if (pos < 0) return;
  const [snapshot] = historyList.splice(pos, 1);
  if (snapshot.scaleOnly) current.ratio = snapshot.ratio;
  else {
    if (active === 'h') {
      Geometry.undoPipes(current, snapshot);
      if (snapshot.risers) current.risers = snapshot.risers;
    }
    current.layers[active] = snapshot.layer;
    if (snapshot.electric) {
      current.electric = snapshot.electric;
      Elec.reset();
    }
  }
  current.active = active;
  focusId = null;
  if (viewName === 'plan') {
    setTabs();
    refresh();
  } else {
    persist();
    navigate(viewName);
  }
  notify(snapshot.scaleOnly ? 'Przywrócono skalę planu' : 'Cofnięto zmianę · ' + spec[active].name);
}
function cancel() {
  pending = [];
  Elec.clearWire();
  mode = 'select';
  toolbar();
  paint();
  renderPanel();
}
function toolbar() {
  if (mode !== 'marker') series = null;
  $('sheet').dataset.mode = mode;
  $('startWire').hidden = active !== 'e';
  $('startWire').setAttribute('aria-pressed', mode === 'wire');
  $('wireReady').hidden = mode !== 'wire';
  $$('.tool[data-mode]').forEach((x) => x.setAttribute('aria-pressed', mode === x.dataset.mode));
  $('hint').hidden = mode === 'select';
  $('undo').disabled = mode === 'select' ? lastChange() < 0 : !pending.length;
  $('commitLine').hidden = mode !== 'line';
  $('commitLine').disabled = pending.length < 2;
  $('endSeries').hidden = !series?.length;
  $('cancelTool').hidden = !!series?.length;
  const prefix = spec[active].name + ' · ';
  tx(
    'hintText',
    mode === 'marker'
      ? prefix + spec[active].types[toolType] + ' — wskaż miejsce na rzucie.'
      : mode === 'line'
        ? prefix +
          spec[active].traces[toolType] +
          (pending.length ? ' — wskaż kolejny punkt lub zakończ.' : ' — wskaż początek trasy.')
        : 'Wskaż ' + (pending.length ? 'koniec' : 'początek') + ' odcinka o znanej długości.',
  );
  if (mode === 'wire') Elec.wireHint();
  if (series) {
    $('undo').disabled = !series.length || lastChange() < 0;
    tx(
      'hintText',
      spec[active].types[toolType] +
        (series.length
          ? ' · Dodano ' + series.length + ' · Wskaż kolejny punkt.'
          : ' · Wskaż kolejne miejsca na rzucie.'),
    );
  }
  if (EditPlan.on()) tx('hintText', EditPlan.hint());
  if (mode === 'line' && pending.length > 1 && current.ratio)
    tx(
      'hintText',
      spec[active].traces[toolType] +
        ' · ' +
        distanceLabel({ path: pending }) +
        ' · Dodaj punkt lub zakończ.',
    );
  fit();
}
let series = null;
function start(m, t = '', repeat = false) {
  series = m === 'marker' && repeat ? [] : null;
  if (m !== 'wire') Elec.clearWire();
  mode = m;
  pending = [];
  toolType = t;
  focusId = null;
  toolbar();
  paint();
  renderPanel();
  PlanTouch.showBoard();
}
let newMode;
function prepare(m) {
  FloorUI.stopAlign();
  FloorUI.bar();
  if (mode === 'wire') cancel();
  if (m === 'select') {
    cancel();
    return;
  }
  if (m === 'scale') {
    start(m);
    return;
  }
  newMode = m;
  const straight = m === 'line',
    cg = spec[active];
  tx('addTitle', straight ? 'Narysuj trasę' : 'Dodaj punkt');
  tx('kindName', cg.name + (straight ? ' · Rodzaj trasy' : ' · Rodzaj punktu'));
  $('seriesOpt').hidden = straight;
  $('repeatPoint').checked = false;
  $('typePicker').innerHTML = Object.entries(straight ? cg.traces : cg.types)
    .map(([v, n]) => '<option value="' + v + '">' + n + '</option>')
    .join('');
  tx(
    'addHelp',
    straight
      ? 'Zaznacz początek, załamania i koniec trasy, a potem wybierz „Zakończ”.'
      : 'Na rzucie wskaż miejsce. Oznaczenie pojawi się automatycznie.',
  );
  const net = FloorUI.filter();
  $('mountZ').value = '';
  $('mountZ').setCustomValidity('');
  $('mountZ').oninput = () => $('mountZ').setCustomValidity('');
  $('systemField').hidden = active !== 'h' || straight;
  $('typePicker').onchange = () => {
    if (active === 'h' && !straight)
      $('pointSystem').value = net === 'all' ? Levels.defaults[$('typePicker').value] : net;
  };
  if (active === 'h' && net !== 'all')
    $('typePicker').value = straight
      ? { water: 'ZW', heating: 'CO', drain: 'KA' }[net]
      : { water: 'P', heating: 'M', drain: 'K' }[net];
  $('typePicker').onchange();
  $('addOptions').showModal();
}
$$('.tool[data-mode]').forEach((x) => (x.onclick = () => prepare(x.dataset.mode)));
$('repeatPoint').onchange = (e) =>
  tx(
    'addHelp',
    e.target.checked
      ? 'Każde dotknięcie zapisuje punkt. Użyj „Cofnij”, aby usunąć ostatni, lub „Zakończ”, aby wrócić do wyboru.'
      : 'Na rzucie wskaż miejsce. Oznaczenie pojawi się automatycznie.',
  );
$('addForm').onsubmit = (e) => {
  e.preventDefault();
  const z = PointEdit.parse('z', $('mountZ').value);
  if (z.error) {
    $('mountZ').setCustomValidity(z.error);
    $('mountZ').reportValidity();
    return;
  }
  if (active === 'h') {
    const net = newMode === 'line' ? Levels.defaults[$('typePicker').value] : $('pointSystem').value;
    if (
      (FloorUI.filter() !== 'all' && net !== FloorUI.filter()) ||
      (newMode === 'marker' && !$('showMarks').checked)
    )
      FloorUI.activate(FloorUI.filter() === 'all' ? 'all' : net, true);
  }
  $('addOptions').close();
  start(newMode, $('typePicker').value, $('repeatPoint').checked);
};
$('endSeries').onclick = () => {
  focusId = series?.at(-1) || null;
  cancel();
};
$('cancelTool').onclick = cancel;
$('undo').onclick = undo;
function pushItem(fields) {
  const list = current.layers[active],
    t = toolType;
  const id = Levels.nextId(current, active, t);
  const z = PointEdit.parse('z', $('mountZ').value).value;
  if (z != null) fields.z = z;
  if (active === 'h' && !fields.path && $('pointSystem').value) fields.system = $('pointSystem').value;
  remember();
  if (active === 'h' && fields.path) Geometry.removePipe(current, id);
  list.push({ id, t, ...fields, note: '' });
  if (mode === 'marker' && series) {
    series.push(id);
    toolbar();
    paint();
    renderPanel();
    persist();
    return;
  }
  focusId = id;
  refresh();
  notify('Dodano ' + id + ' · ' + spec[active].name);
}
$('commitLine').onclick = () => {
  if (mode === 'line' && pending.length > 1) pushItem({ path: pending.slice() });
};
function onPlan(e) {
  const svg = $('sheet'),
    pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const x = round(pt.x),
    y = round(pt.y),
    touch = PlanTouch.coarse(e);
  if (FloorUI.placeOrigin(x, y)) return;
  if (mode === 'wire') {
    Elec.wireClick(e, touch);
    return;
  }
  if (mode === 'select') {
    const raw = e.target.closest('[data-id]')?.dataset;
    const hit = touch && e.detail !== 0 ? PlanTouch.pickNear([x, y], raw) : raw;
    if (!hit) {
      pick(null);
      return;
    }
    if (hit.owner !== active) {
      selectBranch(hit.owner, hit.id);
      current.active = active;
      persist();
    } else pick(hit.id);
    return;
  }
  if (x < 0 || y < 0 || x > current.w || y > current.h) return;
  if (EditPlan.on()) {
    EditPlan.place([x, y], e.target, touch);
    return;
  }
  if (mode === 'marker') {
    pushItem({ x, y });
    return;
  }
  const xy = mode === 'line' ? EditPlan.snap([x, y], touch) : [x, y];
  if (pending.length && dist(pending[pending.length - 1], xy) < 1.6) {
    notify('Wskaż inny punkt.');
    return;
  }
  pending.push(xy);
  toolbar();
  paint();
  renderPanel();
  if (mode === 'scale' && pending.length === 2) {
    $('scaleWarn').hidden = true;
    $('distance').value = '';
    $('calibrate').showModal();
    $('distance').focus();
  }
}
$('sheet').addEventListener('click', onPlan);
$('sheet').addEventListener('keydown', (e) => {
  if (mode === 'select' && e.target.closest('[data-id]') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    onPlan(e);
    $('pickItem')?.focus();
  }
});
$('scaleForm').onsubmit = (e) => {
  e.preventDefault();
  const s = $('distance').value.trim().replace(',', '.');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s) || +s <= 0 || !isFinite(+s)) {
    $('scaleWarn').hidden = false;
    tx('scaleWarn', 'Wpisz długość większą od zera, np. 4,2.');
    return;
  }
  const ratio = +s / dist(pending[0], pending[1]);
  if (!(ratio >= 1e-10 && ratio <= 1e7)) {
    $('scaleWarn').hidden = false;
    tx('scaleWarn', 'Sprawdź odcinek i odległość.');
    return;
  }
  remember();
  current.ratio = ratio;
  $('calibrate').close();
  refresh();
  notify('Skala ustawiona dla wszystkich branż');
};
$('calibrate').onclose = () => {
  if (mode === 'scale') cancel();
};

document.addEventListener('keydown', (e) => {
  if (
    $('workspace').hidden ||
    viewName !== 'plan' ||
    document.querySelector('dialog[open]') ||
    e.target.matches('input,select,textarea')
  )
    return;
  if (e.key === 'Escape') {
    if (mode !== 'select') cancel();
    else if (PlanTouch.expanded()) PlanTouch.exit();
    else pick(null);
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  }
});
let cachePdf,
  previewUrl = '',
  pdfHandle = null,
  pdfTask = null,
  fileToken = 0,
  candidate = null,
  pageName = '';
async function getPdf() {
  function url64(s) {
    let bytes = Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
  }
  if (!cachePdf)
    cachePdf = (async () => {
      const p = await import(url64(pdfLib));
      p.GlobalWorkerOptions.workerSrc = url64(pdfWorker);
      return p;
    })();
  return cachePdf;
}
function clearCandidate() {
  ++fileToken;
  candidate = null;
  pageName = '';
  $('preview').hidden = true;
  $('pages').hidden = true;
  $('preview').removeAttribute('src');
  $('pickPage').innerHTML = '';
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = '';
  }
  pdfHandle = null;
  if (pdfTask) {
    const prev = pdfTask;
    pdfTask = null;
    Promise.resolve()
      .then(() => prev.destroy())
      .catch(() => {});
  }
  $('upload').value = '';
  $('submitProject').disabled = false;
  $('noFile').hidden = false;
  tx('fileName', 'Wybierz rzut z dysku');
  message('');
}
function message(s, bad = false) {
  tx('uploadMessage', s);
  $('uploadMessage').classList.toggle('warn', bad);
}
function busy() {
  candidate = null;
  $('submitProject').disabled = true;
  $('preview').hidden = true;
  $('noFile').hidden = true;
  message('Wczytywanie podkładu…');
}
function problem(token, txt) {
  if (token !== fileToken) return;
  message(txt || 'Nie udało się odczytać rzutu. Wybierz inny PDF, JPG, PNG lub WebP.', true);
  $('submitProject').disabled = true;
}
function take(blob, w, h, token, title) {
  if (token !== fileToken) return;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(blob);
  $('preview').src = previewUrl;
  $('preview').hidden = false;
  candidate = { file: blob, w, h, title, fileName: pageName };
  $('submitProject').disabled = false;
  message('Gotowe  ·  ' + w + ' × ' + h + ' px  ·  Ustaw skalę po otwarciu rzutu.');
}
async function pdfPage(n, token) {
  busy();
  try {
    const page = await pdfHandle.getPage(n);
    if (token !== fileToken) return;
    const orig = page.getViewport({ scale: 1 }),
      v = page.getViewport({ scale: Math.min(4, 3000 / Math.max(orig.width, orig.height)) });
    const cnv = document.createElement('canvas');
    cnv.width = Math.ceil(v.width);
    cnv.height = Math.ceil(v.height);
    const ctx = cnv.getContext('2d', { alpha: false });
    await page.render({ canvasContext: ctx, viewport: v, background: '#fff' }).promise;
    if (token !== fileToken) return;
    const blob = await new Promise((r) => cnv.toBlob(r, 'image/png'));
    page.cleanup();
    if (!blob) throw new Error('Empty page');
    take(blob, cnv.width, cnv.height, token, 'PDF · strona ' + n);
  } catch (e) {
    problem(token, 'Nie można wyświetlić strony. Spróbuj wybrać inną stronę lub plik graficzny.');
  }
}
async function readFile(file) {
  if (!file) return;
  clearCandidate();
  busy();
  const token = ++fileToken;
  pageName = file.name;
  tx('fileName', pageName);
  const oldName = initialName;
  initialName = planName(file);
  if (
    !['clone', 'replace', 'floor'].includes($('uploadHow').value) &&
    (!$('titleInput').value.trim() || $('titleInput').value === oldName)
  ) {
    $('titleInput').value = initialName;
    $('titleInput').setCustomValidity('');
  }
  try {
    const sig = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (token !== fileToken) return;
    const head = String.fromCharCode(...sig);
    if (file.type === 'application/pdf' || head.startsWith('%PDF') || /\.pdf$/i.test(file.name)) {
      const api = await getPdf();
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (token !== fileToken) return;
      const task = api.getDocument({
        data: bytes,
        useSystemFonts: true,
        isEvalSupported: false,
        useWasm: false,
        disableFontFace: false,
      });
      pdfTask = task;
      const doc = await task.promise;
      if (token !== fileToken) return;
      pdfHandle = doc;
      $('pickPage').innerHTML = Array.from(
        { length: doc.numPages },
        (_, i) => '<option value="' + (i + 1) + '">Strona ' + (i + 1) + ' z ' + doc.numPages + '</option>',
      ).join('');
      $('pages').hidden = doc.numPages < 2;
      await pdfPage(1, token);
    } else {
      const kind =
        sig[0] === 255 && sig[1] === 216
          ? 'image/jpeg'
          : sig[0] === 137 && head.slice(1, 4) === 'PNG'
            ? 'image/png'
            : head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP'
              ? 'image/webp'
              : '';
      if (!kind) return problem(token, 'Obsługiwane formaty to JPG, PNG, WebP i PDF.');
      const blob = file.slice(0, file.size, kind),
        pic = new Image(),
        url = URL.createObjectURL(blob);
      try {
        pic.src = url;
        await pic.decode();
        if (!pic.naturalWidth || !pic.naturalHeight) throw new Error();
        take(blob, pic.naturalWidth, pic.naturalHeight, token, 'Rzut budynku');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  } catch (e) {
    problem(
      token,
      e.name === 'PasswordException'
        ? 'Plik jest chroniony. Wybierz dostępny plik bez hasła lub obraz.'
        : undefined,
    );
  }
}
$('pickPage').onchange = () => pdfPage(+$('pickPage').value, ++fileToken);
$('browse').onclick = () => $('upload').click();
$('upload').onchange = (e) => readFile(e.currentTarget.files[0]);
$('browse').ondragover = (e) => {
  e.preventDefault();
};
$('browse').ondrop = (e) => {
  e.preventDefault();
  readFile(e.dataTransfer?.files[0]);
};
$('create').onclose = clearCandidate;
let quickPlan = false,
  afterCreateOpen = false,
  initialName = '';
function uploadChoice() {
  const way = $('uploadHow').value;
  const isFloor = way === 'floor' || way === 'replace';
  tx('newNameLabel', isFloor ? 'Nazwa kondygnacji' : 'Nazwa projektu');
  if (isFloor) {
    tx('newTitle', way === 'floor' ? 'Dodaj piętro' : 'Wymień podkład');
    tx('submitLabel', way === 'floor' ? 'Dodaj i otwórz' : 'Wymień rzut');
    $('titleInput').value = way === 'floor' ? 'Piętro ' + Levels.all(current).length : Levels.name(current);
    $('placeNote').hidden = false;
    tx(
      'placeNote',
      way === 'floor'
        ? 'Wybierz obraz lub stronę PDF. Bez pliku nowy arkusz przejmie wymiary i skalę bieżącego piętra.'
        : 'Po zmianie podkładu sprawdź pozycje punktów i ustaw skalę od nowa. Zapisz kopię, jeśli zmieniasz kadr.',
    );
    return;
  }
  tx('newTitle', quickPlan ? 'Wgraj plan domu' : 'Nowy projekt');
  tx('submitLabel', afterCreateOpen ? 'Utwórz i otwórz' : 'Wybierz instalacje');
  const clone = !!current.id && $('uploadHow').value === 'clone' && quickPlan;
  $('placeNote').hidden = !clone;
  if (clone) {
    tx(
      'placeNote',
      'Kopia zachowa oznaczenia, dane i wycenę z projektu „' +
        current.name +
        '”. Użyj tego wariantu wyłącznie przy tym samym kadrze rzutu. Po wczytaniu ustaw skalę i sprawdź pozycje punktów.',
    );
  }
  $('titleInput').value = clone ? current.name.slice(0, 47) + ' (kopia)' : initialName;
}
function planName(file) {
  return (
    file?.name
      ?.replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 56) || ''
  );
}
function createForm(file = null, openAfter = false, addFloor = false) {
  if (!loaded) return;
  quickPlan = !!file;
  afterCreateOpen = openAfter;
  $('projectList').close();
  $('newForm').reset();
  clearCandidate();
  $('titleInput').setCustomValidity('');
  $('uploadHow').value = addFloor ? 'floor' : 'fresh';
  $('howWrap').hidden = !quickPlan || !current.id;
  $('placeNote').hidden = true;
  tx('newTitle', quickPlan ? 'Wgraj plan domu' : 'Nowy projekt');
  initialName = planName(file);
  tx('submitLabel', openAfter ? 'Utwórz i otwórz' : 'Wybierz instalacje');
  uploadChoice();
  $('create').showModal();
  $('titleInput').focus();
  if (file) readFile(file);
}
$('uploadHow').onchange = uploadChoice;
$('make').onclick = $('new').onclick = () => createForm();
$('homeDrop').onclick =
  $('workDrop').onclick =
  $('listDrop').onclick =
    () => {
      $('planQuick').value = '';
      $('planQuick').click();
    };
$('planQuick').onchange = (e) => {
  const f = e.target.files[0];
  if (f) createForm(f);
};
window.addEventListener('dragover', (e) => {
  if (!e.dataTransfer?.types.includes('Files') || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  document.body.classList.add('dragDrop');
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dragDrop');
});
window.addEventListener('drop', (e) => {
  document.body.classList.remove('dragDrop');
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  if (!document.querySelector('dialog[open]')) createForm(e.dataTransfer.files[0]);
});
function movePlanToCopy(baseProject, plan) {
  const p = structuredClone(baseProject),
    sx = plan.w / p.w,
    sy = plan.h / p.h;
  for (const b of keys)
    for (const z of p.layers[b]) {
      if (z.path) z.path = z.path.map(([x, y]) => [round(x * sx), round(y * sy)]);
      else {
        z.x = round(z.x * sx);
        z.y = round(z.y * sy);
      }
    }
  if (p.origin) p.origin = [p.origin[0] * sx, p.origin[1] * sy];
  Object.assign(p, plan, { ratio: null, id: uid(), ref: nextRef(), archived: false, cleanPlan: true });
  if (p.quote) p.quote.number = 'O-' + p.ref;
  return p;
}
$('newForm').onsubmit = (e) => {
  e.preventDefault();
  if ($('submitProject').disabled) return;
  const name = $('titleInput').value.trim();
  if (!name) {
    $('titleInput').setCustomValidity('Wpisz nazwę projektu.');
    $('titleInput').reportValidity();
    $('titleInput').oninput = () => $('titleInput').setCustomValidity('');
    return;
  }
  if (quickPlan && !candidate) {
    message('Wybierz poprawny plik z planem.', true);
    return;
  }
  const way = $('uploadHow').value;
  if (current.id && way === 'floor') {
    if (Levels.all(current).length >= 20) {
      message('Projekt mieści do 20 kondygnacji.', true);
      return;
    }
    const frame = Levels.add(current, name, candidate, !candidate);
    $('create').close();
    pending = [];
    if (!$('workspace').hidden) FloorUI.change(frame.level);
    else {
      Levels.swap(current, frame.level);
      choose(current);
      persist();
    }
    notify('Dodano ' + name + (frame.ratio ? '' : ' · ustaw skalę'));
    return;
  }
  if (current.id && way === 'replace' && candidate) {
    const f = movePlanToCopy(current, candidate);
    for (const key of ['w', 'h', 'file', 'fileName', 'title', 'ratio', 'layers', 'origin'])
      if (f[key] !== undefined) current[key] = f[key];
    current.levelName = name;
    historyList = [];
    const wasOpen = !$('workspace').hidden;
    $('create').close();
    choose(current);
    if (wasOpen) $('openPlan').click();
    else persist();
    notify('Sprawdź skalę i położenie elementów.');
    return;
  }
  const clone = !!current.id && quickPlan && $('uploadHow').value === 'clone';
  const p = clone
    ? movePlanToCopy(current, candidate)
    : { ...startScreen(), id: uid(), ref: nextRef(), title: 'Rzut', cleanPlan: true, ...candidate };
  p.name = name;
  if (quickPlan || !current.id) {
    p.scope = keys.filter((k) => selected.has(k));
    p.active = p.scope.includes(active) ? active : null;
  }
  const openNow = afterCreateOpen && p.scope.length > 0;
  $('create').close();
  choose(p);
  if (openNow) $('openPlan').click();
  else persist();
  if (candidate)
    notify(openNow ? 'Plan wczytany. Ustaw skalę planu.' : 'Plan wczytany. Wybierz branże i otwórz rzut.');
};
