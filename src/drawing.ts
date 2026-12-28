// "De línea a materia": mientras llega la escena 3D, el maletín se traza a línea en el mismo lugar
// que va a ocupar. Cuando la escena está lista, el cuero lo llena de abajo hacia arriba.
// No usa three.js: es lo primero que se mueve en la página y tiene que pesar poco.
import { freeArea } from './page/area';

/** Los puntos del archivo son enteros: tantos por unidad de la escena. */
export const UNIT = 2000;

/** Lo que guarda public/plano.json. Lo escribe pruebas/plano.ts. */
export interface Blueprint {
  camera: { from: number[]; to: number[]; fov: number };
  center: number[];
  corners: number[][];
  /** Trazos en el espacio: x, y, z del primer punto y, después, diferencias. */
  strokes: number[][];
}

declare global {
  interface Window {
    /** Pedido que hace el script de la cabecera, antes de que llegue este código. */
    plano?: Promise<Response>;
  }
}

/** Segundos que tarda el trazado completo, si nada lo detiene. */
const TRACE = 1.15;
/** Parte del trazado que se hace sin esperar a la escena. El resto avanza cada vez más despacio. */
const AHEAD = 0.82;
const FILL = 0.95;
/** Con este avance del trazado ya puede empezar a llenarse: abajo está todo dibujado. */
const FILL_FROM = 0.8;
/** Milisegundos que la escena, si ya está lista, espera a que llegue el dibujo. */
const PATIENCE = 400;
/** Lo que tarda la portada en tomar cuerpo: el máximo de las transiciones de `.llegando` en page.css. */
const SETTLE = 900;
/** Quien avanza más que esto, en altos de pantalla, ya no está mirando la portada. */
const LEFT = 0.06;

