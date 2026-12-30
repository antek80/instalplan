/* Plik projektu to dokument JSON. Zawiera też oryginalny obraz albo wybraną stronę PDF w postaci PNG. */
function nextRef() {
  const taken = new Set();
  for (const p of projects.values()) {
    taken.add(p.ref.trim());
    const number = String(p.quote?.number || '').trim();
    if (number.startsWith('O-')) taken.add(number.slice(2));
  }
  let n = 1;
  while (taken.has('P-' + String(n).padStart(3, '0'))) n++;
  return 'P-' + String(n).padStart(3, '0');
}
const Backup = (() => {
  const ok = ProjectData.ok,
    validate = (p) => ProjectData.validate(p, EC);
  function numberCopy(p) {
    const docs = [...projects.values()];
    if (docs.some((x) => x.ref.trim() === p.ref.trim())) {
      p.name = p.name.slice(0, 48) + ' (kopia)';
      p.ref = nextRef();
    }
    const number = String(p.quote?.number || '').trim();
    if (!number) return false;
    const used = new Set(docs.map((x) => String(x.quote?.number || '').trim()));
    if (!used.has(number)) return false;
    const base = 'O-' + p.ref.slice(0, 30);
    let candidate = base,
      n = 1;
    while (used.has(candidate)) candidate = base + '-' + ++n;
    p.quote.number = candidate;
    return true;
  }
  function blobData(file) {
    return new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = () => no(reader.error);
      reader.readAsDataURL(file);
    });
  }
  async function save() {
    if (!current.id) return;
    const p = structuredClone(current),
      photo = p.file;
    const files = p.floorFiles || {};
    delete p.file;
    delete p.floorFiles;
    if (!$('choose').hidden) p.scope = keys.filter((k) => selected.has(k));
    try {
      validate(p);
      const payload = {
        format: 'INSTALPLAN',
        version:
          p.ozc ||
          p.sizing ||
          p.sewer ||
          [p, ...(p.floors || [])].some((level) => level.layers.h.some((x) => x.inverts))
            ? 3
            : p.floors?.length
              ? 2
              : 1,
        floorImages: Object.fromEntries(
          await Promise.all(Object.entries(files).map(async ([key, file]) => [key, await blobData(file)])),
        ),
        project: p,
        underlay: photo ? await blobData(photo) : null,
      };
      const file = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const anchor = document.createElement('a'),
        url = URL.createObjectURL(file);
      anchor.href = url;
      anchor.download = (p.ref + '-' + p.name).replace(/[^\p{L}\d_.-]+/gu, '-').slice(0, 125) + '.instalplan';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
      notify('Przygotowano plik .instalplan z projektem i podkładem.');
    } catch (e) {
      notify('Błąd zapisu kopii. Sprawdź dane projektu i ilość miejsca.');
    }
  }
  async function decodeImage(uri, frame) {
    ok(typeof uri === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(uri));
    const blob = new Blob([Uint8Array.from(atob(uri.split(',')[1]), (c) => c.charCodeAt(0))], {
      type: uri.split(';')[0].slice(5),
    });
    const url = URL.createObjectURL(blob),
      img = new Image();
    try {
      img.src = url;
      await img.decode();
      ok(frame.w === img.naturalWidth && frame.h === img.naturalHeight);
    } finally {
      URL.revokeObjectURL(url);
    }
    return blob;
  }
  async function parse(text) {
    const payload = JSON.parse(text);
    const v3 = payload?.format === 'INSTALPLAN' && payload?.version === 3;
    const multi = payload?.format === 'INSTALPLAN' && payload?.version === 2;
    ok(v3 || multi || (['INSTALPLAN', 'HYDROTECH'].includes(payload?.format) && payload?.version === 1));
    const p = validate(payload.project);
    ok(v3 || multi === !!p.floors?.length);
    if (payload.underlay) p.file = await decodeImage(payload.underlay, p);
    else if (!p.floors?.length) ok(p.w === 1240 && p.h === 890);
    if (multi || v3) {
      p.floorFiles = {};
      ok(
        payload.floorImages && typeof payload.floorImages === 'object' && !Array.isArray(payload.floorImages),
      );
      for (const [key, uri] of Object.entries(payload.floorImages)) {
        const frame = p.floors?.find((f) => String(f.level) === key);
        ok(frame);
        p.floorFiles[key] = await decodeImage(uri, frame);
      }
    }
    if (!Number.isSafeInteger(p.saved) || p.saved > Date.now()) p.saved = 0;
    p.id = uid();
    p.archived = false;
    return p;
  }
  let inArchive = false;
  function show(arch = false) {
    inArchive = arch;
    tx('proTitle', arch ? 'Archiwum' : 'Projekty');
    tx('archived', arch ? 'Bieżące projekty' : 'Archiwum');
    const all = LocalProjects.list(),
      arr = all.filter((o) => !!o.archived === arch).sort((a, b) => b.saved - a.saved);
    const noRows = arch
      ? 'Archiwum jest puste.'
      : all.length
        ? 'Brak bieżących projektów. Zapisane projekty możesz przywrócić z archiwum.'
        : 'Nie masz jeszcze projektów. Wgraj plan domu lub utwórz projekt na pustym arkuszu.';
    $('groups').innerHTML =
      arr
        .map(
          (p) =>
            '<button class="item' +
            (p.id === current.id ? ' active' : '') +
            '" data-key="' +
            safe(p.id) +
            '"><span class="tile">' +
            ico(arch ? 'archive' : 'folder') +
            '</span><span><strong>' +
            safe(p.name) +
            '</strong><small>' +
            safe(p.ref) +
            ' · ' +
            safe(p.title) +
            ' · ' +
            (p.scope.length ? p.scope.map((k) => spec[k].name).join(', ') : 'Wybierz zakres') +
            '</small><small class="storageRow">' +
            safe(LocalProjects.row(p)) +
            '</small></span>' +
            (arch ? 'Przywróć' : ico('next')) +
            '</button>',
        )
        .join('') || '<p class="small">' + noRows + '</p>';
    $$('#groups .item').forEach(
      (el) =>
        (el.onclick = async () => {
          el.disabled = true;
          try {
            await LocalProjects.select(el.dataset.key, arch);
          } finally {
            el.disabled = false;
          }
        }),
    );
    if (!$('projectList').open) $('projectList').showModal();
  }
  function init() {
    $('list').onclick = () => show(false);
    $('archived').onclick = () => show(!inArchive);
    $('fileNav').onclick = save;
    $('openBackup').onclick = $('loadProject').onclick = () => {
      $('readBackup').value = '';
      $('readBackup').click();
    };
    $('readBackup').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const p = await parse(await f.text());
        const renumbered = numberCopy(p);
        $('projectList').close();
        choose(p);
        await persist();
        notify(
          renumbered
            ? 'Wczytano kopię. Numer oferty był zajęty. Nowy numer to ' + p.quote.number + '.'
            : 'Wczytano osobną kopię. Pozostałe projekty są bez zmian.',
        );
      } catch (err) {
        $('projectList').close();
        notify('Nie odczytano pliku. Wybierz poprawny plik .instalplan.');
      }
    };
    $('settings').onclick = () => {
      if (!current.id) return;
      $('mngName').value = current.name;
      $('mngLevel').value = current.title;
      $('mngRef').value = current.ref;
      $('projectTools').showModal();
    };
    $('mngForm').onsubmit = (e) => {
      e.preventDefault();
      const p = current,
        name = $('mngName').value.trim(),
        title = $('mngLevel').value.trim(),
        ref = $('mngRef').value.trim();
      if (!name || !title || !ref) return;
      Object.assign(p, { name, title, ref });
      $('projectTools').close();
      p.scope = keys.filter((k) => selected.has(k));
      persist();
      choose(p);
    };
    $('duplicateProject').onclick = () => {
      const p = structuredClone(current);
      p.id = uid();
      p.name = p.name.slice(0, 48) + ' (kopia)';
      p.ref = nextRef();
      p.scope = keys.filter((k) => selected.has(k));
      if (p.quote) p.quote.number = 'O-' + p.ref;
      $('projectTools').close();
      choose(p);
      persist();
      notify('Utworzono kopię projektu');
    };
    $('saveFileHere').onclick = () => {
      $('projectTools').close();
      save();
    };
    $('archiveProject').onclick = async () => {
      if (!current.id) return;
      const obj = current;
      obj.archived = true;
      $('projectTools').close();
      persist();
      choose();
      show(false);
    };
  }
  return {
    init,
    save,
    parse,
    validate,
    numberCopy,
    redraw() {
      if ($('projectList').open) show(inArchive);
    },
  };
})();
