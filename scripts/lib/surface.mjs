// Normales con ángulo de quiebre y máscaras de material, calculadas desde la geometría.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

function faceData({ V, F }) {
  return F.map(([a, b, c]) => {
    const n = cross(sub(V[b], V[a]), sub(V[c], V[a]));
    const l = len(n) || 1;
    return { raw: n, n: n.map((x) => x / l), area: l / 2, d: dot(n, V[a]) / l };
  });
}

/** Une triángulos vecinos y coplanares en caras planas. */
function facets({ F }, fd) {
  const edges = new Map();
  F.forEach((t, i) => {
    for (let e = 0; e < 3; e++) {
      const a = t[e];
      const b = t[(e + 1) % 3];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push(i);
    }
  });
  const parent = F.map((_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (const pair of edges.values())
    if (pair.length === 2 && dot(fd[pair[0]].n, fd[pair[1]].n) > 0.9995) parent[find(pair[0])] = find(pair[1]);
  return { edges, id: F.map((_, i) => find(i)) };
}

/**
 * Máscara por triángulo: { grabado, canto, interior } en 0 o 1, y `eje`.
 * - grabado: costuras, líneas y números, hundidos hasta 0.75 mm bajo una cara grande.
 * - canto: franjas de hasta 3 mm con aristas vivas y convexas a los lados.
 * - interior: lo decide `isInterior(centro, normal)` según la pieza.
 * - eje: en los grabados, eje perpendicular a su cara (1 x, 2 y, 3 z). El shader lo usa para dar bulto al hilo.
 */
export function faceMasks(mesh, isInterior = () => false) {
  const { V, F } = mesh;
  const fd = faceData(mesh);
  const { edges, id } = facets(mesh, fd);

  const planes = new Map();
  fd.forEach((f) => {
    const k = [...f.n.map((x) => x.toFixed(2).replace('-0.00', '0.00')), f.d.toFixed(1)].join();
    const p = planes.get(k) ?? { area: 0, n: f.n, d: f.d };
    p.area += f.area;
    planes.set(k, p);
  });
  const big = [...planes.values()].filter((p) => p.area > 700);
  // Cara grande sobre la que está hundido cada triángulo grabado.
  const parentOf = F.map((t, i) =>
    big.find((p) => {
      if (dot(fd[i].n, p.n) > 0.9995 && Math.abs(fd[i].d - p.d) < 0.05) return false;
      if (dot(fd[i].n, p.n) < -0.01) return false;
      const depth = t.map((v) => dot(p.n, V[v]) - p.d);
      return Math.max(...depth) < 0.03 && Math.min(...depth) > -0.75 && Math.min(...depth) < -0.1;
    }),
  );
  const engraved = parentOf.map(Boolean);
  const dominantAxis = (n) => n.map(Math.abs).reduce((best, x, k, a) => (x > a[best] ? k : best), 0);

  const facet = new Map();
  F.forEach((t, i) => {
    const f = facet.get(id[i]) ?? { area: 0, verts: new Set(), sharp: 0, concave: 0, total: 0 };
    f.area += fd[i].area;
    t.forEach((v) => f.verts.add(v));
    facet.set(id[i], f);
  });
  for (const [key, pair] of edges) {
    if (pair.length !== 2 || id[pair[0]] === id[pair[1]]) continue;
    const [a, b] = key.split('_').map(Number);
    const l = len(sub(V[a], V[b]));
    const cos = dot(fd[pair[0]].n, fd[pair[1]].n);
    const far = F[pair[1]].find((v) => v !== a && v !== b);
    const convex = dot(fd[pair[0]].n, sub(V[far], V[a])) < 1e-4;
    const skip = engraved[pair[0]] || engraved[pair[1]];
    for (const i of pair) {
      const f = facet.get(id[i]);
      f.total += l;
      if (!convex && !skip) f.concave += l;
      if (convex && cos < Math.cos((30 * Math.PI) / 180)) f.sharp += l;
    }
  }
  const isEdge = new Map();
  for (const [k, f] of facet) {
    const pts = [...f.verts].map((v) => V[v]);
    let long = 0;
    for (let i = 0; i < pts.length && i < 60; i++) for (const q of pts) long = Math.max(long, len(sub(pts[i], q)));
    isEdge.set(k, f.area / long < 3 && f.concave < 0.05 * f.total && f.sharp > 0.3 * f.total);
  }

  return F.map((t, i) => {
    const c = [0, 1, 2].map((k) => (V[t[0]][k] + V[t[1]][k] + V[t[2]][k]) / 3);
    return {
      grabado: engraved[i] ? 1 : 0,
      canto: !engraved[i] && isEdge.get(id[i]) ? 1 : 0,
      interior: isInterior(c, fd[i].n) ? 1 : 0,
      eje: engraved[i] ? dominantAxis(parentOf[i].n) + 1 : 0,
    };
  });
}

/**
 * Duplica vértices donde el ángulo entre caras supera el quiebre o cambia la máscara.
 * Las normales se promedian por área: las caras grandes quedan planas y las curvas, suaves.
 */
export function creasedGeometry(mesh, masks, creaseDeg = 32) {
  const { V, F } = mesh;
  const fd = faceData(mesh);
  const cos = Math.cos((creaseDeg * Math.PI) / 180);
  const around = V.map(() => []);
  F.forEach((t, i) => t.forEach((v) => around[v].push(i)));
  const ids = new Map();
  const position = [];
  const normal = [];
  const mask = [];
  const index = [];
  F.forEach((t, i) => {
    const m = [masks[i].grabado * 255, masks[i].canto * 255, masks[i].interior * 255, masks[i].eje * 85];
    for (const v of t) {
      let s = [0, 0, 0];
      for (const j of around[v]) if (dot(fd[j].n, fd[i].n) >= cos) s = s.map((x, k) => x + fd[j].raw[k]);
      const l = len(s) || 1;
      s = s.map((x) => x / l);
      const key = `${v}|${s.map((x) => Math.round(x * 250)).join()}|${m.join()}`;
      let id = ids.get(key);
      if (id === undefined) {
        id = position.length / 3;
        ids.set(key, id);
        position.push(...V[v]);
        normal.push(...s);
        mask.push(...m);
      }
      index.push(id);
    }
  });
  return {
    position: new Float32Array(position),
    normal: new Float32Array(normal),
    mask: new Uint8Array(mask),
    index: position.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index),
  };
}
