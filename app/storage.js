// Wartość saved jest też wersją rekordu. Porównanie i zapis są jedną transakcją.
const LocalProjects = (() => {
  const versions = new Map();
  const pending = new Map();
  const failures = new Map();
  const date = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
  let skipped = 0;

  function row(p) {
    if (pending.has(p.id)) return 'Zapisywanie…';
    if (failures.has(p.id)) return 'Niezapisane zmiany';
    return date.format(p.saved);
  }

  function paint() {
    const warning = failures.size
      ? [...failures.values()][0]
      : !storeDb
        ? 'Brak dostępu do pamięci przeglądarki. Użyj „Zapisz plik” przed zamknięciem karty.'
        : skipped
          ? 'Nie udało się odczytać części projektów. Zachowano je w pamięci przeglądarki.'
          : '';
    const status = warning ? 'error' : pending.size ? 'busy' : 'ok';
    document.body.dataset.storage = status;
    const label = warning
      ? 'Sprawdź zapis'
      : pending.size
        ? 'Zapisywanie…'
        : current.id
          ? 'Zapisano lokalnie'
          : 'Zapis lokalny';
    $$('[data-save-state]').forEach((node) => (node.textContent = label));
    $('sessionNote').hidden = !warning;
    tx('sessionNote', warning);
    tx(
      'storeInfo',
      warning || 'Wyczyszczenie danych przeglądarki usuwa projekty. Regularnie pobieraj kopie.',
    );
  }

  function write(snapshot) {
    return new Promise((resolve, reject) => {
      const t = storeDb.transaction('projects', 'readwrite');
      const table = t.objectStore('projects');
      const check = table.get(snapshot.id);
      let conflict = false;
      check.onsuccess = () => {
        if (check.result?.saved !== versions.get(snapshot.id)) {
          conflict = true;
          t.abort();
          return;
        }
        table.put(snapshot);
      };
      t.oncomplete = () => {
        versions.set(snapshot.id, snapshot.saved);
        resolve();
      };
      t.onabort = () => reject(new Error(conflict ? 'conflict' : 'storage'));
    });
  }

  function save(p) {
    const id = p.id;
    p.saved = Math.max(Date.now(), (p.saved || 0) + 1);
    projects.set(id, p);
    const snapshot = structuredClone(p);
    // Zachowaj kolejność także wtedy, gdy kolejny znak wpisano przed końcem zapisu.
    const task = (pending.get(id) || Promise.resolve())
      .then(() => write(snapshot))
      .then(() => failures.delete(id))
      .catch((error) => {
        failures.set(
          id,
          error.message === 'conflict'
            ? 'Projekt zmieniono w innej karcie. Pobierz własną kopię przez „Zapisz plik” i odśwież stronę.'
            : 'Nie udało się zapisać projektu. Użyj „Zapisz plik” przed zamknięciem karty.',
        );
      })
      .finally(() => {
        if (pending.get(id) === task) pending.delete(id);
        paint();
        Backup.redraw();
      });
    pending.set(id, task);
    paint();
    return task;
  }

  async function select(id, restore) {
    const p = projects.get(id);
    if (!p) return;
    $('projectList').close();
    if (restore) p.archived = false;
    choose(p);
    if (restore) await save(p);
  }

  function start(local) {
    for (const p of local) {
      try {
        const { file, floorFiles, ...doc } = p;
        Backup.validate(doc);
        if (!p.id || !Number.isSafeInteger(p.saved)) throw Error('Nieprawidłowy zapis');
        projects.set(p.id, p);
        versions.set(p.id, p.saved);
      } catch {
        skipped++;
      }
    }
    loaded = true;
    choose([...projects.values()].filter((p) => !p.archived).sort((a, b) => b.saved - a.saved)[0]);
    $$('[data-save-open]').forEach((button) => (button.onclick = () => $('list').click()));
    window.addEventListener('beforeunload', (event) => {
      if (!pending.size && !failures.size) return;
      event.preventDefault();
      event.returnValue = '';
    });
  }
  return { start, save, paint, select, row, list: () => [...projects.values()] };
})();
