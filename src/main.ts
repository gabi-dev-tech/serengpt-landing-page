import { playIntro } from './intro';
import type { Landing } from './scene/landing';
import { readingX } from './sections/reading';

playIntro();

const html = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>('.seccion')];
const canvas = document.getElementById('lienzo') as HTMLCanvasElement;
const headerButton = document.querySelector<HTMLAnchorElement>('[data-boton-cabecera]')!;
const defaultLink = headerButton.href;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
/** Sin movimiento reducido, la página se recorre animada. */
const animated = html.classList.contains('animado');
let active = 0;
let shown = 0;

/** Colores instalados en la página y sección que manda en índice, enlaces y foco. */
function settle(base: number, current: number): void {
  if (base !== shown) {
    shown = base;
    document.body.dataset.activa = String(base);
    themeColor.content = getComputedStyle(document.body).getPropertyValue('--fondo').trim();
  }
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

const loadScene = async (): Promise<Landing> => {
  const { createLanding } = await import('./scene/landing');
  const art = JSON.parse(document.getElementById('ilustraciones')!.textContent!);
  return createLanding(canvas, `${import.meta.env.BASE_URL}models/maletin.glb`, art);
};

const failed = (error: unknown) => {
  console.warn('La escena 3D no está disponible.', error);
  html.classList.add('sin-escena');
};

/** Al llegar con el teclado a algo de otra sección, la página va hasta ella. */
function followFocus(go: (section: number, target: HTMLElement) => void): void {
  document.getElementById('contenido')!.addEventListener('focusin', (e) => {
    const target = e.target as HTMLElement;
    const section = target.closest<HTMLElement>('.seccion');
    if (!section || target.classList.contains('ancla') || section.classList.contains('activa')) return;
    go(Number(section.dataset.seccion), target);
  });
}

// --- Movimiento reducido: cada sección es un encuadre fijo con un fundido corto ---------

function startStill(): void {
  let landing: Landing | undefined;
  let swap = 0;
  const show = () => {
    if (!landing) return;
    canvas.classList.remove('visible');
    clearTimeout(swap);
    swap = window.setTimeout(() => {
      landing!.jump(readingX(active));
      canvas.classList.add('visible');
    }, 160);
  };
  /** La sección activa es la que ocupa el centro de la pantalla. */
  const read = () => {
    const i = sections.findIndex((s) => s.getBoundingClientRect().bottom > innerHeight / 2);
    const n = i < 0 ? sections.length : i + 1;
    if (n === active) return;
    settle(n, n);
    show();
  };
  let queued = 0;
  addEventListener('scroll', () => (queued ||= requestAnimationFrame(() => ((queued = 0), read()))), { passive: true });
  followFocus((n) => sections[n - 1].scrollIntoView());
  read();
  loadScene().then((l) => {
    landing = l;
    show();
    addEventListener('resize', () => {
      l.layout();
      l.jump(readingX(active));
    });
  }, failed);
}

// --- Recorrido animado -------------------------------------------------------------------

async function startJourney(): Promise<void> {
  const { Journey } = await import('./sections/journey');
  await document.fonts.ready;
  const journey = new Journey(sections, { settle });
  document.addEventListener('click', (e) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-ir], .cabecera-logo');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const n = Number(link.dataset.ir ?? 1);
    history.pushState(null, '', n > 1 ? link.hash : location.pathname + location.search);
    void journey.goTo(n);
  });
  followFocus((n, target) => void journey.goTo(n, target));
  const landing = await loadScene();
  journey.attach(landing);
  canvas.classList.add('visible');
}

// La escena llega después del primer pintado. El título no la espera.
requestAnimationFrame(() =>
  setTimeout(() => {
    if (!animated) return startStill();
    startJourney().catch((error) => {
      failed(error);
      // Sin escena no hay viaje: queda la página quieta.
      html.classList.remove('animado');
      if (!html.classList.contains('guion')) startStill();
    });
  }),
);
