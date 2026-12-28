// La partitura: qué se le pide a cada pieza en cada punto del recorrido.
// `x` es la posición del scroll en secciones: 2.5 es la mitad de la tercera (Crea tu perfil).
// Es una función pura: ir, volver o saltar a un punto pide siempre lo mismo.
import { contentId, flapId, outId, type Joints } from '../scene/joints';
import { progressForLift } from '../scene/path';
import { sections } from '../scene/sections';
import { assembly } from '../scene/spec';
import { ramp, smooth, span } from './wipe';

export { readingX } from './reading';
export { wipeAt } from './wipe';

const LOCKED = assembly.cierre.bloqueado;
/** El cierre retrocede unos grados antes de girar. */
const WINDUP = 6;
const PEEK = progressForLift(5);
const PEEK_NEXT = progressForLift(11);

/** Tramos de cada sección de portfolio, en fracciones de su alto. */
export const WINDOWS = {
  out: [0.02, 0.23],
  open: [0.24, 0.42],
  openSecond: [0.33, 0.52],
  content: [0.46, 0.66],
  clear: [0.85, 0.89],
  fold: [0.87, 0.93],
  back: [0.92, 1],
} as const;

export function applyScore(joints: Joints, x: number): void {
  // Cierre y tapa: se abren en la sección 2 y se cierran en la 8.
  const turn = ramp(x, 1, 1.14);
  const lock = span(x, 7.22, 7.3);
  joints.setTarget('cierre', turn < 0.3 ? LOCKED + WINDUP * (turn / 0.3) : (LOCKED + WINDUP) * (1 - smooth((turn - 0.3) / 0.7)) + LOCKED * lock);
  joints.setTarget('tapa', assembly.bisagra.abierta * span(x, 1.1, 1.45) * (1 - span(x, 7.03, 7.16)));

  for (const p of assembly.portfolios) {
    const start = p.id + 1;
    const W = WINDOWS;
    const at = ([a, b]: readonly [number, number]) => ramp(x, start + a, start + b);
    // Asoman una tras otra; la que sigue asoma un poco más mientras vuelve la anterior.
    const first = 1.5 + 0.06 * (p.id - 1);
    const rest = PEEK * span(x, first, first + 0.1) * (1 - ramp(x, 6.94, 7.01));
    const next = x < start + 0.5 ? (PEEK_NEXT - PEEK) * ramp(x, start - 0.1, start) : 0;
    const out = smooth(at(W.out)) * (1 - smooth(at(W.back)));
    joints.setTarget(outId(p.id), rest + next + (1 - rest - next) * out);

    const view = sections[p.id + 1].portfolio!;
    const twoSteps = p.solapas.some((s) => s.orden === 2);
    for (const s of p.solapas) {
      const open = !twoSteps ? ([W.open[0], W.openSecond[1]] as const) : s.orden === 1 ? W.open : W.openSecond;
      joints.setTarget(flapId(p.id, s.id), view.flaps[s.id] * smooth(at(open)) * (1 - at(W.fold)));
    }
    joints.setTarget(contentId(p.id), at(W.content) * (1 - at(W.clear)));
  }
}
