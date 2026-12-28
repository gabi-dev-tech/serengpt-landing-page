import { Drawing } from './drawing';
import { playIntro } from './intro';
import { freeArea } from './page/area';
import { FLAT, SLOW_KEY, STILL, type Mode } from './page/modes';
import type { Landing } from './scene/landing';
import { readingX } from './sections/reading';

const intro = playIntro();

const html = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>('.seccion')];
const headerButton = document.querySelector<HTMLAnchorElement>('[data-boton-cabecera]')!;
const defaultLink = headerButton.href;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const still = matchMedia(STILL);
const flat = matchMedia(FLAT);
let canvas = document.getElementById('lienzo') as HTMLCanvasElement;
let active = 0;
let shown = 0;

/** Colores instalados en la página y sección que manda en índice, enlaces y foco. */
function settle(base: number, current: number): void {
  if (base !== shown) {
    shown = base;
    document.body.dataset.activa = String(base);
    themeColor.content = getComputedStyle(document.body).getPropertyValue('--fondo').trim();
  }
  place = current;
  if (current === active) return;
  active = current;
  const section = sections[current - 1];
  for (const s of sections) s.classList.toggle('activa', s === section);
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.indice:not(.relevo *) [data-ir]')) {
    if (a.dataset.ir === String(current)) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
  // En cada herramienta, el botón de la cabecera lleva a su propia dirección.
  headerButton.href = section.dataset.enlace ?? defaultLink;
  // Cambiar de idioma conserva la sección.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-idioma]')) a.hash = current > 1 ? section.dataset.id! : '';
}

/** Al llegar con el teclado a algo de otra sección, la página va hasta ella. */
function followFocus(go: (section: number, target: HTMLElement) => void, signal: AbortSignal): void {
  document.getElementById('contenido')!.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as HTMLElement;
      const section = target.closest<HTMLElement>('.seccion');
      if (!section || target.matches('.ancla, .titulo') || section.classList.contains('activa')) return;
      go(Number(section.dataset.seccion), target);
    },
    { signal },
  );
}

// --- Dibujo de la carga --------------------------------------------------------------------

/** Se traza una sola vez: al entrar por la portada. */
let drawing: Drawing | undefined;

function startDrawing(isStill: boolean): void {
  if (drawing || !sceneWorks || active !== 1 || location.hash) {
    html.classList.remove('cargando');
    return;
  }
  const mine = (drawing = new Drawing(isStill));
  void intro.leaving.then(() => mine.begin(`${import.meta.env.BASE_URL}plano.json`));
}

/** Muestra la escena: a través del dibujo si lo hay, o con un fundido. */
async function reveal(landing: Landing): Promise<void> {
  if (!drawing?.alive) return canvas.classList.add('visible');
  landing.calm(true);
  await intro.leaving;
  await drawing.fill(canvas);
  landing.calm(false);
}

// --- Escena 3D ---------------------------------------------------------------------------
// Se pide una sola vez y la comparten los modos animado y quieto.

let scene: Promise<Landing | undefined> | undefined;
/** Falso cuando el equipo no puede con ella: quedan las imágenes de reserva. */
let sceneWorks = !html.classList.contains('sin-escena');
let losses = 0;
/** Lo que hace cada modo cuando la escena llega o vuelve. */
let onScene = (_: Landing) => {};

function giveUp(reason: unknown): void {
  if (!sceneWorks) return;
  console.warn('Sin escena 3D: se muestran imágenes fijas.', reason);
  sceneWorks = false;
  void scene?.then((l) => l?.dispose());
  void start();
}

function requestScene(): void {
  scene ??= (async () => {
    await intro.loaded;
    // El modelo se pide a la vez que el código que lo dibuja: el maletín aparece antes.
    const model = fetch(`${import.meta.env.BASE_URL}models/maletin.glb`).then((answer) => {
      if (!answer.ok) throw new Error(`El modelo no llegó: ${answer.status}`);
      return answer.arrayBuffer();
    });
    model.catch(() => {});
    const { createLanding } = await import('./scene/landing');
    const art = JSON.parse(document.getElementById('ilustraciones')!.textContent!);
    const landing = await createLanding(canvas, model, art);
    landing.onTrouble((what) => {
      if (what === 'perdida') return recover(landing);
      try {
        sessionStorage.setItem(SLOW_KEY, '1');
      } catch {
        // Sin almacenamiento, se volverá a medir en la próxima página.
      }
      giveUp('la tarjeta gráfica es demasiado lenta');
    });
    return landing;
  })().catch((error) => {
    giveUp(error);
    return undefined;
  });
  void scene.then((landing) => landing && sceneWorks && onScene(landing));
}

/** Los teléfonos sueltan la tarjeta gráfica al pasar mucho rato en segundo plano. Se rehace la escena, dos veces como máximo. */
function recover(lost: Landing): void {
  drawing?.drop();
  canvas.classList.remove('visible');
  lost.dispose();
  const again = () => {
    if (++losses > 2) return giveUp('la tarjeta gráfica se perdió varias veces');
    const fresh = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    scene = undefined;
    requestScene();
  };
  // Con la pestaña oculta no sirve de nada intentarlo.
  if (document.hidden) document.addEventListener('visibilitychange', () => setTimeout(again, 300), { once: true });
  else setTimeout(again, 300);
}

// --- Quieto: cada sección es un encuadre fijo con un fundido corto -------------------------

