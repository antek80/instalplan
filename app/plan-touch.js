// Operacje na widoku nigdy nie modyfikują kalibracji ani geometrii projektu.
const PlanTouch = (() => {
  const maxZoom = 12,
    limit = (z) => Math.max(1, Math.min(maxZoom, z));
  const coarse = (e) =>
    e?.pointerType === 'touch' || window.innerWidth <= 760 || matchMedia('(pointer: coarse)').matches;
  const expanded = () => document.body.classList.contains('plan-focus');
  function center() {
    const b = $('board').getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  }
  function anchor([x, y] = center()) {
    const r = $('sheet').getBoundingClientRect();
    return r.width && r.height ? [(x - r.left) / r.width, (y - r.top) / r.height] : [0.5, 0.5];
  }
  const perPixel = () => current.w / Math.max(1, $('sheet').getBoundingClientRect().width);
  function segmentDistance([x, y], [a, b], [c, d]) {
    const dx = c - a,
      dy = d - b,
      l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / l)) : 0;
    return Math.hypot(x - a - dx * t, y - b - dy * t);
  }
  function nearest(groups, pt, units) {
    let mark = null,
      route = null,
      pointRadius = 20 * units,
      lineRadius = 12 * units;
    // Aktywna warstwa jest pierwsza. Przy tej samej odległości ma pierwszeństwo.
    for (const [owner, nodes] of groups) {
      for (const node of nodes) {
        if (!node.path) {
          const d = Math.hypot(node.x - pt[0], node.y - pt[1]);
          if (d < pointRadius) {
            mark = { owner, id: node.id };
            pointRadius = d;
          }
        } else if (!mark) {
          for (let i = 1; i < node.path.length; i++) {
            const d = segmentDistance(pt, node.path[i - 1], node.path[i]);
            if (d < lineRadius) {
              route = { owner, id: node.id };
              lineRadius = d;
            }
          }
        }
      }
    }
    return mark || route;
  }
  function pickNear(pt, direct) {
    if (direct && current.layers[direct.owner]?.some((i) => i.id === direct.id && !i.path)) return direct;
    return (
      nearest(
        visible()
          .reverse()
          .map((b) => [b, current.layers[b]]),
        pt,
        perPixel(),
      ) || direct
    );
  }
  function nearHandle(item, pt) {
    let best = null,
      margin = 18 * perPixel();
    for (const guide of Geometry.handles(item)) {
      const d = dist(guide.pt, pt);
      if (d < margin) {
        best = guide;
        margin = d;
      }
    }
    return (
      best &&
      $('drawing').querySelector(
        '[data-handle="' + best.i + '"][data-action="' + (best.add ? 'add' : 'shift') + '"]',
      )
    );
  }
  function showBoard() {
    if (innerWidth > 760 || expanded()) return;
    const design = $('mapView').querySelector('.design');
    const r = design.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight)
      design.scrollIntoView({ block: r.height > innerHeight ? 'start' : 'nearest' });
  }
  function toggle(on) {
    if (expanded() === on) return;
    const point = anchor(),
      btn = $('expandPlan'),
      label = on ? 'Wróć do projektu' : 'Pełny ekran';
    document.body.classList.toggle('plan-focus', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.innerHTML = ico(on ? 'shrink' : 'expand') + '<span>' + label + '</span>';
    setZoom(zoom, point, center());
    paint();
    if (!on) showBoard();
  }
  const exit = () => toggle(false);
  function tabs(reveal = false) {
    const nav = $('eNav'),
      last = nav.scrollWidth - nav.clientWidth;
    const currentButton = nav.querySelector('[aria-pressed=true]');
    if (reveal && currentButton && last > 1) {
      const offset = currentButton.offsetLeft;
      if (offset < 40) nav.scrollLeft = 0;
      else if (offset + currentButton.offsetWidth > nav.scrollWidth - 40) nav.scrollLeft = last;
      else nav.scrollLeft = offset - (nav.clientWidth - currentButton.offsetWidth) / 2;
    }
    $('navBefore').hidden = nav.hidden || nav.scrollLeft <= 1;
    $('navAfter').hidden = nav.hidden || last - nav.scrollLeft <= 1;
  }
  // Zachowaj punkt rzutu pod środkiem gestu także po zmianie rozstawu palców.
  function gestures({ getZoom, at, scale, pan, done }) {
    const fingers = new Map();
    let pinch = null,
      last = null,
      dragged = false,
      blockClick = false;
    function pair() {
      const [[x, y], [u, v]] = fingers.values();
      return { mid: [(x + u) / 2, (y + v) / 2], span: Math.max(4, Math.hypot(u - x, v - y)) };
    }
    function begin() {
      if (fingers.size > 1) {
        dragged = true;
        const { mid, span } = pair();
        pinch = { span, zoom: getZoom(), point: at(mid) };
      } else {
        pinch = null;
        last = fingers.values().next().value;
      }
    }
    function down(e) {
      if (!fingers.size) {
        blockClick = false;
        dragged = false;
      }
      if (e.pointerType !== 'touch') return;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      begin();
      if (e.isTrusted) e.target.setPointerCapture?.(e.pointerId);
    }
    function move(e) {
      if (!fingers.has(e.pointerId)) return;
      const point = [e.clientX, e.clientY];
      fingers.set(e.pointerId, point);
      if (pinch) {
        const { mid, span } = pair();
        scale(limit((pinch.zoom * span) / pinch.span), pinch.point, mid);
      } else {
        const dx = last[0] - point[0],
          dy = last[1] - point[1];
        if (!dragged && Math.hypot(dx, dy) < 7) return;
        dragged = true;
        pan(dx, dy);
        last = point;
      }
    }
    function end(e) {
      if (!fingers.has(e.pointerId)) return;
      if (e.type === 'pointerup') move(e);
      else dragged = true;
      fingers.delete(e.pointerId);
      blockClick = dragged;
      if (fingers.size) begin();
      else if (dragged) done();
    }
    function click(e) {
      if ((blockClick || fingers.size > 1) && (e.detail !== 0 || e.pointerType === 'touch')) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    return { down, move, end, click };
  }
  function init() {
    const board = $('board'),
      nav = $('eNav');
    const touch = gestures({
      getZoom: () => zoom,
      at: anchor,
      scale: setZoom,
      pan(dx, dy) {
        if (zoom > 1) {
          board.scrollLeft += dx;
          board.scrollTop += dy;
        } else if (!expanded()) window.scrollBy(0, dy);
      },
      done() {
        paint();
      },
    });
    board.addEventListener('pointerdown', touch.down);
    board.addEventListener('pointermove', touch.move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      board.addEventListener(type, touch.end);
    board.addEventListener('click', touch.click, true);
    $('expandPlan').onclick = () => toggle(!expanded());
    $('inspectPoint').onclick = () => {
      exit();
      $('panel').scrollIntoView({ block: 'start' });
    };
    nav.addEventListener('scroll', () => tabs(), { passive: true });
    new ResizeObserver(() => tabs(true)).observe(nav);
    $('navBefore').onclick = () => {
      nav.scrollLeft -= nav.clientWidth * 0.68;
    };
    $('navAfter').onclick = () => {
      nav.scrollLeft += nav.clientWidth * 0.68;
    };
  }
  return {
    init,
    gestures,
    expanded,
    exit,
    showBoard,
    coarse,
    center,
    anchor,
    tabs,
    pickNear,
    nearHandle,
    nearest,
    limit,
    maxZoom,
    perPixel,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PlanTouch;
