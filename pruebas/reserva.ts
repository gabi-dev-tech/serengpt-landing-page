// Dibuja cada sección con la escena real, recorta lo que sobra y guarda las imágenes en public/.
// El guardado lo hace el servidor de desarrollo (ver vite.config.ts).
import type { Area } from '../src/page/area';
import { languages, type Language } from '../src/config';
import en from '../src/i18n/en.json';
import es from '../src/i18n/es.json';
import fr from '../src/i18n/fr.json';
import { Content, type Art } from '../src/scene/content';
import { applyShot, tallShot, wideShot } from '../src/scene/framing';
import { contentId } from '../src/scene/joints';
import { sections, type SectionScene } from '../src/scene/sections';
import { assembly } from '../src/scene/spec';
import { Stage } from '../src/scene/stage';
import { applyScore, readingX } from '../src/sections/score';
import { blueprint } from './plano';

const button = document.getElementById('generar') as HTMLButtonElement;
const drawingButton = document.getElementById('generar-plano') as HTMLButtonElement;
const status = document.getElementById('estado')!;
const samples = document.getElementById('muestras')!;
const texts = { es, fr, en };
const art = { es: es.art, fr: fr.art, en: en.art } as unknown as Record<Language, Art>;

/** Encuadre de 16:9 y margen que se dibuja alrededor, para pantallas de otra proporción. */
const FRAME = { width: 1600, height: 900 };
const AROUND = 0.3;
/** Lienzo cuadrado de la versión vertical, con el objeto en el centro. */
const SQUARE = 1800;
const OBJECT: Area = { left: 550, top: 550, right: 1250, bottom: 1250 };
const QUALITY = 0.6;
/** Las horizontales se guardan un poco más chicas de lo que se dibujan: el tejido queda más limpio y pesan menos. */
const REDUCE = 0.8;
/** Medida que esperan los chats y las redes. */
const SHARE = { width: 1200, height: 630 };
const ICON = 180;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Caja de los píxeles que tapan más que `alpha`. */
function bounds(source: HTMLCanvasElement, alpha: number): Box {
  const { width, height } = source;
  const { data } = source.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > alpha) {
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
      }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function crop(source: HTMLCanvasElement, box: Box, scale = 1): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.round(box.width * scale);
  out.height = Math.round(box.height * scale);
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, out.width, out.height);
  return out;
}

