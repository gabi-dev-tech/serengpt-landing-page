// Ilustraciones sobre los portfolios: papel, tarjetas y gráficos con el estilo de la app.
// No son datos reales: cada una lleva la palabra «Ejemplo» en su idioma.
// Medidas en milímetros y coordenadas de cada archivo STL. La cara interior está en z = 1.8.
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
  type Texture,
} from 'three';
import { LAYER_BACK } from './backdrop';
import { breathe } from './breathe';
import type { Rig } from './rig';

export interface Art {
  example: string;
  name: string;
  role: string;
  fields: [string, string][];
  experience: string;
  skills: string;
  jobs: string[];
  fit: string;
  you: string;
  goal: string;
  demand: string;
  sectors: string;
  wanted: string;
  wantedList: string[];
}

const FACE = 1.8;
const INK = '#212739';
const RED = '#e44230';
const CORAL = '#fc7b6d';
const ROSE = '#ffcdc8';
const WINE = '#470e08';
const GREY = '#c6c2ba';
const MUTED = '#6b7280';

/** Lápiz en milímetros, con el origen arriba a la izquierda. */
class Pen {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    readonly width: number,
  ) {}

  text(value: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'left', max?: number): void {
    const { ctx } = this;
    ctx.font = `${weight} ${size}px Manrope, sans-serif`;
    ctx.letterSpacing = `${-0.02 * size}px`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    // Un texto más largo en otro idioma se achica en lugar de salirse.
    const width = ctx.measureText(value).width;
    if (max && width > max) ctx.font = `${weight} ${(size * max) / width}px Manrope, sans-serif`;
    ctx.fillText(value, x, y);
  }

  bar(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, w, h, h / 2);
    this.ctx.fill();
  }

  tag(value: string, right: number, y: number, size: number, color: string, background?: string): void {
    const { ctx } = this;
    ctx.font = `700 ${size}px Manrope, sans-serif`;
    ctx.letterSpacing = '0px';
    const w = ctx.measureText(value).width + size * 1.4;
    if (background) this.bar(right - w, y - size * 1.12, w, size * 1.6, background);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(value, right - w / 2, y);
  }

  draw(paint: (ctx: CanvasRenderingContext2D) => void): void {
    this.ctx.save();
    paint(this.ctx);
    this.ctx.restore();
  }
}

