// Zmiana trafia do projektu przed następnym kliknięciem.
const PointEdit = (() => {
  const properties = { note: 'note', eWatts: 'watts', flow: 'flow', altitude: 'z' };
  function parse(key, value) {
    const raw = String(value ?? '').trim();
    if (key === 'z') {
      if (!raw) return { value: null };
      const value = Number(raw.replace(',', '.'));
      return /^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(raw) && value >= -1000 && value <= 10000
        ? { value }
        : { error: 'Wpisz wysokość od −1000 do 10 000 cm.' };
    }
    if (key === 'note') return { value: raw };
    if (!raw) return { value: null };
    const text = raw.replace(',', '.'),
      n = Number(text);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !Number.isFinite(n) || (key === 'watts' && n > 1e8)) {
      return {
        error:
          key === 'watts'
            ? 'Wpisz moc od 0 do 100 000 000 W lub pozostaw puste pole.'
            : 'Wpisz strumień powietrza od 0 m³/h lub pozostaw puste pole.',
      };
    }
    return { value: n };
  }
  function display(value) {
    return typeof value === 'number'
      ? value.toLocaleString('pl-PL', { useGrouping: false, maximumFractionDigits: 12 })
      : String(value ?? '');
  }
  function updateDescription(item, b) {
    const caption = item.id + ' · ' + nameOf(b, item) + (item.note ? ' · ' + item.note : '');
    const option = $('pickItem')?.selectedOptions[0];
    if (option?.value === item.id) option.textContent = caption;
    const symbol = $('drawing').querySelector('[data-owner="' + b + '"][data-id="' + item.id + '"]');
    if (symbol) {
      symbol.setAttribute('aria-label', caption);
      const title = symbol.querySelector('title');
      if (title) title.textContent = caption;
    }
  }
  function bind(form, item, b) {
    const project = current;
    const live = () =>
      form.isConnected &&
      project === current &&
      viewName === 'plan' &&
      b === active &&
      mode === 'select' &&
      focusId === item.id;
    const warning = form.querySelector('[data-edit-error]'),
      status = form.querySelector('[data-edit-status]');
    let editing = null,
      snapshot = null;
    function change(input) {
      if (!live() || !Object.hasOwn(properties, input.id)) return;
      const key = properties[input.id],
        result = parse(key, input.value);
      const message = result.error || '';
      if (key !== 'note') {
        input.setCustomValidity(message);
        input.setAttribute('aria-invalid', String(!!message));
        warning.hidden = !message;
        status.hidden = !!message;
        warning.textContent = message ? message + ' Zachowano ostatnią poprawną wartość.' : '';
      }
      if (message || (item[key] ?? (key === 'note' ? '' : null)) === result.value) return;
      // Jeden krok cofnięcia na edycję pola, a nie na każdy znak.
      if (editing !== input || historyList.at(-1) !== snapshot) {
        snapshot = remember();
        editing = input;
      }
      item[key] = result.value;
      $('undo').disabled = false;
      persist();
      if (key === 'note') updateDescription(item, b);
      if (key === 'watts') Elec.updatePower(item);
      if (key === 'z') {
        paint();
        FloorUI.updateLengths();
      }
    }
    function leave(input) {
      if (!live() || !Object.hasOwn(properties, input.id)) return;
      if (input.getAttribute('aria-invalid') === 'true') {
        notify(input.validationMessage + ' Przywrócono ostatnią poprawną wartość.');
        input.setCustomValidity('');
        input.removeAttribute('aria-invalid');
        warning.hidden = true;
        status.hidden = false;
      }
      input.value = display(item[properties[input.id]]);
      editing = null;
      snapshot = null;
    }
    form.oninput =
      form.onchange =
      form.oncompositionend =
        (e) => {
          if (!e.isComposing) change(e.target);
        };
    form.onfocusout = (e) => leave(e.target);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (form.contains(document.activeElement)) document.activeElement.blur();
    };
    form.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing && Object.hasOwn(properties, e.target.id)) {
        e.preventDefault();
        change(e.target);
        e.target.blur();
      }
    };
  }
  return { parse, display, bind };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PointEdit;
