// Articulaciones del maletín. Cada pieza persigue su objetivo con un resorte amortiguado.
// Dos reglas evitan que las piezas se atraviesen, por rápido que cambien los objetivos:
//  - topes: nada pasa de su posición cerrada, rebota hacia afuera;
//  - bloqueos: una pieza espera a que otra le deje sitio.
// Los límites salen de medir la intersección real de los volúmenes (npm run test:model).
import { CLEAR, TRAVEL_START, progressForLift } from './path';
import { assembly } from './spec';

export interface Joint {
  value: number;
  velocity: number;
  target: number;
  readonly min: number;
  readonly max: number;
  readonly stiffness: number;
  readonly damping: number;
  /** Cuántas veces más vivo es el resorte al volver a la posición de reposo. */
  readonly haste: number;
  /** Parte de la velocidad que conserva al tocar un tope. */
  readonly bounce: number;
  /** Diferencia por debajo de la cual se considera quieta. */
  readonly epsilon: number;
}

/** El cierre deja pasar la tapa solo casi vertical. */
const CLASP_FREE = 4;
/** Con 128° o más, el portfolio 5 sube sin tocar la tapa. */
const LID_CLEAR = 130;
/** Una pieza cuenta como cerrada cuando llegó y se detuvo. */
const CLOSED_DEG = 0.05;
const STILL = 2;
/** Con las solapas abiertas al menos esto, el contenido puede levantarse sin chocar. */
const CONTENT_CLEAR = 100;
/** Con este avance o menos, el contenido ya está recogido sobre la base. */
const CONTENT_IN = 0.03;
const STEP = 1 / 120;

/** Cuánto pueden asomar los demás mientras uno está fuera. */
export const PEEK = progressForLift(12);

export const outId = (portfolio: number) => `p${portfolio}.salida`;
/** Avance del contenido: datos que se escriben, hojas y tarjetas que se levantan. */
export const contentId = (portfolio: number) => `p${portfolio}.contenido`;
export const flapId = (portfolio: number, flap: string) => `p${portfolio}.${flap}`;

const joint = (max: number, options: Partial<Joint> = {}): Joint => ({
  value: 0,
  velocity: 0,
  target: 0,
  min: 0,
  max,
  stiffness: 120,
  damping: 16,
  haste: 1,
  bounce: 0.25,
  epsilon: 0.01,
  ...options,
});

export class Joints {
  readonly all = new Map<string, Joint>();
  /** La página de prueba puede apagar los bloqueos para inspeccionar las piezas. */
  gated = true;

  constructor() {
    const locked = assembly.cierre.bloqueado;
    // El cierre puede pasarse unos grados: así toma impulso antes de girar.
    this.all.set('cierre', joint(locked + 7, { value: locked, target: locked, stiffness: 160, damping: 18 }));
    this.all.set('tapa', joint(assembly.bisagra.abierta + 5, { stiffness: 60, damping: 14, bounce: 0.32 }));
    for (const p of assembly.portfolios) {
      this.all.set(outId(p.id), joint(1, { bounce: 0, damping: 20, epsilon: 0.0002 }));
      for (const s of p.solapas) this.all.set(flapId(p.id, s.id), joint(180));
      this.all.set(contentId(p.id), joint(1, { stiffness: 70, damping: 18, haste: 1.9, bounce: 0, epsilon: 0.001 }));
    }
  }

  get(id: string): Joint {
    const j = this.all.get(id);
    if (!j) throw new Error(`Articulación desconocida: ${id}`);
    return j;
  }

  setTarget(id: string, target: number): void {
    const j = this.get(id);
    j.target = Math.min(j.max, Math.max(j.min, target));
  }

  /** Coloca todo en su objetivo sin animar. Se usa con movimiento reducido y al probar. */
  snap(): void {
    // Cierre, tapa, salida, los dos órdenes de solapas y el contenido dependen en cadena.
    for (let i = 0; i < 6; i++)
      for (const [id, j] of this.all) {
        const [lo, hi] = this.range(id);
        j.value = Math.min(hi, Math.max(lo, j.target));
        j.velocity = 0;
      }
  }

