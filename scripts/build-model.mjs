// Convierte los STL de modelo-stl/ en public/models/maletin.glb.
// Uso: npm run build:model
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { isClosed, namePortfolioParts, readStl, splitParts } from './lib/stl.mjs';
import { creasedGeometry, faceMasks } from './lib/surface.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/models/maletin.glb');
const LIMIT_KB = 350;
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/scene/assembly.json'), 'utf8'));
const rad = MathUtils.degToRad;

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('maletin');
const totals = { triangulos: 0, vertices: 0 };

const srgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const material = (name, hex, metal, rough) =>
  doc.createMaterial(name).setBaseColorFactor([...srgb(hex), 1]).setMetallicFactor(metal).setRoughnessFactor(rough);
const materials = {
  cuero: material('cuero', '#6a4128', 0, 0.55),
  laton: material('laton', '#b8935a', 1, 0.35),
};
for (const p of spec.portfolios) materials[`carton_${p.id}`] = material(`carton_${p.id}`, p.color, 0, 0.9);

const node = (name, parent, { t = [0, 0, 0], euler = [0, 0, 0] } = {}) => {
  const q = new Quaternion().setFromEuler(new Euler(...euler));
  const n = doc.createNode(name).setTranslation(t).setRotation([q.x, q.y, q.z, q.w]);
  parent.addChild(n);
  return n;
};

/** Crea la malla en el sistema de su nodo padre, en milímetros y sin transformación propia. */
function addMesh(name, parent, mesh, mat, { matrix, interior } = {}) {
  const V = matrix ? mesh.V.map((p) => new Vector3(...p).applyMatrix4(matrix).toArray()) : mesh.V;
  const placed = { V, F: mesh.F };
  const g = creasedGeometry(placed, faceMasks(placed, interior));
  const acc = (type, array, normalized = false) =>
    doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setIndices(acc('SCALAR', g.index))
    .setAttribute('POSITION', acc('VEC3', g.position))
    .setAttribute('NORMAL', acc('VEC3', g.normal))
    .setAttribute('_MASCARA', acc('VEC4', g.mask, true))
    .setMaterial(mat);
  parent.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  totals.triangulos += g.index.length / 3;
  totals.vertices += g.position.length / 3;
}

const read = (file) => {
  const mesh = readStl(path.join(ROOT, 'modelo-stl', `${file}.stl`));
  if (!isClosed(mesh)) console.warn(`Aviso: ${file}.stl tiene aristas abiertas`);
  return mesh;
};

// Todo cuelga de una raíz que pasa de «mm, Z arriba» a «unidades de three.js, Y arriba».
const root = doc
  .createNode('maletin')
  .setRotation([Math.sin(rad(spec.raiz.rotacionX) / 2), 0, 0, Math.cos(rad(spec.raiz.rotacionX) / 2)])
  .setScale([spec.raiz.escala, spec.raiz.escala, spec.raiz.escala]);
scene.addChild(root);

const hinge = spec.bisagra.punto;
const pivot = node('bisagra', root, { t: hinge });
const lidFrame = node('bisagra_marco', pivot, { t: hinge.map((x) => -x) });
const clasp = node('cierre_eje', root, { t: spec.piezas.cierre.posicion, euler: [0, rad(spec.cierre.bloqueado), 0] });

// Gamuza: el hueco del cuerpo y la cara de adentro de la tapa.
const interiors = {
  cuerpo: ([x, y, z]) => Math.abs(x) < 53.05 && y > -24.15 && y < 19.95 && z > 2.95 && z < 84.95,
  tapa: ([, y, z], n) => (n[2] < -0.99 && Math.abs(z - 85) < 0.05) || (n[1] > 0.99 && Math.abs(y + 26.99) < 0.05),
};

for (const [name, p] of Object.entries(spec.piezas)) {
  const onClasp = p.padre === 'cierre';
  const matrix = new Matrix4()
    .makeRotationX(rad(p.rotacionX))
    .setPosition(...(onClasp ? [0, 0, 0] : p.posicion));
  const parent = { raiz: root, bisagra: lidFrame, cierre: clasp }[p.padre];
  addMesh(name, parent, read(p.archivo), materials[p.material], { matrix, interior: interiors[name] });
}

for (const p of spec.portfolios) {
  const parts = namePortfolioParts(splitParts(read(p.archivo)), p);
  const group = node(`portfolio_${p.id}`, root, { t: p.posicion, euler: [Math.PI / 2, 0, rad(p.giroZ)] });
  // Dentro del marco valen las coordenadas de cada archivo STL.
  const frame = node(`portfolio_${p.id}_marco`, group, { t: p.centro.map((x) => -x) });
  const mat = materials[`carton_${p.id}`];
  addMesh(`p${p.id}_base`, frame, parts.base, mat);
  for (const s of p.solapas) {
    const a = rad(s.plegado);
    const axis = node(`p${p.id}_${s.id}_eje`, frame, { t: s.punto, euler: s.eje === 'x' ? [a, 0, 0] : [0, a, 0] });
    const inner = node(`p${p.id}_${s.id}_marco`, axis, { t: s.punto.map((x) => -x) });
    addMesh(`p${p.id}_${s.id}`, inner, parts[s.id], mat);
  }
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8 }));
doc.getRoot().getAsset().generator = 'SerenGPT build-model';

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const glb = await io.writeBinary(doc);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, glb);

const kb = glb.length / 1024;
console.log(`maletin.glb: ${kb.toFixed(0)} KB, ${totals.triangulos} triángulos, ${totals.vertices} vértices`);
if (kb > LIMIT_KB) {
  console.error(`Supera el límite de ${LIMIT_KB} KB`);
  process.exit(1);
}
