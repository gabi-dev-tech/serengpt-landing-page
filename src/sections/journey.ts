// El recorrido con scroll. GSAP suaviza la posición y mueve los textos; la escena 3D marca el paso.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Landing } from '../scene/landing';
import { smooth, wipeAt } from './wipe';

// Al registrarse, ScrollTrigger deja un requestAnimationFrame vacío girando para siempre.
// Con la página quieta queremos cero cuadros: ese primer pedido no se atiende.
gsap.ticker.wake();
const request = window.requestAnimationFrame;
window.requestAnimationFrame = () => 0;
gsap.registerPlugin(ScrollTrigger);
window.requestAnimationFrame = request;
// En el móvil, la barra del navegador que aparece y desaparece no recalcula nada.
ScrollTrigger.config({ ignoreMobileResize: true });
// Si un cuadro se demora, el texto recupera el tiempo perdido y no se separa de la escena.
gsap.ticker.lagSmoothing(0);

/** Segundos que tarda la página en alcanzar al scroll. */
const SCRUB = 0.45;

/** Tramos de los textos dentro de cada sección, en fracciones de su alto. */
interface TextWindow {
  /** Cuándo entra la primera línea y cuánto tarda cada una. La portada ya está puesta. */
  enter?: { at: number; line: number };
  /** Cuándo empieza a salir y cuándo ya no queda nada. El cierre se queda. */
  leave?: { at: number; gone: number };
}
const textWindow = (i: number): TextWindow => {
  if (i === 0) return { leave: { at: 0.42, gone: 0.85 } };
  if (i === 1) return { enter: { at: 0.14, line: 0.12 }, leave: { at: 0.86, gone: 0.97 } };
  if (i === 7) return { enter: { at: 0.11, line: 0.1 } };
  return { enter: { at: 0.18, line: 0.11 }, leave: { at: 0.86, gone: 0.95 } };
};

/** Envuelve cada palabra en una máscara, sin tocar los cortes de línea. */
function wrapWords(title: HTMLElement): HTMLElement[] {
  const found = [...title.querySelectorAll<HTMLElement>('.palabra')];
  if (found.length) return found;
  // El lector de pantalla lee el título de una vez, no palabra por palabra.
  title.setAttribute('aria-label', title.textContent!.replace(/\s+/g, ' ').trim());
  const words: HTMLElement[] = [];
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child instanceof HTMLElement) walk(child);
      if (child.nodeType !== Node.TEXT_NODE || !child.textContent!.trim()) continue;
      const parts = child.textContent!.split(/(\s+)/).filter(Boolean);
      child.replaceWith(
        ...parts.map((part) => {
          if (!part.trim()) return document.createTextNode(' ');
          const mask = document.createElement('span');
          const word = document.createElement('span');
          mask.className = 'mascara';
          mask.setAttribute('aria-hidden', 'true');
          word.className = 'palabra';
          word.textContent = part;
          mask.append(word);
          words.push(word);
          return mask;
        }),
      );
    }
  };
  walk(title);
  return words;
}

