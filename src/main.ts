import { playIntro } from './intro';
import type { Landing } from './scene/landing';

playIntro();

const sections = [...document.querySelectorAll<HTMLElement>('.seccion')];
const canvas = document.getElementById('lienzo') as HTMLCanvasElement;
const headerButton = document.querySelector<HTMLAnchorElement>('[data-boton-cabecera]')!;
const defaultLink = headerButton.href;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
let active = 0;
let landing: Landing | undefined;

function setActive(n: number): void {
  if (n === active) return;
  active = n;
  const current = sections[n - 1];
  document.body.dataset.activa = String(n);
  for (const s of sections) s.classList.toggle('activa', s === current);
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-ir]')) {
    if (a.dataset.ir === String(n)) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
  // En cada herramienta, el botón de la cabecera lleva a su propia dirección.
  headerButton.href = current.dataset.enlace ?? defaultLink;
  // Cambiar de idioma conserva la sección.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-idioma]')) a.hash = n > 1 ? current.id : '';
  themeColor.content = getComputedStyle(document.body).getPropertyValue('--fondo').trim();
  landing?.show(n);
}

/** La sección activa es la que ocupa el centro de la pantalla. */
function readScroll(): void {
  const middle = innerHeight / 2;
  const i = sections.findIndex((s) => s.getBoundingClientRect().bottom > middle);
  setActive(i < 0 ? sections.length : i + 1);
}

let queued = false;
addEventListener(
  'scroll',
  () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      readScroll();
    });
  },
  { passive: true },
);

// Al llegar con el teclado a algo de otra sección, la página va hasta ella.
document.getElementById('contenido')!.addEventListener('focusin', (e) => {
  const section = (e.target as HTMLElement).closest<HTMLElement>('.seccion');
  if (section && !section.classList.contains('activa')) section.scrollIntoView();
});

readScroll();

// La escena llega después del primer pintado. El título no la espera.
requestAnimationFrame(() =>
  setTimeout(async () => {
    try {
      const { createLanding } = await import('./scene/landing');
      const art = JSON.parse(document.getElementById('ilustraciones')!.textContent!);
      landing = await createLanding(canvas, `${import.meta.env.BASE_URL}models/maletin.glb`, art);
      landing.show(active);
    } catch (error) {
      console.warn('La escena 3D no está disponible.', error);
      document.documentElement.classList.add('sin-escena');
    }
  }),
);
