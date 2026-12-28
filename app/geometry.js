/* Czyste operacje na geometrii podkładu. Wszystkie współrzędne są w pikselach obrazu. */
const Geometry = (() => {
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  function snapped(points, pt, radius) {
    let out = pt,
      limit = radius;
    for (const z of points) {
      if (z.path) continue;
      const d = Math.hypot(z.x - pt[0], z.y - pt[1]);
      if (d < limit) {
        limit = d;
        out = [z.x, z.y];
      }
    }
    return out;
  }
  function linked(items, mark) {
    const found = [];
    const old = [mark.x, mark.y];
    const unique = !items.some((z) => !z.path && z !== mark && z.x === mark.x && z.y === mark.y);
    for (const r of items) {
      if (!r.path) continue;
      for (const [at, key] of [
        [0, 'from'],
        [r.path.length - 1, 'to'],
      ]) {
        const attached = r[key] ? r[key] === mark.id : unique && same(old, r.path[at]);
        if (attached) found.push({ r, at });
      }
    }
    return found;
  }
  function allowed(r, at, pt) {
    if (!Number.isInteger(at) || at < 0 || at >= r.path.length) return false;
    return ![r.path[at - 1], r.path[at + 1]].some((q) => q && same(q, pt));
  }
  function move(items, mark, pt) {
    if (!mark || mark.path || items.some((z) => z !== mark && !z.path && z.x === pt[0] && z.y === pt[1]))
      return false;
    const edges = linked(items, mark);
    if (edges.some(({ r, at }) => !allowed(r, at, pt))) return false;
    for (const { r, at } of edges) r.path[at] = pt.slice();
    [mark.x, mark.y] = pt;
    return true;
  }
  function handles(r) {
    if (!r?.path) return [];
    const out = [];
    r.path.forEach((pt, i) => {
      if ((i !== 0 || !r.from) && (i !== r.path.length - 1 || !r.to)) out.push({ i, pt, add: false });
      if (i) {
        const pre = r.path[i - 1];
        out.push({ i, pt: [(pre[0] + pt[0]) / 2, (pre[1] + pt[1]) / 2], add: true });
      }
    });
    return out;
  }
  function reshape(r, i, add, pt) {
    if (!r?.path || !Number.isInteger(i) || i < 0 || i >= r.path.length) return false;
    if (add) {
      if (!i || r.path.length >= 10000 || [r.path[i - 1], r.path[i]].some((q) => same(q, pt))) return false;
      r.path.splice(i, 0, pt.slice());
    } else {
      if ((i === 0 && r.from) || (i === r.path.length - 1 && r.to) || !allowed(r, i, pt)) return false;
      r.path[i] = pt.slice();
    }
    return true;
  }
  function removeCorner(r, i) {
    if (
      !r?.path ||
      !Number.isInteger(i) ||
      i <= 0 ||
      i >= r.path.length - 1 ||
      same(r.path[i - 1], r.path[i + 1])
    )
      return false;
    r.path.splice(i, 1);
    return true;
  }
  // Numery tras mogą wracać po usunięciu. Historia dotyczy tylko zmienionej rury.
  function removePipe(project, id) {
    const h = project.energy?.hydro;
    if (!h) return null;
    const key = 'pipe_' + id,
      selected = h.source === id,
      data = h.pipes?.[key];
    if (selected) h.source = '';
    if (h.pipes) delete h.pipes[key];
    return { id, selected, data };
  }
  function undoPipes(project, snapshot) {
    const before = new Set(snapshot.layer.filter((x) => x.path).map((x) => x.id));
    for (const node of project.layers.h) if (node.path && !before.has(node.id)) removePipe(project, node.id);
    const pipe = snapshot.pipe,
      h = project.energy?.hydro;
    if (!pipe || !h || !before.has(pipe.id)) return;
    if (pipe.data) (h.pipes ??= {})['pipe_' + pipe.id] = pipe.data;
    if (pipe.selected && !h.source) h.source = pipe.id;
  }
  return { linked, snapped, move, handles, reshape, removeCorner, removePipe, undoPipes };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Geometry;
