// Comprueba que ninguna pieza atraviesa a otra. Mide el volumen real de intersección.
// Usa el GLB final, las mismas articulaciones de la página y los STL como sólidos.
// Uso: npm run test:model [-- --segundos=60 --semilla=7]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ManifoldModule from 'manifold-3d';
import { MathUtils, Matrix4, Vector3 } from 'three';
import { runnerImport } from 'vite';
import { bounds, namePortfolioParts, readStl, splitParts } from './lib/stl.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback);
const SECONDS = arg('segundos', 60);
const SEED = arg('semilla', 7);
const TOLERANCE = 1; // mm³
const load = async (file) => (await runnerImport(path.join(ROOT, file), { root: ROOT, logLevel: 'error' })).module;

globalThis.self ??= globalThis;
const { Rig } = await load('src/scene/rig.ts');
const { Joints, contentId, flapId, outId } = await load('src/scene/joints.ts');
const { Choreography } = await load('src/scene/choreography.ts');
const { applyScore, readingX } = await load('src/sections/score.ts');
const { Playhead } = await load('src/sections/playhead.ts');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { Manifold, Mesh } = await ManifoldModule().then((m) => (m.setup(), m));

const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/scene/assembly.json'), 'utf8'));
const glb = fs.readFileSync(path.join(ROOT, 'public/models/maletin.glb'));
const gltf = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
const rig = new Rig(gltf.scene);

// Sólidos exactos, en el sistema de su marco dentro del GLB.
const read = (file) => readStl(path.join(ROOT, 'modelo-stl', `${file}.stl`));
const solids = new Map();
const addSolid = (name, { V, F }, matrix = new Matrix4()) => {
  const verts = V.map((p) => new Vector3(...p).applyMatrix4(matrix).toArray());
  const mesh = new Mesh({ numProp: 3, vertProperties: new Float32Array(verts.flat()), triVerts: new Uint32Array(F.flat()) });
  const b = bounds(verts);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => new Vector3(i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]),
  );
  solids.set(name, { name, verts, corners, local: b, solid: new Manifold(mesh) });
};
for (const [name, p] of Object.entries(spec.piezas)) {
  const m = new Matrix4().makeRotationX(MathUtils.degToRad(p.rotacionX));
  if (p.padre !== 'cierre') m.setPosition(...p.posicion);
  addSolid(name, read(p.archivo), m);
}
for (const p of spec.portfolios)
  for (const [part, mesh] of Object.entries(namePortfolioParts(splitParts(read(p.archivo)), p))) addSolid(`p${p.id}_${part}`, mesh);

let failures = 0;
const report = (ok, text) => {
  if (!ok) failures++;
  console.log(`${ok ? '✓' : '✗'} ${text}`);
};

// 1. El GLB conserva la geometría de los STL.
let worst = 0;
for (const s of solids.values()) {
  const pos = rig.node(s.name).geometry.attributes.position;
  const cell = 0.05;
  const grid = new Map();
  for (const v of s.verts) {
    const k = v.map((x) => Math.round(x / cell)).join();
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(v);
  }
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const c = p.map((x) => Math.round(x / cell));
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const v of grid.get([c[0] + dx, c[1] + dy, c[2] + dz].join()) ?? [])
            best = Math.min(best, Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]));
    worst = Math.max(worst, best);
  }
}
report(worst < 0.03, `Geometría del GLB igual a los STL (diferencia máxima ${worst.toFixed(3)} mm)`);

report(
  Math.abs(rig.node('maletin').scale.x - spec.raiz.escala) < 1e-6,
  'La raíz del maletín convierte milímetros en unidades de la escena',
);

// 2. Intersección de todas las piezas en la pose actual.
const inverseRoot = new Matrix4();
const v = new Vector3();
const cache = new Map();
const apart = (p, q) => [0, 1, 2].some((k) => p.max[k] <= q.min[k] + 1e-3 || q.max[k] <= p.min[k] + 1e-3);
function overlap(a, b, relative) {
  const moved = b.solid.transform(relative.elements);
  const common = a.solid.intersect(moved);
  const volume = common.volume();
  moved.delete();
  common.delete();
  return volume;
}
let tall = false;
function collisions(joints) {
  const scene = new Choreography(rig, joints);
  scene.tall = tall;
  scene.place();
  inverseRoot.copy(rig.node('maletin').matrixWorld).invert();
  const placed = [...solids.values()].map((s) => {
    const m = new Matrix4().multiplyMatrices(inverseRoot, rig.node(s.name).matrixWorld);
    return { ...s, m, box: bounds(s.corners.map((c) => v.copy(c).applyMatrix4(m).toArray())) };
  });
  const hits = [];
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i];
      const b = placed[j];
      if (apart(a.box, b.box)) continue;
      // Posición de b vista desde a. Si no cambió, el resultado tampoco.
      const relative = a.m.clone().invert().multiply(b.m);
      const pair = `${a.name}|${b.name}`;
      const key = relative.elements.map((x) => x.toFixed(4)).join();
      if (cache.get(pair)?.key !== key) {
        const inA = bounds(b.corners.map((c) => v.copy(c).applyMatrix4(relative).toArray()));
        const inB = bounds(a.corners.map((c) => v.copy(c).applyMatrix4(relative.clone().invert()).toArray()));
        cache.set(pair, { key, volume: apart(a.local, inA) || apart(b.local, inB) ? 0 : overlap(a, b, relative) });
      }
      const { volume } = cache.get(pair);
      if (volume > TOLERANCE) hits.push({ a: a.name, b: b.name, volume });
    }
  return hits;
}