/** Agrupa las palabras por la línea en la que cayeron. */
function byLine(words: HTMLElement[]): HTMLElement[][] {
  const lines = new Map<number, HTMLElement[]>();
  for (const w of words) {
    const top = Math.round(w.parentElement!.getBoundingClientRect().top / 8);
    lines.set(top, [...(lines.get(top) ?? []), w]);
  }
  return [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
}

export interface Hooks {
  /** Colores de base (sección ya instalada) y sección que manda en índice y enlaces. */
  settle(base: number, active: number): void;
}

export class Journey {
  private landing?: Landing;
  /** Los textos, a lo largo de toda la página. Un segundo es un alto de pantalla. */
  private timeline!: gsap.core.Timeline;
  /** Posición del scroll ya suavizada, en altos de pantalla. */
  private readonly scroll = { at: 0 };
  private follow!: gsap.core.Tween;
  private trigger!: ScrollTrigger;
  private readonly root = document.documentElement;
  private readonly relay = document.createElement('div');
  private readonly incoming = document.querySelector<HTMLElement>('.fondo-nuevo')!;
  private tops: number[] = [];
  private heights: number[] = [];
  private unit = 1;
  private shown = '';
  private readonly listeners = new AbortController();

  constructor(
    private readonly sections: HTMLElement[],
    private readonly hooks: Hooks,
  ) {
    // Copia de cabecera e índice que llega con el color nuevo.
    this.relay.className = 'relevo';
    this.relay.setAttribute('aria-hidden', 'true');
    this.relay.inert = true;
    this.relay.append(
      document.querySelector('.cabecera')!.cloneNode(true),
      document.querySelector('.indice')!.cloneNode(true),
    );
    document.body.append(this.relay);
    this.build();
    this.root.classList.add('guion');
    this.finish();
    this.paint();

    const { signal } = this.listeners;
    let last = scrollY;
    addEventListener(
      'scroll',
      () => {
        // Un salto del navegador (un enlace, volver atrás) no cruza toda la historia: corta.
        if (Math.abs(scrollY - last) > innerHeight * 1.6) this.arrive();
        last = scrollY;
      },
      { passive: true, signal },
    );
    let width = innerWidth;
    let queued = 0;
    let held = 0;
    const resize = () => {
      // En el móvil, solo cambió la barra del navegador.
      if (innerWidth === width && matchMedia('(pointer: coarse)').matches) return;
      width = innerWidth;
      // El punto se anota antes de que el navegador recoloque la página, y se conserva.
      if (!queued) held = this.x;
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(() => {
        queued = 0;
        if (signal.aborted) return;
        this.build();
        scrollTo({ top: this.scrollFor(held), behavior: 'instant' });
        this.scene?.layout();
        this.arrive();
      });
    };
    addEventListener('resize', resize, { signal });
  }

  /** La escena, si puede dibujar. Mientras se rehace, los textos siguen al scroll sin ella. */
  private get scene(): Landing | undefined {
    return this.landing?.alive ? this.landing : undefined;
  }

  /** Posición del scroll, en secciones. */
  private get x(): number {
    const at = this.scroll.at * this.unit;
    let i = this.tops.length - 1;
    while (i > 0 && at < this.tops[i]) i--;
    return i + (at - this.tops[i]) / this.heights[i];
  }

  private scrollFor(x: number): number {
    const i = Math.min(this.sections.length - 1, Math.floor(x));
    return this.tops[i] + (x - i) * this.heights[i];
  }

  private build(): void {
    this.trigger?.kill();
    this.timeline?.kill();
    this.follow?.kill();
    this.unit = innerHeight;
    this.tops = this.sections.map((s) => s.offsetTop);
    this.heights = this.sections.map((s) => s.offsetHeight);
    const at = (i: number, p: number) => (this.tops[i] + p * this.heights[i]) / this.unit;
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
    this.timeline = tl;

    this.sections.forEach((section, i) => {
      const title = section.querySelector<HTMLElement>('.titulo')!;
      const words = wrapWords(title);
      gsap.set(words, { yPercent: 0 });
      if (i) gsap.set(title, { fontWeight: 500 });
      const lines = byLine(words);
      const rest = [...section.querySelectorAll<HTMLElement>('.texto, .bloque .boton, .pie')];
      const { enter, leave } = textWindow(i);
      const span = (p: number) => (p * this.heights[i]) / this.unit;

      if (enter) {
        // Cada línea entra desde abajo de su máscara…
        lines.forEach((line, k) =>
          tl.fromTo(line, { yPercent: 150 }, { yPercent: 0, duration: span(enter.line), ease: 'power3.out' }, at(i, enter.at + k * 0.035)),
        );
        // …y gana cuerpo al llegar: de línea a trazo lleno.
        tl.fromTo(title, { fontWeight: 200 }, { fontWeight: 500, duration: span(enter.line + 0.09), ease: 'power2.out' }, at(i, enter.at + 0.04));
        tl.fromTo(rest, { opacity: 0 }, { opacity: 1, duration: span(0.07) }, at(i, enter.at + 0.1));
      }
      // …y sale por arriba.
      if (!leave) return;
      const { at: out, gone } = leave;
      const step = (gone - out) * 0.18;
      lines.forEach((line, k) =>
        tl.fromTo(line, { yPercent: 0 }, { yPercent: -150, duration: span(gone - out - step), ease: 'power2.in', immediateRender: false }, at(i, out + k * step)),
      );
      tl.fromTo(rest, { opacity: 1 }, { opacity: 0, duration: span((gone - out) * 0.45), immediateRender: false }, at(i, out));
    });

    const last = this.sections.length - 1;
    const bottom = this.tops[last] + this.heights[last] - innerHeight;
    const end = bottom / this.unit;
    tl.set({}, {}, end);
    this.follow = gsap.fromTo(this.scroll, { at: 0 }, { at: end, ease: 'none', paused: true, onUpdate: () => this.advance() });
    this.trigger = ScrollTrigger.create({
      animation: this.follow,
      // En píxeles y con el alto visible: en el móvil, ScrollTrigger mide con la barra escondida y se correría.
      start: 0,
      end: bottom,
      scrub: SCRUB,
    });
  }

  private advance(): void {
    const scene = this.scene;
    if (scene) scene.update(this.x);
    else this.paint();
  }

  /** Termina de golpe el tramo que el scrub tenía pendiente. */
  private finish(): void {
    ScrollTrigger.update();
    this.trigger.getTween()?.progress(1);
    this.follow.progress(this.trigger.progress);
  }

  private arrive(): void {
    this.finish();
    this.scene?.jump(this.x);
    this.paint();
  }

  /** Conecta la escena cuando termina de cargar. */
  attach(landing: Landing): void {
    this.landing = landing;
    landing.onFrame(() => this.paint());
    landing.jump(this.x);
  }

  /** Deshace el recorrido: la página queda como antes de empezarlo. */
  stop(): void {
    this.listeners.abort();
    this.landing?.onFrame(() => {});
    this.landing = undefined;
    this.trigger.kill();
    this.follow.kill();
    this.timeline.kill();
    gsap.set('.palabra, .seccion :is(.titulo, .texto, .boton, .pie)', { clearProps: 'all' });
    this.relay.remove();
    this.root.classList.remove('guion', 'cambiando', 'corte');
  }

  /** Va a una sección con un corte corto, sin recorrer las de en medio. */
  async goTo(section: number, focus?: HTMLElement): Promise<void> {
    const target = this.sections[section - 1];
    const anchor = target.querySelector<HTMLElement>('.ancla')!;
    this.root.classList.add('corte');
    await new Promise((done) => setTimeout(done, 170));
    if (this.listeners.signal.aborted) return;
    const top = anchor.getBoundingClientRect().top + scrollY;
    scrollTo({ top, behavior: 'instant' });
    this.arrive();
    // El foco va al título: así el lector de pantalla dice a dónde se llegó.
    (focus ?? target.querySelector<HTMLElement>('.titulo')!).focus({ preventScroll: true });
    this.root.classList.remove('corte');
  }

  /** Textos, círculo de color y relevo de la cabecera, en el punto que muestra la escena. */
  private paint(): void {
    const at = this.scene?.x ?? this.x;
    this.timeline.time(this.scrollFor(at) / this.unit);
    const { from, to, amount } = wipeAt(at);
    const changing = amount > 0 && amount < 1;
    const base = (amount >= 1 ? to : from) + 1;
    const active = (amount > 0.5 ? to : from) + 1;
    const key = `${base}-${to}-${active}-${changing}`;
    if (key !== this.shown) {
      this.shown = key;
      this.root.classList.toggle('cambiando', changing);
      this.hooks.settle(base, active);
      if (changing) {
        this.incoming.dataset.activa = this.relay.dataset.activa = String(to + 1);
        for (const a of this.relay.querySelectorAll<HTMLElement>('[data-ir]'))
          a.toggleAttribute('aria-current', a.dataset.ir === String(to + 1));
      }
    }
    if (!changing) return;
    const { x, y } = this.scene?.origin(to) ?? { x: innerWidth * 0.68, y: innerHeight * 0.45 };
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const radius = smooth(amount) ** 1.3 * reach * 1.02;
    for (const e of [this.incoming, this.relay]) {
      e.style.setProperty('--radio', `${radius.toFixed(1)}px`);
      e.style.setProperty('--cx', `${x.toFixed(1)}px`);
      e.style.setProperty('--cy', `${y.toFixed(1)}px`);
    }
  }
}
