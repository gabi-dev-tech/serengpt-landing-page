// Recorrido de un portfolio desde su ranura hasta la pose en la que se abre.
// Trabaja en el sistema del maletín: milímetros, Z arriba, frente hacia -Y.
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { PortfolioSpec, Vec3 } from './spec';

const { clamp, degToRad, smoothstep } = MathUtils;

/** Fracción del recorrido que ocupa la subida, y cuánto sube. */
const LIFT_END = 0.45;
export const LIFT_MM = 115;
/** A partir de aquí empieza a desplazarse: ya subió 104 mm y pasa por encima de los demás. */
export const TRAVEL_START = LIFT_END * 0.7;
/** Con este avance se considera fuera y puede abrir sus solapas. */
export const CLEAR = 0.97;

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const UPRIGHT = new Quaternion().setFromAxisAngle(X, Math.PI / 2);

const liftAt = (s: number) => LIFT_MM * (1 - (1 - clamp(s / LIFT_END, 0, 1)) ** 2);

/** Avance que corresponde a una subida en milímetros. Sirve para asomar las pestañas. */
export const progressForLift = (mm: number) => LIFT_END * (1 - Math.sqrt(1 - clamp(mm / LIFT_MM, 0, 1)));

export interface Pose {
  position: Vec3;
  /** Orientación del portfolio ya fuera, sin el giro de media vuelta del número 3. */
  rotation: Quaternion;
}

const slot = new Vector3();
const target = new Vector3();
const position = new Vector3();
const rotation = new Quaternion();
const spin = new Quaternion();
const one = new Vector3(1, 1, 1);

/** Transformación del nodo `portfolio_N` para un avance `s` entre 0 (guardado) y 1 (fuera). */
export function portfolioMatrix(spec: PortfolioSpec, s: number, out: Pose, result = new Matrix4()): Matrix4 {
  const u = clamp((s - TRAVEL_START) / (1 - TRAVEL_START), 0, 1);
  const move = smoothstep(u, 0, 1);
  const turn = smoothstep(u, 0.35, 1);

  slot.fromArray(spec.posicion);
  slot.z += liftAt(s);
  position.lerpVectors(slot, target.fromArray(out.position), move);
  // Primero se aleja y después baja: así no roza el borde del maletín.
  position.z = slot.z + (target.z - slot.z) * turn;
  rotation.slerpQuaternions(UPRIGHT, out.rotation, turn);
  if (spec.giroZ) rotation.multiply(spin.setFromAxisAngle(Z, degToRad(spec.giroZ) * (1 - turn)));
  return result.compose(position, rotation, one);
}

/** Pose de la página de prueba: de pie, delante del maletín. */
export const PREVIEW_POSE: Pose = { position: [0, -150, 115], rotation: UPRIGHT.clone() };
