// La escena de la landing: lleva la posición del recorrido a cámara, luz, piezas y contenido,
// y dibuja solo mientras algo se mueve.
import { MathUtils, Vector3 } from 'three';
import { freeArea } from '../page/area';
import { Playhead } from '../sections/playhead';
import { applyScore, readingX, wipeAt } from '../sections/score';
import { breathe } from './breathe';
import { viewOf } from './choreography';
import { Content, type Art } from './content';
import { applyShot, copyShot, emptyShot, isTall, orbit, tallShot, travel, wideShot, type Shot } from './framing';
import { contentId, flapId } from './joints';
import type { Model } from './rig';
import { hubs, sections } from './sections';
import { assembly } from './spec';
import { Stage } from './stage';

const { clamp, smoothstep } = MathUtils;

export interface Landing {
  /** Punto del recorrido que se está mostrando. Con un scroll rápido va detrás de él. */
  readonly x: number;
  /** Lleva la escena hacia una posición del recorrido, con sus resortes. */
  update(x: number): void;
  /** Coloca la escena en una posición, ya quieta. */
  jump(x: number): void;
  layout(): void;
  /** Como `layout`, solo si la pantalla cambió desde la última vez. */
  fit(): void;
  /** Falso cuando ya no puede dibujar. */
  readonly alive: boolean;
  /** Dónde nace en pantalla el color de la sección con índice `i`. */
  origin(i: number): { x: number; y: number };
  /** Detiene el balanceo de la portada mientras el maletín se está mostrando por primera vez. */
  calm(on: boolean): void;
  onFrame(callback: () => void): void;
  /** Avisa si la tarjeta gráfica se perdió, o si ni con la calidad mínima llega a diez cuadros por segundo. */
  onTrouble(callback: (what: 'perdida' | 'lenta') => void): void;
  dispose(): void;
}

/** Centro de cada pestaña en su archivo, y el nodo donde está. */
const TABS: [node: string, x: number, y: number][] = [
  ['portfolio_1_marco', 8.7, 37],
  ['portfolio_2_marco', -20, 47.3],
  ['p3_superior_marco', 0, 99.5],
  ['portfolio_4_marco', 20, 40.8],
  ['portfolio_5_marco', 38, 37.3],
];

