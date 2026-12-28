// Encuadre. En horizontal usa las cámaras de sections.ts; en vertical busca la distancia
// para que el objeto llene el hueco que deja el texto, sin cambiar el punto de vista.
import { MathUtils, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import type { SectionScene } from './sections';

const { degToRad, radToDeg } = MathUtils;
const WIDE = 16 / 9;

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** La misma condición que usa page.css para la composición vertical. */
export const isTall = (width: number, height: number) => width <= height;

export function frameWide(camera: PerspectiveCamera, section: SectionScene): void {
  const { from, to, fov } = section.camera;
  // Por debajo de 16:9 se abre el campo para conservar el ancho del encuadre.
  const widen = Math.max(1, WIDE / camera.aspect) ** (section.camera.closer ? 0.3 : 1);
  camera.clearViewOffset();
  camera.fov = 2 * radToDeg(Math.atan(Math.tan(degToRad(fov) / 2) * widen));
  camera.position.set(...from);
  camera.lookAt(...to);
  camera.updateProjectionMatrix();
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

export function frameTall(
  camera: PerspectiveCamera,
  section: SectionScene,
  objects: Object3D[],
  area: Area,
  width: number,
  height: number,
): void {
  const points = corners(objects);
  if (!points.length) return frameWide(camera, section);
  const center = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
  const direction = new Vector3(...(section.tall?.from ?? section.camera.from)).sub(new Vector3(...section.camera.to)).normalize();
  camera.clearViewOffset();
  camera.fov = 30;
  camera.updateProjectionMatrix();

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
    x = ((min.x + max.x) / 4 + 0.5) * width;
    y = (0.5 - (min.y + max.y) / 4) * height;
    distance *= Math.max(w / (area.right - area.left), h / (area.bottom - area.top));
  }
  // Se desplaza la imagen, no la cámara: la perspectiva del objeto no cambia.
  camera.setViewOffset(width, height, x - (area.left + area.right) / 2, y - (area.top + area.bottom) / 2, width, height);
}