/** Desvanece los bordes: la sombra no termina en una línea recta. */
function feather(image: HTMLCanvasElement, margin: number): void {
  const ctx = image.getContext('2d')!;
  ctx.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [[image.width, 0], [0, image.height]]) {
    const g = ctx.createLinearGradient(0, 0, x, y);
    const m = margin / (x || y);
    for (const [at, a] of [[0, 0], [m, 1], [1 - m, 1], [1, 0]]) g.addColorStop(at, `rgba(0,0,0,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, image.width, image.height);
  }
}

async function save(file: string, body: Blob): Promise<void> {
  const answer = await fetch(`/__imagenes/${file}`, { method: 'POST', body });
  if (!answer.ok) throw new Error(`${file}: ${answer.status} ${await answer.text()}`);
}

async function publish(file: string, image: HTMLCanvasElement, section: SectionScene, type = 'image/webp', quality = QUALITY): Promise<number> {
  const blob = await new Promise<Blob>((done) => image.toBlob((b) => done(b!), type, quality));
  await save(file, blob);
  const item = document.createElement('li');
  item.style.setProperty('--fondo', section.background);
  item.style.setProperty('--texto', section.text);
  const picture = new Image();
  picture.src = URL.createObjectURL(blob);
  picture.alt = '';
  item.append(picture, `${file}, ${Math.round(blob.size / 1024)} KB`);
  samples.append(item);
  return blob.size;
}

async function picture(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

/** Imagen para compartir: la portada, con el maletín más cerca para que se vea bien en una miniatura. */
async function share(language: Language, briefcase: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const { width, height } = SHARE;
  const margin = 64;
  const out = document.createElement('canvas');
  Object.assign(out, SHARE);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = sections[0].background;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  const box = bounds(briefcase, 235);
  const scale = 400 / box.height;
  ctx.drawImage(
    briefcase,
    width - margin - (box.x + box.width) * scale,
    height / 2 - (box.y + box.height / 2) * scale,
    briefcase.width * scale,
    briefcase.height * scale,
  );
  const lines = texts[language].sections.home.title[0];
  const setSize = (size: number) => {
    ctx.font = `500 ${size}px Manrope`;
    ctx.letterSpacing = `${-0.04 * size}px`;
  };
  setSize(100);
  const size = Math.min(128, (100 * 560) / Math.max(...lines.map((line) => ctx.measureText(line).width)));
  setSize(size);
  ctx.fillStyle = sections[0].text;
  lines.forEach((line, i) => ctx.fillText(line, margin - size * 0.03, height - margin - (lines.length - 1 - i) * size));
  // El logo trae el nombre en blanco; sobre este fondo va en tinta.
  const svg = (await (await fetch('/marca/logo.svg')).text()).replace(/fill="#(fff|ffffff)"/g, `fill="${sections[0].text}"`);
  const logo = await picture(`data:image/svg+xml,${encodeURIComponent(svg)}`);
  ctx.drawImage(logo, margin, 52, 230, (230 * logo.naturalHeight) / logo.naturalWidth);
  return out;
}

/** Icono para la pantalla de inicio del teléfono: el símbolo en blanco sobre el rojo de la marca. */
async function icon(): Promise<HTMLCanvasElement> {
  const svg = (await (await fetch('/favicon.svg')).text()).replace('#e44230', '#ffffff').replace('<svg ', '<svg width="650" height="650" ');
  const symbol = await picture(`data:image/svg+xml,${encodeURIComponent(svg)}`);
  const out = document.createElement('canvas');
  out.width = out.height = ICON;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = sections[2].background;
  ctx.fillRect(0, 0, ICON, ICON);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(symbol, ICON * 0.18, ICON * 0.18, ICON * 0.64, ICON * 0.64);
  return out;
}

/** Dibujo a línea del maletín para la carga. Hay que rehacerlo si cambia el modelo o la cámara de la portada. */
async function generateBlueprint(): Promise<void> {
  status.textContent = 'Dibujo de la carga…';
  await new Promise((next) => setTimeout(next));
  const stage = new Stage(document.createElement('canvas'));
  await stage.load('/models/maletin.glb');
  const plan = blueprint(stage);
  const text = JSON.stringify(plan);
  await save('plano.json', new Blob([text]));
  stage.renderer.dispose();
  stage.renderer.forceContextLoss();
  status.textContent = `Dibujo guardado: ${plan.strokes.length} trazos, ${Math.round(text.length / 1024)} KB.`;
}

async function generate(): Promise<void> {
  await generateBlueprint();
  samples.replaceChildren();
  const placement: Record<number, number[]> = {};
  let files = 0;
  let bytes = 0;
  await Promise.all([500, 600, 700].map((weight) => document.fonts.load(`${weight} 16px Manrope`)));
  for (const language of languages) {
    const canvas = document.createElement('canvas');
    const stage = new Stage(canvas);
    await stage.load('/models/maletin.glb');
    const content = await Content.create(stage.rig, art[language]);
    const { joints, choreography, rig } = stage;
    /** Dibuja y copia: el lienzo de WebGL se borra solo al terminar el cuadro. */
    const shoot = () => {
      stage.render();
      return crop(canvas, { x: 0, y: 0, width: canvas.width, height: canvas.height });
    };

    for (const section of sections) {
      const { id, portfolio, camera } = section;
      if (!portfolio && language !== languages[0]) continue;
      status.textContent = `${language}, sección ${id}…`;
      await new Promise((next) => setTimeout(next));
      const folder = portfolio ? `${language}/` : '';
      const pose = (tall: boolean) => {
        choreography.tall = tall;
        applyScore(joints, readingX(id));
        joints.snap();
        choreography.place();
        for (const p of assembly.portfolios) content.set(p.id, joints.get(contentId(p.id)).value, p.id === portfolio?.id);
      };
      stage.mood = { from: section, to: section, t: 1 };

      // Horizontal: todo lo que se ve, con su lugar respecto al encuadre.
      pose(false);
      const { width, height } = FRAME;
      stage.resize(width * (1 + 2 * AROUND), height * (1 + 2 * AROUND), 1);
      stage.blur = section.case.blur ? 1 : 0;
      applyShot(stage.camera, wideShot(camera, width / height), width, height);
      stage.camera.setViewOffset(width, height, -width * AROUND, -height * AROUND, stage.width, stage.height);
      const full = shoot();
      const box = bounds(full, 1);
      placement[id] = [
        (box.x - full.width / 2) / width,
        (box.y - full.height / 2) / width,
        box.width / width,
        box.width / box.height,
      ].map((v) => Number(v.toFixed(4)));
      bytes += await publish(`reserva/${folder}${id}-ancha.webp`, crop(full, box, REDUCE), section);

      // Vertical: solo el objeto, para ponerlo debajo del texto. El maletín se va lejos, con su sombra.
      const usual = section.tall;
      if (portfolio) section.tall = { ...usual, case: [60, (usual?.case ?? section.case.position)[1], 0] };
      pose(true);
      section.tall = usual;
      stage.resize(SQUARE, SQUARE, 1);
      stage.blur = 0;
      const subject = portfolio ? rig.node(`portfolio_${portfolio.id}`) : rig.root;
      const view = { from: section.tall?.from ?? camera.from, to: camera.to };
      applyShot(stage.camera, tallShot(view, [subject], OBJECT, SQUARE, SQUARE), SQUARE, SQUARE);
      const square = shoot();
      const solid = bounds(square, 235);
      const margin = Math.round(Math.max(solid.width, solid.height) * 0.16);
      const around = { x: solid.x - margin, y: solid.y - margin, width: solid.width + 2 * margin, height: solid.height + 2 * margin };
      const tall = crop(square, around);
      feather(tall, margin * 0.9);
      bytes += await publish(`reserva/${folder}${id}-alta.webp`, tall, section);
      files += 2;

      if (id !== 1) continue;
      pose(false);
      stage.resize(SHARE.width, SHARE.height, 2);
      applyShot(stage.camera, wideShot(camera, SHARE.width / SHARE.height), SHARE.width, SHARE.height);
      const briefcase = shoot();
      for (const l of languages) await publish(`compartir/${l}.jpg`, await share(l, briefcase), section, 'image/jpeg', 0.88);
      await publish('apple-touch-icon.png', await icon(), section, 'image/png');
      files += languages.length + 1;
    }
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
  }
  await save('reserva.json', new Blob([JSON.stringify(placement)]));
  status.textContent = `${files} imágenes guardadas, ${Math.round(bytes / 1024)} KB en total.`;
}

const run = (work: () => Promise<void>) => async () => {
  button.disabled = drawingButton.disabled = true;
  try {
    await work();
    document.documentElement.dataset.listo = '';
  } catch (error) {
    console.error(error);
    status.textContent = `No se pudo: ${(error as Error).message}`;
  }
  button.disabled = drawingButton.disabled = false;
};
button.addEventListener('click', run(generate));
drawingButton.addEventListener('click', run(generateBlueprint));