type V = number[];
const sub = (a: V, b: V) => a.map((v, i) => v - b[i]);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V) => a.map((v) => v / Math.hypot(...a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** De un punto de la escena a píxeles, con la misma cuenta que hace la cámara de la portada (framing.ts). */
function projection(plan: Blueprint, width: number, height: number): (q: V) => [number, number] {
  const { from, to, fov } = plan.camera;
  const forward = unit(sub(to, from));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const look = (eye: V, scale: number) => (q: V): [number, number] => {
    const d = sub(q, eye);
    const z = dot(d, forward);
    return [width / 2 + (dot(d, right) / z) * scale, height / 2 - (dot(d, up) / z) * scale];
  };
  const lens = (degrees: number) => height / 2 / Math.tan((degrees * Math.PI) / 360);
  if (innerWidth > innerHeight) return look(from, lens(fov) / Math.max(1, 16 / 9 / (width / height)) ** 0.3);

  // Vertical: la cámara retrocede hasta que el maletín cabe en el hueco que deja el texto.
  const area = freeArea(1, width, height);
  const center = plan.center.map((v) => v / UNIT);
  const corners = plan.corners.map((c) => c.map((v) => v / UNIT));
  let distance = 6;
  for (let i = 0; ; i++) {
    const see = look(sub(center, forward.map((v) => v * distance)), lens(30));
    const points = corners.map(see);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const [left, top, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (i === 9) {
      const x = (area.left + area.right - left - r) / 2;
      const y = (area.top + area.bottom - top - b) / 2;
      return (q) => {
        const p = see(q);
        return [p[0] + x, p[1] + y];
      };
    }
    distance *= Math.max((r - left) / (area.right - area.left), (b - top) / (area.bottom - area.top));
  }
}

interface Stroke {
  points: [number, number][];
  /** Distancia recorrida al llegar a cada punto. */
  along: number[];
  /** Momento del trazado en el que empieza y en el que termina, de 0 a 1. */
  start: number;
  end: number;
  drawn: number;
}

export class Drawing {
  private readonly paper = document.createElement('canvas');
  private readonly ink = this.paper.getContext('2d')!;
  private readonly root = document.documentElement;
  private readonly off = new AbortController();
  private plan?: Blueprint;
  private strokes: Stroke[] = [];
  private top = 0;
  private bottom = 0;
  /** Avance del trazado y del llenado, de 0 a 1. */
  private traced = 0;
  private filled = 0;
  private rate = 1;
  private frame = 0;
  private last = 0;
  /** El lienzo de la escena, cuando ya tiene algo que mostrar. */
  private scene?: HTMLCanvasElement;
  private done = () => {};
  private started = () => {};
  private readonly start = new Promise<void>((done) => (this.started = done));
  /** Falso cuando ya no hay nada que dibujar. */
  alive = true;

  /** `still`: sin movimiento, para quien pidió menos animación. */
  constructor(private readonly still: boolean) {
    this.paper.className = 'plano';
    this.paper.setAttribute('aria-hidden', 'true');
  }

  /** Empieza a trazar cuando llega el dibujo. Sin él, la página sigue igual: el maletín aparecerá sin más. */
  async begin(file: string): Promise<void> {
    const { signal } = this.off;
    addEventListener('scroll', () => this.look(), { passive: true, signal });
    try {
      const [answer] = await Promise.all([window.plano ?? fetch(file), document.fonts.ready]);
      if (!answer.ok) throw new Error(String(answer.status));
      this.plan = (await answer.clone().json()) as Blueprint;
    } catch {
      return this.drop();
    }
    if (signal.aborted) return;
    document.getElementById('lienzo')!.after(this.paper);
    this.fit();
    addEventListener('resize', () => this.fit(), { signal });
    if (this.still) {
      this.traced = 1;
      this.trace();
      requestAnimationFrame(() => this.paper.classList.add('visible'));
    } else {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.step);
    }
    this.look();
    this.started();
  }

  /** La escena ya está lista: el cuero llena el dibujo. Termina cuando el maletín se ve entero. */
  async fill(scene: HTMLCanvasElement): Promise<void> {
    await Promise.race([this.start, new Promise((late) => setTimeout(late, PATIENCE))]);
    if (!this.alive || !this.strokes.length) {
      scene.classList.add('visible');
      return this.drop();
    }
    this.scene = scene;
    this.level(0);
    scene.classList.add('llenando');
    await new Promise<void>((done) => (this.done = done));
  }

  /** Título, botón e índice dejan de ser solo línea. */
  private thicken(): void {
    if (!this.root.classList.replace('cargando', 'llegando')) return;
    setTimeout(() => this.root.classList.remove('llegando'), SETTLE);
  }

  /** Lo deja todo como si la carga hubiera terminado. */
  drop(): void {
    if (!this.alive) return;
    this.alive = false;
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.thicken();
    this.paper.classList.remove('visible');
    setTimeout(() => this.paper.remove(), 300);
    if (this.scene) {
      this.scene.classList.add('visible');
      this.scene.classList.remove('llenando');
      this.scene.style.removeProperty('--nivel');
    }
    this.started();
    this.done();
  }

  /** Si la persona ya avanzó, el dibujo no la persigue. */
  private look(): void {
    if (scrollY < innerHeight * LEFT) return;
    if (!this.scene) return this.drop();
    this.paper.classList.add('borrado');
    this.rate = 3;
  }

  private fit(): void {
    const width = this.paper.clientWidth;
    const height = this.paper.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    this.paper.width = Math.round(width * ratio);
    this.paper.height = Math.round(height * ratio);
    this.ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.ink.lineWidth = 1.25;
    this.ink.lineCap = this.ink.lineJoin = 'round';
    this.ink.strokeStyle = getComputedStyle(this.paper).color;
    const see = projection(this.plan!, width, height);
    const lines = this.plan!.strokes.map((s) => {
      const q = [0, 0, 0];
      const points: [number, number][] = [];
      for (let i = 0; i < s.length; i += 3) {
        for (let k = 0; k < 3; k++) q[k] += s[i + k];
        points.push(see(q.map((v) => v / UNIT)));
      }
      return points;
    });
    const all = lines.flat();
    this.top = Math.min(...all.map((p) => p[1]));
    this.bottom = Math.max(...all.map((p) => p[1]));
    // El trazado sale de la esquina de abajo más cercana y se abre hacia el asa.
    const corner = all.reduce((low, p) => (p[1] > low[1] ? p : low));
    const far = Math.max(...all.map((p) => Math.hypot(p[0] - corner[0], p[1] - corner[1])));
    this.strokes = lines.map((points) => {
      const away = (p: [number, number]) => Math.hypot(p[0] - corner[0], p[1] - corner[1]) / far;
      if (away(points[0]) > away(points[points.length - 1])) points.reverse();
      const along = [0];
      for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      const start = away(points[0]) * 0.62;
      return { points, along, start, end: Math.min(1, start + 0.12 + (along[along.length - 1] / far) * 0.42), drawn: 0 };
    });
    this.trace();
    if (this.scene) this.level(this.filled);
  }

  /** Agrega lo que falta de cada trazo. Lo ya dibujado no se toca. */
  private trace(): void {
    const { ink } = this;
    ink.beginPath();
    for (const s of this.strokes) {
      const total = s.along[s.along.length - 1];
      const goal = total * smooth(clamp((this.traced - s.start) / (s.end - s.start)));
      if (goal <= s.drawn) continue;
      const at = (d: number, i: number): [number, number] => {
        const t = (d - s.along[i - 1]) / (s.along[i] - s.along[i - 1] || 1);
        const [a, b] = [s.points[i - 1], s.points[i]];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      let i = s.along.findIndex((d) => d > s.drawn);
      ink.moveTo(...at(s.drawn, i));
      for (; s.along[i] < goal; i++) ink.lineTo(...s.points[i]);
      ink.lineTo(...at(goal, i));
      s.drawn = goal;
    }
    ink.stroke();
  }

  /** Altura del cuero, de 0 a 1. Las líneas que alcanza se borran. */
  private level(t: number): void {
    const { width, height } = this.paper.getBoundingClientRect();
    const soft = height * 0.07;
    // Abajo empieza antes: la sombra del piso aparece primero.
    const y = this.bottom + soft * 1.5 + (this.top - soft - this.bottom - soft * 1.5) * t;
    this.scene!.style.setProperty('--nivel', `${(height - y).toFixed(1)}px`);
    const { ink } = this;
    const fade = ink.createLinearGradient(0, y - soft, 0, y + soft);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    ink.globalCompositeOperation = 'destination-out';
    ink.fillStyle = fade;
    ink.fillRect(0, y - soft, width, height);
    ink.globalCompositeOperation = 'source-over';
  }

  private readonly step = (now: number): void => {
    // Preparar la escena traba algún cuadro: el dibujo se detiene, no salta.
    const dt = Math.min((now - this.last) / 1000, 0.08) * this.rate;
    this.last = now;
    if (this.traced < 1) {
      const slow = this.scene || this.traced < AHEAD ? 1 : ((1 - this.traced) / (1 - AHEAD)) ** 2 * 0.25;
      this.traced = Math.min(1, this.traced + (dt / TRACE) * slow);
      this.trace();
    }
    if (this.scene && this.traced >= FILL_FROM) {
      this.filled = Math.min(1, this.filled + dt / FILL);
      this.level(smooth(this.filled));
      // El título y el botón ganan cuerpo cuando el cuero va subiendo.
      if (this.filled > 0.3) this.thicken();
      if (this.filled === 1) return this.drop();
    }
    this.frame = requestAnimationFrame(this.step);
  };
}
