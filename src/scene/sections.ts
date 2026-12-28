// Encuadre, color y luz de las ocho secciones. Cámara y poses salen de PROMPT.md, sección 6.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { Pose } from './path';
import { assembly, type Vec3 } from './spec';

export interface Mood {
  /** Intensidad de la luz principal, el contorno derecho, el contorno izquierdo y el entorno. */
  key: number;
  rim: number;
  rimLeft: number;
  environment: number;
  /** Rebote del color de fondo sobre los objetos. */
  bounce: number;
  shadow: string;
  shadowStrength: number;
}

export interface SectionScene {
  id: number;
  name: string;
  background: string;
  text: string;
  /** `closer`: en pantallas más angostas que 16:9 el objeto se achica menos, para que siga tapando el título. */
  camera: { from: Vec3; to: Vec3; fov: number; closer?: boolean };
  /** Ajustes para pantallas verticales: desde dónde se mira y dónde queda el maletín del fondo. */
  tall?: { from?: Vec3; case?: Vec3 };
  /** Lugar del maletín mientras el portfolio está abierto. `blur` lo desenfoca. */
  case: { position: Vec3; turnY: number; blur?: boolean };
  portfolio?: { id: number; position: Vec3; turnY: number; turnX: number; anchor: Vec3; flaps: Record<string, number> };
  mood: Mood;
}

const light: Mood = { key: 2.5, rim: 1.2, rimLeft: 0.4, environment: 0.8, bounce: 0.9, shadow: '#2b1a12', shadowStrength: 0.62 };

/** Punto de vista sobre el maletín abierto cuando un portfolio vuelve y sale el siguiente. */
export interface Hub {
  from: Vec3;
  to: Vec3;
  fov: number;
}

/** Uno por cada cambio de sección, de la 3 a la 8. Cada paso mira el maletín desde otro lado. */
export const hubs: Hub[] = [
  { from: [0.35, 2.55, 2.75], to: [-0.02, 0.78, 0], fov: 36 },
  { from: [-1.15, 2.35, 2.7], to: [0.05, 0.8, 0], fov: 36 },
  { from: [1.2, 2.5, 2.55], to: [-0.05, 0.8, 0], fov: 36 },
  { from: [-0.55, 3.0, 2.6], to: [0, 0.85, 0], fov: 38 },
  { from: [-1.5, 2.1, 2.7], to: [0.05, 0.78, 0], fov: 36 },
  { from: [1.35, 2.2, 3], to: [-0.1, 0.75, 0], fov: 34 },
];

