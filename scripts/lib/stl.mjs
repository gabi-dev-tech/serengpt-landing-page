// Lectura de STL binario, soldadura de vértices y separación por conectividad.
import fs from 'node:fs';

/** @returns {{ V: number[][], F: number[][] }} vértices soldados (mm) y triángulos */
export function readStl(file, tolerance = 1e-4) {
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(80);
  if (b.length !== 84 + n * 50) throw new Error(`${file}: no es un STL binario válido`);
  const ids = new Map();
  const V = [];
  const F = [];
  for (let i = 0; i < n; i++) {
    const t = [];
    for (let j = 0; j < 3; j++) {
      const o = 84 + i * 50 + 12 + j * 12;
      const p = [b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)];
      const key = p.map((x) => Math.round(x / tolerance)).join();
      let id = ids.get(key);
      if (id === undefined) {
        id = V.length;
        V.push(p);
        ids.set(key, id);
      }
      t.push(id);
    }
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) F.push(t);
  }
  return { V, F };
}

/** Divide una malla en sus piezas conectadas. Cada pieza trae sus propios vértices. */
export function splitParts({ V, F }) {
  const parent = V.map((_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (const [a, b, c] of F) {
    parent[find(a)] = find(b);
    parent[find(b)] = find(c);
  }
  const groups = new Map();
  for (const t of F) {
    const r = find(t[0]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(t);
  }
  return [...groups.values()].map((faces) => {
    const remap = new Map();
    const verts = [];
    const tris = faces.map((t) =>
      t.map((v) => {
        if (!remap.has(v)) {
          remap.set(v, verts.length);
          verts.push(V[v]);
        }
        return remap.get(v);
      }),
    );
    return { V: verts, F: tris };
  });
}

/** Verdadero si cada arista la comparten exactamente dos triángulos. */
export function isClosed({ F }) {
  const edges = new Map();
  for (const t of F)
    for (let i = 0; i < 3; i++) {
      const a = t[i];
      const b = t[(i + 1) % 3];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  return [...edges.values()].every((n) => n === 2);
}

export function bounds(V) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of V)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k]);
      max[k] = Math.max(max[k], p[k]);
    }
  return { min, max, center: min.map((m, k) => (m + max[k]) / 2) };
}

/** Asigna a cada pieza de un portfolio su nombre: «base» o el id de su solapa. */
export function namePortfolioParts(parts, spec) {
  const axis = { x: 0, y: 1 };
  const named = {};
  for (const part of parts) {
    const c = bounds(part.V).center;
    const flap = spec.solapas.find((s) => {
      const k = axis[s.lado[1]];
      const sign = s.lado[0] === '+' ? 1 : -1;
      // El centro de una solapa queda del otro lado de su eje.
      return sign * (c[k] - s.punto[k]) > 8;
    });
    const name = flap ? flap.id : 'base';
    if (named[name]) throw new Error(`Portfolio ${spec.id}: dos piezas para «${name}»`);
    named[name] = part;
  }
  const expected = 1 + spec.solapas.length;
  if (!named.base || Object.keys(named).length !== expected)
    throw new Error(`Portfolio ${spec.id}: se esperaban ${expected} piezas, hay ${Object.keys(named).length}`);
  return named;
}
