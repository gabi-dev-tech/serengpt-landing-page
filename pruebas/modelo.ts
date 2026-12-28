import {
  DirectionalLight,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Joints, flapId, outId } from '../src/scene/joints';
import { maskMaterial, previewMaterials } from '../src/scene/materials';
import { PREVIEW_POSE, progressForLift } from '../src/scene/path';
import { loadRig, type Rig } from '../src/scene/rig';
import { assembly } from '../src/scene/spec';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('lienzo');
const stage = $('escena');
const params = new URLSearchParams(location.search);
const still = params.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
// Neutral conserva los colores de la marca; ACES los vira a naranja.
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const scene = new Scene();
const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
pmrem.dispose();

const key = new DirectionalLight('#fff1e0', 2.4);
key.position.set(-2.5, 5, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 5;
key.shadow.normalBias = 0.01;
Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 12 });
scene.add(key);

const floor = new Mesh(new PlaneGeometry(20, 20), new ShadowMaterial({ opacity: 0.16 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const camera = new PerspectiveCamera(28, 1, 0.05, 60);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !still;
controls.minDistance = 1.2;
controls.maxDistance = 14;

const joints = new Joints();
let rig: Rig;
let selected = 1;
let dirty = true;

// --- Vistas -----------------------------------------------------------------

type View = { label: string; from: [number, number, number]; to: [number, number, number]; pose: () => void };

const closeAll = () => {
  for (const id of joints.all.keys()) joints.setTarget(id, 0);
  joints.setTarget('cierre', assembly.cierre.bloqueado);
};
const openCase = () => {
  closeAll();
  joints.setTarget('cierre', 0);
  joints.setTarget('tapa', assembly.bisagra.abierta);
};
const takeOut = (id: number, open: number) => {
  openCase();
  joints.setTarget(outId(id), 1);
  for (const s of assembly.portfolios.find((p) => p.id === id)!.solapas) joints.setTarget(flapId(id, s.id), open);
};

const views: Record<string, View> = {
  cerrado: { label: 'Cerrado', from: [-1.9, 1.75, 4.1], to: [0, 0.52, 0], pose: closeAll },
  abierto: { label: 'Abierto', from: [-1.9, 2.5, 4.5], to: [0, 0.85, -0.1], pose: openCase },
  ranuras: {
    label: 'En sus ranuras',
    from: [-1.9, 2.5, 4.5],
    to: [0, 0.85, -0.1],
    pose: () => {
      openCase();
      assembly.portfolios.forEach((p, i) => joints.setTarget(outId(p.id), progressForLift(8 + i * 13)));
    },
  },
  medio: { label: 'A medio abrir', from: [-1.5, 2.3, 6.2], to: [0, 1, 1.2], pose: () => takeOut(selected, 95) },
  desplegado: { label: 'Desplegado', from: [-0.6, 1.5, 7.4], to: [0, 1.05, 1.2], pose: () => takeOut(selected, 180) },
  trasera: { label: 'Trasera', from: [-1.9, 1.75, -4.1], to: [0, 0.52, 0], pose: closeAll },
};

let current = params.get('vista') ?? 'cerrado';
const cameraGoal = { from: new Vector3(), to: new Vector3(), active: false };

function show(name: string): void {
  current = views[name] ? name : 'cerrado';
  const view = views[current];
  // En pantallas altas la cámara se aleja para que entre todo el ancho.
  const back = Math.max(1, 1.15 / Math.max(0.5, camera.aspect));
  cameraGoal.to.fromArray(view.to);
  cameraGoal.from.fromArray(view.from).sub(cameraGoal.to).multiplyScalar(back).add(cameraGoal.to);
  cameraGoal.active = true;
  view.pose();
  syncPanel();
  wake();
}

controls.addEventListener('start', () => (cameraGoal.active = false));
controls.addEventListener('change', () => wake());

// --- Panel ------------------------------------------------------------------

const rows = new Map<string, { row: HTMLElement; input: HTMLInputElement; output: HTMLOutputElement }>();

function slider(id: string, label: string, max: number, unit: string): HTMLElement {
  const row = document.createElement('label');
  row.className = 'control';
  const text = document.createElement('span');
  text.textContent = label;
  const output = document.createElement('output');
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: '0', max: String(max), step: unit === '%' ? '0.01' : '1' });
  input.dataset.unit = unit;
  input.addEventListener('input', () => {
    joints.setTarget(id, Number(input.value));
    wake();
  });
  row.append(text, output, input);
  rows.set(id, { row, input, output });
  return row;
}

$('maletin').append(
  slider('cierre', 'Cierre (90° bloquea)', assembly.cierre.bloqueado, '°'),
  slider('tapa', 'Tapa', assembly.bisagra.abierta, '°'),
);

function buildPortfolio(): void {
  for (const id of [...rows.keys()]) if (id.startsWith('p')) rows.delete(id);
  const p = assembly.portfolios.find((x) => x.id === selected)!;
  $('solapas').replaceChildren(
    slider(outId(p.id), 'Salida', 1, '%'),
    ...p.solapas.map((s) => slider(flapId(p.id, s.id), `Solapa ${s.id}`, 180, '°')),
  );
}

for (const [name, view] of Object.entries(views)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = view.label;
  b.dataset.vista = name;
  b.addEventListener('click', () => show(name));
  $('vistas').append(b);
}
for (const p of assembly.portfolios) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = String(p.id);
  b.dataset.portfolio = String(p.id);
  b.setAttribute('aria-label', `Portfolio ${p.id}`);
  b.addEventListener('click', () => {
    selected = p.id;
    buildPortfolio();
    if (current === 'medio' || current === 'desplegado') show(current);
    else syncPanel();
  });
  $('pestanas').append(b);
}