const describe = (joints) =>
  [...joints.all].filter(([, j]) => j.value > 0.001).map(([id, j]) => `${id}=${j.value.toFixed(2)}`).join(' ');

function run(joints, seconds, onFrame = () => {}) {
  const found = [];
  let frames = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    onFrame(t);
    joints.step(1 / 30);
    frames++;
    for (const h of collisions(joints)) found.push({ ...h, t, state: describe(joints) });
  }
  return { found, frames };
}
const summary = ({ found }) => {
  const max = found.sort((x, y) => y.volume - x.volume)[0];
  return max ? `peor cruce ${max.volume.toFixed(1)} mm³ entre ${max.a} y ${max.b} (${max.state})` : 'cero cruces';
};

report(collisions(new Joints()).length === 0, 'Maletín cerrado: cero cruces');

// 3. La historia completa, en orden.
{
  const joints = new Joints();
  const all = { found: [], frames: 0 };
  const play = (seconds, targets) => {
    for (const [id, x] of Object.entries(targets)) joints.setTarget(id, x);
    const r = run(joints, seconds);
    all.found.push(...r.found);
    all.frames += r.frames;
  };
  play(2.5, { cierre: 0, tapa: 135 });
  report(joints.get('tapa').value > 134, 'El cierre gira y la tapa llega a 135°');
  for (const p of spec.portfolios) {
    const flaps = p.solapas.map((s) => flapId(p.id, s.id));
    play(3.5, { [outId(p.id)]: 1, ...Object.fromEntries(flaps.map((f) => [f, 180])) });
    const open = flaps.every((f) => joints.get(f).value > 179);
    play(3.5, { [outId(p.id)]: 0, ...Object.fromEntries(flaps.map((f) => [f, 0])) });
    report(open && joints.get(outId(p.id)).value < 0.001, `Portfolio ${p.id}: sale, abre todas sus solapas y vuelve a su ranura`);
  }
  play(3, { tapa: 0, cierre: 90 });
  report(joints.get('tapa').value === 0 && joints.get('cierre').value > 89.9, 'La tapa baja y el cierre bloquea');
  report(all.found.length === 0, `Historia completa, ${all.frames} posiciones: ${summary(all)}`);
}

// 4. El recorrido real de la página, a distintas velocidades y en los dos sentidos.
// `x` cuenta secciones. Una sección por segundo ya es un scroll muy rápido.
for (const vertical of [false, true]) {
  tall = vertical;
  for (const speed of [0.35, 1, 3]) {
    const joints = new Joints();
    applyScore(joints, 0);
    const go = (from, to) => {
      const length = Math.abs(to - from) / speed + 3;
      return run(joints, length, (t) => applyScore(joints, from + Math.sign(to - from) * Math.min(Math.abs(to - from), t * speed)));
    };
    const there = go(0, 7.5);
    const closed = joints.get('tapa').value === 0 && Math.abs(joints.get('cierre').value - 90) < 0.1;
    const back = go(7.5, 0);
    const all = { found: [...there.found, ...back.found], frames: there.frames + back.frames };
    report(
      all.found.length === 0 && closed && joints.get('tapa').value === 0,
      `Página ${vertical ? 'vertical' : 'horizontal'}, ida y vuelta a ${speed} secciones por segundo, ${all.frames} posiciones: ${summary(all)}`,
    );
  }
}
tall = false;

