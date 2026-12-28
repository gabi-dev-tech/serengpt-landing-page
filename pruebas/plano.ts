// Saca del modelo el dibujo a línea del maletín cerrado que se ve durante la carga (public/plano.json).
// Guarda puntos en el espacio, no en la pantalla: así calza con el maletín real en cualquier tamaño.
import { EdgesGeometry, Mesh, MeshDepthMaterial, NearestFilter, RGBADepthPacking, Vector3, WebGLRenderTarget, type Object3D } from 'three';
import { UNIT, type Blueprint } from '../src/drawing';
import { applyShot, wideShot } from '../src/scene/framing';
import { sections } from '../src/scene/sections';
import type { Stage } from '../src/scene/stage';
import { applyScore } from '../src/sections/score';

/** Dos caras que se encuentran con más de estos grados forman una línea. */
const ANGLE = 25;
const WIDTH = 2560;
const HEIGHT = 1440;
/** Una línea más corta que esto, en píxeles de ese tamaño, es ruido. */
const SHORTEST = 7;

/** Lo más corto que esto son puntadas: de cada una queda un solo guion, no su contorno. */
const STITCH = 46;

type Run = Vector3[];

/** Contorno de las formas redondas: aristas entre una cara que mira a la cámara y otra que no. */
function silhouette(mesh: Mesh, eye: Vector3): [Vector3, Vector3][] {
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const points: Vector3[] = [];
  const ids = new Map<string, number>();
  const idOf = (i: number) => {
    const q = new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const key = q.toArray().map((v) => Math.round(v * 20000)).join();
    if (!ids.has(key)) ids.set(key, points.push(q) - 1);
    return ids.get(key)!;
  };
  const sides = new Map<string, boolean[]>();
  const normal = new Vector3();
  const other = new Vector3();
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const t = [0, 1, 2].map((k) => idOf(index ? index.getX(i + k) : i + k));
    const [a, b, c] = t.map((k) => points[k]);
    normal.subVectors(b, a).cross(other.subVectors(c, a));
    if (normal.lengthSq() < 1e-16) continue;
    const front = normal.dot(other.subVectors(eye, a)) > 0;
    t.forEach((from, k) => {
      const to = t[(k + 1) % 3];
      const key = from < to ? `${from},${to}` : `${to},${from}`;
      sides.set(key, [...(sides.get(key) ?? []), front]);
    });
  }
  return [...sides].filter(([, s]) => s.length === 2 && s[0] !== s[1]).map(([key]) => key.split(',').map((k) => points[Number(k)]) as [Vector3, Vector3]);
}

