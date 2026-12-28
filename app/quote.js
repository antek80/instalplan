/* Wycena jest zapisywana razem z projektem. Wszystkie kwoty obliczamy w groszach. */
const Quote = (() => {
  'use strict';
  const branchName = { e: 'Elektryka', h: 'Hydraulika', r: 'Rekuperacja' };
  const categories = { material: 'Materiały', labor: 'Robocizna' };
  const text = (v) => String(v ?? '');
  const clean = (v) => text(v).trim();
  const day = (d) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
      '-',
    );
  const date = (v) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('.') : '';
  const fmtInteger = new Intl.NumberFormat('pl-PL', { useGrouping: true });
  const fmtQty = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3, useGrouping: false });
  function decimal(value, scale = 2) {
    let s = clean(value);
    if (!s || s.length > 28) return null;
    if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(s)) s = s.replace(/[ \u00a0\u202f]/g, '');
    if (!/^(?:\d{1,10}(?:[.,]\d*)?|[.,]\d+)$/.test(s)) return null;
    const [whole, fraction = ''] = s.replace(',', '.').split('.');
    if (fraction.length > scale) return null;
    return BigInt((whole || '0') + fraction.padEnd(scale, '0'));
  }
  function money(n, currency = false) {
    if (n === null) return '—';
    return (
      fmtInteger.format(n / 100n) + ',' + String(n % 100n).padStart(2, '0') + (currency ? '\u00a0zł' : '')
    );
  }
  function quantity(n) {
    if (n === null) return '';
    return (
      String(n / 1000n) +
      (n % 1000n
        ? ',' +
          String(n % 1000n)
            .padStart(3, '0')
            .replace(/0+$/, '')
        : '')
    );
  }
  function catalog(data) {
    const map = new Map();
    for (const s of data || []) {
      if (!s || !clean(s.id)) continue;
      const id = text(s.id),
        branch = ['e', 'h', 'r'].includes(s.branch) ? s.branch : '';
      map.set(id, {
        id,
        branch,
        label: clean(s.label),
        unit: clean(s.unit),
        ref: clean(s.ref) || id,
        ...(s.size ? { size: clean(s.size) } : {}),
        ...(s.review ? { review: s.review } : {}),
        ...(s.problem ? { problem: clean(s.problem) } : {}),
        ...(s.detail ? { detail: clean(s.detail) } : {}),
        ...(s.hint ? { hint: clean(s.hint) } : {}),
        qty: Number.isFinite(s.qty) && s.qty >= 0 ? fmtQty.format(s.qty) : '',
      });
    }
    return map;
  }
  function fromProject(src) {
    return {
      src: { ...src },
      kind: 'material',
      label: src.label,
      unit: src.unit,
      qty: src.qty,
      price: '',
      ref: src.ref,
    };
  }
  function manual(kind) {
    return {
      src: null,
      kind,
      label: '',
      qty: '1',
      unit: kind === 'labor' ? 'kpl.' : 'szt.',
      price: '',
      ref: '',
    };
  }
  function makeQuote(project, live, now = new Date()) {
    return {
      number: 'O-' + clean(project.ref),
      title: 'Wycena instalacji',
      issued: day(now),
      valid: '',
      buyer: '',
      buyerInfo: '',
      vendor: '',
      vendorInfo: '',
      scope: '',
      outside: '',
      terms: '',
      rows: [...live.values()].filter((s) => !s.review).map(fromProject),
      omitted: [],
    };
  }
  // W starszych ofertach jeden wiersz obejmował wszystkie średnice tego rodzaju.
  // Nie powielaj ceny przy podziale. Przy jednoznacznym dopasowaniu zmieniamy
  // jedynie klucz, by stara ilość pozostała do porównania w „Z projektu”.
  function alignPipes(q, live) {
    let updated = false;
    for (const type of ['CW', 'ZW', 'CO']) {
      const base = 'hy-' + type,
        prefix = base + '-d';
      const matches = [...live.values()].filter((s) => s.id.startsWith(prefix));
      if (matches.length !== 1 || matches[0].problem) continue;
      const next = matches[0];
      const oldId = (id) => id === base || id === prefix + 'x';
      const rows = q.rows.filter((r) => r.src && oldId(r.src.id) && r.src.id !== next.id);
      if (q.rows.some((r) => r.src?.id === next.id) || q.omitted.includes(next.id)) continue;
      if (rows.length === 1) {
        const src = rows[0].src,
          refs = new Set(next.ref.split(', '));
        if (
          !clean(src.ref)
            .split(', ')
            .some((ref) => refs.has(ref))
        )
          continue;
        src.id = next.id;
        updated = true;
      } else if (!rows.length && q.omitted.some(oldId)) {
        q.omitted = [...new Set(q.omitted.map((id) => (oldId(id) ? next.id : id)))];
        updated = true;
      }
    }
    return updated;
  }
  const different = (a, b) =>
    ['label', 'unit', 'qty', 'ref', 'branch', 'problem', 'detail', 'hint'].some((k) => a[k] !== b[k]);
  const hasCustomQty = (r) => r.src && decimal(r.qty, 3) !== decimal(r.src.qty, 3);
  // Wydruk korzysta z dokładności wyceny. Pomocnicza kopia nie przenosi
  // danych klienta ani stawek. Porównanie ze starszymi ofertami nie zmienia ich.
  function purchaseRows(project, raw, branches) {
    const live = catalog(raw.filter((x) => branches.includes(x.branch)));
    const full = project.scope.every((b) => branches.includes(b));
    const saved = project.quote;
    const q = {
      rows: (saved?.rows || [])
        .filter((r) => r.kind === 'material')
        .map((r) => ({
          src: r.src && { ...r.src },
          qty: r.qty,
          label: r.label,
          ref: r.ref,
          unit: r.unit,
        })),
      omitted: [...(saved?.omitted || [])],
    };
    alignPipes(q, live);
    const known = new Map(q.rows.filter((r) => r.src).map((r) => [r.src.id, r]));
    const omitted = new Set(q.omitted),
      rows = [];
    let excluded = 0,
      review = 0,
      unassigned = 0;
    const count = (value) => {
      const n = decimal(value, 3);
      return n > 0n ? quantity(n) : '';
    };
    for (const s of live.values()) {
      const r = known.get(s.id);
      if (!r && omitted.has(s.id)) {
        excluded++;
        continue;
      }
      if (!r && s.review) {
        review++;
        continue;
      }
      const changed = r ? different(r.src, s) : !!saved;
      const manual = !!r && hasCustomQty(r);
      const custom = r && clean(r.label) && r.label !== r.src.label && clean(r.label) !== s.label;
      const qty = s.problem ? '' : count(manual ? r.qty : s.qty);
      rows.push({
        id: s.id,
        branch: s.branch,
        label: custom ? clean(r.label) + '\n' + s.label : s.label,
        ref: s.ref,
        unit: s.unit,
        qty,
        changed,
        manual,
        issue:
          s.problem ||
          (!qty ? (manual ? 'Sprawdź ilość w wycenie.' : s.hint || 'Uzupełnij ilość lub ustaw skalę.') : ''),
      });
    }
    // Pozycje ręczne nie mają przypisanej branży.
    for (const r of q.rows) {
      if (r.src) continue;
      if (!full) {
        unassigned++;
        continue;
      }
      const qty = count(r.qty),
        unit = clean(r.unit),
        label = clean(r.label);
      rows.push({
        branch: '',
        label: label || 'Brak nazwy materiału',
        ref: clean(r.ref),
        unit,
        qty: unit ? qty : '',
        issue: label && unit && qty ? '' : 'Uzupełnij dane pozycji w wycenie.',
      });
    }
    const stale = q.rows.filter(
      (r) => r.src && branches.includes(r.src.branch) && !live.has(r.src.id),
    ).length;
    return { rows, excluded, review, unassigned, stale };
  }
  function changes(q, live) {
    const known = new Map(q.rows.filter((r) => r.src).map((r) => [r.src.id, r]));
    const omit = new Set(q.omitted);
    return [...live.values()]
      .map((s) => {
        const row = known.get(s.id);
        const change = !row
          ? omit.has(s.id)
            ? 'excluded'
            : 'new'
          : different(row.src, s)
            ? 'changed'
            : 'same';
        return { s, row, change };
      })
      .filter((x) => x.change !== 'same');
  }
  // An import is idempotent. Local labels, custom quantities and all prices survive.
  function sync(q, live, ids) {
    const chosen = new Set(ids);
    let count = 0;
    for (const { s, row } of changes(q, live)) {
      if (!chosen.has(s.id)) continue;
      if (row) {
        if (row.label === row.src.label) row.label = s.label;
        if (!hasCustomQty(row) || !clean(row.qty)) row.qty = s.qty;
        row.ref = s.ref;
        row.unit = s.unit;
        row.src = { ...s };
      } else q.rows.push(fromProject(s));
      count++;
    }
    q.omitted = q.omitted.filter((id) => !chosen.has(id));
    return count;
  }
  function analyze(q, live) {
    const groups = { material: { sum: 0n, priced: 0, count: 0 }, labor: { sum: 0n, priced: 0, count: 0 } };
    let total = 0n,
      priced = 0,
      stale = 0,
      conflicts = 0,
      materials = 0;
    const rows = q.rows.map((r, index) => {
      const source = r.src ? live.get(r.src.id) : null;
      const missing = !!r.src && !source;
      const changed = !!source && different(r.src, source);
      const qty = decimal(r.qty, 3),
        unitPrice = decimal(r.price);
      const errors = {};
      if (!clean(r.label)) errors.label = 'Wpisz nazwę pozycji.';
      if (!clean(r.unit)) errors.unit = 'Uzupełnij jednostkę.';
      if (source?.problem) errors.qty = source.problem;
      else if (qty === null || qty <= 0n)
        errors.qty =
          !clean(r.qty) && r.src?.qty === ''
            ? r.src.hint || 'Brak skali. Podaj ilość lub ustaw skalę na rzucie.'
            : 'Podaj ilość większą od zera, do 3 miejsc po przecinku.';
      if (unitPrice === null)
        errors.price = clean(r.price) ? 'Wpisz cenę brutto od 0, do 2 miejsc po przecinku.' : 'Brak ceny.';
      const value = missing || Object.keys(errors).length ? null : (unitPrice * qty + 500n) / 1000n;
      const group = groups[r.kind];
      if (missing) stale++;
      else {
        if (changed) conflicts++;
        if (r.kind === 'material') materials++;
        group.count++;
        if (value !== null) {
          total += value;
          priced++;
          group.sum += value;
          group.priced++;
        }
      }
      return { r, index, source, missing, changed, qty, unitPrice, value, errors };
    });
    const count = rows.length - stale;
    const issue =
      !clean(q.number) || !clean(q.title) || !clean(q.vendor) || !clean(q.buyer) || !date(q.issued)
        ? 'Uzupełnij dane oferty.'
        : q.valid && q.valid < q.issued
          ? 'Popraw termin ważności.'
          : '';
    const incomplete = count - priced;
    const pending = changes(q, live).filter((diff) => diff.change === 'new').length;
    return {
      rows,
      groups,
      priced,
      count,
      total: priced ? total : null,
      stale,
      conflicts,
      materials,
      pending,
      incomplete,
      issue,
      draft: !!(issue || conflicts || pending || !count || incomplete),
    };
  }
  // Spreadsheet cells containing user text must never be treated as formulas.
  function csvCell(value) {
    let s = text(value)
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .trim();
    if (/^[\s\u200b-\u200f\u202a-\u202e\u2060\ufeff]*[=+\-@＝＋－＠]/u.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function supplierCSV(model) {
    const data = [['Lp.', 'Branża', 'Oznaczenie', 'Materiał', 'Ilość', 'Jednostka', 'Uwagi']];
    for (const { r, qty, errors, missing, changed } of model.rows) {
      if (r.kind !== 'material' || missing) continue;
      const status = [
        errors.label,
        errors.qty,
        errors.unit,
        changed ? 'Zmiana w projekcie do sprawdzenia' : '',
      ]
        .filter(Boolean)
        .join(' ');
      data.push([
        data.length,
        branchName[r.src?.branch] || '',
        r.ref,
        r.label,
        qty > 0n && !errors.qty ? quantity(qty) : '',
        r.unit,
        status,
      ]);
    }
    return '\ufeff' + data.map((cells) => cells.map(csvCell).join(';')).join('\r\n') + '\r\n';
  }
  function download(model) {
    const file = new Blob([supplierCSV(model)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(file),
      a = document.createElement('a');
    a.href = url;
    a.download = 'Materialy-' + (clean(current.ref).replace(/[^a-zA-Z0-9._-]/g, '-') || 'projekt') + '.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }
  function sheet(project, q, model) {
    const { groups, priced, count, incomplete, conflicts, total, issue, draft } = model;
    const val = (n) => (n === null ? '—' : money(n));
    const heading = draft ? 'Wycena robocza' : 'Oferta';
    const state = [
      !count ? 'Brak pozycji' : '',
      incomplete ? 'Do uzupełnienia · ' + incomplete : '',
      conflicts ? 'Do sprawdzenia · ' + conflicts : '',
      model.pending ? 'Nowe pozycje poza wyceną · ' + model.pending : '',
      issue,
    ]
      .filter(Boolean)
      .join('   /   ');
    const fields = [
      ['Co obejmuje cena', q.scope],
      ['Poza zakresem', q.outside],
    ].filter(([, v]) => clean(v));
    const currency = (n) => money(n, true);
    const totalLabel = incomplete ? 'Suma wycenionych pozycji' : 'Łączna cena brutto';
    const lines = Object.entries(categories)
      .map(([kind, title], ix) => {
        const group = groups[kind];
        if (!group.count) return '';
        const progress =
          group.priced < group.count ? ' · wyceniono ' + group.priced + ' z ' + group.count : '';
        let html = `<tr class="qt-pgroup"><th colspan="4">0${ix + 1}　${title}${progress}</th><th>${val(group.priced ? group.sum : null)}</th></tr>`;
        for (const row of model.rows) {
          const { r, qty, unitPrice, value, changed, missing, errors } = row;
          if (missing || r.kind !== kind) continue;
          const context = [
            branchName[r.src?.branch],
            changed ? 'Zmiana w projekcie' : null,
            errors.qty ? 'Brak ilości' : null,
            errors.unit ? 'Brak jednostki' : null,
            errors.price ? 'Brak ceny' : null,
          ]
            .filter(Boolean)
            .join(' · ');
          html += `<tr><td>${safe(clean(r.label) || 'Brak nazwy')}${context ? '<small>' + safe(context) + '</small>' : ''}</td>
          <td class="qt-pref">${safe(r.ref)}</td><td>${qty > 0n ? quantity(qty) : '—'} ${safe(r.unit)}</td>
          <td>${val(unitPrice)}</td><td>${val(value)}</td></tr>`;
        }
        return html;
      })
      .join('');
    return `<div class="qt-phead">
        <img src="${safe($('brand').src)}" alt="InstalPlan">
        <div><b>${heading} / ${safe(q.number)}</b><p>${date(q.issued)}</p></div>
      </div>
      <div class="qt-pintro"><h2>${safe(clean(q.title) || 'Wycena instalacji')}</h2>
        <p>${safe([project.name, project.title, project.ref].filter(Boolean).join('   /   '))}</p>
      </div>
      <div class="qt-pmeta">
        <div><b>Klient</b><strong>${safe(clean(q.buyer) || '—')}</strong><p>${safe(q.buyerInfo)}</p></div>
        <div><b>Wykonawca</b><strong>${safe(clean(q.vendor) || '—')}</strong><p>${safe(q.vendorInfo)}</p></div>
        ${q.valid ? '<div><b>Ważna do</b><strong>' + (q.valid >= q.issued ? date(q.valid) : 'Do ustalenia') + '</strong></div>' : ''}
      </div>
      <div class="qt-ptop"><div>${totalLabel}<small>${
        incomplete
          ? 'Wyceniono ' + priced + ' z ' + count + ' · brutto'
          : Object.keys(categories)
              .filter((k) => groups[k].count)
              .map((k) => categories[k])
              .join(' i ')
              .replace(' i Robocizna', ' i robocizna')
      }</small></div>
        <strong class="${total > 99999999999n ? 'qt-psmall' : ''}">${currency(total)}</strong>
      </div>
      ${state ? '<p class="qt-pdraft">' + safe(state) + '</p>' : ''}
      <div class="qt-pheading"><h3>Zakres i ceny</h3><span>Kwoty brutto w PLN</span></div>
      <table class="qt-ptable">
        <colgroup><col style="width:35%"><col style="width:17%"><col style="width:13%"><col style="width:17%"><col style="width:18%"></colgroup>
        <thead><tr><th>Pozycja</th><th>Oznaczenie</th><th>Ilość</th><th>Cena jedn.</th><th>Wartość</th></tr></thead>
        <tbody>${lines}<tr class="qt-psum"><th colspan="3">${incomplete ? 'Suma wycenionych brutto' : 'Razem brutto'}</th><th colspan="2">${currency(total)}</th></tr></tbody>
      </table>
      ${fields.length ? '<div class="qt-pterms">' + fields.map(([title, v]) => '<div><h3>' + title + '</h3><p>' + safe(v) + '</p></div>').join('') + '</div>' : ''}
      ${clean(q.terms) ? '<div class="qt-pconditions"><h3>Ustalenia</h3><p>' + safe(q.terms) + '</p></div>' : ''}
      <div class="qt-pfoot"><b>${safe(q.vendor)}</b><span>${safe([project.ref, q.number].filter(Boolean).join('   /   '))}</span></div>`;
  }

  const button = (action, label, icon = '', kind = '', extra = '') =>
    `<button type="button" class="qt-button ${kind}" data-qt="${action}" ${extra}>${icon ? ico(icon) : ''}${label}</button>`;
  function editFields(q) {
    const input = (key, title, max, required = false, type = 'text') =>
      `<label class="qt-field"><span>${title}${required ? ' *' : ''}</span><input name="${key}" type="${type}" maxlength="${max}" value="${safe(q[key])}" ${required ? 'required' : ''}></label>`;
    const area = (key, title, placeholder, max = 750) =>
      `<label class="qt-field"><span>${title}</span><textarea name="${key}" rows="3" maxlength="${max}" placeholder="${placeholder}">${safe(q[key])}</textarea></label>`;
    return `<form id="qt-meta">
      <div class="qt-modal-body">
        <p>Gwiazdka oznacza pola potrzebne do kompletnej oferty.</p>
        <div class="qt-form-row">${input('number', 'Numer oferty', 40, true)}${input('title', 'Tytuł', 95, true)}</div>
        <div class="qt-form-row">${input('issued', 'Data wystawienia', 10, true, 'date')}${input('valid', 'Ważna do', 10, false, 'date')}</div>
        <div class="qt-form-row">${input('buyer', 'Klient', 100, true)}${input('vendor', 'Wykonawca', 100, true)}</div>
        <div class="qt-form-row">
          ${area('buyerInfo', 'Dane klienta', 'Adres inwestycji, osoba kontaktowa', 240)}
          ${area('vendorInfo', 'Dane wykonawcy', 'Adres firmy, telefon, e-mail, NIP', 240)}
        </div>
        <div class="qt-form-row">
          ${area('scope', 'Co obejmuje cena', 'Zakres dostaw i prac w cenie')}
          ${area('outside', 'Poza zakresem', 'Prace lub materiały rozliczane oddzielnie')}
        </div>
        ${area('terms', 'Ustalenia', 'Termin, płatności i pozostałe warunki')}
      </div>
      <div class="qt-modal-actions">${button('cancel', 'Anuluj')}<button class="qt-button qt-primary" type="submit">${ico('check')}Zapisz dane</button></div>
    </form>`;
  }
  function previewSync(entries, model) {
    const captions = { new: 'Nowa pozycja', changed: 'Zmiana', excluded: 'Wcześniej pominięto' };
    const split = model.rows.some((x) => x.missing && /^hy-(CW|CO|ZW)(-d|$)/.test(x.r.src.id));
    const summarize = (s) =>
      [
        branchName[s.branch],
        s.ref,
        s.label,
        s.qty ? s.qty + ' ' + s.unit : s.problem || s.hint || 'Brak skali',
        s.detail,
      ]
        .filter(Boolean)
        .join(' · ');
    return `<form id="qt-sync">
      <div class="qt-modal-body"><p>Pozycje pochodzą z wybranych branż projektu. Zachowamy wpisane ceny, własne nazwy i ręcznie zmienione ilości. Odznaczone nowe pozycje pominiemy w wycenie. Później możesz je przywrócić.</p>
      ${entries.some(({ s }) => s.review) ? '<p class="qt-warning">Zaznacz tylko te urządzenia ze schematów i szkice bez obwodu, które chcesz doliczyć. Sprawdź, czy nie ma ich już w innych pozycjach.</p>' : ''}
      ${model.stale ? '<p class="qt-warning">Pozycje spoza zakresu i ich ceny znajdziesz na końcu wyceny.' + (split ? ' Po podziale rury na różne średnice podaj ceny dla każdej z nich.' : '') + '</p>' : ''}
      ${
        entries.length
          ? `<div class="qt-select-all">
        ${button('mark', 'Zaznacz wszystkie', '', 'qt-link')}
        ${button('clear', 'Odznacz wszystkie', '', 'qt-link')}
      </div>`
          : '<p class="qt-aligned">Wszystkie dostępne pozycje są już w wycenie.</p>'
      }
      ${entries
        .map(
          ({ s, row, change }, i) => `<label class="qt-candidate">
        <input type="checkbox" name="entry" value="${i}" ${change !== 'excluded' && !(change === 'new' && s.review) ? 'checked' : ''}>
        <span><b>${s.review && change === 'new' ? 'Do wyboru' : captions[change]}</b>${safe(summarize(s))}
          ${row ? '<small>Poprzednio · ' + safe(summarize(row.src)) + '</small>' : ''}
          ${row && hasCustomQty(row) ? '<small>Pozostanie własna ilość · ' + safe(row.qty) + '</small>' : ''}
          ${row && row.src.unit !== s.unit ? '<small>Nowa jednostka. Sprawdź cenę jednostkową przed wydrukiem.</small>' : ''}
        </span>
      </label>`,
        )
        .join('')}
      </div>
      <div class="qt-modal-actions">${button('cancel', entries.length ? 'Anuluj' : 'Zamknij')}
      ${entries.length ? '<button class="qt-button qt-primary" type="submit">Zastosuj wybrane</button>' : ''}</div>
    </form>`;
  }
  function showRow(line) {
    const { r, index, missing, changed, value } = line;
    const src = r.src;
    const field = (
      key,
      label,
      max,
      placeholder,
      extra = '',
    ) => `<label class="qt-edit qt-${key}"><span>${label}</span>
      <input type="text" data-qt-field="${key}" value="${safe(r[key])}" maxlength="${max}" placeholder="${safe(placeholder)}"
       aria-label="${label} · ${safe(clean(r.label) || 'pozycja ' + (index + 1))}" autocomplete="off" ${extra}></label>`;
    const tag = src
      ? `<span class="qt-origin qt-b-${safe(src.branch)}">${safe([branchName[src.branch], src.ref, src.size || line.source?.size].filter(Boolean).join(' · '))}</span>`
      : '';
    const ownQty = src
      ? `<button type="button" class="qt-back-qty" data-qt="qty" ${!hasCustomQty(r) || !src.qty || changed ? 'hidden' : ''} title="Przywróć ilość z projektu">${ico('undo')} Z projektu · ${safe(src.qty)} ${safe(src.unit)}</button>`
      : '';
    const detail = missing
      ? `<div class="qt-missing"><b>${safe(r.label || src.label)}</b> ${tag}
        <small>${safe([r.qty, r.unit].join(' '))} · ${clean(r.price) ? 'Cena jedn. ' + safe(r.price) + ' zł' : 'Brak ceny'}</small>
        ${button('detach', 'Zachowaj jako własną', '', 'qt-link')}</div>`
      : `<div class="qt-name">${field('label', 'Nazwa', 180, 'Nazwa pozycji')}
        <div class="qt-source">${tag}${src ? '' : field('ref', 'Kod lub oznaczenie', 70, 'Kod lub oznaczenie (opcjonalnie)')}
          ${src?.detail ? '<span>' + safe(src.detail) + '</span>' : ''}
          ${changed ? button('sync', 'Zmiana w projekcie', '', 'qt-change') : ''}${ownQty}</div>
      </div>
      ${field('qty', 'Ilość', 18, src?.qty === '' && !src.hint && !src.problem ? 'Brak skali' : 'Ilość', 'inputmode="decimal"')}
      ${src ? '<div class="qt-unit-static"><span>Jedn.</span>' + safe(r.unit || '—') + '</div>' : field('unit', 'Jedn.', 10, 'szt.')}
      ${field('price', 'Cena brutto', 20, 'Brak ceny', 'inputmode="decimal"')}
      <div class="qt-amount"><span>Wartość</span><strong>${money(value)}</strong></div>`;
    return `<div class="qt-row${missing ? ' qt-stale' : ''}" data-qt-row="${index}">
      ${detail}
      ${button('remove', '', 'x', 'qt-delete', 'title="Usuń z wyceny" aria-label="Usuń z wyceny · ' + safe(r.label || 'pozycja ' + (index + 1)) + '"')}
      <span class="qt-error" role="status" hidden></span>
    </div>`;
  }
  function groupRows(kind, model) {
    const title = categories[kind],
      labor = kind === 'labor';
    const group = model.groups[kind];
    const add = button(
      labor ? 'labor' : 'material',
      labor ? 'Dodaj robociznę' : 'Dodaj materiał',
      'plus',
      'qt-link',
    );
    return `<section class="qt-group" aria-labelledby="qt-group-${kind}">
      <div class="qt-group-head">
        <h3 id="qt-group-${kind}">${title}<span>${group.count}</span></h3>${add}
      </div>
      ${
        group.count
          ? `<div class="qt-columns" aria-hidden="true">
        <span>Pozycja</span><span>Ilość</span><span>Jedn.</span><span>Cena jedn.</span><span>Wartość</span>
      </div>`
          : ''
      }
      ${model.rows
        .filter((x) => x.r.kind === kind && !x.missing)
        .map(showRow)
        .join('')}
      ${group.count ? '' : `<p class="qt-empty">${labor ? 'Dodaj prace montażowe, pomiary lub uruchomienie.' : 'Dodaj materiał ręcznie lub pobierz pozycje z projektu.'}</p>`}
    </section>`;
  }
  function summary(model) {
    const { total, groups, priced, count, incomplete, materials, conflicts, issue } = model;
    return `<div class="qt-sum-card">
      <div class="qt-hero" aria-live="polite">
        <span>${incomplete ? 'Suma wycenionych brutto' : 'Razem brutto'}</span>
        <strong>${money(total, true)}</strong>
        <div class="qt-progress" aria-hidden="true"><i style="width:${count ? (100 * priced) / count : 0}%"></i></div>
        <small>${count ? 'Wyceniono ' + priced + ' z ' + count + ' pozycji' : 'Brak pozycji'}</small>
      </div>
      <div class="qt-sum-body">
        ${Object.entries(categories)
          .map(
            ([k, name]) =>
              `<div class="qt-subsum"><span>${name}</span><b>${money(groups[k].priced ? groups[k].sum : null, true)}</b></div>`,
          )
          .join('')}
        ${incomplete ? button('gaps', 'Do uzupełnienia · ' + incomplete, 'next', 'qt-attention') : ''}
        ${conflicts ? button('sync', 'Zmiany w projekcie · ' + conflicts, 'next', 'qt-attention') : ''}
        ${model.pending ? button('sync', 'Nowe pozycje do sprawdzenia · ' + model.pending, 'next', 'qt-attention') : ''}
        ${issue ? button('meta', safe(issue), 'next', 'qt-attention') : ''}
        <div class="qt-actions">
          ${button('pdf', model.draft ? 'Pobierz PDF roboczy' : 'Pobierz ofertę PDF', 'doc', 'qt-primary', count ? '' : 'disabled')}
          ${button('print', model.draft ? 'Drukuj wersję roboczą' : 'Drukuj ofertę', 'print', '', count ? '' : 'disabled')}
          ${button('csv', 'Lista dla hurtowni · CSV', 'doc', '', materials ? '' : 'disabled')}
        </div>
        <p>CSV zawiera materiały i ilości. Pomija ceny, robociznę i dane klienta.</p>
      </div>
    </div>`;
  }
  function draftNotice(model) {
    if (model.stale)
      return `<section class="qt-group">
      <div class="qt-group-head"><h3>Poza projektem <span>${model.stale}</span></h3></div>
      <p class="qt-empty">Tych pozycji nie ma w bieżącym zakresie. Ich ceny pozostają zapisane. Suma, wydruk i CSV ich nie uwzględniają.</p>
      ${model.rows
        .filter((x) => x.missing)
        .map(showRow)
        .join('')}
    </section>`;
    return '';
  }
  function editor(q, model, changesCount) {
    return `<div class="qt-ui">
      <div class="qt-header">
        <div><div class="qt-kicker">Oferta / ${safe(q.number || 'Nowa')}</div>
          <h2>${safe(q.title || 'Wycena instalacji')}</h2>
          <p>${safe([q.buyer || 'Brak danych klienta', date(q.issued), q.valid ? 'Ważna do ' + date(q.valid) : ''].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="qt-commands">
          ${button('meta', 'Dane oferty', 'doc')}
          ${button('sync', 'Z projektu' + (changesCount ? ' · ' + changesCount : ''), 'layers', 'qt-accent')}
        </div>
      </div>
      <div class="qt-layout">
        <div class="qt-lines">
          ${changesCount ? button('sync', 'Nowe lub zmienione pozycje z projektu · ' + changesCount + '　Sprawdź', 'layers', 'qt-review') : ''}
          ${groupRows('material', model)}${groupRows('labor', model)}${draftNotice(model)}
          <p class="qt-help">Wszystkie ceny podaj w złotych brutto. Puste pole oznacza brak ceny. Wpisz 0,00, jeśli pozycja jest bezpłatna.</p>
        </div>
        <aside class="qt-side" aria-label="Podsumowanie wyceny">
          <div class="qt-totals">${summary(model)}</div>
          <div class="qt-info">
            <h3>Zakres i warunki</h3>
            ${[
              ['scope', 'W cenie'],
              ['outside', 'Poza zakresem'],
              ['terms', 'Ustalenia'],
            ]
              .map(([key, title]) => (clean(q[key]) ? '<b>' + title + '</b><p>' + safe(q[key]) + '</p>' : ''))
              .join('')}
            ${!(clean(q.scope) || clean(q.outside) || clean(q.terms)) ? '<p>Opisz, co obejmuje cena i które prace wymagają odrębnych ustaleń.</p>' : ''}
            ${button('meta', 'Edytuj dane i warunki', 'next', 'qt-link')}
          </div>
        </aside>
      </div>
    </div>
    <dialog class="qt-dialog" aria-labelledby="qt-dialog-title"></dialog>
    <article class="qt-paper" aria-label="Wydruk oferty"></article>`;
  }

  let preparePrint = null;
  if (typeof window !== 'undefined') window.addEventListener('beforeprint', () => preparePrint?.());
  function render(el) {
    const project = current;
    const live = catalog(getQuoteItems());
    if (!project.quote || !Array.isArray(project.quote.rows)) {
      project.quote = makeQuote(project, live);
      persist();
    }
    const q = project.quote;
    if (!Array.isArray(q.omitted)) {
      q.omitted = [];
      persist();
    }
    if (alignPipes(q, live)) persist();
    const find = (selector) => el.querySelector(selector);
    let dialog, model, lastSummary;
    function open(title, html, apply) {
      dialog.innerHTML = `<div class="qt-modal-head"><h2 id="qt-dialog-title">${title}</h2>${button('cancel', '', 'x', 'qt-delete', 'aria-label="Zamknij"')}</div>${html}`;
      const form = dialog.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        apply(form);
      };
      dialog.showModal();
      dialog.querySelector('.qt-modal-body').scrollTop = 0;
      form.querySelector('input:not([type=hidden])')?.focus({ preventScroll: true });
    }
    preparePrint = () => {
      if (project === current && document.body.classList.contains('quoting') && !el.hidden)
        find('.qt-paper').innerHTML = sheet(project, q, analyze(q, live));
    };
    function redraw() {
      model = analyze(q, live);
      const pending = changes(q, live).filter((x) => x.change !== 'excluded').length;
      el.innerHTML = editor(q, model, pending);
      lastSummary = summary(model);
      dialog = find('.qt-dialog');
      for (const row of model.rows) validate(row);
      preparePrint();
    }
    function validate(item, force = false) {
      if (item.missing) return;
      const row = find('[data-qt-row="' + item.index + '"]');
      const warnings = [];
      for (const input of row.querySelectorAll('[data-qt-field]')) {
        const key = input.dataset.qtField;
        const reason = item.errors[key];
        const shown = !!(
          reason &&
          (force || clean(input.value) || (key === 'qty' && item.r.src?.qty === ''))
        );
        input.setAttribute('aria-invalid', String(shown));
        input.title = reason || input.value;
        if (shown) warnings.push(reason);
      }
      const error = row.querySelector('.qt-error');
      error.hidden = warnings.length === 0;
      error.textContent = warnings.join(' ');
      row.querySelector('.qt-amount strong').textContent = money(item.value);
      const restore = row.querySelector('.qt-back-qty');
      if (restore) restore.hidden = !(hasCustomQty(item.r) && item.r.src.qty && !item.changed);
    }
    function save(message) {
      if (dialog.open) dialog.close();
      persist();
      redraw();
      if (message) notify(message);
    }
    function modalMeta() {
      open('Dane i warunki oferty', editFields(q), (form) => {
        for (const input of form.querySelectorAll('[required]')) {
          if (!clean(input.value)) {
            input.setCustomValidity('Uzupełnij pole.');
            input.reportValidity();
            return;
          }
        }
        const { issued, valid } = form.elements;
        if (valid.value && valid.value < issued.value) {
          valid.setCustomValidity('Termin ważności nie może poprzedzać wystawienia.');
          valid.reportValidity();
          return;
        }
        for (const [key, value] of new FormData(form)) q[key] = clean(value);
        save('Zapisano dane oferty.');
      });
    }
    function modalSync() {
      const entries = changes(q, live);
      open('Pozycje z projektu', previewSync(entries, model), (form) => {
        const chosen = Array.from(
          form.querySelectorAll('input:checked'),
          (x) => entries[Number(x.value)].s.id,
        );
        const omitted = entries
          .filter((d) => d.change === 'new' && !chosen.includes(d.s.id))
          .map((d) => d.s.id);
        q.omitted = [...new Set([...q.omitted, ...omitted])];
        if (!chosen.length && !omitted.length) {
          dialog.close();
          return;
        }
        const n = sync(q, live, chosen);
        save('Zaktualizowano pozycje · ' + n + (omitted.length ? '   Pominięto · ' + omitted.length : ''));
      });
    }
    function modalRemove(i) {
      const row = q.rows[i];
      open(
        'Usunąć pozycję z wyceny?',
        `<form>
        <div class="qt-modal-body"><p><b>${safe(row.label || 'Pozycja bez nazwy')}</b></p>
        <p>${row.src ? 'Element pozostanie w projekcie. ' : ''}Wpisane dane tej pozycji zostaną usunięte z wyceny.</p></div>
        <div class="qt-modal-actions">${button('cancel', 'Anuluj')}<button type="submit" class="qt-button qt-danger">Usuń pozycję</button></div></form>`,
        () => {
          if (row.src && !q.omitted.includes(row.src.id)) q.omitted.push(row.src.id);
          q.rows.splice(i, 1);
          save('Usunięto pozycję z wyceny.');
        },
      );
    }
    function focusField(i, key) {
      const item = find('[data-qt-row="' + i + '"] [data-qt-field="' + key + '"]');
      if (!item) return;
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: 'center', inline: 'nearest' });
      item.select();
    }
    function update(input, final = false) {
      const key = input.dataset.qtField;
      const index = Number(input.closest('[data-qt-row]').dataset.qtRow),
        row = q.rows[index];
      if (final && key === 'price') {
        const unit = decimal(input.value);
        if (unit !== null) input.value = money(unit);
      } else if (final && key === 'qty') {
        const qty = decimal(input.value, 3);
        if (qty !== null) input.value = quantity(qty);
      }
      if (row[key] !== input.value) {
        row[key] = input.value;
        persist();
      }
      model = analyze(q, live);
      validate(model.rows[index]);
      const next = summary(model);
      if (next !== lastSummary) {
        find('.qt-totals').innerHTML = next;
        lastSummary = next;
      }
    }
    el.oninput = (e) => {
      if (e.target.dataset.qtField) update(e.target);
      else if (e.target.form?.id === 'qt-meta') {
        e.target.setCustomValidity('');
        e.target.form.elements.valid.setCustomValidity('');
      }
    };
    el.onchange = (e) => {
      if (e.target.dataset.qtField) update(e.target, true);
    };
    el.onkeydown = (e) => {
      if (e.key !== 'Enter' || !e.target.dataset.qtField || e.isComposing) return;
      e.preventDefault();
      const n = Number(e.target.closest('[data-qt-row]').dataset.qtRow);
      if (e.target.dataset.qtField === 'price') {
        const next = Array.from(el.querySelectorAll('[data-qt-field="price"]'));
        const i = next.indexOf(e.target);
        if (i !== -1 && next[i + 1]) {
          next[i + 1].focus();
          next[i + 1].select();
        } else e.target.blur();
      } else focusField(n, 'price');
    };
    el.onclick = (e) => {
      const target = e.target.closest('button[data-qt]');
      if (!target || target.disabled || project !== current) return;
      const action = target.dataset.qt;
      const index = Number(target.closest('[data-qt-row]')?.dataset.qtRow);
      switch (action) {
        case 'material':
        case 'labor':
          q.rows.push(manual(action));
          save();
          focusField(q.rows.length - 1, 'label');
          break;
        case 'meta':
          modalMeta();
          break;
        case 'sync':
          modalSync();
          break;
        case 'cancel':
          dialog.close();
          break;
        case 'mark':
        case 'clear':
          for (const input of dialog.querySelectorAll('input[type=checkbox]'))
            input.checked = action === 'mark';
          break;
        case 'remove':
          modalRemove(index);
          break;
        case 'detach':
          if (!q.omitted.includes(q.rows[index].src.id)) q.omitted.push(q.rows[index].src.id);
          q.rows[index].src = null;
          save('Pozycja ręczna dodana do sumy.');
          break;
        case 'qty':
          q.rows[index].qty = q.rows[index].src.qty;
          save('Przywrócono ilość z projektu.');
          break;
        case 'gaps': {
          const incomplete = model.rows.filter((x) => !x.missing && x.value === null);
          for (const x of incomplete) validate(x, true);
          if (incomplete.length) focusField(incomplete[0].index, Object.keys(incomplete[0].errors)[0]);
          break;
        }
        case 'csv':
          if (model.pending || model.conflicts) {
            modalSync();
            notify('Sprawdź pozycje z projektu przed pobraniem listy materiałów.');
          } else download(model);
          break;
        case 'pdf':
          Reports.exportQuote(project, q, analyze(q, live), { money, quantity });
          break;
        case 'print':
          preparePrint();
          window.print();
          break;
      }
    };
    redraw();
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = {
      catalog,
      decimal,
      quantity,
      money,
      manual,
      makeQuote,
      alignPipes,
      sync,
      changes,
      analyze,
      csvCell,
      supplierCSV,
      sheet,
      purchaseRows,
    };
  }
  return { render, purchaseRows };
})();
