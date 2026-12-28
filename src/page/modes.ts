// Cómo se muestra la página. Lo usan el HTML, antes de pintar, y main.ts.
//  - animado: el recorrido completo con scroll.
//  - quieto: cada sección es un encuadre fijo. Con movimiento reducido o sin escena 3D.
//  - plano: un documento normal, texto e imagen uno debajo de otro. También es lo que se ve sin JavaScript.
export type Mode = 'animado' | 'quieto' | 'plano';

/** Se anota, solo durante la visita, cuando la escena resultó demasiado lenta en este equipo. */
export const SLOW_KEY = 'serengpt-lento';

/** Movimiento reducido en el sistema. */
export const STILL = '(prefers-reduced-motion: reduce)';

/**
 * Pantallas donde la composición no cabe: relojes, zoom de 300 % o más, letra del doble en el teléfono.
 * Va en `em`, que en estas consultas es el tamaño de letra que eligió la persona en su navegador.
 */
export const FLAT = '(max-height: 17em), (max-width: 17em), (max-width: 34em) and (max-height: 26em)';
