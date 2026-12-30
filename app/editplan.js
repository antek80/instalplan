/* Zmiana geometrii przez wskazywanie, również na ekranie dotykowym. */
const EditPlan = (() => {
  let target = null;
  const list = () => current.layers[active];
  const selected = () => list().find((p) => p.id === focusId);
  const on = () => ['move', 'reshape'].includes(mode);
  function startEdit(el) {
    target = null;
    mode = el.path ? 'reshape' : 'move';
    pending = [];
    Elec.clearWire();
    toolbar();
    paint();
    renderPanel();
    PlanTouch.showBoard();
  }
  function hint() {
    const item = selected();
    if (mode === 'move')
      return (
        'Wskaż nowe miejsce dla ' +
        focusId +
        '. Liczba powiązanych końców tras: ' +
        Geometry.linked(FloorUI.nodes(active), item).length +
        '.'
      );
    if (target)
      return target.add ? 'Wskaż położenie nowego załamania trasy.' : 'Wskaż nowe położenie wierzchołka.';
    return 'Wybierz kółko, żeby je przesunąć, lub +, żeby dodać załamanie.';
  }
  const canRemove = () => target && !target.add && target.i > 0 && target.i < selected().path.length - 1;
  function setPanel(panel) {
    panel.innerHTML =
      '<div class="box"><h3>' +
      safe(focusId) +
      (mode === 'move' ? ' · Przesuń punkt' : ' · Zmień trasę') +
      '</h3><p class="note sp8">' +
      safe(hint()) +
      '</p></div>' +
      (mode === 'reshape' && selected().cid
        ? '<p class="note sp8">Końce przewodu zmienisz, przesuwając połączone punkty.</p>'
        : '') +
      (canRemove() ? '<button class="btn sm light sp12" id="removeBend">Usuń załamanie</button>' : '');
    if ($('removeBend'))
      $('removeBend').onclick = () => {
        const r = selected(),
          copy = structuredClone(r);
        if (!Geometry.removeCorner(copy, target.i))
          return notify('Sąsiednie wierzchołki nie mogą się pokrywać.');
        remember();
        r.path = copy.path;
        if (r.inverts) r.inverts.splice(target.i, 1);
        refresh();
        notify('Usunięto załamanie trasy ' + focusId);
      };
  }
  function guides(factor) {
    if (mode !== 'reshape') return '';
    const row = selected();
    const scale = $('sheet').getBoundingClientRect().width / current.w;
    const r = PlanTouch.coarse()
      ? 10 / Math.max(0.00001, scale)
      : Math.max(9 * factor, Math.min(28 * factor, 9 / Math.max(0.00001, scale)));
    return (
      '<g data-ghost="1">' +
      Geometry.handles(row)
        .map(({ pt, i, add }) => {
          const focus = target?.i === i && target?.add === add;
          return (
            '<g transform="translate(' +
            pt.join(' ') +
            ') scale(' +
            r / 10 +
            ')" data-handle="' +
            i +
            '" data-action="' +
            (add ? 'add' : 'shift') +
            '" role="button" aria-label="' +
            (add ? 'Dodaj załamanie na odcinku ' : 'Przesuń wierzchołek ') +
            (add ? i : i + 1) +
            '" tabindex="0" style="cursor:pointer"><circle r="12" stroke="white" stroke-width="2" fill="' +
            (focus ? '#aa5204' : '#005e55') +
            '"/>' +
            (add
              ? '<path d="M-5 0H5M0-5V5" stroke="white" stroke-width="2.5"/>'
              : '<circle r="5" fill="white"/>') +
            '</g>'
          );
        })
        .join('') +
      '</g>'
    );
  }
  function handle(el) {
    target = { i: +el.dataset.handle, add: el.dataset.action === 'add' };
    toolbar();
    paint();
    renderPanel();
  }
  function snap(pt, touch = false) {
    const px = $('sheet').getBoundingClientRect().width / current.w;
    const targets = FloorUI.nodes(active);
    if (touch) return Geometry.snapped(targets, pt, 16 / Math.max(px, 0.00001));
    return Geometry.snapped(
      targets,
      pt,
      Math.min(26 * Math.min(current.w / 1240, current.h / 890), 11 / Math.max(px, 0.00001)),
    );
  }
  function place(pt, source, touch = false) {
    const item = selected();
    if (!item) {
      cancel();
      return;
    }
    if (mode === 'reshape') {
      const button =
        source.closest('[data-handle]') || (touch && !target ? PlanTouch.nearHandle(item, pt) : null);
      if (button) {
        handle(button);
        return;
      }
      if (!target) {
        notify('Najpierw wybierz kółko lub + na trasie.');
        return;
      }
      const copy = structuredClone(item),
        { i, add } = target;
      if (!add && (i === 0 || i === item.path.length - 1)) pt = snap(pt, touch);
      if (!Geometry.reshape(copy, i, add, pt)) return notify('Wskaż miejsce poza sąsiednim wierzchołkiem.');
      remember();
      item.path = copy.path;
      if (add && item.inverts) item.inverts.splice(i, 0, '');
    } else {
      const copy = structuredClone(list());
      if (
        !Geometry.move(
          copy.filter((z) => FloorUI.shown(active, z)),
          copy.find((z) => z.id === item.id),
          pt,
        )
      )
        return notify('Inny punkt lub wierzchołek już leży w tym miejscu.');
      remember();
      current.layers[active] = copy;
    }
    refresh();
    notify('Zmieniono ' + item.id + ' · Możesz cofnąć zmianę');
  }
  $('sheet').addEventListener('keydown', (e) => {
    const button = e.target.closest('[data-handle]');
    if (mode === 'reshape' && button && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      handle(button);
    }
  });
  return { on, place, hint, startEdit, guides, snap, setPanel };
})();
