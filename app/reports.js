/* Bezpośredni zapis PDF. Biblioteka, Lato i logo są częścią pliku aplikacji. */
const Reports = (() => {
  const ink = '#102e39',
    navy = '#0b313e',
    mid = '#46626a',
    muted = '#566d72',
    pale = '#edf5f4',
    rule = '#ccdcdb',
    green = '#006f67',
    white = '#ffffff',
    rust = '#98471d',
    light = '#fff1df';
  const date = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('.') : '');
  const s = (x) =>
    String(x ?? '')
      .normalize('NFC')
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
      .replace(/[\u00a0\u202f]/g, ' ')
      .trim();
  const filename = (x) =>
    s(x)
      .replace(/[^\p{L}\d_.-]+/gu, '-')
      .replace(/^\.+/, '')
      .slice(0, 100);
  function docFor(p, format, orientation, title) {
    const doc = new jspdf.jsPDF({
      unit: 'mm',
      format,
      orientation,
      compress: true,
      putOnlyUsedFonts: true,
      precision: 5,
    });
    for (const [f, k, b] of [
      ['Lato-Regular.ttf', 'normal', pdfRegular],
      ['Lato-Bold.ttf', 'bold', pdfBold],
    ]) {
      doc.addFileToVFS(f, b);
      doc.addFont(f, 'Lato', k);
    }
    doc.setProperties({
      title: s(p.name) + ' · ' + s(title),
      subject: s(p.ref),
      author: 'InstalPlan',
      creator: 'InstalPlan',
    });
    const W = doc.internal.pageSize.getWidth(),
      H = doc.internal.pageSize.getHeight();
    const font = (size, bold) => doc.setFont('Lato', bold ? 'bold' : 'normal').setFontSize(size);
    const measure = (v, size, b = false) => {
      font(size, b);
      return doc.getTextWidth(s(v));
    };
    const single = (v) => s(v).replace(/\s+/g, ' ');
    function fit(v, w, size, b = false, minimum = 6.5) {
      const t = single(v),
        m = measure(t, size, b);
      if (m <= w || !m) return [t, size];
      size = Math.max(minimum, (size * w) / m - 0.05);
      if (measure(t, size, b) <= w) return [t, size];
      let a = 0,
        z = t.length;
      while (z - a > 1) {
        const j = Math.floor((z + a) / 2);
        if (measure(t.slice(0, j) + '…', size, b) <= w) a = j;
        else z = j;
      }
      return [t.slice(0, a) + '…', size];
    }
    function text(v, x, y, size = 9, b = false, c = ink, align = 'left', maxW = 0, floor = 6.5) {
      if (!s(v)) return;
      const [content, pt] = maxW ? fit(v, maxW, size, b, floor) : [single(v), size];
      font(pt, b).setTextColor(c).text(content, x, y, { align });
    }
    function lines(v, width, size, b = false) {
      const a = s(v);
      if (!a) return [];
      font(size, b);
      return a.split(/\n/).flatMap((line) => doc.splitTextToSize(line.trim(), width - 0.35));
    }
    function many(arr, x, y, size = 9, b = false, c = ink, lead = 4.2, align = 'left') {
      arr.forEach((v, i) => text(v, x, y + i * lead, size, b, c, align));
    }
    const line = (x, y, x2, y2, c = rule, t = 0.23) => doc.setDrawColor(c).setLineWidth(t).line(x, y, x2, y2);
    const rect = (x, y, w, h, c) => doc.setFillColor(c).rect(x, y, w, h, 'F');
    const box = (x, y, w, h, c = rule, t = 0.23) => doc.setDrawColor(c).setLineWidth(t).rect(x, y, w, h, 'S');
    function logo(x, y, w = 49) {
      doc.addImage($('brand').src, 'PNG', x - 0.75, y - w * 0.29, w, w / 3, 'logo', 'FAST');
    }
    function footer(left, right, m = 14) {
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        line(m, H - 15, W - m, H - 15);
        const room = W - 2 * m;
        text(left, m, H - 9.3, 8.2, true, mid, 'left', room * 0.42);
        text(right, m + room * 0.44, H - 9.3, 7.8, false, muted, 'left', room * 0.44);
        text(i + '  /  ' + pages, W - m, H - 9.3, 8.2, true, ink, 'right', room * 0.1);
      }
    }
    return { doc, W, H, lines, many, measure, text, line, rect, box, logo, footer };
  }
  function save(doc, name) {
    const blob = doc.output('blob');
    if (!blob?.size) throw new Error('Empty PDF');
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = filename(name) + '.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 40000);
    notify('Przygotowano PDF · ' + a.download);
  }
  function quote(p, q, model, { money, quantity }) {
    const { doc, W, H, lines, many, text, line, rect, logo, footer } = docFor(
      p,
      'a4',
      'portrait',
      q.title || 'Wycena instalacji',
    );
    const m = 14,
      w = W - 2 * m,
      right = W - m,
      end = H - 20;
    const { draft, groups, total, incomplete, count, priced, issue, conflicts } = model;
    const note = [
      incomplete ? 'Do uzupełnienia · ' + incomplete : '',
      conflicts ? 'Zmiany w projekcie · ' + conflicts : '',
      model.pending ? 'Nowe pozycje poza wyceną · ' + model.pending : '',
      issue,
      !count ? 'Brak pozycji' : '',
    ]
      .filter(Boolean)
      .join('     /     ');
    const status = draft ? 'Wycena robocza' : 'Oferta',
      docNum = s(q.number) || 'Bez numeru';
    const dateLine = [
      date(q.issued),
      q.valid ? (q.valid >= q.issued ? 'Ważna do ' + date(q.valid) : 'Sprawdź termin ważności') : '',
    ]
      .filter(Boolean)
      .join('     /     ');
    const header = () => {
      logo(m, 20.7, 51);
      text(status + '    /    ' + docNum, right, 15, 11.8, true, draft ? rust : navy, 'right', w - 57);
      text(dateLine || p.ref, right, 20.4, 8.7, false, mid, 'right', w - 57);
      line(m, 25.5, right, 25.5, navy, 0.53);
    };
    let y = 31;
    function next() {
      doc.addPage('a4', 'portrait');
      header();
      y = 32;
      text(p.name + '   /   ' + p.ref, m, y, 9.3, true, mid, 'left', w * 0.64);
      text(
        draft ? 'Do uzupełnienia' : 'Ciąg dalszy',
        right,
        y,
        8.4,
        true,
        draft ? rust : green,
        'right',
        w * 0.32,
      );
      y += 6;
    }
    const room = (h) => {
      if (y + h > end) next();
    };
    header();
    const title = lines(q.title || 'Wycena instalacji', w, 20, true);
    many(title, m, 36, 20, true, navy, 8.3);
    y = 36 + (title.length - 1) * 8.3;
    text(
      [p.name, p.title, p.ref].map(s).filter(Boolean).join('     /     '),
      m,
      y + 6.6,
      10,
      false,
      mid,
      'left',
      w,
    );
    y += 12.2;
    const singleParty = (v) =>
      s(v)
        .split(/\n+/)
        .map(s)
        .filter(Boolean)
        .map((a, i) => (i < 6 ? '\n' + a : ' ' + a))
        .join('')
        .trim();
    const party = (tag, name, detail, x) => {
      const a = lines(singleParty(name) || 'Do uzupełnienia', w / 2 - 9, 11, true),
        b = lines(singleParty(detail), w / 2 - 9, 9.2);
      text(tag, x, y + 3.1, 8.3, true, green);
      many(a, x, y + 9, 11, true, ink, 4.7);
      many(b, x, y + 9 + a.length * 4.7, 9.2, false, mid, 4);
      return y + 9 + a.length * 4.7 + b.length * 4;
    };
    const partyY = Math.max(
      party('KLIENT', q.buyer, q.buyerInfo, m),
      party('WYKONAWCA', q.vendor, q.vendorInfo, m + w / 2 + 2),
    );
    y = partyY + 3.5;
    room(40);
    rect(m, y, w, 18.3, navy);
    text(
      incomplete ? 'Suma wycenionych pozycji' : 'Łączna cena brutto',
      m + 5,
      y + 7.5,
      11.4,
      true,
      white,
      'left',
      w * 0.47,
    );
    text(
      'Wyceniono ' + priced + ' z ' + count + ' pozycji   /   brutto w PLN',
      m + 5,
      y + 13,
      8.4,
      false,
      '#dbedec',
    );
    text(money(total, true), right - 5, y + 11.7, 18.7, true, white, 'right', w * 0.46);
    y += 20;
    if (note) {
      const a = lines(note, w - 9, 8.6, true);
      rect(m, y, w, 4 + a.length * 3.9, light);
      many(a, m + 4, y + 5.1, 8.6, true, rust, 3.9);
      y += 6 + a.length * 3.9;
    }
    y += 3;
    const stops = [m, m + 68, m + 96, m + 120, m + 149, right];
    const head = () => {
      rect(m, y, w, 8.7, pale);
      ['Pozycja', 'Oznaczenie', 'Ilość', 'Cena jedn.', 'Wartość'].forEach((t, i) => {
        text(
          t,
          i < 2 ? stops[i] + 2.5 : stops[i + 1] - 2.5,
          y + 5.75,
          8.35,
          true,
          mid,
          i < 2 ? 'left' : 'right',
        );
      });
      y += 8.7;
    };
    const group = (kind, cont = false) => {
      const g = groups[kind],
        name = kind === 'material' ? '01    Materiały' : '02    Robocizna';
      text(name + (cont ? '   /   ciąg dalszy' : ''), m + 2.5, y + 6.2, 10.5, true, green);
      if (!cont)
        text(money(g.priced ? g.sum : null, true), right - 2.5, y + 6.2, 10.1, true, green, 'right', 57);
      line(m, y + 8.8, right, y + 8.8, green, 0.31);
      y += 8.8;
    };
    let needHead = true;
    const branches = { e: 'Elektryka', r: 'Rekuperacja', h: 'Hydraulika' };
    for (const kind of ['material', 'labor']) {
      if (!groups[kind].count) continue;
      if (y + 31 > end) {
        next();
        needHead = true;
      }
      if (needHead) {
        head();
        needHead = false;
      }
      group(kind);
      for (const { r, qty, unitPrice, value, missing, changed, errors } of model.rows) {
        if (missing || r.kind !== kind) continue;
        const label = lines(r.label || 'Brak nazwy', 63, 9.5),
          ref = lines(r.ref, 23, 8.1),
          units = lines((qty > 0n ? quantity(qty) : '—') + ' ' + s(r.unit), 20, 8.7);
        const context = [
          branches[r.src?.branch],
          changed ? 'Zmiana w projekcie' : '',
          errors.qty ? 'Brak ilości' : '',
          errors.unit ? 'Brak jednostki' : '',
          errors.price ? 'Brak ceny' : '',
        ]
          .filter(Boolean)
          .join(' · ');
        const sub = lines(context, 63, 8);
        const left = label
          .map((t) => [t, 9.5, ink])
          .concat(sub.map((t) => [t, 8, value === null || changed ? rust : muted]));
        const count = Math.max(1, left.length, ref.length, units.length);
        let at = 0;
        while (at < count) {
          if (y + (count - at > 8 ? 4 : count - at) * 4.08 + 4.8 > end) {
            next();
            head();
            group(kind, true);
          }
          const take = Math.min(count - at, Math.floor((end - y - 4.8) / 4.08));
          if (take <= 0) throw new Error('Nie można podzielić tabeli');
          left
            .slice(at, at + take)
            .forEach(([t, pt, col], j) => text(t, m + 2.5, y + 5.25 + j * 4.08, pt, false, col, 'left', 63));
          many(ref.slice(at, at + take), stops[1] + 2.5, y + 5.25, 8.1, false, mid, 4.08);
          many(units.slice(at, at + take), stops[3] - 2.5, y + 5.25, 8.7, false, ink, 4.08, 'right');
          if (at === 0) {
            text(money(unitPrice), stops[4] - 2.5, y + 5.25, 9.1, false, mid, 'right', 25, 5.4);
            text(money(value), right - 2.5, y + 5.25, 9.2, true, ink, 'right', 29, 5.2);
          }
          y += 4.4 + take * 4.08;
          line(m, y, right, y, rule, 0.18);
          at += take;
        }
      }
    }
    room(14);
    rect(m, y, w, 12.4, pale);
    text(incomplete ? 'Suma wycenionych brutto' : 'Razem brutto', m + 3, y + 8, 11, true, navy);
    text(money(total, true), right - 2.5, y + 8.05, 13, true, navy, 'right', 80);
    y += 17;
    for (const [name, v] of [
      ['Co obejmuje cena', q.scope],
      ['Poza zakresem', q.outside],
      ['Ustalenia', q.terms],
    ]) {
      if (!s(v)) continue;
      const rows = lines(v, w - 1, 9.4);
      room(Math.min(42, 10 + rows.length * 4.4));
      while (rows.length) {
        room(15);
        text(name, m, y + 4.1, 10.3, true, green);
        y += 9;
        const n = Math.max(1, Math.floor((end - y) / 4.4) + 1),
          part = rows.splice(0, n);
        many(part, m, y, 9.4, false, ink, 4.4);
        y += part.length * 4.4 + 2.5;
      }
    }
    footer((s(q.vendor) || 'InstalPlan') + '    /    ' + s(p.ref), status + '   /   ' + docNum);
    return doc;
  }
  function exportQuote(p, q, model, helpers) {
    try {
      save(quote(p, q, model, helpers), (model.draft ? 'Robocza-' : 'Oferta-') + (q.number || p.ref));
    } catch (err) {
      console.error(err);
      notify('Nie udało się utworzyć PDF. Skorzystaj z opcji Drukuj.');
    }
  }
  return {
    docFor,
    quote,
    exportQuote,
    save,
    s,
    filename,
    colors: { ink, navy, mid, muted, pale, rule, green, white, rust, light },
  };
})();
