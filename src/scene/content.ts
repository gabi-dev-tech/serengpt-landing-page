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
} from 'three';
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

function texture(width: number, height: number, paint: (pen: Pen) => void, paper?: string): CanvasTexture {
  const scale = Math.min(16, 1536 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  if (paper) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
  }
  paint(new Pen(ctx, width));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const solid = (color: string) => new MeshStandardMaterial({ color, roughness: 0.88 });

function add(parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = FACE): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Impresión directa sobre una superficie. */
function print(parent: Group, x: number, y: number, w: number, h: number, z: number, paint: (pen: Pen) => void): Mesh {
  const material = new MeshStandardMaterial({
    map: texture(w, h, paint),
    roughness: 0.9,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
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
function card(parent: Group, x: number, y: number, w: number, h: number, thickness: number, color: string, paint: (pen: Pen) => void): Group {
  const group = new Group();
  group.position.set(x, y, FACE);
  add(group, extrude(roundedRect(w, h, 1.6), thickness), solid(color), 0, 0, 0);
  print(group, 0, 0, w, h, thickness, paint);
  parent.add(group);
  return group;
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

function profile(rig: Rig, art: Art): Group[] {
  const lid = new Group();
  const lines = [15.8, 7.8, -0.3, -8.3, -16.3, -24.3];
  print(lid, -51.5, -4, 85, 60, FACE, (pen) => {
    pen.tag(art.example, 78, 6.2, 2.7, INK, ROSE);
    art.fields.forEach(([label, value], i) => {
      const y = 26 - lines[i] - 1.7;
      pen.text(label, 7.6, y, 3.1, MUTED, 600, 'left', 24);
      pen.text(value, 33.5, y, 4.1, INK, 700, 'left', 43);
    });
  });

  const base = new Group();
  card(base, 51.6, -5.2, 88, 54, 0.4, '#ffffff', (pen) => {
    pen.text(art.name, 6, 13, 6, INK, 700, 'left', 44);
    pen.text(art.role, 6, 19.6, 3.8, RED, 700, 'left', 44);
    [40, 45, 34].forEach((w, i) => pen.bar(6, 26 + i * 4.2, w, 1.5, GREY));
    [15, 11, 17].forEach((w, i, all) => pen.bar(6 + all.slice(0, i).reduce((a, b) => a + b + 1.8, 0), 42.5, w, 5, ROSE));
  });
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
  });
  photo.rotation.z = -0.035;
  photo.position.z = FACE + 0.45;

  rig.node('p1_tapa_marco').add(lid);
  rig.node('portfolio_1_marco').add(base);
  return [lid, base];
}

function resume(rig: Rig, art: Art): Group[] {
  const group = new Group();
  const w = 72;
  const h = 102;
  const geometry = new PlaneGeometry(w, h, 1, 32);
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // La hoja sale del sobre, pasa por encima de la bisagra y se curva apenas.
    const t = p.getY(i) / h + 0.5;
    p.setZ(i, 0.6 + 8.2 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) ** 1.6 + 2.2 * Math.max(0, t - 0.7) ** 2 * 10);
  }
  geometry.computeVertexNormals();
  const map = texture(
    w,
    h,
    (pen) => {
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
    },
    '#ffffff',
  );
  const sheet = add(group, geometry, new MeshStandardMaterial({ map, roughness: 0.92, side: DoubleSide }), 0, 35);
  sheet.rotation.z = 0.03;
  rig.node('portfolio_2_marco').add(group);
  return [group];
}

function jobs(rig: Rig, art: Art): Group[] {
  const group = new Group();
  const fit = [0.62, 0.92, 0.45];
  const lift = [2.5, 8.5, 3];
  art.jobs.forEach((job, i) => {
    const c = card(group, (i - 1) * 28 - (i === 1 ? 1.5 : 0), -73.5, 21.5, 37, 0.8, '#ffffff', (pen) => {
      pen.text(job, 2.4, 6.6, 3.5, INK, 700, 'left', 17.4);
      pen.bar(2.4, 9.6, 12, 1.3, GREY);
      pen.bar(2.4, 13, 16.5, 1.1, GREY);
      pen.bar(2.4, 15.6, 14, 1.1, GREY);
      pen.bar(2.4, 18.2, 15.5, 1.1, GREY);
      pen.text(art.fit, 2.4, 30, 2.7, MUTED, 600, 'left', 16);
      pen.bar(2.4, 31.8, 17.2, 2, ROSE);
      pen.bar(2.4, 31.8, 17.2 * fit[i], 2, RED);
    });
    c.position.z = FACE + lift[i];
    c.rotation.x = -0.05;
  });
  print(group, 0, -47.6, 78, 6, FACE, (pen) => pen.tag(art.example, 77, 4.2, 2.7, WINE, ROSE));
  rig.node('p3_inferior_marco').add(group);
  return [group];
}

function fitness(rig: Rig, art: Art): Group[] {
  const group = new Group();
  const x = -16;
  add(group, extrude(polygon(Array(6).fill(20.5)), 0.7), solid(ROSE), x, 0);
  // Las seis competencias, como en Job Fitness.
  print(group, x, 0, 42, 42, FACE + 0.7, (pen) =>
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
  add(group, extrude(polygon([17, 14, 17.5, 13, 16, 15]), 0.8), solid('#ffffff'), x, 0, FACE + 0.75);
  add(group, extrude(polygon([13, 12.5, 9.5, 11, 14, 8.5]), 0.9), solid(RED), x, 0, FACE + 1.55);
  print(group, 22.5, 0, 31, 42, FACE, (pen) => {
    pen.bar(1, 11, 4, 4, RED);
    pen.text(art.you, 7, 14.5, 3.6, '#ffffff', 700, 'left', 23);
    pen.bar(1, 19, 4, 4, '#ffffff');
    pen.text(art.goal, 7, 22.5, 3.6, '#ffffff', 700, 'left', 23);
    pen.tag(art.example, 1 + 3 * 1.4 + art.example.length * 1.62, 33, 2.9, INK, ROSE);
  });
  rig.node('portfolio_4_marco').add(group);
  return [group];
}

function market(rig: Rig, art: Art): Group[] {
  const base = new Group();
  const points = [
    [-36, -19], [-27, -14.5], [-18, -17], [-8, -7], [2, -9.5], [12, 1], [22, -0.5], [34, 12.5],
  ].map(([x, y]) => new Vector3(x, y, 0));
  const line = new CatmullRomCurve3(points, false, 'catmullrom', 0.25);
  add(base, new TubeGeometry(line, 96, 0.75, 8), solid(RED), 0, 0, FACE + 0.7);
  add(base, new SphereGeometry(2.3, 24, 16), solid(RED), 34, 12.5, FACE + 1);
  print(base, 0, 28.6, 76, 9, FACE, (pen) => {
    pen.text(art.demand, 0.4, 6.4, 5, WINE, 700);
    pen.tag(art.example, 64, 6, 2.9, WINE, '#ffffff');
  });

  const left = new Group();
  print(left, -73.5, 19.5, 29, 9, FACE, (pen) => pen.text(art.sectors, 2.4, 6, 4, WINE, 700, 'left', 24));
  const heights = [21, 29, 38, 16];
  heights.forEach((h, i) =>
    add(left, new BoxGeometry(4.4, h, 1.4), solid(i === 2 ? RED : CORAL), -82.8 + i * 6.2, -30 + h / 2, FACE + 0.7),
  );

  const right = new Group();
  print(right, 73.5, -4, 29, 58, FACE, (pen) => {
    pen.text(art.wanted, 2.4, 11.6, 4, WINE, 700, 'left', 24);
    art.wantedList.forEach((item, i) => {
      const y = 22 + i * 12;
      pen.bar(2.4, y - 2.6, 2.4, 2.4, RED);
      pen.text(item, 6.6, y, 3.5, WINE, 600, 'left', 20);
      pen.bar(2.4, y + 2.6, 24 - i * 5, 1.5, CORAL);
    });
  });
  rig.node('portfolio_5_marco').add(base);
  rig.node('p5_izquierda_marco').add(left);
  rig.node('p5_derecha_marco').add(right);
  return [base, left, right];
}

export class Content {
  private readonly groups: Group[][];

  constructor(rig: Rig, art: Art) {
    this.groups = [profile, resume, jobs, fitness, market].map((build) => build(rig, art));
    // Son añadidos: no cambian de material con el resto del modelo.
    for (const g of this.groups.flat())
      g.traverse((o) => {
        o.userData.fijo = true;
      });
    this.show();
  }

  /** Muestra solo el contenido del portfolio abierto. Plegado, quedaría atrapado entre las solapas. */
  show(portfolio?: number): void {
    this.groups.forEach((list, i) => list.forEach((g) => (g.visible = i + 1 === portfolio)));
  }
}
