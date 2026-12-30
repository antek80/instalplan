// Rzut aksonometryczny. Współrzędne świata są w metrach, Z rośnie ku górze.
const Scene = (() => {
  let az = -0.53,
    tilt = 0.72,
    zoom = 1,
    dx = 0,
    dy = 0,
    drag = null,
    items = [],
    observer,
    labels = [],
    marked = null,
    urls = [],
    pointsVisible = true,
    editing = null;
  const canvas = $('scene'),
    ctx = canvas.getContext('2d'),
    dialog = $('sceneDialog');

  function project([x, y, z]) {
    const a = Math.cos(az),
      b = Math.sin(az),
      v = x * b + y * a;
    return [x * a - y * b, v * Math.sin(tilt) - z * Math.cos(tilt), v * Math.cos(tilt) + z * Math.sin(tilt)];
  }
  function draw() {
    if (!dialog.open) return;
    const box = canvas.getBoundingClientRect(),
      width = box.width,
      height = box.height;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    const spread = Number($('spread').value),
      floor = $('sceneLevel').value,
      filter = $('sceneSystem').value;
    const floors = items.filter((i) => !floor || String(i.n) === floor);
    const branch = filter === 'e' || filter === 'r' ? filter : 'h';
    const show = (b, z) =>
      current.scope.includes(b) &&
      (filter === 'all' || (b === branch && (b !== 'h' || Levels.shown(z, filter))));
    const vertices = [],
      segments = [],
      points = [];
    const point = (v) => {
      const a = project(v);
      vertices.push(a);
      return a;
    };
    const add = (a, b, color, width, dash = false) =>
      segments.push({ a, b, color, width, dash, depth: (a[2] + b[2]) / 2 });
    const world = (i, x, y, h = 0) => [(x - i.ox) * i.unit, (y - i.oy) * i.unit, i.base + spread * i.n + h];
    for (const i of floors) {
      const f = i.f;
      i.corners = [
        [0, 0],
        [f.w, 0],
        [f.w, f.h],
        [0, f.h],
      ].map(([x, y]) => point(world(i, x, y)));
      for (const b of current.scope)
        for (const z of f.layers[b]) {
          if (!show(b, z)) continue;
          const color = b === 'h' ? FloorUI.hydroColor(z) : tone(b, z.t),
            h = Levels.zOf(z);
          if (z.path) {
            const profile = z.t === 'KA' && z.inverts ? Drain.check(z, f.ratio) : null;
            const altitude = (j) => (profile?.z ? profile.z.at(j) / 100 : h);
            const path = z.path.map(([x, y], j) => point(world(i, x, y, altitude(j))));
            for (let j = 1; j < path.length; j++)
              add(
                path[j - 1],
                path[j],
                profile?.segments[j - 1]?.issue && profile.ready ? '#c03a21' : color,
                3.8,
                z.t === 'CW',
              );
            for (const at of [z.path[0], z.path.at(-1)]) {
              const m = f.layers[b].find(
                (m) =>
                  !m.path &&
                  m.x === at[0] &&
                  m.y === at[1] &&
                  show(b, m) &&
                  (b !== 'h' || Levels.network(m) === Levels.network(z)),
              );
              const endZ = altitude(at === z.path[0] ? 0 : -1);
              if (m && Levels.zOf(m) !== endZ)
                add(point(world(i, ...at, endZ)), point(world(i, ...at, Levels.zOf(m))), color, 2.6);
            }
          } else if (pointsVisible) {
            const v = point(world(i, z.x, z.y, h)),
              foot = point(world(i, z.x, z.y));
            if (h) add(foot, v, '#7592a6', 1.25, true);
            points.push({ v, foot, color, z, b, i, h });
          }
        }
    }
    let linkCount = 0;
    if (!floor && current.scope.includes('h'))
      for (const l of Levels.links(current)) {
        if (filter !== 'all' && filter !== Levels.defaults[l.type]) continue;
        const pos = ({ f, point: p }) => world(items[Levels.index(f)], p.x, p.y, Levels.zOf(p));
        const a = pos(l.a),
          b = pos(l.b),
          top = [a[0], a[1], b[2]];
        add(point(a), point(top), tone('h', l.type), 6);
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.001) add(point(top), point(b), tone('h', l.type), 3.8);
        linkCount++;
      }
    let x1 = Infinity,
      y1 = Infinity,
      x2 = -Infinity,
      y2 = -Infinity;
    for (const [x, y] of vertices) {
      x1 = Math.min(x, x1);
      y1 = Math.min(y, y1);
      x2 = Math.max(x, x2);
      y2 = Math.max(y, y2);
    }
    const k = Math.min((width - 54) / Math.max(x2 - x1, 0.1), (height - 76) / Math.max(y2 - y1, 0.1)) * zoom;
    const screen = ([x, y]) => [
      (x - (x1 + x2) / 2) * k + width / 2 + dx,
      (y - (y1 + y2) / 2) * k + height / 2 + dy,
    ];
    function line(a, b, color, w, dash = false) {
      ctx.beginPath();
      ctx.setLineDash(dash ? [7, 5] : []);
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const badge = (x, y, text, bg, fg) => {
      ctx.font = '600 12px system-ui';
      const w = ctx.measureText(text).width + 14;
      x = Math.max(2, Math.min(x, width - w - 2));
      y = Math.max(3, Math.min(y, height - 24));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 21, 5);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(text, x + 7, y + 15);
    };
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const i of floors) {
      const c = i.corners.map(screen),
        [a, b, , d] = c;
      ctx.beginPath();
      c.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,.52)';
      ctx.fill();
      ctx.strokeStyle = i.f === current ? '#428a89' : '#92acb9';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.save();
      ctx.transform(b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], ...a);
      if (i.img?.naturalWidth && $('scenePlans').checked) {
        ctx.globalAlpha = floors.length === 1 ? 0.73 : 0.45;
        ctx.drawImage(i.img, 0, 0, 1, 1);
      }
      ctx.restore();
      const g = ([u, v]) => [
        a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v,
        a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v,
      ];
      const step = Math.max(1, Math.ceil((i.f.w * i.unit) / 30), Math.ceil((i.f.h * i.unit) / 30));
      for (let q = step; q < i.f.w * i.unit; q += step) {
        const u = q / (i.f.w * i.unit);
        line(g([u, 0]), g([u, 1]), '#31537421', 0.85);
      }
      for (let q = step; q < i.f.h * i.unit; q += step) {
        const v = q / (i.f.h * i.unit);
        line(g([0, v]), g([1, v]), '#31537421', 0.85);
      }
      const left = c.reduce((a, b) => (a[0] < b[0] ? a : b));
      badge(
        left[0],
        left[1] - 23,
        Levels.name(i.f).slice(0, 22) + '  ·  +' + dec(i.base, 2) + ' m',
        i.f === current ? '#006d63' : '#284760',
        'white',
      );
    }
    for (const s of segments.sort((a, b) => a.depth - b.depth)) {
      const a = screen(s.a),
        b = screen(s.b);
      line(a, b, '#ffffffdd', s.width + 2);
      line(a, b, s.color, s.width, s.dash);
    }
    labels = [];
    for (const m of points.sort((a, b) => a.v[2] - b.v[2])) {
      const [x, y] = screen(m.v),
        hi = marked === m.z;
      labels.push({ ...m, x, y });
      ctx.beginPath();
      ctx.arc(x, y, hi ? 9 : 6, 0, Math.PI * 2);
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'white';
      ctx.stroke();
      if ($('sceneNames').checked || hi)
        badge(
          x + 8,
          y - 22,
          m.z.id + ' · ' + dec(m.h * 100, 1) + ' cm',
          hi ? '#112f43' : '#ffffffea',
          hi ? 'white' : m.color,
        );
    }
    const sel = labels.find((m) => m.z === marked);
    tx(
      'sceneReadout',
      sel
        ? Levels.name(sel.i.f) +
            ' · ' +
            sel.z.id +
            ' · ' +
            nameOf(sel.b, sel.z) +
            ' · ' +
            dec(sel.h * 100) +
            ' cm nad posadzką · poziom ' +
            dec(sel.h + sel.i.base, 3) +
            ' m' +
            (sel.z.note ? ' · ' + sel.z.note : '')
        : 'Kondygnacje: ' +
            floors.length +
            '   ·   Punkty: ' +
            points.length +
            '   ·   Połączenia pięter: ' +
            linkCount,
    );
    const canEdit = sel && mode === 'select';
    $('sceneEdit').hidden = !canEdit;
    if (editing !== sel?.z) {
      editing = sel?.z;
      $('sceneZ').value = PointEdit.display(editing?.z);
      $('sceneZ').setCustomValidity('');
      tx('sceneStatus', '');
    }
    tx(
      'sceneHint',
      (floors.some((i) => !i.f.ratio) ? 'Brak kalibracji — proporcje poziome są umowne. ' : '') +
        (spread ? 'Piętra rozsunięto tylko na ekranie. ' : '') +
        'Przeciągnij, aby obrócić. Shift + przeciągnięcie przesuwa widok. Dotknij punktu, aby sprawdzić wysokość. W trybie „Wybierz” możesz ją tu zmienić.',
    );
  }
  function reset() {
    az = -0.53;
    tilt = 0.72;
    zoom = 1;
    dx = 0;
    dy = 0;
    marked = null;
    $('spread').value = 0;
    draw();
  }
  function open(filter, marks) {
    pointsVisible = marks;
    const base = Levels.elevations(current);
    const plans = Levels.all(current);
    const fallback = plans.find((f) => f.ratio);
    items = plans.map((f, n) => {
      const [ox, oy] = Levels.origin(f),
        unit = f.ratio || (fallback ? fallback.w * fallback.ratio : 12) / f.w;
      const file = Levels.photo(current, f);
      let img;
      if (file) {
        img = new Image();
        img.onload = draw;
        const url = URL.createObjectURL(file);
        urls.push(url);
        img.src = url;
      }
      return { base: base[n], f, n, ox, oy, unit, img };
    });
    const choices = {
      all: 'Wszystkie instalacje',
      ...(current.scope.includes('h') ? Levels.networks : {}),
      ...(current.scope.includes('e') ? { e: 'Elektryka' } : {}),
      ...(current.scope.includes('r') ? { r: 'Rekuperacja' } : {}),
    };
    $('sceneSystem').innerHTML = Object.entries(choices)
      .map(([v, n]) => '<option value="' + v + '">' + n + '</option>')
      .join('');
    $('sceneSystem').value = active === 'h' ? filter : active;
    $('sceneLevel').innerHTML =
      '<option value="">Wszystkie piętra</option>' +
      plans.map((f, n) => '<option value="' + n + '">' + safe(Levels.name(f)) + '</option>').join('');
    $('spread').parentElement.hidden = plans.length === 1;
    $('sceneMarks').checked = marks;
    dialog.showModal();
    reset();
    observer = new ResizeObserver(draw);
    observer.observe(canvas);
  }
  $('sceneZ').oninput = (e) => {
    e.target.setCustomValidity('');
    tx('sceneStatus', '');
  };
  $('sceneEdit').onsubmit = (e) => {
    e.preventDefault();
    const item = labels.find((m) => m.z === editing);
    if (mode !== 'select' || !item) return;
    const field = $('sceneZ'),
      next = PointEdit.parse('z', field.value);
    if (next.error) {
      field.setCustomValidity(next.error);
      field.reportValidity();
      return;
    }
    if (item.i.f === current) remember(item.b);
    editing.z = next.value;
    persist();
    paint();
    renderPanel();
    toolbar();
    draw();
    tx('sceneStatus', 'Zapisano · ' + dec(Levels.zOf(editing) * 100) + ' cm');
  };
  dialog.onclose = () => {
    observer?.disconnect();
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    items = [];
    labels = [];
    drag = null;
    marked = null;
  };
  for (const id of ['sceneSystem', 'sceneLevel', 'sceneNames', 'scenePlans', 'spread', 'sceneMarks'])
    $(id).oninput = () => {
      pointsVisible = $('sceneMarks').checked;
      draw();
    };
  const magnify = (factor) => {
    zoom = Math.min(12, Math.max(0.4, zoom * factor));
    draw();
  };
  $('zoomUp').onclick = () => magnify(1.25);
  $('zoomDown').onclick = () => magnify(0.8);
  $('reset3d').onclick = reset;
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(e.deltaY > 0 ? 0.9 : 1 / 0.9);
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az, tilt, dx, dy, pan: e.shiftKey };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (drag.pan) {
      dx = drag.dx + x;
      dy = drag.dy + y;
    } else {
      az = drag.az + x * 0.009;
      tilt = Math.min(1.53, Math.max(0.08, drag.tilt - y * 0.009));
    }
    draw();
  };
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      const r = canvas.getBoundingClientRect();
      marked =
        labels
          .slice()
          .reverse()
          .find((m) => Math.hypot(e.clientX - r.left - m.x, e.clientY - r.top - m.y) < 16)?.z || null;
      draw();
    }
    drag = null;
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    az += e.key === 'ArrowLeft' ? -0.13 : e.key === 'ArrowRight' ? 0.13 : 0;
    tilt = Math.min(
      1.53,
      Math.max(0.08, tilt + (e.key === 'ArrowUp' ? 0.09 : e.key === 'ArrowDown' ? -0.09 : 0)),
    );
    draw();
  };
  return { open };
})();
