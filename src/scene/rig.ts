// Carga maletin.glb y mueve sus nodos según las articulaciones.
import {
  BufferAttribute,
  CanvasTexture,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { flapId, outId, type Joints } from './joints';
import { portfolioMatrix, type Pose } from './path';
import { assembly } from './spec';

const rad = MathUtils.degToRad;

/** Los enteros normalizados del GLB no admiten milímetros: primero se pasan a flotantes. */
function toMillimetres(geometry: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const source = geometry.getAttribute('position');
  const position = new BufferAttribute(new Float32Array(source.count * 3), 3);
  for (let i = 0; i < source.count; i++) position.setXYZ(i, source.getX(i), source.getY(i), source.getZ(i));
  position.applyMatrix4(matrix);
  const result = geometry.clone();
  result.setAttribute('position', position);
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

export class Rig {
  readonly root: Group;
  private readonly nodes = new Map<string, Object3D>();
  private readonly matrix = new Matrix4();

  constructor(scene: Group) {
    this.root = scene;
    scene.traverse((o) => {
      if (o.name) this.nodes.set(o.name, o);
      if (o instanceof Mesh) {
        // Deshace la cuantización: la geometría queda en milímetros, en el sistema de su marco.
        // El shader del cuero proyecta el grano sobre esas coordenadas.
        o.updateMatrix();
        o.geometry = toMillimetres(o.geometry, o.matrix);
        o.position.set(0, 0, 0);
        o.quaternion.identity();
        o.scale.set(1, 1, 1);
        o.castShadow = o.receiveShadow = true;
      }
    });
  }

  node(name: string): Object3D {
    const n = this.nodes.get(name);
    if (!n) throw new Error(`El modelo no tiene el nodo «${name}»`);
    return n;
  }

  /** Mallas del modelo, sin los añadidos como el número impreso. */
  meshes(): Mesh[] {
    const list: Mesh[] = [];
    this.root.traverse((o) => {
      if (o instanceof Mesh && !o.userData.fijo) list.push(o);
    });
    return list;
  }

  /** Asigna materiales por el nombre que traen desde el GLB: cuero, laton o carton_N. */
  setMaterials(byName: (name: string) => Material): void {
    for (const m of this.meshes()) {
      const name = (m.userData.material ??= (m.material as Material).name) as string;
      m.material = byName(name);
    }
  }

  /** Oculta el maletín y los portfolios guardados. Se usa cuando queda fuera de cuadro. */
  showCase(visible: boolean, except?: number): void {
    for (const name of ['cuerpo', 'bisagra', 'cierre_eje']) this.node(name).visible = visible;
    for (const p of assembly.portfolios) this.node(`portfolio_${p.id}`).visible = visible || p.id === except;
  }

  apply(joints: Joints, poseFor: (portfolio: number) => Pose): void {
    const value = (id: string) => joints.get(id).value;
    // Se fijan los tres ángulos: al leer un giro de 180° del GLB, three.js puede repartirlo entre ejes.
    this.node('bisagra').rotation.set(rad(-value('tapa')), 0, 0);
    this.node('cierre_eje').rotation.set(0, rad(value('cierre')), 0);
    for (const p of assembly.portfolios) {
      const group = this.node(`portfolio_${p.id}`);
      portfolioMatrix(p, value(outId(p.id)), poseFor(p.id), this.matrix);
      this.matrix.decompose(group.position, group.quaternion, group.scale);
      for (const s of p.solapas) {
        const folded = rad(s.plegado * (1 - value(flapId(p.id, s.id)) / 180));
        const axis = this.node(`p${p.id}_${s.id}_eje`);
        axis.rotation.set(s.eje === 'x' ? folded : 0, s.eje === 'y' ? folded : 0, 0);
      }
    }
  }
}

/** El 3 grabado queda mirando hacia atrás: se imprime otro en la cara frontal de su pestaña. */
async function printThree(rig: Rig): Promise<void> {
  await document.fonts.load('700 96px Manrope', '3');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8f4a4b';
  ctx.font = '700 96px Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('3', 64, 70);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const label = new Mesh(
    new PlaneGeometry(8, 8),
    new MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  label.name = 'p3_numero';
  label.userData.fijo = true;
  label.position.set(0, 99.5, -0.03);
  label.rotation.y = Math.PI;
  rig.node('p3_superior_marco').add(label);
}

export async function loadRig(url: string): Promise<Rig> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const rig = new Rig(gltf.scene as Group);
  await printThree(rig);
  return rig;
}