export const sections: SectionScene[] = [
  {
    id: 1,
    name: 'Portada',
    background: '#f7f6f3',
    text: '#212739',
    camera: { from: [-2.4, 0.62, 3.85], to: [-0.82, 0.6, 0], fov: 32, closer: true },
    case: { position: [0, 0, 0], turnY: 0 },
    mood: light,
  },
  {
    id: 2,
    name: 'Apertura',
    background: '#ffcdc8',
    text: '#212739',
    camera: { from: [0.58, 3.08, 2.22], to: [-0.62, 0.64, -0.14], fov: 36 },
    case: { position: [0, 0, 0], turnY: 0 },
    mood: { ...light, shadow: '#5a1a14', shadowStrength: 0.55 },
  },
  {
    id: 3,
    name: 'Crea tu perfil',
    background: '#e44230',
    text: '#ffffff',
    camera: { from: [-0.84, 1.2, 3.65], to: [0.04, 0.9, 0.4], fov: 32 },
    case: { position: [1.7, -0.3, -2.5], turnY: -28, blur: true },
    portfolio: { id: 1, position: [0.78, 0.95, 0.6], turnY: 20, turnX: -10, anchor: [25, 0, 2], flaps: { tapa: 158 } },
    mood: { ...light, rim: 1.8, rimLeft: 0.9, shadow: '#4a0d06', shadowStrength: 0.55 },
  },
  {
    id: 4,
    name: 'Crea tu CV',
    background: '#ebe7df',
    text: '#212739',
    camera: { from: [0.9, 0.6, 3.3], to: [-0.08, 1, 0.4], fov: 36 },
    case: { position: [-1.9, -0.1, -2.3], turnY: 30, blur: true },
    portfolio: { id: 2, position: [-0.62, 1, 0.6], turnY: -22, turnX: -14, anchor: [0, 8, 2], flaps: { superior: 175, inferior: 162 } },
    mood: light,
  },
  {
    id: 5,
    name: 'Descubre tus matches',
    background: '#212739',
    text: '#ffffff',
    camera: { from: [-0.4, 2.3, 3.3], to: [0.04, 0.66, 0.4], fov: 32 },
    // Más abajo que en el storyboard: ahí la tapa quedaba detrás del logo.
    case: { position: [-2.85, -1.36, -3.4], turnY: 24, blur: true },
    portfolio: { id: 3, position: [0.62, 0.7, 0.4], turnY: 26, turnX: -48, anchor: [0, -45, 2], flaps: { superior: 126, inferior: 169 } },
    mood: { key: 2.4, rim: 7.5, rimLeft: 5, environment: 1.05, bounce: 1, shadow: '#05070d', shadowStrength: 0.7 },
  },
  {
    id: 6,
    name: 'Conoce tu Job Fitness',
    background: '#ffaba2',
    text: '#470e08',
    camera: { from: [-0.34, 4.3, 0.66], to: [-0.34, 0.6, 0.26], fov: 30 },
    case: { position: [3.6, 0, -0.3], turnY: 0 },
    portfolio: {
      id: 4,
      position: [0, 0.6, 0],
      turnY: 0,
      turnX: -82,
      anchor: [0, 0, 2],
      flaps: { superior: 162, inferior: 162, izquierda: 162, derecha: 162 },
    },
    mood: { ...light, key: 2.8, shadow: '#5a1a14', shadowStrength: 0.5 },
  },
  {
    id: 7,
    name: 'Explora el mercado laboral',
    background: '#470e08',
    text: '#ffe4e1',
    camera: { from: [-1.3, 1.5, 3], to: [-0.04, 0.7, 0.3], fov: 36 },
    tall: { from: [-0.75, 3.1, 2.1], case: [4.5, 0, -1.5] },
    case: { position: [4.3, 0.3, -4.3], turnY: -30, blur: true },
    portfolio: { id: 5, position: [0.1, 0.4, 0.4], turnY: -24, turnX: -58, anchor: [0, 0, 2], flaps: { izquierda: 162, derecha: 162 } },
    mood: { key: 2.4, rim: 7.5, rimLeft: 5, environment: 1.05, bounce: 1, shadow: '#120200', shadowStrength: 0.7 },
  },
  {
    id: 8,
    name: 'Cierre',
    background: '#f7f6f3',
    text: '#212739',
    camera: { from: [2.05, 1.5, 3.52], to: [-0.92, 0.58, -0.04], fov: 30 },
    case: { position: [0, 0, 0], turnY: 0 },
    mood: light,
  },
];

const scale = new Vector3().setScalar(assembly.raiz.escala);

/**
 * Pose del nodo `portfolio_N` para que el punto de anclaje quede en su lugar del mundo.
 * `caseInverse` pasa del mundo al sistema del maletín, en milímetros.
 */
export function displayPose(view: NonNullable<SectionScene['portfolio']>, caseInverse: Matrix4): Pose {
  const spec = assembly.portfolios.find((p) => p.id === view.id)!;
  const { degToRad } = MathUtils;
  const rotation = new Quaternion().setFromEuler(new Euler(degToRad(view.turnX), degToRad(view.turnY), 0, 'YXZ'));
  const matrix = new Matrix4()
    .compose(new Vector3(...view.position), rotation, scale)
    .multiply(new Matrix4().makeTranslation(...(view.anchor.map((x, k) => spec.centro[k] - x) as Vec3)))
    .premultiply(caseInverse);
  const position = new Vector3();
  const local = new Quaternion();
  matrix.decompose(position, local, new Vector3());
  return { position: position.toArray(), rotation: local };
}
