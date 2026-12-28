// La cabeza del recorrido: el punto que la página muestra de verdad.
// Persigue al scroll, pero no adelanta a las piezas. Con un scroll rápido, el color, los títulos
// y la cámara esperan a que un portfolio vuelva al maletín y a que el siguiente salga.
import { PEEK, outId, type Joints } from '../scene/joints';
import { assembly } from '../scene/spec';
import { WINDOWS } from './score';

/** Secciones por segundo que recorre la cabeza cuando tiene que ponerse al día. */
const PACE = 1.1;
/** Inversa de la curva suave: qué avance pide una salida `v`. */
const unsmooth = (v: number) => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, v))) / 3);

export class Playhead {
  x = 0;

  constructor(private readonly joints: Joints) {}

  /** Hasta dónde puede ir ahora, si el scroll está en `goal`. */
  private reach(goal: number): number {
    let lo = -Infinity;
    let hi = Infinity;
    for (const { id } of assembly.portfolios) {
      const start = id + 1;
      const { value: out, target } = this.joints.get(outId(id));
      const t = unsmooth(out);
      const leaving = start + WINDOWS.out[0] + (WINDOWS.out[1] - WINDOWS.out[0]) * t;
      // Con el portfolio fuera, la página no deja su sección.
      if (out > PEEK + 0.001 && this.x >= start && this.x < start + 1.04) {
        // Al retroceder, el color se retira a la vez que el portfolio se guarda.
        lo = Math.max(lo, start + 0.02, Math.min(this.x, leaving - 0.05));
        hi = Math.min(hi, start + 1.02);
      }
      // Hasta que salga, la página no entra del todo en ella, ni desde antes ni desde después.
      if (goal < start || goal > start + 1) continue;
      // Si el scroll se detuvo a media salida, el portfolio ya no va a salir más.
      const settled = out >= target - 0.02;
      const from = leaving + 0.05;
      const to = start + WINDOWS.back[1] - (WINDOWS.back[1] - WINDOWS.back[0]) * t - 0.01;
      if (t > 0.97 || from >= to) continue;
      if (this.x <= from && !(settled && goal >= to)) hi = Math.min(hi, from);
      else if (this.x >= to && !(settled && goal <= from)) lo = Math.max(lo, to);
    }
    return Math.min(hi, Math.max(lo, goal));
  }

  /** Avanza hacia `goal`. Devuelve `true` mientras no haya llegado. */
  step(goal: number, seconds: number): boolean {
    const gap = this.reach(goal) - this.x;
    // Si quedó muy atrás, corre: no se detiene en las secciones que el scroll ya pasó.
    const pace = PACE + 4 * Math.max(0, Math.abs(goal - this.x) - 0.4);
    this.x += Math.min(pace * seconds, Math.max(-pace * seconds, gap));
    if (Math.abs(goal - this.x) < 1e-5) this.x = goal;
    return this.x !== goal;
  }
}
