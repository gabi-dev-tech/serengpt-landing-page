// Une articulaciones, maletín y portfolios en un mismo espacio.
// El maletín se aparta según cuánto salió de verdad cada portfolio, no según el scroll:
// por rápido que se mueva la página, siempre hay sitio y nada se cruza.
import { MathUtils, Matrix4, Vector3 } from 'three';
import { outId, type Joints } from './joints';
import { PREVIEW_POSE, TRAVEL_START, type Pose } from './path';
import type { Rig } from './rig';
import { displayPose, sections } from './sections';
import { assembly } from './spec';

const { clamp, degToRad, smootherstep } = MathUtils;
const LEAVE = TRAVEL_START * 0.55;
const CASE_FOCUS = new Vector3(0, 0.55, 0);

/** Sección de cada portfolio. */
export const viewOf = (portfolio: number) => sections[portfolio + 1];

export class Choreography {
  /** Composición vertical: cambia el lugar de algunos maletines de fondo. */
  tall = false;
  /** Balanceo de la portada, en grados. */
  sway = { yaw: 0, pitch: 0 };
  /** Cuánto se fue la escena hacia la pose de lectura de cada portfolio, de 0 a 1. */
  readonly weights: number[] = assembly.portfolios.map(() => 0);
  /** Lo que ilumina la luz principal. */
  readonly focus = new Vector3();
  /** Portfolio que está más afuera, o 0. */
  lead = 0;
  private readonly inverse = new Matrix4();
  private readonly poses = new Map<number, Pose>();
  private readonly v = new Vector3();

  constructor(
    readonly rig: Rig,
    readonly joints: Joints,
  ) {}

  place(): void {
    const { rig, joints, weights, focus } = this;
    const { root } = rig;
    root.position.set(0, 0, 0);
    focus.copy(CASE_FOCUS);
    let turn = this.sway.yaw;
    let most = 0;
    this.lead = 0;
    assembly.portfolios.forEach((p, i) => {
      const s = joints.get(outId(p.id)).value;
      const w = smootherstep(clamp((s - LEAVE) / (1 - LEAVE), 0, 1), 0, 1);
      weights[i] = w;
      if (s > most && s > TRAVEL_START * 0.5) {
        most = s;
        this.lead = p.id;
      }
      const view = viewOf(p.id);
      const [x, y, z] = (this.tall && view.tall?.case) || view.case.position;
      // Retrocede primero y se corre al costado después: describe una curva.
      root.position.add(this.v.set(x * w ** 1.25, y * w, z * w ** 0.9));
      turn += view.case.turnY * w;
      focus.addScaledVector(this.v.set(...view.portfolio!.position).sub(CASE_FOCUS), w);
    });
    root.rotation.set(degToRad(this.sway.pitch), degToRad(turn), 0);
    root.updateMatrixWorld(true);
    this.inverse.copy(rig.node('maletin').matrixWorld).invert();
    for (const p of assembly.portfolios) this.poses.set(p.id, displayPose(viewOf(p.id).portfolio!, this.inverse));
    rig.apply(joints, (id) => this.poses.get(id) ?? PREVIEW_POSE);
    root.updateMatrixWorld(true);
  }
}
