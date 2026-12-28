// La escena de la landing. En esta fase cada sección es un encuadre fijo.
import { Content, type Art } from './content';
import { frameTall, frameWide, isTall, type Area } from './framing';
import { sections } from './sections';
import { Stage } from './stage';

export interface Landing {
  show(section: number): void;
}

/** Hueco que deja el texto en la composición vertical. */
function freeArea(section: number, width: number, height: number): Area {
  const root = document.querySelector(`[data-seccion="${section}"]`)!;
  const bottoms = [...root.querySelectorAll('.titulo, .texto, .bloque .boton')].map((e) => e.getBoundingClientRect().bottom);
  const footer = root.querySelector('.pie')?.getBoundingClientRect().top;
  const index = document.querySelector('.indice')!.getBoundingClientRect().top;
  return {
    left: width * 0.05,
    right: width * 0.95,
    top: Math.max(...bottoms) + height * 0.025,
    bottom: Math.min(footer ?? height, index) - height * 0.025,
  };
}

export async function createLanding(canvas: HTMLCanvasElement, model: string, art: Art): Promise<Landing> {
  const stage = new Stage(canvas);
  await Promise.all([stage.load(model), document.fonts.load('700 16px Manrope'), document.fonts.load('600 16px Manrope')]);
  const content = new Content(stage.rig, art);
  let current = 0;

  const draw = () => {
    if (!current) return;
    const width = innerWidth;
    const height = canvas.clientHeight;
    const tall = isTall(width, height);
    const base = sections[current - 1];
    // Con poco alto, el maletín del fondo quedaría detrás de la cabecera.
    const short = height <= 500 && base.portfolio;
    const section = short || (tall && base.tall?.hideCase) ? { ...base, case: { ...base.case, visible: false } } : base;
    stage.resize(width, height, tall ? 1.5 : 2);
    stage.setSection(section, false);
    stage.joints.snap();
    content.show(section.portfolio?.id);
    if (tall) {
      stage.pose();
      const { rig } = stage;
      const objects = section.portfolio ? [rig.node(`portfolio_${section.portfolio.id}`)] : [rig.root];
      frameTall(stage.camera, section, objects, freeArea(current, width, height), width, height);
    } else frameWide(stage.camera, section);
    stage.render();
    document.documentElement.dataset.escena = String(current);
  };

  let resizing = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(draw);
  });

  let swap = 0;
  return {
    show(n) {
      if (n === current) return;
      const first = !current;
      current = n;
      delete document.documentElement.dataset.escena;
      clearTimeout(swap);
      if (!first) canvas.classList.remove('visible');
      // El objeto se retira, cambia y vuelve con el color nuevo.
      swap = window.setTimeout(
        () => {
          draw();
          canvas.classList.add('visible');
        },
        first ? 0 : 220,
      );
    },
  };
}
