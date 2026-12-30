/* Nawigacja i połączenie modułów aplikacji. */
let viewName = 'plan';
const names = {
  plan: ['Rzut', 'plan'],
  list: ['Obwody', 'list'],
  cab: ['Rozdzielnica', 'switch'],
  tree: ['Schemat', 'tree'],
  pv: ['Fotowoltaika', 'sun'],
  hydro: ['Przepływ w rurach', 'h'],
  heat: ['Straty ciepła', 'plot'],
  ozc: ['OZC', 'plot'],
  sizing: ['Dobór pompy', 'pump'],
  grades: ['Spadki KA', 'route'],
  network: ['Sieć KA', 'route'],
  pump: ['Pompa i energia', 'pump'],
  flows: ['Bilans powietrza', 'r'],
  ducts: ['Kanały', 'route'],
  hybrid: ['Hybrydy', 'tree'],
  quote: ['Wycena', 'doc'],
};
const byBranch = {
  e: ['plan', 'list', 'cab', 'tree', 'pv'],
  h: ['plan', 'hydro', 'grades', 'network', 'heat', 'ozc', 'sizing', 'pump'],
  r: ['plan', 'flows', 'ducts'],
};
const targetSection = {
  plan: 'mapView',
  list: 'electric',
  cab: 'electric',
  tree: 'electric',
  pv: 'energy',
  hydro: 'energy',
  heat: 'energy',
  pump: 'energy',
  ozc: 'energy',
  sizing: 'energy',
  grades: 'energy',
  network: 'energy',
  flows: 'vent',
  ducts: 'vent',
  hybrid: 'hybrid',
  quote: 'quote',
};
function resetNav() {
  viewName = 'plan';
  $('workspace').classList.remove('elMode', 'onModule');
  $('eNav').hidden = true;
  for (const id of new Set(Object.values(targetSection))) $(id).hidden = id !== 'mapView';
}
function updateNav() {
  const tabs = byBranch[active].slice();
  if (['quote', 'hybrid'].includes(viewName)) tabs.push(viewName);
  const parent = $('eNav');
  parent.hidden = false;
  parent.setAttribute('data-b', active);
  parent.style.cssText = tint(active);
  parent.innerHTML =
    tabs
      .map(
        (k) =>
          '<button data-ev="' +
          k +
          '" aria-pressed="' +
          (viewName === k) +
          '" data-b="' +
          active +
          '">' +
          ico(names[k][1]) +
          names[k][0] +
          (k === 'list' ? '<span id="eCount">' + current.electric.circuits.length + '</span>' : '') +
          '</button>',
      )
      .join('') + '<div class="eRight"><span class="dot"></span> Projekt roboczy</div>';
  parent.querySelectorAll('button').forEach((button) => (button.onclick = () => navigate(button.dataset.ev)));
  PlanTouch.tabs(true);
  $('workspace').classList.toggle('elMode', active === 'e');
  $('workspace').classList.toggle('onModule', viewName !== 'plan');
  document.body.classList.toggle('quoting', viewName === 'quote');
  $('qNav').classList.toggle('green', viewName === 'quote');
  $('qNav').classList.toggle('navy', viewName !== 'quote');
  $('hybridNav').classList.toggle('current', viewName === 'hybrid');
  FloorUI.bar();
  const mix = $('mix');
  if (mix) mix.hidden = viewName !== 'plan';
}
function navigate(view) {
  if (!Object.hasOwn(targetSection, view) || $('workspace').hidden) return;
  if (view !== 'plan') PlanTouch.exit();
  const need = keys.find((b) => view !== 'plan' && byBranch[b].includes(view));
  if (need && active !== need) {
    if (!current.scope.includes(need)) {
      notify('Dodaj branżę „' + spec[need].name + '” w zakresie projektu.');
      return;
    }
    current.active = active = need;
    focusId = null;
    multi = false;
    setTabs();
    persist();
  }
  FloorUI.stopAlign();
  const prev = viewName;
  viewName = view;
  Elec.clearWire();
  mode = 'select';
  pending = [];
  if (view !== 'plan') Elec.clearFocus();
  const chosen = targetSection[view];
  for (const id of new Set(Object.values(targetSection))) {
    $(id).hidden = id !== chosen;
    if (id !== chosen && id !== 'mapView') $(id).replaceChildren();
  }
  updateNav();
  if (chosen === 'mapView') {
    toolbar();
    paint();
    renderPanel();
    fit();
  } else if (chosen === 'electric') Elec.render(view);
  else if (view === 'ozc') Rooms.render($(chosen));
  else if (view === 'sizing') Sizing.render($(chosen));
  else if (view === 'network') NetworkView.render($(chosen));
  else if (view === 'grades') DrainView.render($(chosen));
  else if (chosen === 'energy') Energy.render($(chosen), view);
  else if (chosen === 'vent') Vent.render($(chosen), view);
  else if (chosen === 'hybrid') Hybrid.render($(chosen));
  else if (chosen === 'quote') Quote.render($(chosen));
  tx(
    'printDesc',
    chosen === 'mapView'
      ? 'Rzut poglądowy • bez stałej skali wydruku • do weryfikacji przed wykonaniem'
      : 'Wersja robocza • do weryfikacji przez projektanta',
  );
  if (view !== 'plan') {
    tx('pTitle', current.name + ' · ' + names[view][0]);
    tx(
      'pInfo',
      current.ref + '   /   ' + current.title + (view === 'hybrid' ? '' : '   /   ' + spec[active].name),
    );
    tx('pDate', 'InstalPlan   •   ' + new Date().toLocaleDateString('pl-PL'));
  }
  document.title = current.name + ' · ' + names[view][0] + ' | InstalPlan';
  if (prev !== view) window.scrollTo(0, 0);
}
function goToItem(branch, id) {
  if (!current.scope.includes(branch)) return;
  const item = current.layers[branch].find((x) => x.id === id);
  if (!item) return;
  current.active = active = branch;
  multi = false;
  Elec.clearFocus();
  FloorUI.reveal(branch, id);
  focusId = id;
  setTabs();
  navigate('plan');
  centerSelected();
  persist();
}
function getQuoteItems(scope = current.scope) {
  const rows = [];
  const levels = current.floors?.length ? Levels.all(current) : [current];
  const hydraulic = levels.flatMap((f) => f.layers.h);
  const local = (f, row) =>
    !f.level ? row : { ...row, id: 'level-' + f.level + '-' + row.id, ref: Levels.name(f) + ' · ' + row.ref };
  const include = (b) => scope.includes(b) && current.scope.includes(b),
    energy = Energy.items().filter((line) => include(line.branch));
  const { heat = {}, solar = {} } = current.hybrid || {};
  function device(branch, key, title, value) {
    const description = typeof value === 'string' ? value.trim() : '';
    if (!description) return;
    const label = description.toLocaleLowerCase('pl').startsWith(title.split(' ')[0].toLocaleLowerCase('pl'))
      ? description
      : title + ' · ' + description;
    rows.push({
      id: 'hybrid-' + key,
      branch,
      label,
      ref: 'Schemat hybrydowy',
      qty: 1,
      unit: 'szt.',
      review: 'hybrid',
    });
  }
  if (include('e')) {
    for (const f of levels) {
      rows.push(
        ...Elec.items({ ...f, scope: current.scope, energy: current.energy }).map((row) => local(f, row)),
      );
      for (const node of f.layers.e) {
        if (!node.path || node.cid) continue;
        rows.push(
          local(f, {
            id: 'el-sketch-' + node.id,
            ref: node.id,
            label: nameOf('e', node) + ' · szkic bez obwodu',
            qty: f.ratio ? lengthOf(node.path) * f.ratio : null,
            unit: 'm',
            branch: 'e',
            review: 'sketch',
          }),
        );
      }
    }
    // Falownik naniesiony na rzut jest już w zestawieniu elektrycznym.
    const inverter = rows.find((x) => x.id.endsWith('el-pt-F'));
    if (!inverter) device('e', 'inverter', 'Falownik', solar?.inverter);
    if (solar?.battery) device('e', 'storage', 'Magazyn energii', solar.storage);
  }
  if (include('h')) {
    const counter = new Map();
    for (const node of hydraulic) {
      if (node.path) continue;
      if (node.t === 'PC' && energy.some((x) => x.branch === 'h') && !counter.has('coveredPC')) {
        counter.set('coveredPC', true);
        continue;
      }
      const group = node.t;
      if (!counter.has(group))
        counter.set(group, {
          id: 'hy-' + group,
          label: nameOf('h', node),
          unit: 'szt.',
          qty: 0,
          branch: 'h',
          refs: [],
        });
      const entry = counter.get(group);
      entry.qty++;
      entry.refs.push(node.id);
    }
    for (const row of counter.values()) {
      if (row === true) continue;
      rows.push({ ...row, ref: row.refs.join(', ') });
    }
    rows.push(...Energy.pipeRows());
    if (current.risers?.length)
      for (const l of Levels.links(current)) {
        rows.push({
          branch: 'h',
          id: 'riser-' + l.from + '-' + l.to + '-' + l.type,
          label: 'Pion · ' + spec.h.traces[l.type],
          unit: 'm',
          qty: l.length,
          ref: l.from + ' ↕ ' + l.to,
          detail:
            dec(l.vertical, 3) +
            ' m w pionie' +
            (l.horizontal ? ' + ' + dec(l.horizontal, 3) + ' m w poziomie' : ''),
          ...(l.length == null ? { problem: 'Ustaw skalę na obu kondygnacjach.' } : {}),
        });
      }
    device('h', 'boiler', 'Kocioł', heat?.boiler);
    device('h', 'buffer', 'Bufor', heat?.buffer);
  }
  if (include('r')) for (const f of levels) rows.push(...Vent.items(f).map((row) => local(f, row)));
  for (const line of energy) {
    const source =
      line.branch === 'e'
        ? levels.flatMap((f) => f.layers.e).filter((x) => x.t === 'PV')
        : hydraulic.filter((x) => x.t === 'PC').slice(0, 1);
    rows.push({
      ...line,
      ref: source.map((x) => x.id).join(', ') || (line.branch === 'e' ? 'Bilans PV' : 'Dobór pompy'),
    });
  }
  return rows;
}
$('qNav').onclick = () => navigate('quote');
$('hybridNav').onclick = () => navigate('hybrid');
$('extraMenu').onclick = () => $('moreMenu').showModal();
$$('[data-menu]').forEach(
  (x) =>
    (x.onclick = () => {
      $('moreMenu').close();
      $(x.dataset.menu).click();
    }),
);
$('projectsNav').onclick = () => $('list').click();
$('sheet').addEventListener('keydown', (e) => {
  if (mode === 'wire' && e.target.closest('[data-id]') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    Elec.wireClick(e);
  }
});
$('sheet').addEventListener('pointerdown', (e) => {
  if (mode === 'select' && e.target.closest('[data-id]')?.dataset.owner !== 'e') Elec.clearFocus();
});
document.addEventListener('keydown', (e) => {
  if (
    e.key.toLowerCase() === 's' &&
    (e.ctrlKey || e.metaKey) &&
    loaded &&
    !document.querySelector('dialog[open]')
  ) {
    e.preventDefault();
    if (current.id) Backup.save();
    else createForm();
  }
});
Elec.init();
Backup.init();
PlanPDF.init();
PlanTouch.init();
FloorUI.init();
load();
