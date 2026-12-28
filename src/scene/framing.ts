// Encuadres y viajes de cámara. En horizontal parte de las cámaras de sections.ts; en vertical busca
// la distancia para que el objeto llene el hueco que deja el texto, sin cambiar el punto de vista.
import { MathUtils, Mesh, PerspectiveCamera, Vector2, Vector3, type Object3D } from 'three';
import type { Vec3 } from './spec';

const { degToRad, lerp, radToDeg } = MathUtils;
const WIDE = 16 / 9;

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Posición, punto de mira, campo vertical y desplazamiento de la imagen en fracciones de pantalla. */
export interface Shot {
  from: Vector3;
  to: Vector3;
  fov: number;
  shift: Vector2;
}

export const emptyShot = (): Shot => ({ from: new Vector3(), to: new Vector3(), fov: 32, shift: new Vector2() });

/** La misma condición que usa page.css para la composición vertical. */
export const isTall = (width: number, height: number) => width <= height;

export function wideShot(view: { from: Vec3; to: Vec3; fov: number; closer?: boolean }, aspect: number): Shot {
  // Por debajo de 16:9 se abre el campo para conservar el ancho del encuadre.
  const widen = Math.max(1, WIDE / aspect) ** (view.closer ? 0.3 : 1);
  const fov = 2 * radToDeg(Math.atan(Math.tan(degToRad(view.fov) / 2) * widen));
  return { from: new Vector3(...view.from), to: new Vector3(...view.to), fov, shift: new Vector2() };
}

function corners(objects: Object3D[]): Vector3[] {
  const points: Vector3[] = [];
  for (const object of objects)
    object.traverseVisible((o) => {
      if (!(o instanceof Mesh)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox!;
      for (let i = 0; i < 8; i++)
        points.push(new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld));
    });
  return points;
}

export function tallShot(view: { from: Vec3; to: Vec3 }, objects: Object3D[], area: Area, width: number, height: number): Shot {
  const points = corners(objects);
  const center = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
  const direction = new Vector3(...view.from).sub(new Vector3(...view.to)).normalize();
  const camera = new PerspectiveCamera(30, width / height, 0.05, 40);
  let distance = 6;
  let x = 0;
  let y = 0;
  const p = new Vector3();
  for (let i = 0; i < 10; i++) {
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const min = { x: Infinity, y: Infinity };
    const max = { x: -Infinity, y: -Infinity };
    for (const q of points) {
      p.copy(q).project(camera);
      min.x = Math.min(min.x, p.x);
      max.x = Math.max(max.x, p.x);
      min.y = Math.min(min.y, p.y);
      max.y = Math.max(max.y, p.y);
    }
    const w = ((max.x - min.x) / 2) * width;
    const h = ((max.y - min.y) / 2) * height;
    x = (min.x + max.x) / 4 + 0.5;
    y = 0.5 - (min.y + max.y) / 4;
    distance *= Math.max(w / (area.right - area.left), h / (area.bottom - area.top));
  }
  // Se desplaza la imagen, no la cámara: la perspectiva del objeto no cambia.
  const shift = new Vector2(x - (area.left + area.right) / 2 / width, y - (area.top + area.bottom) / 2 / height);
  return { from: camera.position.clone(), to: center, fov: 30, shift };
}

const middle = new Vector3();

/**
 * Lleva `shot` hacia `goal`. La posición describe una curva que pasa más cerca de lo que se mira
 * y levanta un poco el vuelo; mira y campo se interpolan aparte.
 */
export function travel(shot: Shot, goal: Shot, t: number, pull = 0.24): Shot {
  if (t <= 0) return shot;
  middle.lerpVectors(shot.from, goal.from, 0.5);
  middle.x += ((shot.to.x + goal.to.x) / 2 - middle.x) * pull;
  middle.z += ((shot.to.z + goal.to.z) / 2 - middle.z) * pull;
  const a = (1 - t) ** 2;
  const b = 2 * t * (1 - t);
  const c = t * t;
  shot.from.set(
    a * shot.from.x + b * middle.x + c * goal.from.x,
    a * shot.from.y + b * middle.y + c * goal.from.y,
    a * shot.from.z + b * middle.z + c * goal.from.z,
  );
  shot.to.lerp(goal.to, t);
  shot.fov = lerp(shot.fov, goal.fov, t);
  shot.shift.lerp(goal.shift, t);
  return shot;
}

export const copyShot = (target: Shot, source: Shot): Shot => {
  target.from.copy(source.from);
  target.to.copy(source.to);
  target.fov = source.fov;
  target.shift.copy(source.shift);
  return target;
};

/** Gira la cámara alrededor de lo que mira. */
export function orbit(shot: Shot, degrees: number): Shot {
  const a = degToRad(degrees);
  const x = shot.from.x - shot.to.x;
  const z = shot.from.z - shot.to.z;
  shot.from.x = shot.to.x + x * Math.cos(a) + z * Math.sin(a);
  shot.from.z = shot.to.z - x * Math.sin(a) + z * Math.cos(a);
  return shot;
}

export function applyShot(camera: PerspectiveCamera, shot: Shot, width: number, height: number): void {
  camera.position.copy(shot.from);
  camera.lookAt(shot.to);
  camera.fov = shot.fov;
  if (shot.shift.lengthSq() > 1e-10) camera.setViewOffset(width, height, shot.shift.x * width, shot.shift.y * height, width, height);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