// 5. El mismo punto del scroll da la misma pose, se llegue como se llegue.
{
  const settle = (joints) => run(joints, 5).found;
  let worstGap = 0;
  let where = '';
  for (let n = 1; n <= 8; n++) {
    const x = readingX(n);
    const jump = new Joints();
    applyScore(jump, x);
    jump.snap();
    const forward = new Joints();
    applyScore(forward, x);
    settle(forward);
    const backward = new Joints();
    applyScore(backward, 7.5);
    backward.snap();
    applyScore(backward, x);
    settle(backward);
    for (const [id, j] of jump.all)
      for (const other of [forward, backward]) {
        const gap = Math.abs(j.value - other.get(id).value) / j.max;
        if (gap > worstGap) [worstGap, where] = [gap, `${id} en la sección ${n}`];
      }
  }
  report(worstGap < 0.002, `Ir, volver o saltar a cada sección termina igual (diferencia máxima ${(worstGap * 100).toFixed(2)} % ${where})`);
}

// 6. La página (textos, color y cámara) espera a las piezas, pero nunca se queda atrás.
{
  const at = (x) => {
    const joints = new Joints();
    applyScore(joints, x);
    joints.snap();
    const head = new Playhead(joints);
    head.x = x;
    return { joints, head };
  };
  let moved = 0;
  for (let x = 0; x <= 7.5; x += 0.01) {
    const { joints, head } = at(x);
    for (let i = 0; i < 3; i++) joints.step(1 / 60), head.step(x, 1 / 60);
    if (head.x !== x) moved++;
  }
  report(moved === 0, 'En reposo, la página muestra justo el punto del scroll');

  let seed = SEED;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  let slowest = 0;
  for (let n = 0; n < 300; n++) {
    const { joints, head } = at(random() * 7.5);
    const goal = random() * 7.5;
    applyScore(joints, goal);
    let t = 0;
    for (let moving = true; moving && t < 12; t += 1 / 60) {
      const pieces = joints.step(1 / 60);
      moving = head.step(goal, 1 / 60) || pieces;
    }
    slowest = Math.max(slowest, t);
  }
  report(slowest < 6, `Desde cualquier punto llega a cualquier otro (300 viajes, el más largo ${slowest.toFixed(1)} s)`);

  // Con un portfolio fuera, la página no puede estar en la sección de otro.
  let early = 0;
  for (const speed of [0.2, 0.45])
    for (const [from, to] of [[2, 7], [7, 2]]) {
      const { joints, head } = at(from);
      const goal = (t) => from + Math.sign(to - from) * Math.min(5, t * speed);
      for (let t = 0; t < 5 / speed + 3; t += 1 / 60) {
        applyScore(joints, goal(t));
        joints.step(1 / 60);
        head.step(goal(t), 1 / 60);
        for (const p of spec.portfolios)
          if (joints.get(outId(p.id)).value > 0.5 && (head.x < p.id + 1.019 || head.x > p.id + 2.021)) early++;
      }
    }
  report(early === 0, `Títulos y colores no se adelantan a los portfolios, ni al avanzar ni al volver (${early} cuadros)`);
}

// 7. Objetivos al azar, como un scroll brusco o saltos con el índice.
{
  const joints = new Joints();
  let seed = SEED;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  let next = 0;
  let changes = 0;
  const reached = new Set();
  const r = run(joints, SECONDS, (t) => {
    for (const [id, j] of joints.all) if (j.value > j.max * 0.5) reached.add(id);
    if (t < next) return;
    next = t + 0.05 + random() ** 2 * 2.5;
    changes++;
    if (random() < 0.45) {
      // Salto a una sección: todo cambia de golpe.
      const k = Math.floor(random() * 6);
      joints.setTarget('cierre', k ? 0 : 90);
      joints.setTarget('tapa', k ? 135 : 0);
      for (const p of spec.portfolios) {
        joints.setTarget(outId(p.id), p.id === k ? 1 : 0);
        for (const s of p.solapas) joints.setTarget(flapId(p.id, s.id), p.id === k ? 180 : 0);
        joints.setTarget(contentId(p.id), p.id === k ? 1 : 0);
      }
    } else for (const [id, j] of joints.all) if (random() < 0.4) joints.setTarget(id, random() * j.max);
  });
  report(r.found.length === 0, `${SECONDS} s de saltos al azar, ${changes} cambios, ${r.frames} posiciones: ${summary(r)}`);
  console.log(`  piezas que se movieron más de la mitad de su recorrido: ${reached.size} de ${joints.all.size}`);
}

// 8. Sin bloqueos la misma prueba tiene que encontrar cruces; si no, no estaría midiendo nada.
{
  const joints = new Joints();
  joints.gated = false;
  for (const [id, j] of joints.all) joints.setTarget(id, id === 'cierre' ? 90 : j.max);
  const r = run(joints, 0.7);
  report(r.found.length > 0, `Control: sin bloqueos sí detecta cruces (${r.found.length})`);
}

console.log(failures ? `\n${failures} comprobaciones fallaron` : '\nTodo en orden');
process.exit(failures ? 1 : 0);