  private closed(id: string): boolean {
    const j = this.get(id);
    return j.value <= CLOSED_DEG && Math.abs(j.velocity) < STILL;
  }

  /** Llegó a `limit` y además quiere quedarse ahí. */
  private holds(id: string, limit: number): boolean {
    const j = this.get(id);
    return j.value >= limit && j.target >= limit;
  }

  /** Tramo por el que una pieza puede moverse ahora mismo, según dónde están las demás. */
  range(id: string): [number, number] {
    const j = this.get(id);
    if (!this.gated) return [j.min, j.max];

    if (id === 'cierre') return [0, this.closed('tapa') ? j.max : CLASP_FREE];

    if (id === 'tapa') {
      const clasp = this.get('cierre');
      const someOut = assembly.portfolios.some((p) => this.get(outId(p.id)).value > 0.0005);
      return [someOut ? LID_CLEAR : 0, clasp.value <= CLASP_FREE + 1 && clasp.target <= CLASP_FREE ? j.max : 0];
    }

    const [prefix, part] = id.split('.');
    const portfolio = assembly.portfolios.find((p) => `p${p.id}` === prefix)!;

    if (part === 'salida') {
      if (portfolio.solapas.some((s) => !this.closed(flapId(portfolio.id, s.id)))) return [CLEAR, 1];
      if (!this.holds('tapa', LID_CLEAR)) return [0, 0];
      const others = assembly.portfolios.filter((p) => p !== portfolio).map((p) => this.get(outId(p.id)).value);
      if (others.some((v) => v > TRAVEL_START)) return [0, PEEK];
      return [0, others.every((v) => v <= PEEK + 0.001) ? 1 : TRAVEL_START];
    }

    if (part === 'contenido') return [0, portfolio.solapas.every((s) => this.holds(flapId(portfolio.id, s.id), CONTENT_CLEAR)) ? 1 : 0];
    // Ninguna solapa se cierra hasta que el contenido se retiró.
    if (this.get(contentId(portfolio.id)).value > CONTENT_IN) return [CONTENT_CLEAR, j.max];

    // Fuera del maletín puede abrirse; si le piden volver, primero se pliega en orden inverso.
    const open = this.holds(outId(portfolio.id), CLEAR) ? j.max : 0;
    const flap = portfolio.solapas.find((s) => s.id === part)!;
    const wait = portfolio.esperaSegunda;
    if (!wait) return [0, open];
    const siblings = portfolio.solapas.filter((s) => s.orden !== flap.orden).map((s) => flapId(portfolio.id, s.id));
    if (flap.orden === 1) {
      const floor = siblings.every((s) => this.closed(s)) ? 0 : wait + 2;
      return [floor, Math.max(floor, open)];
    }
    return [0, siblings.every((s) => this.holds(s, wait + 2)) ? open : 0];
  }

  /** Avanza la simulación. Devuelve `true` mientras algo se siga moviendo. */
  step(seconds: number): boolean {
    let moving = false;
    const steps = Math.max(1, Math.round(Math.min(seconds, 0.1) / STEP));
    for (let i = 0; i < steps; i++) {
      moving = false;
      for (const [id, j] of this.all) {
        const [lo, hi] = this.range(id);
        const goal = Math.min(hi, Math.max(lo, j.target));
        const before = j.value;
        const haste = goal < j.value ? j.haste : 1;
        j.velocity += (j.stiffness * haste ** 2 * (goal - j.value) - j.damping * haste * j.velocity) * STEP;
        j.value += j.velocity * STEP;
        // Solo frena contra un límite si venía del lado permitido.
        const floor = before >= lo ? lo : j.min;
        const ceiling = before <= hi ? hi : j.max;
        if (j.value < floor) {
          j.value = floor;
          j.velocity *= -j.bounce;
        } else if (j.value > ceiling) {
          j.value = ceiling;
          j.velocity *= -j.bounce;
        }
        if (Math.abs(goal - j.value) < j.epsilon && Math.abs(j.velocity) < j.epsilon * 20) {
          j.value = goal;
          j.velocity = 0;
        } else moving = true;
      }
    }
    return moving;
  }
}