function texture(width: number, height: number, paint: (pen: Pen) => void): CanvasTexture {
  const scale = Math.min(16, 1536 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  paint(new Pen(ctx, width));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const solid = (color: string) => new MeshStandardMaterial({ color, roughness: 0.88 });

function add(
  parent: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  x = 0,
  y = 0,
  z = FACE,
): Mesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Hace que una impresión aparezca renglón por renglón, de izquierda a derecha. */
function writable(material: MeshStandardMaterial, rows: number): { value: number } {
  const written = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEscrito = written;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uEscrito;')
      .replace(
        '#include <map_fragment>',
        `float renglon = floor((1.0 - vMapUv.y) * ${rows.toFixed(1)});
        if (vMapUv.x > (uEscrito * ${(rows + 1.6).toFixed(1)} - renglon) / 1.6) discard;
        #include <map_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `renglones-${rows}`;
  return written;
}

const ink = (map: CanvasTexture) =>
  new MeshStandardMaterial({ map, roughness: 0.9, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/** Impresión directa sobre una superficie. */
function print(parent: Group, x: number, y: number, w: number, h: number, z: number, paint: (pen: Pen) => void): Mesh<BufferGeometry, MeshStandardMaterial> {
  const material = ink(texture(w, h, paint));
  const mesh = add(parent, new PlaneGeometry(w, h), material, x, y, z + 0.04);
  mesh.castShadow = false;
  return mesh;
}

function roundedRect(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const extrude = (shape: Shape, depth: number) => new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });

/** Tarjeta de cartulina con esquinas redondeadas e impresión encima. */
function card(parent: Group, x: number, y: number, w: number, h: number, thickness: number, color: string, paint: (pen: Pen) => void) {
  const group = new Group();
  group.position.set(x, y, FACE);
  add(group, extrude(roundedRect(w, h, 1.6), thickness), solid(color), 0, 0, 0);
  const printed = print(group, 0, 0, w, h, thickness, paint);
  parent.add(group);
  return { group, print: printed };
}

function polygon(radii: number[]): Shape {
  const s = new Shape();
  radii.forEach((r, i) => {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  });
  s.closePath();
  return s;
}

// --- Un dibujo por portfolio ---------------------------------------------------
// Cada uno devuelve sus grupos y cómo se ve en un avance `t` de 0 a 1.

interface Piece {
  groups: Group[];
  update(t: number): void;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const ease = (t: number) => 1 - (1 - t) ** 3;
/** Llega pasándose apenas, como algo que se apoya. */
const settle = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2);
const grow = (o: Object3D, t: number) => {
  o.visible = t > 0.001;
  o.scale.setScalar(Math.max(0.001, t));
};

function profile(rig: Rig, art: Art): Piece {
  const lid = new Group();
  const lines = [15.8, 7.8, -0.3, -8.3, -16.3, -24.3];
  const form = print(lid, -51.5, -4, 85, 60, FACE, (pen) => {
    pen.tag(art.example, 78, 6.2, 2.7, INK, ROSE);
    art.fields.forEach(([label, value], i) => {
      const y = 26 - lines[i] - 1.7;
      pen.text(label, 7.6, y, 3.1, MUTED, 600, 'left', 24);
      pen.text(value, 33.5, y, 4.1, INK, 700, 'left', 43);
    });
  });
  const written = writable(form.material, 7.5);

  const base = new Group();
  // La ficha en blanco ya está puesta: cabe entre las tapas cerradas.
  const sheet = card(base, 51.6, -5.2, 88, 54, 0.4, '#ffffff', (pen) => {
    pen.text(art.name, 6, 13, 6, INK, 700, 'left', 44);
    pen.text(art.role, 6, 19.6, 3.8, RED, 700, 'left', 44);
    [40, 45, 34].forEach((w, i) => pen.bar(6, 26 + i * 4.2, w, 1.5, GREY));
    [15, 11, 17].forEach((w, i, all) => pen.bar(6 + all.slice(0, i).reduce((a, b) => a + b + 1.8, 0), 42.5, w, 5, ROSE));
  });
  const summary = writable(sheet.print.material, 6);
  const photo = card(base, 79, -4.2, 27, 35, 0.9, ROSE, (pen) => {
    // Silueta genérica: no representa a nadie.
    pen.draw((ctx) => {
      ctx.beginPath();
      ctx.roundRect(0, 0, 27, 35, 1.6);
      ctx.clip();
      ctx.fillStyle = CORAL;
      ctx.beginPath();
      ctx.arc(13.5, 14, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(13.5, 35.5, 11, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }).group;

  rig.node('p1_tapa_marco').add(lid);
  rig.node('portfolio_1_marco').add(base);
  return {
    groups: [lid, base],
    update(t) {
      written.value = part(t, 0, 0.7);
      summary.value = part(t, 0.35, 0.95);
      const drop = part(t, 0.5, 0.95);
      photo.visible = drop > 0;
      photo.position.z = FACE + 0.45 + 26 * (1 - ease(drop));
      photo.rotation.z = -0.035 - 0.3 * (1 - ease(drop));
      photo.scale.setScalar(0.55 + 0.45 * ease(drop));
    },
  };
}

function resume(rig: Rig, art: Art): Piece {
  const group = new Group();
  const w = 72;
  const h = 102;
  const rows = 40;
  /** Borde del pliegue por donde sale la hoja. */
  const slit = -17;
  const geometry = new PlaneGeometry(w, h, 1, rows);
  const p = geometry.getAttribute('position');
  const rest = Float32Array.from({ length: p.count }, (_, i) => p.getY(i));
  const map = texture(w, h, (pen) => {
    pen.tag(art.example, 67, 9.5, 3.4, WINE, ROSE);
    pen.text(art.name, 7, 18.5, 7, INK, 800, 'left', 58);
    pen.text(art.role, 7, 25, 4.2, RED, 800);
    pen.text(art.experience, 7, 36, 4.4, INK, 700);
    [0, 1].forEach((i) => {
      const y = 40.5 + i * 14;
      pen.bar(7, y, 30, 1.9, INK);
      pen.bar(7, y + 4, 56 - i * 6, 1.4, GREY);
      pen.bar(7, y + 7.2, 48 + i * 6, 1.4, GREY);
    });
    pen.text(art.skills, 7, 74.5, 4.4, INK, 700);
    [18, 14, 22].forEach((bw, i, all) => pen.bar(7 + all.slice(0, i).reduce((a, b) => a + b + 2, 0), 78.5, bw, 5.4, ROSE));
    [16, 24].forEach((bw, i) => pen.bar(7 + i * 18, 86, bw, 5.4, ROSE));
  });
  const paper = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, side: DoubleSide });
  const sheet = new Group();
  sheet.rotation.z = 0.03;
  add(sheet, geometry, paper, 0, 0, 0);
  const text = add(sheet, geometry, ink(map), 0, 0, 0);
  text.castShadow = false;
  const written = writable(text.material, 9);
  group.add(sheet);
  rig.node('portfolio_2_marco').add(group);

  let last = -1;
  return {
    groups: [group],
    update(t) {
      written.value = part(t, 0.4, 1);
      const out = ease(part(t, 0, 0.6));
      sheet.visible = out > 0.01;
      if (out === last) return;
      last = out;
      for (let i = 0; i < p.count; i++) {
        // Sale del pliegue hacia arriba; lo que aún no salió queda recogido en el borde.
        const y = Math.max(slit, rest[i] + 35 - (1 - out) * (h + 2));
        const along = clamp((y - slit) / h);
        const curve = 0.6 + 8.2 * Math.sin(Math.min(1, along * 1.25) * Math.PI * 0.5) ** 1.6 + 22 * Math.max(0, along - 0.7) ** 2;
        // Mientras sale, el papel se arquea.
        const bend = 11 * (1 - out) * Math.sin(Math.min(1, along / Math.max(0.05, out)) * Math.PI);
        p.setXYZ(i, p.getX(i), y, FACE + curve + bend);
      }
      p.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    },
  };
}

function jobs(rig: Rig, art: Art): Piece {
  const group = new Group();
  const fit = [0.62, 0.92, 0.45];
  const lift = [2.5, 8.5, 3];
  // Las tarjetas esperan apoyadas en los tres marcos grabados y desde ahí se levantan.
  const cards = art.jobs.map((job, i) => {
    const c = card(group, (i - 1) * 28 - (i === 1 ? 1.5 : 0), -73.5, 21.5, 37, 0.7, '#ffffff', (pen) => {
      pen.text(job, 2.4, 6.6, 3.5, INK, 700, 'left', 17.4);
      pen.bar(2.4, 9.6, 12, 1.3, GREY);
      pen.bar(2.4, 13, 16.5, 1.1, GREY);
      pen.bar(2.4, 15.6, 14, 1.1, GREY);
      pen.bar(2.4, 18.2, 15.5, 1.1, GREY);
      pen.text(art.fit, 2.4, 30, 2.7, MUTED, 600, 'left', 16);
      pen.bar(2.4, 31.8, 16.7, 2, ROSE);
    }).group;
    const width = 16.7 * fit[i];
    const bar = add(c, extrude(roundedRect(width, 2, 0.98), 0.16).translate(width / 2, 0, 0), solid(RED), 2.4 - 10.75, 18.5 - 32.8, 0.72);
    bar.castShadow = false;
    return { c, bar };
  });
  print(group, 0, -47.6, 78, 6, FACE, (pen) => pen.tag(art.example, 77, 4.2, 2.7, WINE, ROSE));
  rig.node('p3_inferior_marco').add(group);
  return {
    groups: [group],
    update(t) {
      cards.forEach(({ c, bar }, i) => {
        const order = [0, 0.24, 0.12][i];
        const up = settle(part(t, order, order + 0.5));
        c.position.z = FACE + 0.05 + lift[i] * up;
        c.rotation.x = -0.05 * up;
        const filled = ease(part(t, order + 0.35, order + 0.76));
        bar.visible = filled > 0.001;
        bar.scale.x = Math.max(0.001, filled);
      });
    },
  };
}

function fitness(rig: Rig, art: Art): Piece {
  const group = new Group();
  const x = -16;
  add(group, extrude(polygon(Array(6).fill(20.5)), 0.7), solid(ROSE), x, 0);
  // Las seis competencias, como en Job Fitness.
  const net = print(group, x, 0, 42, 42, FACE + 0.7, (pen) =>
    pen.draw((ctx) => {
      ctx.translate(21, 21);
      ctx.strokeStyle = 'rgba(71, 14, 8, 0.28)';
      ctx.lineWidth = 0.28;
      for (const r of [20.4, 13.6, 6.8]) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r, Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r);
        ctx.closePath();
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos((i * Math.PI) / 3 + Math.PI / 6) * 20.4, Math.sin((i * Math.PI) / 3 + Math.PI / 6) * 20.4);
        ctx.stroke();
      }
    }),
  );
  const goal = add(group, extrude(polygon([17, 14, 17.5, 13, 16, 15]), 0.8), solid('#ffffff'), x, 0, FACE + 0.75);
  const you = add(group, extrude(polygon([13, 12.5, 9.5, 11, 14, 8.5]), 0.9), solid(RED), x, 0, FACE + 1.55);
  const key = print(group, 22.5, 0, 31, 42, FACE, (pen) => {
    pen.bar(1, 11, 4, 4, RED);
    pen.text(art.you, 7, 14.5, 3.6, '#ffffff', 700, 'left', 23);
    pen.bar(1, 19, 4, 4, '#ffffff');
    pen.text(art.goal, 7, 22.5, 3.6, '#ffffff', 700, 'left', 23);
    pen.tag(art.example, 1 + 3 * 1.4 + art.example.length * 1.62, 33, 2.9, INK, ROSE);
  });
  const drawn = writable(net.material, 3);
  const written = writable(key.material, 5);
  rig.node('portfolio_4_marco').add(group);
  return {
    groups: [group],
    update(t) {
      drawn.value = part(t, 0, 0.4);
      const a = settle(part(t, 0.15, 0.65));
      const b = settle(part(t, 0.38, 0.9));
      grow(goal, a);
      grow(you, b);
      goal.rotation.z = -0.7 * (1 - a);
      you.rotation.z = 0.9 * (1 - b);
      written.value = part(t, 0.45, 1);
    },
  };
}

function market(rig: Rig, art: Art): Piece {
  const base = new Group();
  const points = [
    [-36, -19], [-27, -14.5], [-18, -17], [-8, -7], [2, -9.5], [12, 1], [22, -0.5], [34, 12.5],
  ].map(([x, y]) => new Vector3(x, y, 0));
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.25);
  const steps = 96;
  const sides = 8;
  const line = add(base, new TubeGeometry(curve, steps, 0.75, sides), solid(RED), 0, 0, FACE + 0.7);
  const tip = add(base, new SphereGeometry(2.3, 24, 16), solid(RED), 34, 12.5, FACE + 1);
  const title = print(base, 0, 28.6, 76, 9, FACE, (pen) => {
    pen.text(art.demand, 0.4, 6.4, 5, WINE, 700);
    pen.tag(art.example, 64, 6, 2.9, WINE, '#ffffff');
  });
  const heading = writable(title.material, 1);

  const left = new Group();
  print(left, -73.5, 19.5, 29, 9, FACE, (pen) => pen.text(art.sectors, 2.4, 6, 4, WINE, 700, 'left', 24));
  const bars = [21, 29, 38, 16].map((h, i) =>
    add(left, new BoxGeometry(4.4, h, 1.4).translate(0, h / 2, 0), solid(i === 2 ? RED : CORAL), -82.8 + i * 6.2, -30, FACE + 0.7),
  );

  const right = new Group();
  const list = print(right, 73.5, -4, 29, 58, FACE, (pen) => {
    pen.text(art.wanted, 2.4, 11.6, 4, WINE, 700, 'left', 24);
    art.wantedList.forEach((item, i) => {
      const y = 22 + i * 12;
      pen.bar(2.4, y - 2.6, 2.4, 2.4, RED);
      pen.text(item, 6.6, y, 3.5, WINE, 600, 'left', 20);
      pen.bar(2.4, y + 2.6, 24 - i * 5, 1.5, CORAL);
    });
  });
  const written = writable(list.material, 5);
  rig.node('portfolio_5_marco').add(base);
  rig.node('p5_izquierda_marco').add(left);
  rig.node('p5_derecha_marco').add(right);
  return {
    groups: [base, left, right],
    update(t) {
      heading.value = part(t, 0, 0.25);
      const traced = part(t, 0.08, 0.8);
      const n = Math.round(traced * steps);
      line.visible = tip.visible = n > 0;
      line.geometry.setDrawRange(0, n * sides * 6);
      // El punto va en la punta de la línea mientras se traza.
      const at = curve.getPointAt(n / steps);
      tip.position.set(at.x, at.y, FACE + 1);
      tip.scale.setScalar(0.55 + 0.45 * settle(part(t, 0.72, 0.95)));
      bars.forEach((bar, i) => {
        const up = settle(part(t, 0.1 + i * 0.1, 0.55 + i * 0.1));
        bar.visible = up > 0.001;
        bar.scale.y = Math.max(0.001, up);
      });
      written.value = part(t, 0.35, 1);
    },
  };
}

export class Content {
  private readonly last: number[] = [];

  static async create(rig: Rig, art: Art): Promise<Content> {
    const pieces: Piece[] = [];
    for (const build of [profile, resume, jobs, fitness, market]) {
      pieces.push(build(rig, art));
      await breathe();
    }
    return new Content(pieces);
  }

  private constructor(private readonly pieces: Piece[]) {
    // Son añadidos: no cambian de material con el resto del modelo.
    for (const g of this.pieces.flatMap((p) => p.groups))
      g.traverse((o) => {
        o.userData.fijo = true;
        o.layers.set(LAYER_BACK);
      });
    this.pieces.forEach((_, i) => this.set(i + 1, 0, false));
  }

  /** `t` compone el contenido; `open` es falso con el portfolio plegado, y entonces no se dibuja. */
  set(portfolio: number, t: number, open: boolean): void {
    const i = portfolio - 1;
    const { groups, update } = this.pieces[i];
    for (const g of groups) g.visible = open;
    if (this.last[i] === t) return;
    this.last[i] = t;
    update(t);
  }

  /** Texturas propias, para subirlas a la tarjeta gráfica antes de que hagan falta. */
  textures(): Texture[] {
    const list = new Set<Texture>();
    for (const g of this.pieces.flatMap((p) => p.groups))
      g.traverse((o) => {
        const map = o instanceof Mesh && (o.material as MeshStandardMaterial).map;
        if (map) list.add(map);
      });
    return [...list];
  }
}
