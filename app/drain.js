// Rzędne dna w cm względem posadzki. Różnica w cm / długość w m daje procent.
const Drain = (() => {
  const thresholds = { dry: 1, vented: 0.5 };
  const minimum = (r) =>
    Object.hasOwn(thresholds, r.approach) ? thresholds[r.approach] : Design.num(r.minGrade, 0.001, 100);
  function check(route, ratio) {
    const min = minimum(route),
      max = String(route.maxGrade ?? '').trim() ? Design.num(route.maxGrade, 0.001, 100) : Infinity;
    const bad = (message) => ({ message, segments: [], ready: false, ok: false, min, max });
    if (!Number.isFinite(ratio) || ratio <= 0) return bad('Ustaw skalę rzutu');
    const d = [0];
    for (let i = 1; i < route.path.length; i++) {
      const [a, b] = [route.path[i - 1], route.path[i]],
        len = Math.hypot(a[0] - b[0], a[1] - b[1]) * ratio;
      if (!len) return bad('Odcinek bez długości');
      d.push(d[i - 1] + len);
    }
    const length = d.at(-1),
      start = Design.num(route.inverts?.[0], -1000, 10000);
    const basic = { length, d, start, limit: min !== null && start !== null ? start - length * min : null };
    const fail = (msg) => ({ ...bad(msg), ...basic });
    const z = route.path.map((_, i) => Design.num(route.inverts?.[i], -1000, 10000));
    if (start === null || z.at(-1) === null) return fail('Podaj rzędne obu końców');
    let last = 0,
      assumed = 0;
    for (let i = 1; i < z.length; i++) {
      if (z[i] === null) {
        if (String(route.inverts[i] ?? '').trim()) return fail('Błędna rzędna w punkcie ' + (i + 1));
        assumed++;
        continue;
      }
      for (let j = last + 1; j < i; j++)
        z[j] = z[last] + ((z[i] - z[last]) * (d[j] - d[last])) / (d[i] - d[last]);
      last = i;
    }
    const valid = min !== null && max !== null && min <= max;
    const segments = z.slice(1).map((end, j) => {
      const length = d[j + 1] - d[j],
        drop = z[j] - end,
        slope = drop / length;
      const issue =
        slope < 0
          ? 'Przeciwspadek'
          : slope === 0
            ? 'Bez spadku'
            : !valid
              ? 'Brak kryterium'
              : slope < min - 1e-8
                ? 'Za mały'
                : slope > max + 1e-8
                  ? 'Za duży'
                  : '';
      return { length, drop, slope, issue };
    });
    const faults = segments.filter((x) => x.issue).length,
      drop = start - z.at(-1);
    const message = !valid
      ? 'Sprawdź wymagany zakres'
      : faults
        ? segments.find((x) => x.issue).issue + ' · odcinki z błędem: ' + faults
        : assumed
          ? 'Zgodny przy interpolacji'
          : 'W zakresie';
    return {
      ...basic,
      z,
      assumed,
      drop,
      slope: drop / length,
      segments,
      ready: valid,
      min,
      max,
      message,
      ok: valid && !faults,
    };
  }
  function overlay(route, ratio, factor) {
    const a = check(route, ratio);
    if (!a.z) return '';
    return (
      '<g pointer-events="none">' +
      a.segments
        .map((seg, i) => {
          const [x, y] = route.path[i],
            [u, v] = route.path[i + 1],
            angle = (Math.atan2(v - y, u - x) * 180) / Math.PI;
          const warn = seg.issue && seg.issue !== 'Brak kryterium';
          return (
            (warn
              ? '<path d="M' +
                x +
                ' ' +
                y +
                ' L' +
                u +
                ' ' +
                v +
                '" stroke="#c03a21" stroke-width="' +
                factor * 6 +
                '"/>'
              : '') +
            '<path transform="translate(' +
            (x + u) / 2 +
            ' ' +
            (y + v) / 2 +
            ') rotate(' +
            angle +
            ') scale(' +
            factor +
            ')" d="M-10 -10 L9 0 -10 10 Z" stroke="white" stroke-width="1.5" fill="' +
            (warn ? '#c03a21' : '#6942a1') +
            '"/>'
          );
        })
        .join('') +
      '</g>'
    );
  }
  function caption(r, ratio) {
    const c = check(r, ratio);
    return (c.z ? 'i śr. ' + dec(c.slope, 3) + '% · ' : '') + c.message;
  }
  return { check, overlay, caption, minimum };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Drain;