function startStill(): () => void {
  const off = new AbortController();
  const { signal } = off;
  let landing: Landing | undefined;
  let swap = 0;
  const show = () => {
    if (!landing) return;
    canvas.classList.remove('visible');
    clearTimeout(swap);
    swap = window.setTimeout(() => {
      landing!.jump(readingX(active));
      canvas.classList.add('visible');
      drawing?.drop();
    }, 160);
  };
  /** En vertical, las imágenes de reserva ocupan el hueco que deja el texto. */
  const fitImages = () => {
    for (const s of sections) {
      const { top, bottom } = freeArea(Number(s.dataset.seccion), innerWidth, innerHeight);
      s.style.setProperty('--hueco', `${Math.round(top)}px`);
      s.style.setProperty('--hueco-alto', `${Math.round(bottom - top)}px`);
    }
  };
  const read = () => {
    const n = centered();
    if (n === active && n === shown) return;
    settle(n, n);
    show();
  };
  let queued = 0;
  addEventListener('scroll', () => (queued ||= requestAnimationFrame(() => ((queued = 0), read()))), { passive: true, signal });
  addEventListener(
    'resize',
    () => {
      if (!sceneWorks) fitImages();
      landing?.layout();
      landing?.jump(readingX(active));
    },
    { signal },
  );
  followFocus((n) => sections[n - 1].scrollIntoView(), signal);
  read();
  if (sceneWorks) {
    onScene = (l) => {
      landing = l;
      l.fit();
      show();
    };
    startDrawing(true);
    requestScene();
  } else void document.fonts.ready.then(() => signal.aborted || fitImages());
  return () => {
    off.abort();
    clearTimeout(swap);
    canvas.classList.remove('visible');
  };
}

// --- Recorrido animado -------------------------------------------------------------------

function startJourney(): () => void {
  const off = new AbortController();
  const { signal } = off;
  let stop = () => {};
  void (async () => {
    const { Journey } = await import('./sections/journey');
    await document.fonts.ready;
    // Evaluar GSAP y medir los textos van en tareas separadas.
    await new Promise((next) => setTimeout(next));
    if (signal.aborted) return;
    const journey = new Journey(sections, { settle });
    stop = () => journey.stop();
    document.addEventListener(
      'click',
      (e) => {
        const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-ir], .cabecera-logo');
        if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        const n = Number(link.dataset.ir ?? 1);
        history.pushState(null, '', n > 1 ? link.hash : location.pathname + location.search);
        void journey.goTo(n);
      },
      { signal },
    );
    followFocus((n, target) => void journey.goTo(n, target), signal);
    onScene = (landing) => {
      landing.fit();
      journey.attach(landing);
      void reveal(landing);
    };
    startDrawing(false);
    requestScene();
  })().catch(giveUp);
  return () => {
    off.abort();
    stop();
    canvas.classList.remove('visible');
  };
}

// --- Plano: un documento normal, sin escena ------------------------------------------------

function startFlat(): () => void {
  const off = new AbortController();
  addEventListener('scroll', () => (place = centered()), { passive: true, signal: off.signal });
  return () => off.abort();
}

// --- Elección del modo ----------------------------------------------------------------------

let mode: Mode | undefined;
let stop = () => {};
/** Sección que se está viendo, en cualquier modo. */
let place = 1;
/** La misma, anotada al empezar un cambio de tamaño: enseguida el navegador mueve el scroll por su cuenta. */
let held = 0;
addEventListener('resize', () => {
  if (held) return;
  held = place;
  requestAnimationFrame(() => (held = 0));
});

/**
 * Hay quien lee con sus propios estilos, con más separación entre letras y palabras.
 * Los títulos se miden para llenar su hueco con la separación de la marca: con otra, se encimarían.
 */
function ownSpacing(): boolean {
  const { letterSpacing, fontSize } = getComputedStyle(document.querySelector('.titulo')!);
  return parseFloat(letterSpacing) / parseFloat(fontSize) > -0.025;
}

/** Sección que ocupa el centro de la pantalla. */
function centered(): number {
  const i = sections.findIndex((s) => s.getBoundingClientRect().bottom > innerHeight / 2);
  return i < 0 ? sections.length : i + 1;
}

function start(): void {
  const next: Mode = flat.matches || ownSpacing() ? 'plano' : still.matches || !sceneWorks ? 'quieto' : 'animado';
  html.classList.toggle('sin-escena', !sceneWorks);
  // Quieto con escena y quieto con imágenes no son lo mismo: se empieza de nuevo.
  if (next === mode && (sceneWorks || next !== 'quieto')) return;
  // Al cambiar de modo cambian los altos: hay que volver a la sección en la que se estaba, o a la del enlace.
  const planned = html.classList.contains('animado') === (next === 'animado') && html.classList.contains('js') === (next !== 'plano');
  const linked = Number(document.getElementById(location.hash.slice(1))?.closest<HTMLElement>('.seccion')?.dataset.seccion ?? 0);
  const section = mode ? (held || place) : planned ? 0 : linked;
  stop();
  drawing?.drop();
  onScene = () => {};
  mode = next;
  html.classList.toggle('js', next !== 'plano');
  html.classList.toggle('animado', next === 'animado');
  if (next !== 'animado') html.classList.remove('cargando');
  shown = active = 0;
  settle(1, 1);
  place = Math.max(1, section);
  if (section > 1) sections[section - 1].querySelector('.ancla')!.scrollIntoView({ behavior: 'instant' });
  stop = next === 'animado' ? startJourney() : next === 'quieto' ? startStill() : startFlat();
}

// La escena llega después del primer pintado. El título no la espera.
requestAnimationFrame(() =>
  setTimeout(() => {
    start();
    if (mode === 'plano') place = centered();
    // Girar el teléfono, ampliar la página o cambiar el ajuste de movimiento puede pedir otro modo.
    for (const query of [still, flat]) query.addEventListener('change', start);
    new ResizeObserver(() => ownSpacing() !== (mode === 'plano') && start()).observe(document.querySelector('.titulo')!);
  }),
);
