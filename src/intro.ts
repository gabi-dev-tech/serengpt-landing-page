// Video de presentación de la primera visita. Tapa la carga del modelo, nunca la espera:
// si el modelo tarda más, se entra a la portada y el maletín aparece después.
import { intro } from './config';

/** Caja del logo completo dentro del video, medida en su último cuadro (1280 × 720). */
const LOGO = { x: 272 / 1280, y: 266 / 720, width: 736 / 1280 };
const START_LIMIT = 2500;

/** Termina cuando el video ya no necesita la red: entonces le toca a la escena. */
export function playIntro(): Promise<void> {
  const html = document.documentElement;
  if (!html.classList.contains('con-intro')) return Promise.resolve();
  const layer = document.getElementById('intro')!;
  const video = layer.querySelector('video')!;
  const skip = layer.querySelector('button')!;
  const header = document.querySelector<HTMLElement>('.cabecera')!;
  const logo = header.querySelector<SVGSVGElement>('.logo')!;
  // Mientras está el video, el teclado solo encuentra el botón de saltar.
  const covered = [document.querySelector('main')!, header, document.querySelector<HTMLElement>('.indice')!] as HTMLElement[];
  for (const e of covered) e.inert = true;
  const listeners = new AbortController();
  const { signal } = listeners;
  let finished = false;
  let ready = () => {};
  const loaded = new Promise<void>((done) => (ready = done));

  const close = () => {
    html.classList.remove('con-intro');
    header.classList.remove('volando');
    layer.remove();
  };

  const finish = (complete: boolean) => {
    if (finished) return;
    finished = true;
    ready();
    listeners.abort();
    for (const e of covered) e.inert = false;
    video.pause();
    try {
      localStorage.setItem('serengpt-intro', '1');
    } catch {
      // Sin almacenamiento, el video se verá otra vez en la próxima visita.
    }
    if (complete) layer.classList.add('completa');
    layer.classList.add('saliendo');
    if (!complete) {
      setTimeout(close, 600);
      return;
    }
    // El logo toma el lugar exacto que tenía en el video y viaja hasta la cabecera.
    const from = video.getBoundingClientRect();
    header.classList.add('volando');
    const to = logo.getBoundingClientRect();
    const scale = (from.width * LOGO.width) / to.width;
    const x = from.left + from.width * LOGO.x - to.left;
    const y = from.top + from.height * LOGO.y - to.top;
    video.style.visibility = 'hidden';
    const timing: KeyframeAnimationOptions = { duration: 850, easing: 'cubic-bezier(0.65, 0, 0.2, 1)', fill: 'backwards' };
    logo.querySelector('.logo-lema')!.animate([{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }], timing);
    logo.animate([{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: 'none' }], timing).finished.then(close, close);
  };

  skip.addEventListener('click', () => finish(false), { signal });
  // Quien intenta avanzar no quiere esperar.
  const keys = ['Escape', 'ArrowDown', 'PageDown', 'End'];
  addEventListener('keydown', (e) => keys.includes(e.key) && finish(false), { signal });
  for (const type of ['wheel', 'touchmove'] as const) addEventListener(type, () => finish(false), { signal, passive: true });
  video.addEventListener('timeupdate', () => video.currentTime >= intro.end - 0.12 && finish(true), { signal });
  // Dos cuadros después: el primero del video ya está en pantalla.
  video.addEventListener('canplaythrough', () => requestAnimationFrame(() => requestAnimationFrame(ready)), { signal });
  video.addEventListener('ended', () => finish(true), { signal });
  video.addEventListener('error', () => finish(false), { signal });

  // Si el navegador no deja reproducir o la red no responde, se entra directo.
  const timer = setTimeout(() => video.currentTime === 0 && finish(false), START_LIMIT);
  signal.addEventListener('abort', () => clearTimeout(timer));
  video.src = video.dataset.src!;
  video.play().catch(() => finish(false));
  return loaded;
}
