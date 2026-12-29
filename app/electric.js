/* Powiązanie rzutu, grup odbiorników, szyny DIN i schematu logicznego. */
const Elec = (() => {
  let boardId = '',
    cId = '',
    devId = '',
    focusCircuit = '',
    wire = null,
    action = null;
  const root = () => $('electric'),
    cc = () => current.electric,
    boards = () => EC.boards(current),
    all = () => EC.all(current);
  const findPoint = (id) => EC.point(current, id),
    findCircuit = (id) => EC.circuit(current, id),
    findDev = (id) => EC.device(current, id);
  const onBoard = () => EC.onBoard(current, boardId),
    cs = () => cc().circuits.filter((x) => x.b === boardId);
  const fields = () => $('eFields');
  const opText = (x) => x.id + ' · ' + (x.name || x.note || x.kind || spec.e.types[x.t] || '');
  const kLabels = {
    MCB: 'Wyłącznik nadprądowy',
    RCCB: 'Wyłącznik różnicowoprądowy',
    RCBO: 'Wyłącznik różnicowoprądowy z członem nadprądowym',
    FR: 'Rozłącznik',
    SPD: 'Ogranicznik przepięć',
    AUX: 'Inny aparat',
  };
  const dCodes = { MCB: 'Q', RCCB: 'FI', RCBO: 'Q', FR: 'FR', SPD: 'SPD', AUX: 'A' };
  const kindName = (k) => (k === 'AUX' ? 'Inny' : k);
  const card = (t) => '<div class="eMiniCard">' + t + '</div>';
  const val = (n, s = '', digits = 2) => (EC.sNum(n) === null ? '—' : dec(n, digits) + s);
  const cashW = (n) => val(n, ' W'),
    meter = (n) => val(n, ' m');
  const options = (set, v) =>
    set
      .map((o) => {
        const [key, label] = Array.isArray(o) ? o : [o, o];
        return (
          '<option value="' +
          safe(key) +
          '" ' +
          (String(key) === String(v ?? '') ? 'selected' : '') +
          '>' +
          safe(label) +
          '</option>'
        );
      })
      .join('');
  const inp = (id, title, v = '', unit = '', type = 'txt', extra = '') =>
    '<label class="formlabel">' +
    safe(title) +
    (unit ? ' [' + safe(unit) + ']' : '') +
    '<input id="ec-' +
    id +
    '" name="' +
    id +
    '" type="text" ' +
    (type === 'num' ? 'inputmode="decimal" maxlength="12"' : 'maxlength="85"') +
    ' value="' +
    safe(v == null ? '' : type === 'num' ? String(v).replace('.', ',') : v) +
    '" ' +
    extra +
    '></label>';
  const num = (id, label, v, unit, ph) =>
    inp(id, label, v, unit, 'num', ph ? 'placeholder="' + safe(ph) + '"' : '');
  const sel = (id, title, set, v) =>
    '<label class="formlabel">' +
    safe(title) +
    '<select id="ec-' +
    id +
    '" name="' +
    id +
    '">' +
    options(set, v) +
    '</select></label>';
  const row = (...values) =>
    '<div class="efRow ' + (values.length === 3 ? 'tri' : '') + '">' + values.join('') + '</div>';
  const box = (label, note, foot, main = false) =>
    '<div class="eBox ' +
    (main ? 'main' : '') +
    '"><span class="eCap">' +
    safe(label) +
    '</span><strong>' +
    safe(note) +
    '</strong><small>' +
    safe(foot) +
    '</small></div>';
  const def = (l, t) => '<div class="defn"><span>' + safe(l) + '</span><b>' + safe(t || '—') + '</b></div>';
  const btn = (act, t, k = '', a = '', cls = 'btn sm light') =>
    '<button type="button" class="' +
    cls +
    '" data-e="' +
    act +
    '" data-arg="' +
    safe(a) +
    '">' +
    (k ? ico(k) : '') +
    safe(t) +
    '</button>';
  const tag = (act, id, text) => btn(act, text, '', id, 'eTag');
  const msg = (t, c = '') => '<p class="eSub ' + c + '">' + safe(t) + '</p>';
  const arrow = '<span class="sArrow" aria-hidden="true">→</span>';
  const get = (id) => $('ec-' + id)?.value?.trim() || '';
  const boardOpt = () => boards().map((z) => [z.id, opText(z)]);
  function reset() {
    boardId = '';
    cId = '';
    devId = '';
    focusCircuit = '';
    wire = null;
    action = null;
  }
  function prepView() {
    EC.prepare(current);
    if (!boards().some((x) => x.id === boardId)) boardId = boards()[0]?.id || '';
    if (!cs().some((c) => c.id === cId)) cId = cs()[0]?.id || '';
    if (!onBoard().some((d) => d.id === devId)) devId = onBoard()[0]?.id || '';
    if (focusCircuit && !findCircuit(focusCircuit)) focusCircuit = '';
  }
  function beforeEdit() {
    remember();
  }
  function afterEdit() {
    prepView();
    updateNav();
    persist();
    if (viewName === 'plan') {
      toolbar();
      paint();
      renderPanel();
    } else render(viewName);
  }
  function error(s, id) {
    const el = $('ec-' + id);
    if (el) el.closest('details')?.setAttribute('open', '');
    el?.focus();
    $('eErrors').hidden = false;
    tx('eErrors', s);
    if (!el) $('eErrors').scrollIntoView({ block: 'nearest' });
    throw Error('input');
  }
  function n(id, { min = 0, max = 1e8, required = false, int = false, positive = false } = {}) {
    const raw = get(id).replace(',', '.');
    if (!raw && !required) return null;
    const v = Number(raw);
    if (
      !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (int && !Number.isInteger(v)) ||
      (positive && v <= 0)
    ) {
      const unit = positive ? 'większą od zera' : 'od ' + dec(min);
      error('Wpisz liczbę ' + (int ? 'całkowitą ' : '') + unit + ' do ' + dec(max) + '.', id);
    }
    return v;
  }
  function popup(title, body, ok, fn) {
    tx('eTitle', title);
    fields().innerHTML = body;
    tx('eApply', ok);
    $('eErrors').hidden = true;
    action = fn;
    if (!$('edlg').open) $('edlg').showModal();
    $('edlg').scrollTop = 0;
  }
  $('eForm').onsubmit = (e) => {
    e.preventDefault();
    $('eErrors').hidden = true;
    try {
      const next = action();
      if (next === false) return;
      $('edlg').close();
      if (typeof next === 'function') next();
    } catch (err) {
      if (err.message !== 'input') throw err;
    }
  };
  function ask(title, body, ok, fn) {
    popup(title, msg(body), ok, () => () => {
      beforeEdit();
      fn();
      afterEdit();
    });
  }
  function phase(c) {
    return c.phase === '3' ? '3 fazy sym.' : c.phase || '—';
  }
  function single(c) {
    return c ? c.id + ' · ' + c.name : 'Brak obwodu';
  }
  function powerField(item) {
    if (!EC.load(item)) return '';
    return (
      '<label class="formlabel">Pobierana moc czynna [W]<input type="text" id="eWatts" inputmode="decimal" autocomplete="off" aria-describedby="pointWarning" maxlength="12" placeholder="Brak mocy" value="' +
      safe(PointEdit.display(item.watts)) +
      '"></label>'
    );
  }
  function circuitSummary(z) {
    const a = EC.balance(current, z),
      d = EC.protector(current, z);
    return (
      z.b +
      ' · ' +
      phase(z) +
      ' · ' +
      showPower(a) +
      (a.missing ? ' + brakujące moce' : '') +
      (d ? ' · ' + d.id : '') +
      (a.len !== null ? ' · ' + meter(a.len) : '')
    );
  }
  function updatePower(it) {
    const z = it.cid && findCircuit(it.cid);
    if (z && $('pointCircuit')) tx('pointCircuit', circuitSummary(z));
  }
  function canDelete(item) {
    if (
      item.t === 'R' &&
      (cc().circuits.some((c) => c.b === item.id) || cc().devices.some((d) => d.b === item.id))
    ) {
      notify('Rozdzielnica ma obwody lub aparaty. Najpierw usuń ich przypisania.');
      return false;
    }
    return true;
  }
  function release(c) {
    const g = EC.graph(current, c);
    if (!g.loose.length && !g.bad.length) return;
    for (const z of g.loose) delete z.cid;
    current.layers.e = all().filter(
      (z) => z.cid !== c.id || !z.path || (g.found.has(z.from) && g.found.has(z.to)),
    );
    notify('Odłączono dalsze punkty od obwodu. Zostały na planie.');
  }
  function afterDelete(item) {
    if (item.t === 'R') delete cc().racks[item.id];
    if (item.cid && findCircuit(item.cid)) release(findCircuit(item.cid));
    if (focusCircuit === item.cid) focusCircuit = '';
  }
  function addPanel(where, it) {
    prepView();
    if (it?.t === 'R') {
      boardId = it.id;
      prepView();
    }
    const z = it?.cid ? findCircuit(it.cid) : null;
    if (z) {
      boardId = z.b;
      cId = z.id;
    }
    const camera = EC.aggregate(current, boardId);
    let html = '';
    if (!it && focusCircuit) {
      const f = findCircuit(focusCircuit);
      html = card(
        '<b>' +
          safe(single(f)) +
          '</b>' +
          msg('Wyróżniono wszystkie punkty i trasy obwodu.') +
          btn('all', 'Pokaż cały plan', 'layers', '', 'eLink'),
      );
    } else if (!it && !boards().length) {
      html = card(
        '<b>Rozpocznij od rozdzielnicy</b>' +
          msg('Ustaw ją na rzucie, potem dodaj gniazda lub lampy i wybierz „Połącz”.') +
          btn('board', 'Wstaw rozdzielnicę', 'switch', '', 'eLink'),
      );
    } else if (!it || it.t === 'R') {
      const txt = camera.total === null ? 'Brak danych o mocy' : cashW(camera.total);
      html = card(
        '<b>' +
          safe(boardId) +
          ' · Obwody ' +
          cs().length +
          ' · ' +
          txt +
          '</b>' +
          msg(
            (camera.missing ? 'Brak mocy dla ' + camera.missing + ' pkt.  ' : '') +
              (camera.free.length
                ? 'Do połączenia na rzucie · ' + camera.free.length
                : 'Otwarte menu obwodów pokaże moce i trasy.'),
          ) +
          '<div class="spaced">' +
          btn('list', 'Obwody', 'list', '', 'eLink') +
          btn('cab', 'Rozdzielnica', 'switch', '', 'eLink') +
          '</div>',
      );
    } else if (z) {
      html = card(
        '<b>' +
          safe(single(z)) +
          '</b><p class="eSub" id="pointCircuit">' +
          safe(circuitSummary(z)) +
          '</p>' +
          '<div class="spaced">' +
          btn('detail', 'Karta obwodu', 'list', z.id, 'eLink') +
          btn('reveal', 'Wyróżnij', 'route', z.id, 'eLink') +
          '</div>' +
          (!it.path ? btn('wireFrom', 'Rozbuduj trasę', 'connect', it.id, 'eLink') : ''),
      );
    } else if (EC.canLink(it))
      html = card(
        '<b>Bez przypisanego obwodu</b>' + btn('wireTo', 'Połącz z rozdzielnicą', 'connect', it.id, 'eLink'),
      );
    else if (it.path) html = msg('Szkic odcinka. Użyj „Połącz”, aby powiązać punkty z obwodem.', 'sp8');
    else if (['PV', 'F'].includes(it.t))
      html = card(
        msg('Symbol instalacji PV. Osobny bilans energii jest w zakładce Fotowoltaika.') +
          btn('pv', 'Otwórz fotowoltaikę', 'sun', '', 'eLink'),
      );
    where.insertAdjacentHTML('beforeend', html);
    where.querySelectorAll('[data-e]').forEach((x) => (x.onclick = () => handle(x.dataset.e, x.dataset.arg)));
  }
  function circuitForm(c = null, { connect = false, endpoint = '' } = {}) {
    prepView();
    if (!boards().length) {
      notify('Najpierw wstaw rozdzielnicę.');
      return;
    }
    const v = c || { b: boardId, phase: '', volts: null };
    const bSelection = c
      ? msg(c.b + ' · ' + (findPoint(c.b)?.note || 'Rozdzielnica'))
      : sel('board', 'Rozdzielnica', boardOpt(), v.b);
    const title = c ? c.id + ' · Karta obwodu' : 'Nowy obwód';
    const base =
      bSelection +
      inp('name', 'Nazwa obwodu', v.name || '', '', 'txt', 'required') +
      row(
        sel(
          'phase',
          'Faza',
          [
            ['', 'Nieustalona'],
            ['L1', 'L1'],
            ['L2', 'L2'],
            ['L3', 'L3'],
            ['3', '3 fazy symetryczne'],
          ],
          v.phase,
        ),
        num('volts', 'Napięcie', v.volts, 'V'),
        num('pf', 'PF grupy', v.pf),
      ) +
      msg(
        'Wpisz napięcie na odbiorniku, a dla układu 3-fazowego napięcie międzyfazowe. PF oznacza współczynnik mocy całej grupy.',
      );
    const cable =
      '<details class="efGroup" ' +
      (c ? 'open' : '') +
      '><summary>Przewód i długość do zakupu</summary>' +
      row(
        inp('cable', 'Kod / typ i izolacja', v.cable),
        sel('mat', 'Materiał', [['', 'Do sprawdzenia'], 'Cu', 'Al', 'Inny'], v.mat),
      ) +
      row(num('cores', 'Liczba żył', v.cores), num('area', 'Przekrój żyły', v.area, 'mm²')) +
      inp('install', 'Ułożenie, temperatura, grupowanie, obciążone żyły', v.install) +
      row(
        num('extra', 'Piony i podejścia łącznie', v.extra, 'm'),
        num('spare', 'Zapas zakupowy', v.spare, '%'),
      ) +
      msg(
        'Metraż do zakupu obejmuje rzut i podane piony, powiększone o zapas. Puste pola dodatków oznaczają brak dodatku.',
      ) +
      '</details>';
    const technical =
      '<details class="efGroup"><summary>Dane do sprawdzenia z projektu</summary>' +
      row(
        num('ib', 'Prąd obliczeniowy IB', v.ib, 'A'),
        num('iz', 'Obciążalność Iz', v.iz, 'A'),
        num('isc', 'Ik max', v.isc, 'kA'),
      ) +
      inp('basis', 'Założenia i dokumentacja', v.basis) +
      msg(
        'Wstaw dane projektanta. Iz po uwzględnieniu warunków ułożenia. Ik max w punkcie instalowania aparatu. Obliczony szacunkowo prąd odbiorników nie zastępuje IB.',
      ) +
      '</details>';
    popup(title, base + cable + technical, connect ? 'Dalej do trasy' : 'Zapisz obwód', () => {
      const ob = {
        id: c?.id || EC.numId(cc().circuits, 'OB-'),
        name: get('name'),
        b: c?.b || get('board'),
        phase: get('phase'),
        volts: n('volts', { positive: true }),
        pf: n('pf', { positive: true, max: 1 }),
        cable: get('cable'),
        mat: get('mat'),
        cores: n('cores', { min: 1, int: true, max: 200 }),
        area: n('area', { positive: true }),
        install: get('install'),
        extra: n('extra'),
        spare: n('spare', { max: 1000 }),
        ib: n('ib', { positive: true }),
        iz: n('iz', { positive: true }),
        isc: n('isc', { positive: true }),
        basis: get('basis'),
      };
      if (!ob.name) error('Wpisz nazwę obwodu.', 'name');
      return () => {
        beforeEdit();
        if (c) Object.assign(c, ob);
        else cc().circuits.push(ob);
        boardId = ob.b;
        cId = ob.id;
        afterEdit();
        if (connect) beginWire(ob.id, ob.b, endpoint);
        else notify('Zapisano ' + ob.id);
      };
    });
  }
  function boardForm() {
    const v = EC.layout(current, boardId);
    popup(
      'Dane rozdzielnicy ' + boardId,
      row(num('rows', 'Liczba szyn DIN', v.rows), num('cols', 'Moduły na szynie', v.cols)) +
        sel(
          'network',
          'Układ sieci',
          [['', 'Nieustalony'], 'TN-S', 'TN-C-S', 'TN-C', 'TT', 'IT', 'Inny'],
          v.network,
        ) +
        inp('info', 'Zasilanie, zabezpieczenie poprzedzające, uwagi', v.info) +
        msg(
          'Pojemność wynika z liczby szyn i modułów. Sprawdź rzeczywiste szerokości aparatów w ich kartach producenta.',
          'infoNote',
        ),
      'Zapisz',
      () => {
        const rack = {
          rows: n('rows', { min: 1, max: 12, int: true, required: true }),
          cols: n('cols', { min: 1, max: 48, int: true, required: true }),
          network: get('network'),
          info: get('info'),
        };
        return () => {
          beforeEdit();
          cc().racks[boardId] = rack;
          afterEdit();
        };
      },
    );
  }

  function deviceForm(d = null, target = '') {
    const v = d || { kind: '', b: boardId, circuit: target };
    const items = cs()
      .filter((c) => {
        const linked = EC.protector(current, c);
        return !linked || linked.id === d?.id;
      })
      .map((c) => [c.id, single(c)]);
    const fis = onBoard()
      .filter((a) => a.kind === 'RCCB' && a.id !== d?.id)
      .map((a) => [a.id, opText(a)]);
    const types = Object.entries(kLabels).map(([k, t]) => [k, (k === 'AUX' ? '' : k + ' · ') + t]);
    const intro =
      sel('kind', 'Funkcja aparatu', [['', 'Wybierz funkcję'], ...types], v.kind) +
      row(
        inp('model', 'Producent / symbol katalogowy', v.model),
        num('width', 'Szerokość w modułach', v.width, '', 'Z karty aparatu'),
      ) +
      '<div id="ecOutput">' +
      sel('circuit', 'Chroniony obwód', [['', 'Brak przypisania'], ...items], v.circuit) +
      '</div>' +
      '<div id="ecGroup">' +
      sel('fi', 'Grupa różnicowoprądowa', [['', 'Nieprzypisana'], ...fis], v.fi) +
      (fis.length ? '' : msg('Na tej szynie nie ma jeszcze RCCB. Możesz dodać go jako osobny aparat.')) +
      '</div>' +
      row(
        num('rated', 'Prąd znamionowy In', v.rated, 'A'),
        inp('poles', 'Liczba i układ biegunów', v.poles),
      ) +
      '<div id="ecOver">' +
      row(
        inp('curve', 'Charakterystyka', v.curve),
        num('icn', 'Icn', v.icn, 'kA'),
        num('i2', 'Prąd I₂', v.i2, 'A'),
      ) +
      '</div>' +
      '<div id="ecRcd">' +
      row(
        sel('rcdType', 'Typ RCD', [['', 'Nieustalony'], 'AC', 'A', 'F', 'B', 'B+', 'Inny'], v.rcdType),
        num('delta', 'Prąd różnicowy IΔn', v.delta, 'mA'),
      ) +
      '</div>' +
      inp('note', 'Oznaczenia i źródło danych', v.note) +
      msg(
        'Użyj danych z dokumentacji konkretnego aparatu. RCCB realizuje ochronę różnicową, RCBO łączy ją z ochroną nadprądową. Wybór aparatu wymaga sprawdzenia całego obwodu.',
        'infoNote',
      );
    popup(
      d ? d.id + ' · Edycja aparatu' : 'Dodaj aparat do ' + boardId,
      intro,
      d ? 'Zapisz aparat' : 'Dodaj na szynę',
      () => {
        const kind = get('kind'),
          over = ['MCB', 'RCBO'].includes(kind),
          differential = ['RCCB', 'RCBO'].includes(kind);
        if (!Object.hasOwn(kLabels, kind)) error('Wybierz funkcję aparatu.', 'kind');
        const item = {
          id: d?.id || EC.numId(cc().devices, dCodes[kind]),
          b: boardId,
          kind,
          model: get('model'),
          width: n('width', { min: 1, max: 48, int: true, required: true }),
          circuit: over ? get('circuit') : '',
          fi: kind === 'MCB' ? get('fi') : '',
          rated: n('rated', { positive: true }),
          poles: get('poles'),
          curve: over ? get('curve') : '',
          icn: over ? n('icn', { positive: true }) : null,
          i2: over ? n('i2', { positive: true }) : null,
          rcdType: differential ? get('rcdType') : '',
          delta: differential ? n('delta', { positive: true }) : null,
          note: get('note'),
        };
        return () => {
          beforeEdit();
          if (d) Object.assign(d, item);
          else cc().devices.push(item);
          devId = item.id;
          if (item.circuit) cId = item.circuit;
          afterEdit();
          notify('Zapisano aparat ' + item.id);
        };
      },
    );
    const switchFields = () => {
      const kind = get('kind'),
        over = ['MCB', 'RCBO'].includes(kind);
      $('ecOutput').hidden = !over;
      $('ecOver').hidden = !over;
      $('ecGroup').hidden = kind !== 'MCB';
      $('ecRcd').hidden = !['RCCB', 'RCBO'].includes(kind);
    };
    $('ec-kind').disabled = !!d;
    $('ec-kind').onchange = switchFields;
    switchFields();
  }
  function removeDevice(d) {
    ask(
      'Usuń ' + d.id + '?',
      'Aparat zniknie z szyny. Obwody i punkty pozostaną na planie, a powiązania z tym aparatem zostaną odłączone.',
      'Usuń aparat',
      () => {
        cc().devices = cc().devices.filter((x) => x.id !== d.id);
        cc().devices.forEach((x) => {
          if (x.fi === d.id) x.fi = '';
        });
        devId = '';
      },
    );
  }
  function deleteCircuit(c) {
    ask(
      'Usuń ' + c.id + '?',
      'Znikną linie tego obwodu. Punkty i aparaty zostaną zachowane do ponownego przypisania.',
      'Usuń obwód',
      () => {
        current.layers.e = all().filter((z) => z.cid !== c.id || !z.path);
        all().forEach((z) => {
          if (z.cid === c.id) delete z.cid;
        });
        cc().devices.forEach((d) => {
          if (d.circuit === c.id) d.circuit = '';
        });
        cc().circuits = cc().circuits.filter((z) => z.id !== c.id);
        focusCircuit = '';
        focusId = null;
      },
    );
  }
  function shiftDevice(direction) {
    const ds = onBoard(),
      d = findDev(devId),
      q = ds[ds.indexOf(d) + direction];
    if (!q) return;
    beforeEdit();
    const a = cc().devices,
      i = a.indexOf(d),
      j = a.indexOf(q);
    [a[i], a[j]] = [a[j], a[i]];
    afterEdit();
  }
  function chooseWire(startAt = '', target = '') {
    prepView();
    if (!boards().length) {
      popup(
        'Najpierw rozdzielnica',
        msg('Dodaj na planie symbol rozdzielnicy. Potem zaznacz odbiorniki i wybierz „Połącz”.'),
        'Wstaw na rzut',
        () => () => {
          navigate('plan');
          start('marker', 'R');
        },
      );
      return;
    }
    if (!cc().circuits.length) {
      circuitForm(null, { connect: true, endpoint: target });
      return;
    }
    const picked = findPoint(startAt);
    const combos = cc().circuits.map((c) => [c.id, c.b + ' · ' + single(c)]);
    const select = sel(
      'connectID',
      'Obwód',
      [...combos, ['new', '+ Utwórz nowy obwód']],
      picked?.cid || cId || combos[0][0],
    );
    popup(
      'Połącz punkty',
      select +
        '<div id="ecAnchor"></div>' +
        '<p class="infoNote">Zacznij od rozdzielnicy lub punktu na istniejącej trasie. Dotykaj pustych miejsc jako załamań, a symboli jako końców odcinków. Każdy punkt może należeć do jednego obwodu.</p>' +
        '<button class="eLink" type="button" id="ecNewLink">' +
        ico('plus') +
        'Nowy obwód</button>',
      'Prowadź trasę',
      () => {
        const chosen = get('connectID');
        if (chosen === 'new') return () => circuitForm(null, { connect: true, endpoint: target });
        const from = get('anchor');
        return () => beginWire(chosen, from, target);
      },
    );
    const updateAnchors = () => {
      const c = findCircuit(get('connectID'));
      $('ecAnchor').innerHTML = c
        ? sel(
            'anchor',
            'Zacznij w punkcie',
            Array.from(EC.graph(current, c).found, (id) => [id, opText(findPoint(id))]),
            startAt || c.b,
          )
        : '';
      tx('eApply', c ? 'Prowadź trasę' : 'Dalej');
    };
    $('ecNewLink').onclick = () => circuitForm(null, { connect: true, endpoint: target });
    $('ec-connectID').onchange = updateAnchors;
    updateAnchors();
  }
  function beginWire(cid, from, endpoint = '') {
    const c = findCircuit(cid);
    if (!c || !findPoint(from)) return;
    boardId = c.b;
    cId = cid;
    focusCircuit = '';
    const other = endpoint && findPoint(endpoint);
    navigate('plan');
    multi = false;
    setTabs();
    wire = { cid, from, steps: [], target: other?.id || '', hover: null };
    start('wire');
    centerWirePoint(from);
  }
  function centerWirePoint(id) {
    if (zoom <= 1) return;
    const prev = focusId;
    focusId = id;
    centerSelected();
    focusId = prev;
  }
  function clearWire() {
    wire = null;
  }
  function wireData() {
    const c = findCircuit(wire.cid);
    const begin = findPoint(wire.from);
    let prev = begin,
      points = [[prev.x, prev.y]];
    const edges = [],
      newIds = new Set(),
      seen = EC.graph(current, c).found;
    for (const z of wire.steps) {
      if (Array.isArray(z)) {
        points.push(z);
        continue;
      }
      const node = findPoint(z);
      if (!node) continue;
      points.push([node.x, node.y]);
      edges.push({ from: prev.id, to: node.id, path: points });
      prev = node;
      points = [[node.x, node.y]];
      newIds.add(node.id);
    }
    return { c, prev, edges, newIds, seen, points };
  }
  function wireHint() {
    if (!wire) return;
    const { c, prev, edges, points } = wireData();
    $('wireReady').disabled = !edges.length || points.length > 1;
    $('undo').disabled = !wire.steps.length;
    tx(
      'hintText',
      c.id +
        ' · ' +
        prev.id +
        ' → ' +
        (wire.target ? 'wskaż ' + wire.target : 'wskaż symbol punktu lub załamanie') +
        (points.length > 1 ? ' · Zakończ na symbolu.' : edges.length ? ' · Dodano ' + edges.length : ''),
    );
  }
  function wireHelp() {
    if (!wire) return '';
    const { c, prev, edges, points } = wireData();
    const total = edges.reduce((t, z) => t + EC.pathSize(z.path), 0) + EC.pathSize(points);
    return (
      '<div class="box"><b>' +
      safe(single(c)) +
      '</b><p class="note sp8">' +
      safe([wire.from, ...edges.map((z) => z.to)].join(' → ')) +
      '</p>' +
      '<p class="note sp8">' +
      (current.ratio
        ? total > 0
          ? 'Nowa trasa · ' + meter(total * current.ratio)
          : 'Wskaż kolejny punkt.'
        : 'Brak skali rzutu') +
      '</p></div>' +
      msg(
        'Kliknij symbol, aby połączyć go z poprzednim punktem. Kliknięcie obok symbolu doda załamanie. Połączone punkty zapiszesz przyciskiem „Zakończ”.',
        'sp12',
      )
    );
  }
  function preview(f) {
    if (!wire) return '';
    const { edges, points } = wireData(),
      parts = edges.map((z) => z.path).concat([points]);
    const line = (pts) =>
      '<polyline points="' +
      pts.map((i) => i.join(',')).join(' ') +
      '" fill="none" stroke="#006451" stroke-linejoin="round" stroke-width="' +
      7 * f +
      '" stroke-linecap="round"/>';
    return (
      '<g data-ghost="1" pointer-events="none">' +
      parts.map(line).join('') +
      parts
        .flat()
        .map(
          (p) =>
            '<circle cx="' +
            p[0] +
            '" cy="' +
            p[1] +
            '" r="' +
            9 * f +
            '" stroke="#064e43" stroke-width="' +
            4 * f +
            '" fill="white"/>',
        )
        .join('') +
      '</g>'
    );
  }
  function repaintWire() {
    toolbar();
    paint();
    renderPanel();
  }
  function wireClick(e, touch = false) {
    if (!wire) return;
    const { seen, newIds, prev, points } = wireData(),
      node = e.target.closest('[data-id]');
    let pt = node?.dataset.owner === 'e' ? findPoint(node.dataset.id) : null;
    const ss = $('sheet'),
      m = new DOMPoint(e.clientX, e.clientY).matrixTransform(ss.getScreenCTM().inverse());
    if (!pt) {
      const distPx = ((touch ? 20 : 13) * current.w) / ss.getBoundingClientRect().width;
      let near = distPx;
      for (const z of all().filter((x) => !x.path)) {
        const d = Math.hypot(m.x - z.x, m.y - z.y);
        if (d < near) {
          near = d;
          pt = z;
        }
      }
    }
    if (pt) {
      if (seen.has(pt.id) && !wire.steps.length) {
        wire.from = pt.id;
        repaintWire();
        return;
      }
      if (!EC.canLink(pt)) {
        notify('Wybierz gniazdo, lampę, odbiornik, puszkę lub łącznik.');
        return;
      }
      if (pt.cid || newIds.has(pt.id)) {
        notify('Ten punkt już należy do obwodu.');
        return;
      }
      if (wire.target && pt.id !== wire.target) {
        notify('Wskaż zaznaczony punkt ' + wire.target + '.');
        return;
      }
      if (EC.pathSize([...points, [pt.x, pt.y]]) <= 0) {
        notify('Wybierz dwa oddzielne miejsca.');
        return;
      }
      wire.steps.push(pt.id);
    } else {
      if (m.x < 0 || m.y < 0 || m.x > current.w || m.y > current.h) return;
      if (dist(points.at(-1), [m.x, m.y]) < 1.5) return;
      wire.steps.push([round(m.x), round(m.y)]);
    }
    repaintWire();
  }
  function undoWire() {
    if (wire?.steps.length) {
      wire.steps.pop();
      repaintWire();
    }
  }
  function commitWire() {
    if (!wire) return;
    const { c, edges, points } = wireData();
    if (!edges.length || points.length > 1) return;
    beforeEdit();
    for (const z of edges) {
      const end = findPoint(z.to),
        t = ['O', 'L'].includes(end.t) ? 'EL' : 'E';
      end.cid = c.id;
      all().push({ id: EC.numId(all(), t), t, cid: c.id, ...z, note: '' });
    }
    focusId = edges.at(-1).to;
    focusCircuit = c.id;
    refresh();
    notify('Połączono · ' + c.id);
  }
  function color(it, defaultTone) {
    if (it.t === 'R') return '#693508';
    if (!it.cid) return defaultTone;
    const palette = ['#ac5105', '#bd7700', '#964335', '#976313', '#91335f', '#0a697c', '#3e701a'];
    return palette[cc().circuits.findIndex((c) => c.id === it.cid) % palette.length] || defaultTone;
  }
  function highlight(it) {
    if (wire && mode === 'wire') {
      if (wire.from === it.id || wire.target === it.id || wire.steps.includes(it.id))
        return ' onCircuit selected';
      if (it.cid === wire.cid || (!it.cid && EC.canLink(it) && !wire.target)) return ' onCircuit';
      return ' offCircuit';
    }
    if (!focusCircuit) return '';
    return it.cid === focusCircuit || it.id === findCircuit(focusCircuit)?.b ? ' onCircuit' : ' offCircuit';
  }
  function reveal(id) {
    const c = findCircuit(id);
    if (!c) return;
    cId = id;
    boardId = c.b;
    focusCircuit = id;
    focusId = null;
    multi = false;
    setTabs();
    navigate('plan');
    setZoom(1);
  }
  $('startWire').onclick = () => chooseWire(focusId || '');
  $('wireReady').onclick = commitWire;

  function showPower(info) {
    return info.known.length ? cashW(info.power) : '—';
  }
  function phasePower(ag, j) {
    const found = ag.info.filter((x) => x.c.phase === '3' || x.c.phase === 'L' + (j + 1));
    if (!found.some((x) => x.known.length)) return '—';
    return cashW(ag.phase[j]) + (found.some((x) => x.missing) ? ' + ?' : '');
  }
  function phaseBars(ag) {
    const max = Math.max(1, ...ag.phase);
    return (
      '<div class="phaseBars">' +
      ag.phase
        .map(
          (x, j) =>
            '<div><span>L' +
            (j + 1) +
            '</span><span class="meter"><i style="width:' +
            Math.min(100, (100 * x) / max) +
            '%"></i></span><b>' +
            phasePower(ag, j) +
            '</b></div>',
        )
        .join('') +
      '</div>'
    );
  }
  function checksView(c) {
    const { out, comparisons } = EC.checks(current, c);
    return (
      '<details class="eCheck"><summary>Kontrola danych · ' +
      (out.length ? out.length + ' do uzupełnienia' : 'wymaga oceny') +
      '</summary>' +
      '<ul>' +
      out.map((t) => '<li>' + safe(t) + '</li>').join('') +
      '</ul>' +
      comparisons
        .map((a) => def(a.label, a.known ? (a.ok ? 'Relacja spełniona' : 'Niespełniona') : 'Brak danych'))
        .join('') +
      msg(
        'To porównania liczb podanych przez użytkownika. Nie potwierdzają doboru. Do weryfikacji pozostają m.in. wymagania odbiornika, rozruch, prądy różnicowe, spadek napięcia, samoczynne wyłączenie, zwarcia i selektywność.',
      ) +
      '</details>'
    );
  }
  function wireInfo(c, ag) {
    const d = EC.protector(current, c),
      fi = d?.kind === 'MCB' ? findDev(d.fi) : null;
    return (
      '<div class="eDiv"><h4>Trasa i przewód</h4>' +
      def('Długość na planie', meter(ag.len)) +
      def('Najdalszy punkt', meter(ag.longest)) +
      def('Piony i podejścia', meter(c.extra)) +
      def('Zapas', val(c.spare, ' %')) +
      def('Do zakupu', meter(ag.material)) +
      def('Przewód', EC.cable(c) || 'Do ustalenia') +
      '</div>' +
      '<div class="eDiv">' +
      def('Ochrona nadprądowa', d ? d.id + ' · ' + d.kind : 'Do ustalenia') +
      def(
        'Ochrona różnicowa',
        fi ? fi.id + ' · RCCB' : d?.kind === 'RCBO' ? d.id + ' · RCBO' : 'Do ustalenia',
      ) +
      (d
        ? btn('dev', 'Pokaż na szynie', 'switch', d.id, 'eLink')
        : btn('protect', 'Przypisz nowy aparat', 'plus', c.id, 'eLink')) +
      '</div>'
    );
  }
  function listSide(x) {
    const c = x.c,
      g = x.g,
      d = EC.protector(current, c);
    return (
      '<div class="eSide"><div class="flex between"><span class="chip">' +
      c.id +
      '</span>' +
      btn('editC', 'Edytuj obwód', 'edit', c.id, 'eLink') +
      '</div><h3>' +
      safe(c.name) +
      '</h3>' +
      '<div class="eBtns">' +
      btn('reveal', 'Pokaż na rzucie', 'plan', c.id, 'btn sm green') +
      btn('link', 'Połącz punkty', 'connect', c.id) +
      '</div>' +
      '<div class="eDiv"><h4>Punkty obwodu · ' +
      x.members.length +
      '</h4><div class="eTags">' +
      x.members
        .map((z) =>
          tag(
            'point',
            z.id,
            z.id + (EC.load(z) ? ' · ' + (z.watts == null ? 'brak mocy' : cashW(z.watts)) : ''),
          ),
        )
        .join('') +
      '</div>' +
      (!x.members.length
        ? msg('Użyj „Połącz punkty”, by dodać trasę od rozdzielnicy.')
        : msg('Wybierz punkt, aby zmienić moc na rzucie.', 'sp8')) +
      '</div>' +
      '<div class="eDiv">' +
      def('Znana moc', showPower(x)) +
      def('Napięcie / PF', val(c.volts, ' V') + ' / ' + val(c.pf, '', 3)) +
      def('Prąd przy pełnej mocy', val(x.current, ' A')) +
      (x.missing
        ? msg('Brak mocy dla ' + x.missing + ' pkt. Wartość prądu pozostaje pusta.', 'missing')
        : '') +
      '</div>' +
      wireInfo(c, x) +
      checksView(c) +
      '<div class="eDiv eBtns">' +
      btn('tree', 'Schemat', 'tree', c.id, 'eLink') +
      btn('delC', 'Usuń obwód', '', c.id, 'eDel') +
      '</div></div>'
    );
  }
  function listView(a) {
    const lines = a.info
      .map((x) => {
        const c = x.c,
          d = EC.protector(current, c);
        return (
          '<button class="eLine" data-e="row" data-arg="' +
          c.id +
          '" aria-pressed="' +
          (c.id === cId) +
          '"><span><strong>' +
          safe(c.name) +
          '</strong><small>' +
          c.id +
          ' · ' +
          x.members.length +
          ' pkt.</small></span>' +
          '<span>' +
          phase(c) +
          '</span><span class="val">' +
          showPower(x) +
          (x.missing ? '<small class="missing">Braki · ' + x.missing + '</small>' : '') +
          '</span>' +
          '<span>' +
          val(x.current, ' A') +
          '</span><span>' +
          meter(x.len) +
          (x.broken ? '<small class="missing">Przerwa</small>' : '') +
          '</span><span>' +
          (d ? d.id + '<small>' + d.kind + '</small>' : '—') +
          '</span>' +
          ico('next') +
          '</button>'
        );
      })
      .join('');
    const head =
      '<div class="eTable"><span>Obwód</span><span>Faza</span><span>Moc</span><span>Prąd</span><span>Rzut</span><span>Aparat</span><span></span></div>';
    if (!a.info.length)
      return empty(
        'route',
        'Dodaj pierwszy obwód',
        'Wybierz nazwę i fazę. Na rzucie połącz odbiorniki z rozdzielnicą ' +
          boardId +
          '. Możesz wpisać dane przewodu później.',
        'newC',
        'Nowy obwód',
      );
    const currentInfo = a.info.find((z) => z.c.id === cId) || a.info[0];
    return (
      '<div class="eBoxes">' +
      box(
        'Znana moc pobierana',
        cashW(a.total),
        a.missing
          ? 'Brakujące moce · ' + a.missing
          : a.total === null
            ? 'Podłącz odbiorniki'
            : 'Z podłączonych punktów',
        true,
      ) +
      box(
        'Obwody w ' + boardId,
        String(a.circuits.length),
        'Punkty poza obwodami w domu · ' + a.free.length,
      ) +
      box(
        'Przewód do zakupu',
        meter(a.material),
        a.missingCable ? 'Brak metrażu · ' + a.missingCable + ' obw.' : 'Z tras i podanych dodatków',
      ) +
      '<div class="eBox"><span class="eCap">Moc na fazach</span>' +
      phaseBars(a) +
      (a.noPhase !== null ? '<small>Bez fazy · ' + cashW(a.noPhase) + '</small>' : '') +
      '</div></div>' +
      '<div class="eColumns"><div><div class="eCont">' +
      head +
      lines +
      '</div>' +
      (a.free.length
        ? '<div class="eDiv"><h3 class="eTitle">Punkty bez obwodu na tym rzucie</h3><div class="eTags">' +
          a.free.map((pt) => tag('point', pt.id, opText(pt))).join('') +
          '</div></div>'
        : '') +
      '<div class="eDiv">' +
      msg(
        'Wartości odnoszą się do pełnej znanej mocy. Do prognozy szczytu potrzeba założeń o jednoczesności. Prąd w tabeli jest wstępny.',
        'hint',
      ) +
      '<details class="eCheck"><summary>Jak wyznaczono prąd i długości?</summary>' +
      msg(
        'P to pobierana moc czynna odbiorników w W, U to podane napięcie, PF to współczynnik mocy grupy. Dla jednej fazy I = P / (U × PF). Dla układu symetrycznego 3-fazowego I = P / (√3 × U × PF) przy napięciu międzyfazowym U. Moc symetryczną rozdzielono po ⅓ na L1, L2 i L3.',
      ) +
      msg(
        'Długość na planie sumuje odcinki obwodu bez dublowania wspólnej trasy. Długość do zakupu obejmuje też piony i procent zapasu podane w karcie. Prąd obliczeniowy IB oraz obciążalność Iz wprowadza projektant po ocenie warunków pracy.',
        'sp8',
      ) +
      '</details></div>' +
      '</div>' +
      listSide(currentInfo) +
      '</div>'
    );
  }
  function cabinetSide(d) {
    if (!d)
      return (
        '<div class="eSide">' +
        msg('Wybierz aparat na szynie, aby wyświetlić jego powiązania i dane katalogowe.') +
        '</div>'
      );
    const position = onBoard().indexOf(d),
      c = findCircuit(d.circuit);
    const dependent = d.kind === 'RCCB' ? onBoard().filter((v) => v.fi === d.id) : [];
    let html =
      '<div class="eSide"><div class="flex between"><span class="chip">' +
      d.id +
      ' · ' +
      kindName(d.kind) +
      '</span>' +
      btn('editD', 'Edytuj aparat', 'edit', d.id, 'eLink') +
      '</div><h3>' +
      safe(kLabels[d.kind]) +
      '</h3>' +
      def('Model', d.model || 'Do ustalenia') +
      def('Szerokość', d.width + ' mod.') +
      def('Bieguny', d.poles) +
      (d.rated || ['MCB', 'RCBO', 'RCCB'].includes(d.kind) ? def('In', val(d.rated, ' A')) : '');
    if (['MCB', 'RCBO'].includes(d.kind))
      html += def('Charakterystyka', d.curve) + def('Icn', val(d.icn, ' kA')) + def('I₂', val(d.i2, ' A'));
    if (['RCCB', 'RCBO'].includes(d.kind))
      html += def('Typ RCD', d.rcdType) + def('IΔn', val(d.delta, ' mA'));
    if (d.kind === 'MCB') html += def('Grupa RCCB', d.fi || 'Nieprzypisana');
    html += '<div class="eDiv">';
    if (c)
      html +=
        '<h4>' +
        safe(single(c)) +
        '</h4><div class="eBtns">' +
        btn('detail', 'Dane obwodu', 'list', c.id) +
        btn('reveal', 'Na rzucie', 'plan', c.id) +
        '</div>' +
        checksView(c);
    else if (d.kind === 'RCCB')
      html +=
        '<h4>Powiązane aparaty</h4><div class="eTags">' +
        (dependent.length
          ? dependent.map((v) => tag('dev', v.id, v.id + ' · ' + (v.circuit || 'bez obwodu'))).join('')
          : msg('Przypisz do grupy wyłączniki nadprądowe w ich kartach.')) +
        '</div>';
    else if (['MCB', 'RCBO'].includes(d.kind))
      html += msg('Aparat bez przypisania. Wybierz obwód w edycji aparatu.', 'hint');
    else
      html += msg('Element ewidencjonowany na szynie. Ustal funkcję i połączenia w dokumentacji projektu.');
    if (d.note) html += msg(d.note, 'sp8');
    return (
      html +
      '</div><div class="eDiv"><h4>Kolejność na szynie</h4><div class="eBtns">' +
      (position > 0 ? btn('left', 'W lewo', 'back') : '') +
      (position < onBoard().length - 1 ? btn('right', 'W prawo', 'arrow') : '') +
      btn('delD', 'Usuń', '', d.id, 'eDel') +
      '</div></div></div>'
    );
  }
  function cabView(a) {
    const s = EC.allocate(current, boardId),
      selD = findDev(devId);
    if (s.slots === null) {
      const help = empty(
        'switch',
        'Uzupełnij dane rozdzielnicy',
        'Podaj liczbę szyn DIN i modułów na szynie, aby wyświetlić rozmieszczenie aparatów.',
        'editR',
        'Podaj wymiary',
      );
      const devices = onBoard();
      if (!devices.length) return help;
      return (
        '<div class="eColumns"><div>' +
        help +
        '<div class="eDiv"><h3 class="eTitle">Dodane aparaty</h3><div class="eTags">' +
        devices.map((d) => tag('dev', d.id, d.id + ' · ' + d.kind)).join('') +
        '</div></div></div>' +
        cabinetSide(selD) +
        '</div>'
      );
    }
    const slotbar = (slots, j) => {
      const used = slots.reduce((count, z) => count + z.d.width, 0);
      let units = slots
        .map(
          ({ d, start, end }) =>
            '<button class="mod ' +
            d.kind +
            '" data-e="dev" data-arg="' +
            d.id +
            '" aria-pressed="' +
            (devId === d.id) +
            '" style="grid-column:span ' +
            d.width +
            '" title="' +
            safe(d.id + ' · ' + kLabels[d.kind]) +
            '"><small>' +
            d.id +
            '</small><span class="lever"></span><b>' +
            kindName(d.kind) +
            '</b><small>' +
            safe(d.circuit ? d.circuit.slice(3) : d.kind === 'RCCB' ? 'Δ' : '·') +
            '</small></button>',
        )
        .join('');
      for (let x = used; x < s.rack.cols; x++) units += '<span class="space">' + (x + 1) + '</span>';
      return (
        '<div class="eRail"><div class="flex between"><b>Szyna ' +
        (j + 1) +
        '</b><small>' +
        used +
        ' / ' +
        s.rack.cols +
        ' modułów</small></div><div class="eScroll"><div class="rail" style="--cols:' +
        s.rack.cols +
        '">' +
        units +
        '</div></div></div>'
      );
    };
    return (
      '<div class="eBoxes">' +
      box(
        'Zajęte moduły',
        s.occupied + ' / ' + s.slots,
        'Szyny DIN · ' + s.rack.rows + ' × ' + s.rack.cols,
        true,
      ) +
      box(
        'Wolne miejsca',
        s.free + ' mod.',
        s.overflow.length ? 'Poza szyną · ' + s.overflow.length : 'Według wpisanych szerokości',
      ) +
      box('Liczba aparatów', String(onBoard().length), 'Obwody · ' + a.circuits.length) +
      box('Układ sieci', s.rack.network || 'Brak danych', 'Uzupełnij w danych skrzynki') +
      '</div>' +
      '<div class="eColumns"><div>' +
      s.plan.map(slotbar).join('') +
      (s.overflow.length
        ? '<div class="warn sp12">Poza szyną · sprawdź szerokości lub zwiększ rozdzielnicę.<div class="eTags sp8">' +
          s.overflow.map((d) => tag('dev', d.id, d.id + ' · ' + d.kind)).join('') +
          '</div></div>'
        : '') +
      msg(
        'To widok rozmieszczenia. Wybierz aparat, aby zmienić jego dane i pozycję. Sprawdź wymiary, dopuszczalną temperaturę, obciążenie i rezerwę miejsca.',
        'sp12',
      ) +
      (s.rack.info ? msg(s.rack.info, 'sp8') : '') +
      '</div>' +
      cabinetSide(selD) +
      '</div>'
    );
  }
  function treeView(a) {
    if (!a.circuits.length)
      return empty(
        'tree',
        'Schemat powstanie z obwodów',
        'Utwórz obwód i połącz z nim punkty na rzucie. Aparaty z rozdzielnicy pojawią się tutaj po przypisaniu ich do obwodów.',
        'newC',
        'Nowy obwód',
      );
    function block(act, id, title, sub, cls = '') {
      const t = act ? 'button' : 'div';
      return (
        '<' +
        t +
        ' class="branchBlock ' +
        cls +
        '" ' +
        (act ? 'data-e="' + act + '" data-arg="' + safe(id) + '"' : '') +
        '><strong>' +
        safe(title) +
        '</strong><small>' +
        safe(sub) +
        '</small></' +
        t +
        '>'
      );
    }
    return (
      '<div class="logicalHead">' +
      block(
        'point',
        boardId,
        boardId + ' · ' + (findPoint(boardId)?.note || 'Rozdzielnica'),
        'Wskaż na rzucie',
        'dark',
      ) +
      '<p><b>Powiązania obwodów</b><br>Wybierz aparat, aby przejść na szynę, lub punkt, aby wrócić na rzut.</p></div>' +
      '<div class="logical">' +
      a.info
        .map((x) => {
          const c = x.c,
            d = EC.protector(current, c),
            fi = d?.kind === 'MCB' ? findDev(d.fi) : null;
          const residual = fi
            ? block(
                'dev',
                fi.id,
                fi.id + ' · RCCB',
                fi.rcdType ? 'Typ ' + fi.rcdType : 'Dane do uzupełnienia',
                'rcd',
              )
            : block('cab', '', 'Brak grupy', 'Sprawdź RCD', 'blank');
          const over = d
            ? block('dev', d.id, d.id + ' · ' + d.kind, (d.curve || '') + val(d.rated, ' A'), 'breaker')
            : block('protect', c.id, 'Dodaj aparat', 'Bez przypisania', 'blank');
          return (
            '<div class="sRow">' +
            (d?.kind === 'RCBO'
              ? block('dev', d.id, d.id + ' · RCBO', 'Ochrona nadprądowa i różnicowa', 'rcbo')
              : residual + arrow + over) +
            arrow +
            block(
              'detail',
              c.id,
              single(c),
              phase(c) + ' · ' + showPower(x) + (x.missing ? ' + braki' : '') + ' · ' + meter(x.len),
              'circuit',
            ) +
            arrow +
            '<div class="sPoints">' +
            (x.members.length
              ? x.members.map((z) => tag('point', z.id, z.id)).join('')
              : btn('link', 'Połącz punkty', 'connect', c.id, 'eLink')) +
            (x.members.length ? btn('reveal', 'Pokaż trasę', 'route', c.id, 'eLink') : '') +
            '</div></div>'
          );
        })
        .join('') +
      '</div>' +
      msg(
        'To schemat funkcjonalny. Nie przedstawia zacisków, mostków, torów N i PE ani pełnego układu zasilania. Przed montażem sprawdź projekt i instrukcje konkretnych aparatów.',
        'hint sp12',
      )
    );
  }
  function empty(k, h, p, act, t) {
    return (
      '<div class="eEmpty"><div class="tile">' +
      ico(k) +
      '</div><h2>' +
      safe(h) +
      '</h2><p>' +
      safe(p) +
      '</p>' +
      btn(act, t, 'plus', '', 'btn green') +
      '</div>'
    );
  }

  function handle(a, id = '') {
    if (a === 'board') {
      navigate('plan');
      start('marker', 'R');
      return;
    }
    if (a === 'point') {
      goToItem('e', id);
      return;
    }
    if (a === 'power') {
      goToItem('e', id);
      return;
    }
    if (a === 'wireTo') {
      chooseWire('', id);
      return;
    }
    if (a === 'wireFrom') {
      chooseWire(id);
      return;
    }
    if (a === 'dev') {
      const d = findDev(id);
      if (d) {
        boardId = d.b;
        devId = id;
      }
      navigate('cab');
      return;
    }
    if (['cab', 'list', 'tree', 'pv'].includes(a)) {
      navigate(a);
      return;
    }
    if (a === 'detail' || a === 'row') {
      const c = findCircuit(id);
      if (c) {
        cId = c.id;
        boardId = c.b;
      }
      navigate('list');
      if (window.innerWidth <= 930) root().querySelector('.eSide')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (a === 'newC') {
      circuitForm();
      return;
    }
    if (a === 'editC') {
      circuitForm(findCircuit(id));
      return;
    }
    if (a === 'delC') {
      deleteCircuit(findCircuit(id));
      return;
    }
    if (a === 'newD' || a === 'protect') {
      deviceForm(null, id);
      return;
    }
    if (a === 'editD') {
      deviceForm(findDev(id));
      return;
    }
    if (a === 'delD') {
      removeDevice(findDev(id));
      return;
    }
    if (a === 'editR') {
      boardForm();
      return;
    }
    if (a === 'left' || a === 'right') {
      shiftDevice(a === 'left' ? -1 : 1);
      return;
    }
    if (a === 'reveal') {
      reveal(id);
      return;
    }
    if (a === 'all') {
      focusCircuit = '';
      pick(null);
      return;
    }
    if (a === 'link') {
      const c = findCircuit(id);
      beginWire(id, c.b);
      return;
    }
    if (a === 'undoElec') {
      undo();
      return;
    }
  }
  function render(v) {
    prepView();
    const a = EC.aggregate(current, boardId),
      cab = v === 'cab',
      list = v === 'list';
    const heading = list ? 'Obwody' : cab ? 'Rozdzielnica' : 'Schemat powiązań';
    const hasBoard = !!boards().length;
    const variant = hasBoard
      ? '<select id="ec-boardPick" aria-label="Wybór rozdzielnicy">' +
        options(boardOpt(), boardId) +
        '</select>'
      : '';
    const tools = hasBoard
      ? '<div class="eBtns">' +
        (lastChange() >= 0 ? btn('undoElec', 'Cofnij', 'undo') : '') +
        (cab
          ? btn('editR', 'Dane skrzynki', 'edit') + btn('newD', 'Dodaj aparat', 'plus', '', 'btn sm green')
          : btn('newC', 'Nowy obwód', 'plus', '', 'btn sm green')) +
        '</div>'
      : '';
    const head =
      '<div class="eBar"><div class="mark"><h2>' + heading + '</h2>' + variant + '</div>' + tools + '</div>';
    const main = !hasBoard
      ? empty(
          'switch',
          'Ustaw rozdzielnicę na planie',
          'Od niej zaczniesz trasy przewodów. Po dodaniu rozdzielnicy wstaw gniazda lub punkty świetlne i wybierz „Połącz”.',
          'board',
          'Dodaj rozdzielnicę',
        )
      : list
        ? listView(a)
        : cab
          ? cabView(a)
          : treeView(a);
    const links = [
      ['https://www.electrical-installation.org/enwiki/Installed_apparent_power_%28kVA%29', 'Wzory prądu'],
      ['https://www.electrical-installation.org/enwiki/General_method_for_cable_sizing', 'Przewody'],
      [
        'https://www.electrical-installation.org/enwiki/Practical_values_for_a_protective_scheme',
        'Zabezpieczenia',
      ],
      [
        'https://hager.com/pl/rozwiazania/dystrybucja-energii/wylaczniki-roznicowopradowe',
        'Ochrona różnicowa',
      ],
    ];
    root().innerHTML =
      head +
      main +
      '<div class="eFoot"><span>Założenia do sprawdzenia przez projektanta instalacji elektrycznych.</span><span class="eBtns">' +
      links
        .map(([href, t]) => '<a href="' + href + '" target="_blank" rel="noopener">' + t + ' ↗</a>')
        .join('') +
      '</span></div>';
    const control = $('ec-boardPick');
    if (control)
      control.onchange = () => {
        boardId = control.value;
        render(v);
      };
    root().onclick = (e) => {
      const target = e.target.closest('[data-e]');
      if (target) handle(target.dataset.e, target.dataset.arg);
    };
  }
  function items(project = current) {
    const output = [];
    if (!project.scope.includes('e')) return output;
    const put = (id, label, unit, qty, ref) =>
      output.push({ id: 'el-' + id, label, unit, qty, ref, branch: 'e' });
    for (const [t, label] of Object.entries(spec.e.types)) {
      if (t === 'PV' && project.energy?.pv?.picked) continue;
      const pts = EC.all(project).filter((q) => !q.path && q.t === t);
      if (pts.length && t !== 'R') put('pt-' + t, label, 'szt.', pts.length, pts.map((x) => x.id).join(', '));
    }
    for (const b of EC.boards(project)) {
      const rack = EC.layout(project, b.id);
      put(
        b.id,
        'Rozdzielnica' + (rack.rows && rack.cols ? ' · ' + rack.rows + ' × ' + rack.cols + ' mod.' : ''),
        'szt.',
        1,
        b.id,
      );
    }
    project.electric.devices.forEach((d) => {
      put(
        'dev-' + d.id,
        (d.kind !== 'AUX' ? d.kind + ' · ' : '') + (d.model || kLabels[d.kind]),
        'szt.',
        1,
        d.b + ' / ' + d.id,
      );
    });
    project.electric.circuits.forEach((c) => {
      const a = EC.balance(project, c);
      if (a.g.edges.length || a.members.length) {
        put(
          'cable-' + c.id,
          'Przewód · ' + (EC.cable(c) || 'do określenia') + ' · ' + c.name,
          'm',
          a.material === null ? null : round(a.material),
          c.id,
        );
        Object.assign(output.at(-1), { planQty: a.len, extra: a.extra, spare: a.spare });
        if (a.broken || !a.g.edges.length)
          output.at(-1).hint = 'Sprawdź połączenia obwodu ' + c.id + ' na rzucie lub wpisz długość przewodu.';
      }
    });
    return output;
  }
  function init() {
    reset();
  }
  function clearFocus() {
    focusCircuit = '';
  }
  return {
    init,
    reset,
    prepare: EC.prepare,
    clearFocus,
    canDelete,
    afterDelete,
    powerField,
    updatePower,
    highlight,
    isHighlighted: () => !!focusCircuit || !!wire,
    color,
    wireClick,
    wireHelp,
    wireHint,
    undoWire,
    clearWire,
    preview,
    addPanel,
    render,
    items,
  };
})();
