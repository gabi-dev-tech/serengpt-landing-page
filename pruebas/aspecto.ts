import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sections } from '../src/scene/sections';
import { Stage } from '../src/scene/stage';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('lienzo');
const params = new URLSearchParams(location.search);

const stage = new Stage(canvas);
const controls = new OrbitControls(stage.camera, canvas);
controls.enableDamping = false;

let frame = 0;
const draw = () => {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    stage.render();
    document.documentElement.dataset.listo = String(stage.section.id);
  });
};

function show(id: number): void {
  const section = sections.find((s) => s.id === id) ?? sections[0];
  delete document.documentElement.dataset.listo;
  document.body.style.setProperty('--fondo', section.background);
  document.body.style.setProperty('--texto', section.text);
  $('nombre').textContent = `${section.id}. ${section.name}`;
  for (const b of $('secciones').children) b.setAttribute('aria-current', String(b.textContent === String(section.id)));
  stage.setSection(section);
  stage.joints.snap();
  controls.target.set(...section.camera.to);
  // Acercamiento para revisar el material: ?zoom=3
  stage.camera.zoom = Number(params.get('zoom') ?? 1);
  if (params.has('mira')) controls.target.set(...(params.get('mira')!.split(',').map(Number) as [number, number, number]));
  stage.camera.updateProjectionMatrix();
  controls.update();
  draw();
}

for (const s of sections) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = String(s.id);
  b.setAttribute('aria-label', s.name);
  b.addEventListener('click', () => show(s.id));
  $('secciones').append(b);
}

try {
  await stage.load('/models/maletin.glb');
  controls.addEventListener('change', draw);
  addEventListener('resize', () => {
    stage.resize(innerWidth, innerHeight);
    draw();
  });
  addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step) show(((stage.section.id - 1 + step + sections.length) % sections.length) + 1);
  });
  stage.resize(innerWidth, innerHeight);
  show(Number(params.get('seccion') ?? 1));
} catch (error) {
  console.error(error);
  $('nombre').textContent = 'No se pudo cargar el modelo. Ejecuta «npm run build:model» y recarga la página.';
}