export async function createLanding(canvas: HTMLCanvasElement, model: Model, art: Art): Promise<Landing> {
  const stage = new Stage(canvas);
  await Promise.all([stage.load(model), document.fonts.load('700 16px Manrope'), document.fonts.load('600 16px Manrope')]);
  const { joints, choreography, renderer } = stage;
  const content = await Content.create(stage.rig, art);
  const pinned = new URLSearchParams(location.search).get('calidad') === 'alta';

  /** Posición del scroll. */
  let goal = 0;
  const head = new Playhead(joints);
  let tall = false;
  let reading: Shot[] = [];
  /** Cámara sobre el maletín a lo largo del recorrido, mientras ningún portfolio está fuera. */
  let path: { x: number; shot: Shot }[] = [];
  const shot = emptyShot();
  const center = new Vector3();
  let afterFrame = () => {};
  let fitted = '';
  let trouble: (what: 'perdida' | 'lenta') => void = () => {};
  const listeners = new AbortController();
  const { signal } = listeners;

  // --- Calidad: si los cuadros tardan, baja primero la sombra y el desenfoque ------
  let level = 0;
  let slow = 0;
  let crawling = 0;
  let counted = 0;
  const ratio = () => {
    const best = Math.min(devicePixelRatio, tall ? 1.5 : 2);
    return level < 2 ? best : Math.min(best, level === 2 ? 1.25 : 1);
  };
  const measure = (ms: number) => {
    if (pinned) return;
    // Cuenta cuadros lentos en lugar de promediar: un tropiezo aislado no baja la calidad.
    if (ms > 24) slow++;
    if (ms > 100) crawling++;
    if (++counted < 45) return;
    if (level === 3) {
      if (crawling > 30) trouble('lenta');
    } else if (slow > 22) {
      level++;
      if (level === 1) {
        const { shadow } = stage.studio.key;
        shadow.mapSize.set(1024, 1024);
        shadow.map?.dispose();
        shadow.map = null;
      }
      stage.resize(stage.width, stage.height, ratio(), level ? 0.35 : 0.5);
    }
    slow = crawling = counted = 0;
  };

  // --- Cámara -------------------------------------------------------------------
  function buildShots(width: number, height: number): void {
    const aspect = width / height;
    const saved = [...joints.all.values()].map((j) => [j, j.value, j.velocity, j.target] as const);
    const sway = { ...choreography.sway };
    Object.assign(choreography.sway, { yaw: 0, pitch: 0 });
    const poseAt = (at: number) => {
      applyScore(joints, at);
      joints.snap();
      choreography.place();
      placeContent();
    };
    reading = sections.map((s) => {
      if (!tall) return wideShot(s.camera, aspect);
      poseAt(readingX(s.id));
      const objects = s.portfolio ? [stage.rig.node(`portfolio_${s.portfolio.id}`)] : [stage.rig.root];
      return tallShot({ from: s.tall?.from ?? s.camera.from, to: s.camera.to }, objects, freeArea(s.id, width, height), width, height);
    });
    if (tall) poseAt(readingX(2));
    const bottom = document.querySelector('.indice ol')!.getBoundingClientRect().top - height * 0.03;
    const area = { left: width * 0.04, right: width * 0.96, top: height * 0.3, bottom };
    const over = hubs.map((h) => (tall ? tallShot(h, [stage.rig.root], area, width, height) : wideShot(h, aspect)));
    path = [
      { x: 0.25, shot: reading[0] },
      { x: 1.42, shot: reading[1] },
      { x: 1.86, shot: reading[1] },
      // Cada punto de vista cambia cuando el portfolio está abierto y la cámara mira otra cosa.
      ...over.flatMap((s, i) => [
        { x: i + (i ? 1.56 : 2.06), shot: s },
        { x: i + (i === 5 ? 2.02 : 2.44), shot: s },
      ]),
      { x: 7.32, shot: reading[7] },
    ];
    for (const [j, value, velocity, target] of saved) Object.assign(j, { value, velocity, target });
    Object.assign(choreography.sway, sway);
  }

  function aim(): void {
    const { x } = head;
    let i = path.findIndex((k) => k.x > x);
    if (i < 0) i = path.length;
    const before = path[Math.max(0, i - 1)];
    copyShot(shot, before.shot);
    if (i > 0 && i < path.length && before.shot !== path[i].shot) travel(shot, path[i].shot, smoothstep(x, before.x, path[i].x));
    choreography.weights.forEach((w, k) => {
      if (w <= 0) return;
      travel(shot, reading[k + 2], w, 0.1);
      // En pleno vuelo el portfolio pasa por encima del maletín: la mirada lo sigue y se abre un poco.
      const flight = 4 * w * (1 - w);
      if (tall) {
        // El cuadro vertical es angosto: se centra en él, esté donde esté.
        const { id, centro } = assembly.portfolios[k];
        shot.to.lerp(stage.rig.node(`portfolio_${id}`).localToWorld(center.fromArray(centro)), 0.9 * (1 - (1 - flight) ** 2));
      } else shot.to.y += 0.42 * flight;
      shot.fov += 5 * flight;
      // Mientras se lee, la cámara deriva apenas.
      orbit(shot, clamp((x - readingX(k + 3)) / 0.25, -1, 1) * 2.6 * w);
    });
    applyShot(stage.camera, shot, stage.width, stage.height);
  }

  // --- Un cuadro ------------------------------------------------------------------
  function placeContent(): void {
    for (const p of assembly.portfolios) {
      const open = p.solapas.some((s) => joints.get(flapId(p.id, s.id)).value > 1);
      content.set(p.id, joints.get(contentId(p.id)).value, open);
    }
  }

  function draw(): void {
    choreography.place();
    placeContent();
    const { from, to, amount } = wipeAt(head.x);
    stage.mood = { from: sections[from], to: sections[to], t: smoothstep(amount, 0, 1) };
    const { lead, weights } = choreography;
    stage.blur = lead && viewOf(lead).case.blur ? smoothstep(weights[lead - 1], 0.6, 0.97) : 0;
    aim();
    stage.render();
    afterFrame();
  }

  let frame = 0;
  let last = 0;
  const loop = (now: number) => {
    const ms = now - last;
    last = now;
    measure(ms);
    const dt = Math.min(ms / 1000, 0.05);
    const moving = joints.step(dt);
    const behind = head.step(goal, dt);
    const swaying = stepSway(dt);
    draw();
    frame = moving || behind || swaying ? requestAnimationFrame(loop) : 0;
    if (frame) delete document.documentElement.dataset.quieto;
    else document.documentElement.dataset.quieto = '';
  };
  const wake = () => {
    if (frame || signal.aborted) return;
    last = performance.now();
    slow = crawling = counted = 0;
    frame = requestAnimationFrame(loop);
  };

  // --- Balanceo de la portada: sigue apenas al puntero ------------------------------
  let calm = false;
  const pointer = { x: 0, y: 0 };
  const drift = { yaw: 0, pitch: 0 };
  /** Solo con el maletín cerrado y a la vista: en la portada y en el cierre. */
  const swayWeight = () => calm ? 0 : Math.max(1 - smoothstep(head.x, 0.2, 0.9), smoothstep(head.x, 7.32, 7.45));
  function stepSway(dt: number): boolean {
    const weight = swayWeight();
    const goal = { yaw: pointer.x * 5 * weight, pitch: pointer.y * 1.4 * weight };
    let moving = false;
    for (const k of ['yaw', 'pitch'] as const) {
      const { sway } = choreography;
      drift[k] += (38 * (goal[k] - sway[k]) - 11 * drift[k]) * dt;
      sway[k] += drift[k] * dt;
      if (Math.abs(goal[k] - sway[k]) < 0.004 && Math.abs(drift[k]) < 0.02) {
        sway[k] = goal[k];
        drift[k] = 0;
      } else moving = true;
    }
    return moving;
  }
  if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches)
    addEventListener(
      'pointermove',
      (e) => {
        pointer.x = (e.clientX / innerWidth) * 2 - 1;
        pointer.y = (e.clientY / innerHeight) * 2 - 1;
        if (swayWeight() > 0) wake();
      },
      { passive: true, signal },
    );
  canvas.addEventListener('webglcontextlost', () => trouble('perdida'), { signal });

  const v = new Vector3();
  const landing: Landing = {
    get x() {
      return head.x;
    },
    get alive() {
      return !signal.aborted;
    },
    update(next) {
      if (next === goal && frame) return;
      goal = next;
      applyScore(joints, goal);
      wake();
    },
    jump(next) {
      goal = head.x = next;
      applyScore(joints, goal);
      joints.snap();
      draw();
      wake();
    },
    layout() {
      const width = innerWidth;
      const height = canvas.clientHeight;
      fitted = `${innerWidth} ${innerHeight}`;
      tall = choreography.tall = isTall(width, innerHeight);
      stage.resize(width, height, ratio(), level ? 0.35 : 0.5);
      buildShots(width, height);
    },
    fit() {
      if (fitted !== `${innerWidth} ${innerHeight}`) landing.layout();
    },
    origin(i) {
      const tab = i >= 2 && i <= 6 ? TABS[i - 2] : undefined;
      if (tab) v.set(tab[1], tab[2], 2).applyMatrix4(stage.rig.node(tab[0]).matrixWorld);
      else v.setFromMatrixPosition(stage.rig.node('cierre_eje').matrixWorld);
      v.project(stage.camera);
      return { x: ((v.x + 1) / 2) * stage.width, y: ((1 - v.y) / 2) * stage.height };
    },
    calm(on) {
      calm = on;
      wake();
    },
    onFrame(callback) {
      afterFrame = callback;
    },
    onTrouble(callback) {
      trouble = callback;
    },
    dispose() {
      listeners.abort();
      cancelAnimationFrame(frame);
      frame = 0;
      afterFrame = () => {};
      renderer.dispose();
    },
  };

  // Compila materiales y sube texturas antes de mostrar nada, para que el primer portfolio no trabe.
  landing.layout();
  await breathe();
  applyScore(joints, readingX(3));
  joints.snap();
  choreography.place();
  for (const p of assembly.portfolios) content.set(p.id, 1, true);
  await renderer.compileAsync(stage.scene, stage.camera);
  for (const t of content.textures()) {
    renderer.initTexture(t);
    await breathe();
  }
  return landing;
}
