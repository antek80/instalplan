// Wspólne kontrolki zakładek obliczeń. Ponowne rysowanie wyników nie przerywa edycji.
const Study = (() => {
  const value = (n, unit = '', digits = 2) =>
    Number.isFinite(n) ? dec(n, digits) + (unit ? ' ' + unit : '') : '—';
  const flag = (text, ok = false) => '<div class="st-flag ' + (ok ? 'good' : '') + '">' + text + '</div>';
  const grid = (...fields) => '<div class="st-grid">' + fields.join('') + '</div>';
  const box = (title, body, more = '') =>
    '<section class="en-box ' + more + '"><h3>' + title + '</h3>' + body + '</section>';
  const sub = (t) => '<p class="en-sub">' + t + '</p>';
  const stat = (label, v) => '<div class="en-line"><span>' + label + '</span><b>' + v + '</b></div>';
  const hero = (label, v) =>
    '<div class="st-hero"><span>' + label + '</span><strong>' + v + '</strong></div>';
  const btn = (key, text, primary = false) =>
    '<button type="button" class="btn sm ' +
    (primary ? 'green' : 'light') +
    '" data-study="' +
    key +
    '">' +
    text +
    '</button>';
  const actions = (...a) => '<div class="st-actions">' + a.join('') + '</div>';
  const ref = (url, title) =>
    '<a class="en-link" href="' + url + '" rel="noopener noreferrer" target="_blank">' + title + ' ↗</a>';
  const table = (labels, rows) =>
    '<div class="st-scroll"><table><thead><tr>' +
    labels.map((x) => '<th>' + x + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>';
  const csv = (name, rows) => {
    const cell = (v) => {
      let s = typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6).replace('.', ',') : String(v ?? '');
      if (typeof v !== 'number' && /^\s*[=+@-]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    a.download = name + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  function mount(el, icon, title, desc, build) {
    const p = current;
    let fields = [];
    const attr = (o, k, id, select = false, text = false) => {
      const i = fields.push({ o, k, select, text }) - 1;
      return ' data-ix="' + i + '" data-field="' + id + '"';
    };
    const field = (o, k, label, unit = '', id = k, text = false) =>
      '<label class="en-field"><span>' +
      label +
      '</span><span class="en-control"><input type="text" autocomplete="off" maxlength="' +
      (text ? 72 : 13) +
      '" inputmode="' +
      (text || unit === '°C' || unit === 'cm' || k === 'u' ? 'text' : 'decimal') +
      '"' +
      attr(o, k, id, false, text) +
      ' value="' +
      safe(o[k]) +
      '"><span>' +
      unit +
      '</span></span></label>';
    const choice = (o, k, label, options, id = k) =>
      '<label class="en-field"><span>' +
      label +
      '</span><select' +
      attr(o, k, id, true) +
      '>' +
      Object.entries(options)
        .map(
          ([v, t]) =>
            '<option value="' +
            safe(v) +
            '"' +
            (String(o[k] ?? '') === v ? ' selected' : '') +
            '>' +
            safe(t) +
            '</option>',
        )
        .join('') +
      '</select></label>';
    const ctl = build({ p, el, field, choice, draw, save });
    function save() {
      ctl.commit();
      persist();
    }
    function draw() {
      fields = [];
      el.innerHTML =
        '<div class="en-shell st"><div class="en-heading"><div class="en-symbol">' +
        ico(icon) +
        '</div><div><h2>' +
        title +
        '</h2><p>' +
        desc +
        '</p></div></div>' +
        ctl.main() +
        '</div>';
      ctl.refresh();
    }
    function input(e) {
      if (current !== p || !e.target.matches('[data-ix]')) return;
      const f = fields[e.target.dataset.ix];
      if (!f || f.select !== (e.type === 'change')) return;
      const v = e.target.value;
      f.o[f.k] = v;
      if (!f.select && !f.text)
        e.target.setAttribute('aria-invalid', String(!!v.trim() && Design.num(v) === null));
      ctl.changed?.(f.o, f.k, v, e.target);
      save();
      if (f.select) draw();
      else ctl.refresh();
    }
    el.oninput = el.onchange = input;
    el.onclick = (e) => {
      const action = e.target.closest('[data-study]')?.dataset.study;
      if (!action || p !== current) return;
      ctl.click(action);
    };
    draw();
  }
  return { mount, value, flag, grid, box, sub, stat, hero, btn, actions, ref, table, csv };
})();