export function blueprint(stage: Stage): Blueprint {
  const { joints, choreography, rig, renderer, camera, scene } = stage;
  const view = sections[0].camera;
  choreography.tall = false;
  applyScore(joints, 0);
  joints.snap();
  choreography.place();
  stage.resize(WIDTH, HEIGHT, 1);
  applyShot(camera, wideShot(view, WIDTH / HEIGHT), WIDTH, HEIGHT);
  rig.root.updateMatrixWorld(true);

  // Solo el maletín: los portfolios van dentro y no se ven.
  const inside = new Set<Object3D>([1, 2, 3, 4, 5].map((n) => rig.node(`portfolio_${n}`)));
  const meshes: Mesh[] = [];
  const collect = (o: Object3D): void => {
    if (inside.has(o) || !o.visible) return;
    if (o instanceof Mesh && !o.userData.fijo) meshes.push(o);
    o.children.forEach(collect);
  };
  collect(rig.root);

  // --- Profundidad de lo que se ve ---
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { minFilter: NearestFilter, magFilter: NearestFilter });
  const hidden = scene.children.filter((o) => o !== rig.root && o.visible);
  hidden.forEach((o) => (o.visible = false));
  scene.overrideMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  camera.layers.enableAll();
  renderer.setRenderTarget(target);
  renderer.setClearColor('#ffffff', 1);
  renderer.clear();
  renderer.render(scene, camera);
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
  renderer.setRenderTarget(null);
  renderer.setClearColor('#000000', 0);
  scene.overrideMaterial = null;
  hidden.forEach((o) => (o.visible = true));
  target.dispose();
  const { near, far } = camera;
  /** Distancia a la cámara de lo que se ve en un píxel. */
  const depth = new Float32Array(WIDTH * HEIGHT);
  for (let i = 0; i < depth.length; i++) {
    const [r, g, b] = pixels.subarray(i * 4, i * 4 + 4);
    const d = (r + g / 256 + b / 65536) / 256;
    depth[i] = d > 0.99999 ? Infinity : (near * far) / (far - d * (far - near));
  }

  const p = new Vector3();
  /** Punto en píxeles y su distancia a la cámara. */
  const project = (w: Vector3): [number, number, number] => {
    const z = -p.copy(w).applyMatrix4(camera.matrixWorldInverse).z;
    p.applyMatrix4(camera.projectionMatrix);
    return [((p.x + 1) / 2) * WIDTH, ((p.y + 1) / 2) * HEIGHT, z];
  };
  const visible = (w: Vector3): boolean => {
    const [x, y, z] = project(w);
    let deepest = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const [a, b] = [Math.round(x) + i, Math.round(y) + j];
        if (a >= 0 && b >= 0 && a < WIDTH && b < HEIGHT) deepest = Math.max(deepest, depth[b * WIDTH + a]);
      }
    return z <= deepest + 0.004;
  };
  const pixelsBetween = (a: Vector3, b: Vector3) => {
    const [ax, ay] = project(a);
    const [bx, by] = project(b);
    return Math.hypot(ax - bx, ay - by);
  };

  // --- Aristas, sin los tramos tapados ---
  const runs: Run[] = [];
  for (const mesh of meshes) {
    const edges = new EdgesGeometry(mesh.geometry, ANGLE).getAttribute('position');
    const lines = silhouette(mesh, camera.position);
    for (let i = 0; i < edges.count; i += 2)
      lines.push([0, 1].map((k) => new Vector3().fromBufferAttribute(edges, i + k).applyMatrix4(mesh.matrixWorld)) as [Vector3, Vector3]);
    for (const [a, b] of lines) {
      const steps = Math.max(1, Math.ceil(pixelsBetween(a, b) / 1.5));
      let open: Run | undefined;
      for (let k = 0; k <= steps; k++) {
        const q = a.clone().lerp(b, k / steps);
        if (visible(q)) {
          if (!open) runs.push((open = [q, q]));
          open[1] = q;
        } else open = undefined;
      }
    }
  }

  // --- Tramos sueltos → trazos largos: se une cada punta con la que sigue más derecho ---
  const near2 = (a: Vector3, b: Vector3) => a.distanceToSquared(b) < 0.0016 ** 2;
  const pool = runs.filter((r) => !near2(r[0], r[1]));
  const strokes: Run[] = [];
  while (pool.length) {
    const stroke = pool.pop()!;
    for (const end of [0, 1]) {
      for (;;) {
        const tip = stroke[stroke.length - 1];
        const heading = tip.clone().sub(stroke[stroke.length - 2]).normalize();
        let best = -1;
        let straight = 0.2;
        let flip = false;
        pool.forEach((r, i) => {
          for (const back of [false, true]) {
            const [from, to] = back ? [r[1], r[0]] : [r[0], r[1]];
            if (!near2(from, tip)) continue;
            const s = to.clone().sub(from).normalize().dot(heading);
            if (s > straight) [best, straight, flip] = [i, s, back];
          }
        });
        if (best < 0) break;
        const [r] = pool.splice(best, 1);
        stroke.push(flip ? r[0] : r[1]);
      }
      if (!end) stroke.reverse();
    }
    strokes.push(stroke);
  }

  // --- Limpieza: fuera lo diminuto y lo que repite otra línea; menos puntos en las curvas ---
  const length = (s: Run) => s.slice(1).reduce((sum, q, i) => sum + pixelsBetween(s[i], q), 0);
  const drawn = { near: new Uint8Array(WIDTH * HEIGHT), around: new Uint8Array(WIDTH * HEIGHT) };
  /** Pinta un trazo con ese grosor, o mide qué parte de él ya está pintada. */
  const mark = (s: Run, grid: Uint8Array, radius?: number): number => {
    let hits = 0;
    let total = 0;
    s.slice(1).forEach((q, i) => {
      const steps = Math.max(1, Math.ceil(pixelsBetween(s[i], q)));
      for (let k = 0; k <= steps; k++) {
        const [x, y] = project(s[i].clone().lerp(q, k / steps)).map(Math.round);
        total++;
        if (!radius) hits += grid[y * WIDTH + x];
        else for (let j = -radius; j <= radius; j++) grid.fill(1, (y + j) * WIDTH + x - radius, (y + j) * WIDTH + x + radius + 1);
      }
    });
    return hits / total;
  };
  const simplify = (s: Run): Run => {
    if (s.length < 3) return s;
    const [ax, ay] = project(s[0]);
    const [bx, by] = project(s[s.length - 1]);
    const span = Math.hypot(bx - ax, by - ay) || 1e-6;
    let far = 0;
    let at = 0;
    for (let i = 1; i < s.length - 1; i++) {
      const [x, y] = project(s[i]);
      const d = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / span;
      if (d > far) [far, at] = [d, i];
    }
    if (far < 0.35) return [s[0], s[s.length - 1]];
    return [...simplify(s.slice(0, at + 1)).slice(0, -1), ...simplify(s.slice(at))];
  };
  const kept: Run[] = [];
  for (const s of strokes.filter((s) => length(s) >= SHORTEST).sort((a, b) => length(b) - length(a))) {
    const stitch = length(s) < STITCH;
    if (mark(s, stitch ? drawn.around : drawn.near) > 0.7) continue;
    mark(s, drawn.near, 1);
    if (stitch) mark(s, drawn.around, 5);
    const clean = simplify(s);
    // De una puntada queda su lado más largo.
    if (stitch) clean.splice(0, clean.length, ...clean.slice(1).map((q, i) => [clean[i], q]).reduce((a, b) => (length(b) > length(a) ? b : a)));
    kept.push(clean);
  }

  // --- Caja del maletín: en vertical, la cámara se aleja hasta que cabe (ver tallShot) ---
  const corners: Vector3[] = [];
  rig.root.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox!;
    for (let i = 0; i < 8; i++)
      corners.push(new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld));
  });
  const center = corners.reduce((sum, q) => sum.add(q), new Vector3()).divideScalar(corners.length);
  // Solo cuentan los que tocan un borde de la caja desde alguna distancia.
  const edge = new Set<Vector3>();
  const direction = new Vector3(...view.from).sub(new Vector3(...view.to)).normalize();
  for (let distance = 2; distance < 20; distance += 0.25) {
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.clearViewOffset();
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const flat = corners.map((q) => p.copy(q).project(camera).toArray());
    for (const axis of [0, 1]) {
      const values = flat.map((f) => f[axis]);
      edge.add(corners[values.indexOf(Math.min(...values))]);
      edge.add(corners[values.indexOf(Math.max(...values))]);
    }
  }

  const whole = (q: Vector3) => q.toArray().map((v) => Math.round(v * UNIT));
  return {
    camera: { from: view.from, to: view.to, fov: view.fov },
    center: whole(center),
    corners: [...edge].map(whole),
    // Cada punto se escribe como su diferencia con el anterior: el archivo se comprime a la mitad.
    strokes: kept.map((s) => {
      let last = [0, 0, 0];
      return s.flatMap((q) => {
        const now = whole(q);
        const step = now.map((v, i) => v - last[i]);
        last = now;
        return step;
      });
    }),
  };
}
