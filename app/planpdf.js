/* Arkusz A3. Odległość kalibracyjna odnosi się do oryginalnego podkładu.
   Trasy, oznaczenia, podziałka i tabliczka rysunkowa są elementami wektorowymi. */
const PlanPDF = (() => {
  const scales = [20, 25, 40, 50, 75, 100, 125, 150, 200, 250, 500];
  const paper = (orientation) => {
    const portrait = orientation === 'portrait',
      w = portrait ? 297 : 420,
      h = portrait ? 420 : 297;
    const m = 13,
      side = portrait ? 64 : 73,
      gutter = 8,
      y = 36,
      bottom = h - 33;
    const frame = { x: m, y, w: w - 2 * m - gutter - side, h: bottom - y };
    return {
      orientation,
      w,
      h,
      m,
      frame,
      side,
      sideX: w - m - side,
      bottom,
      availW: frame.w - 14,
      availH: frame.h - 14,
    };
  };
  function layout(p, opt = {}) {
    const orientation = opt.orientation || 'auto';
    const options = ['landscape', 'portrait'].map((o) => {
      const page = paper(o);
      const fit = Math.min(page.availW / p.w, page.availH / p.h);
      return { ...page, fit };
    });
    const a =
      options.find((page) => page.orientation === orientation) || options.sort((a, b) => b.fit - a.fit)[0];
    const fixed = scales.includes(+opt.scale) ? +opt.scale : 0;
    const mm = fixed ? (p.ratio ? (p.ratio * 1000) / fixed : Infinity) : a.fit;
    const ok = Number.isFinite(mm) && mm <= a.fit + 1e-8;
    const drawW = p.w * mm,
      drawH = p.h * mm;
    const denom = ok && p.ratio ? (p.ratio * 1000) / mm : null;
    return {
      ...a,
      ok,
      mm,
      drawW,
      drawH,
      denom,
      fixed,
      left: a.frame.x + (a.frame.w - drawW) / 2,
      top: a.frame.y + (a.frame.h - drawH) / 2,
    };
  }
  function scaleBar(denom, max = 53) {
    if (!(denom > 0) || !Number.isFinite(denom)) return null;
    const target = (max * denom) / 1000,
      base = 10 ** Math.floor(Math.log10(target));
    const m = [5, 3, 2, 1].map((x) => base * x).find((z) => z <= target + 1e-10);
    return { m, mm: (m * 1000) / denom };
  }
  const labelScale = (g) =>
    g.fixed ? '1 : ' + g.fixed : g.denom ? 'Dopasowano · ok. 1 : ' + dec(g.denom, 1) : 'Bez kalibracji';
  function meta(p, branches) {
    const names = branches.map((b) => spec[b].name).join('   +   ');
    const key = branches.map((b) => ({ e: 'E', h: 'H', r: 'W' })[b]).join('');
    return {
      title: names + (p.floors?.length ? ' · ' + Levels.name(p) : ''),
      code: key + '-01',
      rev: '01',
      scale: 'auto',
      orientation: 'auto',
      tags: true,
      items: true,
      materials: true,
    };
  }
  async function picture(p) {
    if (!p.file) return null;
    const im = new Image(),
      url = URL.createObjectURL(p.file);
    try {
      im.src = url;
      await im.decode();
      const c = document.createElement('canvas'),
        s = Math.min(1, 4300 / Math.max(im.naturalWidth, im.naturalHeight));
      c.width = Math.max(1, Math.round(im.naturalWidth * s));
      c.height = Math.max(1, Math.round(im.naturalHeight * s));
      const ctx = c.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(im, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/jpeg', 0.965);
      if (!src.startsWith('data:image/jpeg;base64,')) throw Error('Brak obrazu');
      return { src, kind: 'JPEG' };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function records(p, branches) {
    const out = [],
      entries = new Map(),
      assets = new Map();
    for (const b of branches) {
      for (const z of p.layers[b]) {
        if (typeof FloorUI !== 'undefined' && !FloorUI.shown(b, z)) continue;
        const color =
            b === 'e'
              ? Elec.color(z, tone(b, z.t))
              : b === 'h' && typeof FloorUI !== 'undefined'
                ? FloorUI.hydroColor(z)
                : tone(b, z.t),
          label = nameOf(b, z);
        out.push({ b, z, color, label });
        if (z.path) {
          const key = z.cid || z.t;
          if (!entries.has(key)) {
            const circ = z.cid && p.electric.circuits.find((x) => x.id === z.cid);
            entries.set(key, {
              color,
              dash: dashed(z.t),
              name: circ ? key + '  ' + circ.name : label,
              count: 0,
              metres: p.ratio ? 0 : null,
            });
          }
          const e = entries.get(key);
          e.count++;
          if (p.ratio) e.metres += lengthOf(z.path) * p.ratio;
        } else {
          const key = b + '-' + z.t;
          if (!assets.has(key)) assets.set(key, { color, tag: z.t, name: label, count: 0 });
          assets.get(key).count++;
        }
      }
    }
    return { out, entries: [...entries.values()], assets: [...assets.values()] };
  }
  function generate(p, branches, opt, art) {
    const g = layout(p, opt);
    if (!g.ok) throw Error('Skala nie mieści się na arkuszu.');
    const { m, frame, sideX: X, side, right, bottom } = g;
    const { ink, navy, mid, muted, pale, rule, green, white, rust } = Reports.colors;
    const { doc, W, H, lines, many, text, line, rect, box, logo, footer, measure } = Reports.docFor(
      p,
      'a3',
      g.orientation,
      opt.title,
    );
    const xRight = W - m;
    const dt = new Date().toLocaleDateString('pl-PL');
    const { entries, assets, out } = records(p, branches);
    const head = (subtitle, appendix = false) => {
      logo(m, 24, 58);
      line(m + 65, 10, m + 65, 26, rule, 0.36);
      const tx = m + 72,
        tw = X - tx - 8;
      text(subtitle, tx, 17.4, 18.3, true, navy, 'left', tw, 9);
      text(p.name + '     /     ' + p.title, tx, 24.8, 11.3, false, mid, 'left', tw);
      rect(X, 9, side, 17.8, navy);
      text(appendix ? 'WYKAZ' : 'RYSUNEK', X + 4, 15, 7.6, true, '#c7e9e3');
      text(opt.code, X + 4, 23.2, 15, true, white, 'left', side - 31);
      text('Rew. ' + opt.rev, xRight - 4, 22.8, 9.3, true, white, 'right', 24);
      line(m, 31, xRight, 31, navy, 0.55);
    };
    head(opt.title);
    rect(frame.x, frame.y, frame.w, frame.h, white);
    box(frame.x, frame.y, frame.w, frame.h);
    if (p.file) {
      if (!art?.src) throw Error('Nie udało się odczytać podkładu projektu.');
      doc.addImage(art.src, art.kind, g.left, g.top, g.drawW, g.drawH, 'rzut', 'FAST');
    }
    const xy = ([x, y]) => [g.left + x * g.mm, g.top + y * g.mm];
    // Półprzezroczyste kreski dobrze wyglądają na ekranie. Na papierze używamy białego obrysu.
    doc.setLineCap(1);
    doc.setLineJoin(1);
    function stroke(path, c, width, dash) {
      doc
        .setDrawColor(c)
        .setLineWidth(width)
        .setLineDashPattern(dash ? [3.5, 2.1] : [], 0);
      const [x, y] = xy(path[0]),
        more = [];
      for (let i = 1; i < path.length; i++)
        more.push([(path[i][0] - path[i - 1][0]) * g.mm, (path[i][1] - path[i - 1][1]) * g.mm]);
      doc.lines(more, x, y, [1, 1], 'S', false);
      doc.setLineDashPattern([], 0);
    }
    for (const { z, color } of out)
      if (z.path) {
        stroke(z.path, white, 1.63, false);
        stroke(z.path, color, 0.89, dashed(z.t));
      }
    const points = out.filter((o) => !o.z.path).map((o) => ({ ...o, at: xy([o.z.x, o.z.y]) }));
    const blocks = points.map(({ at: [x, y] }) => [x - 2.8, y - 2.8, x + 2.8, y + 2.8]);
    const tags = [];
    const overlap = (a, b) =>
      Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
      Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    for (const point of points) {
      const {
        z,
        at: [x, y],
        color,
      } = point;
      const main = ['J', 'R', 'PC'].includes(z.t);
      if (main) {
        const t = opt.tags ? z.id : z.t,
          l = Math.min(16, measure(t, 9, true) + 3.6);
        rect(x - l / 2 - 0.42, y - 3.25, l + 0.84, 6.5, white);
        rect(x - l / 2, y - 2.85, l, 5.7, color);
        text(t, x, y + 1.1, 9, true, white, 'center', l - 1.6);
        blocks.push([x - l / 2 - 0.5, y - 3.3, x + l / 2 + 0.5, y + 3.3]);
        continue;
      }
      doc.setDrawColor(color).setLineWidth(0.65).setFillColor(white);
      if (z.t === 'W') {
        doc.rect(x - 1.95, y - 1.95, 3.9, 3.9, 'FD');
        line(x - 1, y, x + 1, y, color, 0.5);
      } else {
        doc.circle(x, y, 2.02, 'FD');
        if (z.t === 'O') {
          line(x - 1, y - 1, x + 1, y + 1, color, 0.43);
          line(x - 1, y + 1, x + 1, y - 1, color, 0.43);
        } else if (z.t === 'G') {
          for (const dx of [-0.6, 0.6]) line(x + dx, y - 0.8, x + dx, y + 0.8, color, 0.42);
        } else doc.setFillColor(color).circle(x, y, 0.67, 'F');
      }
      if (!opt.tags) continue;
      const w = Math.min(22, measure(z.id, 8.5, true) + 1.85),
        h = 4.2;
      const places = [
        [3, -h - 1.15],
        [-w - 3, -h - 1.15],
        [3, 1.15],
        [-w - 3, 1.15],
        [-w / 2, -h - 3.2],
        [-w / 2, 3.2],
        [3, -h / 2],
        [-w - 3, -h / 2],
      ];
      let score = Infinity,
        best;
      for (const [dx, dy] of places) {
        const a = [x + dx, y + dy, x + dx + w, y + dy + h];
        if (
          a[0] < frame.x + 0.4 ||
          a[2] > frame.x + frame.w - 0.4 ||
          a[1] < frame.y + 0.4 ||
          a[3] > bottom - 0.4
        )
          continue;
        const cost = blocks.reduce((q, b) => q + overlap(a, b), 0);
        if (cost < score) {
          score = cost;
          best = a;
        }
        if (!score) break;
      }
      if (best) {
        tags.push({ id: z.id, color, best, w, h });
        blocks.push(best);
      }
    }
    // Szukaj miejsca przy najdłuższych odcinkach. Pierwszeństwo mają
    // urządzenia i wcześniej rozmieszczone oznaczenia.
    if (opt.tags)
      for (const { z, color } of out) {
        if (!z.path) continue;
        const w = Math.min(23, measure(z.id, 8.5, true) + 2.4),
          h = 4.2;
        const candidates = z.path
          .slice(1)
          .map((pt, i) => {
            const [x, y] = xy(z.path[i]),
              [u, v] = xy(pt),
              dx = u - x,
              dy = v - y;
            return { x, y, dx, dy, length: Math.hypot(dx, dy) };
          })
          .sort((a, b) => b.length - a.length)
          .slice(0, 8);
        let best;
        place: for (const { x, y, dx, dy, length } of candidates) {
          if (length < 4) break;
          const positions =
            Math.abs(dx) >= Math.abs(dy)
              ? [
                  [-w / 2, -h - 1.1],
                  [-w / 2, 1.1],
                ]
              : [
                  [1.1, -h / 2],
                  [-w - 1.1, -h / 2],
                ];
          for (const f of [0.5, 0.32, 0.68, 0.2, 0.8])
            for (const [a, b] of positions) {
              const left = x + dx * f + a,
                top = y + dy * f + b;
              const area = [left - 0.4, top - 0.4, left + w + 0.4, top + h + 0.4];
              if (area[0] < frame.x || area[1] < frame.y || area[2] > frame.x + frame.w || area[3] > bottom)
                continue;
              if (blocks.some((other) => overlap(area, other) > 0)) continue;
              best = [left, top, left + w, top + h];
              break place;
            }
        }
        if (best) {
          tags.push({ id: z.id, color, best, w, h });
          blocks.push(best);
        }
      }
    for (const {
      id,
      color,
      best: [x, y],
      w,
      h,
    } of tags) {
      rect(x, y, w, h, white);
      text(id, x + w / 2, y + 3.2, 8.5, true, color, 'center', w - 0.8);
    }
    doc.setLineCap(0);
    rect(X, frame.y, side, 27, pale);
    text('PROJEKT', X + 4, frame.y + 6.6, 8.3, true, green);
    text(p.ref, X + 4, frame.y + 15.2, 15.2, true, ink, 'left', side - 29);
    text('A3', xRight - 4, frame.y + 15, 12, true, green, 'right');
    text(labelScale(g), X + 4, frame.y + 22.1, 9.5, true, mid, 'left', side - 8);
    let y = frame.y + 38;
    const minSpace = bottom - 38;
    const total = entries.length + assets.length;
    const step = Math.min(9.8, Math.max(6.6, (minSpace - y - 22) / Math.max(1, total)));
    let cut = 0;
    for (const [kind, set] of [
      ['Trasy', entries],
      ['Punkty', assets],
    ]) {
      if (!set.length) continue;
      if (y + 10 > minSpace) {
        cut += set.length;
        continue;
      }
      text(kind, X, y, 12, true, navy);
      text(kind === 'Trasy' ? 'Na rzucie' : 'Liczba', xRight, y, 8.4, true, mid, 'right');
      line(X, y + 2.5, xRight, y + 2.5, green, 0.31);
      y += 2.6;
      for (const r of set) {
        if (y + step > minSpace) {
          cut++;
          continue;
        }
        const middle = y + step / 2;
        if (r.tag) text(r.tag, X + 3.8, middle + 1.05, 9.4, true, r.color, 'center', 7.4);
        else {
          doc.setLineDashPattern(r.dash ? [2.6, 1.6] : [], 0);
          line(X, middle, X + 7.6, middle, r.color, 0.99);
          doc.setLineDashPattern([], 0);
        }
        text(r.name, X + 10, middle + 1.05, 9.1, false, ink, 'left', side - 29, 7.2);
        text(
          r.tag ? r.count + ' szt.' : r.metres === null ? '—' : dec(r.metres, 2) + ' m',
          xRight,
          middle + 1.05,
          9.1,
          true,
          ink,
          'right',
          18.5,
        );
        line(X, y + step, xRight, y + step, rule, 0.15);
        y += step;
      }
      y += 8.2;
    }
    if (!total) text('Brak punktów i tras', X, y, 10.4, true, mid);
    if (cut) text('Pozostałe rodzaje w wykazie · ' + cut, X, bottom - 34, 8.6, true, rust, 'left', side);
    line(X, bottom - 29, xRight, bottom - 29, rule, 0.29);
    text('ZAKRES RYSUNKU', X, bottom - 22.6, 8.2, true, green);
    const desc = lines(branches.map((b) => spec[b].name).join('   /   '), side - 1, 10.3, true);
    many(desc, X, bottom - 16.2, 10.3, true, ink, 4.4);
    text('Opracowano   ' + dt, X, bottom - 2.2, 9, false, mid);
    const bar = scaleBar(g.denom);
    if (bar) {
      const x = m + 0.3,
        sy = bottom + 8.8;
      line(x, sy, x + bar.mm, sy, navy, 0.48);
      for (const dx of [0, bar.mm / 2, bar.mm]) line(x + dx, sy - 1.5, x + dx, sy + 1.5, navy, 0.4);
      text('0', x, sy + 5.4, 7.9, true, mid);
      text(dec(bar.m, 8) + ' m', x + bar.mm, sy + 5.4, 7.9, true, mid, 'right');
      text(
        g.fixed
          ? 'Drukuj w rozmiarze rzeczywistym (100%). Sprawdź podziałkę przed pomiarem.'
          : 'Podziałka według kalibracji. Wydruk dopasowany do arkusza.',
        m + 60,
        sy + 1.2,
        8.9,
        false,
        mid,
        'left',
        frame.w - 61,
      );
    } else
      text(
        'Brak skali podkładu. Nie odczytuj rzeczywistych wymiarów z arkusza.',
        m,
        bottom + 9.7,
        9.2,
        true,
        rust,
      );
    text('Długości na rzucie, bez pionów i zapasu.', xRight, bottom + 9.7, 8.6, false, mid, 'right', side);
    if (opt.items || opt.materials || cut > 0) {
      const tables = PlanTables.build(p, branches, out, getQuoteItems(branches));
      for (const table of tables) {
        if (!table.rows.length || !(opt[table.key] || (table.key === 'items' && cut > 0))) continue;
        const whole = W - 2 * m,
          pad = 2.7,
          lead = 4.6,
          end = H - 22;
        const widths = table.widths.map((v) => (v * whole) / 100);
        const xs = widths.map((v, i) => m + widths.slice(0, i).reduce((a, b) => a + b, 0));
        const colX = (i) => (table.right.includes(i) ? xs[i] + widths[i] - pad : xs[i] + pad);
        const align = (i) => (table.right.includes(i) ? 'right' : 'left');
        const noteLines = lines((table.notes || []).join('     /     '), whole - 2, 9.4, true);
        const start = 61 + noteLines.length * 4.8;
        let y = end,
          page = 0;
        function nextPage() {
          doc.addPage('a3', g.orientation);
          head(table.title + (page++ ? '  ·  ciąg dalszy' : ''), true);
          text(
            branches.map((b) => spec[b].name).join('   /   ') +
              '      •      Liczba pozycji  ' +
              table.rows.length,
            m,
            38.2,
            10.6,
            true,
            green,
            'left',
            whole - 50,
          );
          text(dt, xRight, 38.2, 9.8, false, mid, 'right');
          text(table.summary, m, 45.4, 10.2, false, mid, 'left', whole);
          many(noteLines, m, 50.4, 9.4, true, rust, 4.8);
          rect(m, start - 10, whole, 10, navy);
          if (table.highlight != null)
            rect(xs[table.highlight], start - 10, widths[table.highlight], 10, green);
          table.columns.forEach((v, i) =>
            text(v, colX(i), start - 3.5, 10.2, true, white, align(i), widths[i] - pad * 2),
          );
          y = start;
        }
        const size = (i) => (i === table.highlight ? 11.2 : 10.1);
        for (const [index, row] of table.rows.entries()) {
          const cells = row.values.map((v, i) =>
            lines(v, widths[i] - pad * 2, size(i), table.bold.includes(i)),
          );
          const count = Math.max(1, ...cells.map((c) => c.length));
          // Zachowaj cały wiersz na jednej stronie. Gdy pojedynczy opis jest
          // dłuższy niż arkusz, przenieś pozostałe linie i powtórz oznaczenie.
          if (y + count * lead + 6 > end) nextPage();
          for (let offset = 0; offset < count;) {
            const take = Math.min(count - offset, Math.floor((end - y - 6) / lead)),
              height = take * lead + 6;
            if (index % 2) rect(m, y, whole, height, '#f5f8f8');
            if (table.highlight != null)
              rect(xs[table.highlight], y, widths[table.highlight], height, index % 2 ? '#e4f2ee' : pale);
            rect(m, y + 1.6, 0.8, height - 3.2, row.color || mid);
            cells.forEach((cell, i) => {
              const warning = row.warning && (i === table.highlight || i === cells.length - 1);
              const color = warning
                ? rust
                : i === 0
                  ? row.color || mid
                  : i === table.highlight
                    ? green
                    : i === cells.length - 1
                      ? mid
                      : ink;
              const group = cell.slice(offset, offset + take);
              if (offset && i === 0 && !group.length) group.push(cell[0] + ' (cd.)');
              many(group, colX(i), y + 6.6, size(i), table.bold.includes(i), color, lead, align(i));
            });
            y += height;
            line(m, y, xRight, y, rule, 0.18);
            offset += take;
            if (offset < count) nextPage();
          }
        }
      }
    }
    footer(
      'InstalPlan     /     ' + p.ref + '     /     ' + opt.code,
      'Rysunek poglądowy do weryfikacji przed wykonaniem.',
      m,
    );
    return doc;
  }
  let snapshot = null;
  function preview() {
    const [elements, materials] = snapshot.tables;
    const parts = ['Rzut A3'],
      advice = [];
    if ($('pdfItems').checked) parts.push('Punkty i trasy · ' + elements.rows.length);
    if ($('pdfMaterials').checked) {
      parts.push('Materiały · ' + materials.rows.length);
      const warnings = materials.rows.filter((r) => r.warning).length;
      if (warnings) advice.push('Pozycje do sprawdzenia · ' + warnings);
      if (materials.notes.length) advice.push(...materials.notes);
    }
    tx('pdfSummary', parts.join('   /   '));
    tx(
      'pdfAdvice',
      advice.join('   /   ') ||
        'Wydruk obejmuje widoczne warstwy. Stałą skalę zapewnia plik PDF drukowany w rozmiarze 100%.',
    );
  }
  function available() {
    const o = $('pdfOrient').value,
      scale = $('pdfScale'),
      value = scale.value;
    for (const item of scale.options) {
      const valid = layout(current, { orientation: o, scale: item.value }).ok;
      item.disabled = !valid;
      item.textContent =
        item.value === 'auto'
          ? 'Dopasuj do arkusza'
          : '1 : ' + item.value + (valid ? '' : !current.ratio ? ' · brak skali' : ' · poza arkuszem');
    }
    if (!layout(current, { orientation: o, scale: value }).ok) scale.value = 'auto';
    const g = layout(current, { orientation: o, scale: scale.value });
    tx(
      'pdfSize',
      'A3 ' +
        (g.orientation === 'portrait' ? 'pionowo' : 'poziomo') +
        '  ·  Rzut ' +
        dec(g.drawW, 1) +
        ' × ' +
        dec(g.drawH, 1) +
        ' mm',
    );
    tx(
      'pdfNote',
      !current.ratio
        ? 'Dla stałej skali zamknij okno i wybierz „Ustaw skalę” na rzucie.'
        : g.fixed
          ? 'Drukuj w skali 100% na A3. Po wydruku sprawdź wymiar kontrolny.'
          : 'Możesz wybrać stałą skalę spośród tych, które mieszczą cały podkład na A3.',
    );
  }
  function open() {
    if (viewName !== 'plan') {
      window.print();
      return;
    }
    cancel();
    Elec.clearFocus();
    paint();
    const branches = visible();
    const defaults = meta(current, branches);
    const old = current.paper?.[defaults.code] || {};
    $('makePdf').reset();
    $('pdfSketch').value = old.title || defaults.title;
    $('pdfCode').value = old.code || defaults.code;
    $('pdfRev').value = old.rev || defaults.rev;
    $('pdfOrient').value = ['portrait', 'landscape'].includes(old.orientation) ? old.orientation : 'auto';
    $('pdfScale').innerHTML =
      '<option value="auto">Dopasuj do arkusza</option>' +
      scales.map((n) => '<option value="' + n + '">1 : ' + n + '</option>').join('');
    $('pdfScale').value = scales.includes(+old.scale) ? String(old.scale) : 'auto';
    $('pdfTags').checked = old.tags !== false;
    const tables = PlanTables.build(
      current,
      branches,
      records(current, branches).out,
      getQuoteItems(branches),
    );
    for (const [id, table] of [
      ['pdfItems', tables[0]],
      ['pdfMaterials', tables[1]],
    ]) {
      $(id).disabled = !table.rows.length;
      $(id).checked = !!table.rows.length && old[table.key] !== false;
    }
    tx(
      'pdfBranches',
      defaults.title +
        '    /    ' +
        current.name +
        ' · Rysunek i wykaz obejmują widoczne elementy. Lista zakupów obejmuje wszystkie piętra i instalacje wyświetlanych branż.',
    );
    snapshot = { id: current.id, branches, key: defaults.code, tables };
    $('pdfDone').disabled = false;
    $('pdfWarn').hidden = true;
    preview();
    available();
    $('pdfOptions').showModal();
  }
  async function make(e) {
    e.preventDefault();
    const p = current,
      start = snapshot;
    if (!start || start.id !== p.id || $('pdfDone').disabled) return;
    const opts = {
      title: $('pdfSketch').value.trim(),
      code: $('pdfCode').value.trim(),
      rev: $('pdfRev').value.trim(),
      scale: $('pdfScale').value,
      orientation: $('pdfOrient').value,
      tags: $('pdfTags').checked,
      items: $('pdfItems').checked,
      materials: $('pdfMaterials').checked,
    };
    if (!opts.title || !opts.code || !opts.rev) {
      $('pdfWarn').hidden = false;
      tx('pdfWarn', 'Uzupełnij tytuł, numer i rewizję.');
      return;
    }
    $('pdfDone').disabled = true;
    $('pdfWarn').hidden = false;
    tx('pdfNote', 'Przygotowywanie rysunku…');
    try {
      const art = await picture(p);
      if (current !== p || snapshot !== start || !$('pdfOptions').open) return;
      const obj = generate(p, start.branches, opts, art);
      Reports.save(obj, 'Rzut-' + p.ref + '-' + opts.code + '-rew-' + opts.rev);
      if (!p.paper || typeof p.paper !== 'object' || Array.isArray(p.paper)) p.paper = {};
      p.paper[start.key] = {
        ...opts,
        items: $('pdfItems').disabled || opts.items,
        materials: $('pdfMaterials').disabled || opts.materials,
      };
      persist();
      $('pdfOptions').close();
    } catch (err) {
      console.error(err);
      $('pdfWarn').hidden = false;
      tx('pdfWarn', 'Nie udało się przygotować arkusza. Sprawdź podkład lub wybierz druk z przeglądarki.');
      available();
    } finally {
      $('pdfDone').disabled = false;
    }
  }
  function browserPrint() {
    if (!snapshot || current.id !== snapshot.id) return;
    const node = (parent, tag, value = '') => {
      const el = document.createElement(tag);
      el.textContent = value;
      parent.appendChild(el);
      return el;
    };
    const root = node($('workspace'), 'div');
    root.className = 'onlyprint planTables';
    for (const t of snapshot.tables) {
      if (!$(t.key === 'items' ? 'pdfItems' : 'pdfMaterials').checked || !t.rows.length) continue;
      const table = node(root, 'table'),
        head = node(table, 'thead');
      const top = node(node(head, 'tr'), 'td');
      top.colSpan = t.columns.length;
      node(
        top,
        'h2',
        t.title +
          '   /   ' +
          current.ref +
          '   /   ' +
          $('pdfCode').value +
          '   /   Rew. ' +
          $('pdfRev').value,
      );
      node(
        top,
        'p',
        current.name +
          ' · ' +
          current.title +
          '   /   ' +
          snapshot.branches.map((b) => spec[b].name).join(' + '),
      );
      node(top, 'p', [t.summary, ...(t.notes || [])].join('   /   '));
      const row = node(head, 'tr');
      t.columns.forEach((v, i) => {
        node(row, 'th', v).style.width = t.widths[i] + '%';
      });
      const body = node(table, 'tbody');
      for (const r of t.rows) {
        const tr = node(body, 'tr');
        r.values.forEach((v, i) => {
          const cell = node(tr, 'td', v);
          if (t.bold.includes(i)) cell.style.fontWeight = '700';
          if (i === t.highlight) cell.style.background = '#edf5f4';
          if (r.warning && (i === t.highlight || i === r.values.length - 1)) cell.style.color = '#98471d';
        });
      }
    }
    $('workspace').classList.toggle('printNoTags', !$('pdfTags').checked);
    $('pdfOptions').close();
    const clear = () => {
      root.remove();
      $('workspace').classList.remove('printNoTags');
    };
    window.addEventListener('afterprint', clear, { once: true });
    try {
      window.print();
    } catch (err) {
      clear();
      throw err;
    }
  }
  function init() {
    $('makePdf').onsubmit = make;
    $('pdfScale').onchange = $('pdfOrient').onchange = available;
    $('pdfItems').onchange = $('pdfMaterials').onchange = preview;
    $('browserPrint').onclick = browserPrint;
    $('print').onclick = $('printMob').onclick = open;
  }
  return { init, generate, layout, scaleBar, meta, records };
})();
