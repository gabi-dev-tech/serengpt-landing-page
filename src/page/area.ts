export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Hueco que deja el texto en la composición vertical: ahí va el objeto. */
export function freeArea(section: number, width: number, height: number): Area {
  const root = document.querySelector(`[data-seccion="${section}"]`)!;
  const bottoms = [...root.querySelectorAll('.titulo, .texto, .bloque .boton')].map((e) => e.getBoundingClientRect().bottom);
  const footer = root.querySelector('.pie')?.getBoundingClientRect().top;
  const index = document.querySelector('.indice ol')!.getBoundingClientRect().top;
  const top = Math.max(...bottoms) + height * 0.025;
  return {
    left: width * 0.05,
    right: width * 0.95,
    top,
    // Con textos muy largos el objeto se achica, pero no desaparece.
    bottom: Math.max(top + 72, Math.min(footer ?? height, index) - height * 0.025),
  };
}