function syncPanel(): void {
  for (const [id, r] of rows) r.input.value = String(joints.get(id).target);
  for (const b of $('vistas').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.vista === current));
  for (const b of $('pestanas').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.portfolio === String(selected)));
  readout();
}

function readout(): void {
  for (const [id, r] of rows) {
    const j = joints.get(id);
    const percent = r.input.dataset.unit === '%';
    r.output.textContent = percent ? `${Math.round(j.value * 100)} %` : `${Math.round(j.value)}°`;
    const [lo, hi] = joints.range(id);
    r.row.toggleAttribute('data-espera', j.target < lo - 0.01 || j.target > hi + 0.01);
  }
}

$<HTMLInputElement>('bloqueos').addEventListener('change', (e) => {
  joints.gated = (e.target as HTMLInputElement).checked;
  wake();
});

let normal: (name: string) => Material;
const mask = maskMaterial();
$<HTMLInputElement>('mascaras').addEventListener('change', (e) => {
  rig.setMaterials((e.target as HTMLInputElement).checked ? () => mask : normal);
  wake();
});

// --- Dibujo solo cuando algo cambia -------------------------------------------

let frame = 0;
let last = 0;
let drawing = false;
function wake(): void {
  dirty = true;
  delete document.documentElement.dataset.quieto;
  if (!frame && rig) {
    if (!drawing) last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

function tick(now: number): void {
  frame = 0;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  dirty = false;
  drawing = true;

  let moving = false;
  if (still) joints.snap();
  else moving = joints.step(dt);
  rig.apply(joints, () => PREVIEW_POSE);

  if (cameraGoal.active) {
    const k = still ? 1 : 1 - Math.exp(-dt * 5);
    camera.position.lerp(cameraGoal.from, k);
    controls.target.lerp(cameraGoal.to, k);
    if (camera.position.distanceTo(cameraGoal.from) < 0.002) cameraGoal.active = false;
  }
  const orbiting = controls.update();
  renderer.render(scene, camera);
  document.documentElement.dataset.cuadros = String(renderer.info.render.frame);
  readout();

  drawing = false;

  // `controls` puede haber pedido ya el siguiente cuadro: nunca se programan dos.
  if (moving || orbiting || cameraGoal.active || dirty) frame ||= requestAnimationFrame(tick);
  else document.documentElement.dataset.quieto = '';
}

new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = stage;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (rig) show(current);
}).observe(stage);

try {
  const chosen = Number(params.get('portfolio'));
  if (assembly.portfolios.some((p) => p.id === chosen)) selected = chosen;
  buildPortfolio();
  rig = await loadRig('/models/maletin.glb');
  normal = previewMaterials();
  rig.setMaterials(normal);
  scene.add(rig.root);
  camera.position.set(-2.6, 2.2, 5.4);
  if (params.has('mascaras')) $<HTMLInputElement>('mascaras').click();
  show(current);
  const triangles = rig.meshes().reduce((n, m) => n + (m.geometry.index?.count ?? 0) / 3, 0);
  $('estado').textContent = `${rig.meshes().length} piezas, ${Math.round(triangles).toLocaleString('es')} triángulos`;
} catch (error) {
  console.error(error);
  $('estado').textContent = 'No se pudo cargar el modelo. Ejecuta «npm run build:model» y recarga la página.';
}
