// Cambio de color entre secciones. Va aparte para que la página lo use sin esperar a la escena.
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Avance de 0 a 1 entre dos puntos del recorrido. */
export const ramp = (x: number, from: number, to: number) => clamp((x - from) / (to - from));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const span = (x: number, from: number, to: number) => smooth(ramp(x, from, to));

/** Tramo de cada sección en el que entra su color, en fracciones de su alto. */
const WIPE = [0.02, 0.17];
const LAST = [0.01, 0.12];

/** `from` y `to` son índices de sección (0 a 7); `amount` es cuánto entró el color nuevo. */
export function wipeAt(x: number): { from: number; to: number; amount: number } {
  const i = Math.min(7, Math.max(0, Math.floor(x)));
  if (i === 0) return { from: 0, to: 0, amount: 1 };
  const [a, b] = i === 7 ? LAST : WIPE;
  return { from: i - 1, to: i, amount: ramp(x, i + a, i + b) };
}
