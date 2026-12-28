// Materiales provisionales de la fase 1. La fase 2 los reemplaza por cuero, latón y cartón definitivos.
import { Color, Material, MeshPhysicalMaterial, MeshStandardMaterial, ShaderMaterial } from 'three';
import { assembly } from './spec';

/** Tiñe grabados, cantos e interior según la máscara que calcula build-model. */
function tintByMask<T extends MeshStandardMaterial>(material: T, engraved: string, edge: string, inside: string): T {
  const tints = { uGrabado: { value: new Color(engraved) }, uCanto: { value: new Color(edge) }, uInterior: { value: new Color(inside) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, tints);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _mascara;\nvarying vec3 vMascara;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMascara = _mascara.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMascara;\nuniform vec3 uGrabado, uCanto, uInterior;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uInterior, step(0.5, vMascara.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, uCanto, step(0.5, vMascara.y) * (1.0 - step(0.5, vMascara.z)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uGrabado, step(0.5, vMascara.x));`,
      );
  };
  return material;
}

export function previewMaterials(): (name: string) => Material {
  const map = new Map<string, Material>();
  map.set(
    'cuero',
    tintByMask(new MeshPhysicalMaterial({ color: '#6a4128', roughness: 0.55, clearcoat: 0.12 }), '#c79a6b', '#855637', '#35200f'),
  );
  map.set('laton', new MeshStandardMaterial({ color: '#b8935a', metalness: 1, roughness: 0.35 }));
  for (const p of assembly.portfolios) {
    const base = new Color(p.color);
    // Sobre el portfolio tinta, los grabados se aclaran; en el resto, se oscurecen.
    const light = p.id === 4;
    const line = base.clone().lerp(new Color(light ? '#ffffff' : '#212739'), light ? 0.25 : 0.4);
    const edge = base.clone().lerp(new Color('#ffffff'), light ? 0.015 : 0.06);
    const material = new MeshStandardMaterial({ color: p.color, roughness: 0.9 });
    map.set(`carton_${p.id}`, tintByMask(material, `#${line.getHexString()}`, `#${edge.getHexString()}`, p.color));
  }
  return (name) => map.get(name)!;
}

/** Rojo: grabados. Verde: cantos. Azul: interior. */
export function maskMaterial(): Material {
  return new ShaderMaterial({
    vertexShader: `attribute vec4 _mascara; varying vec3 vM; varying vec3 vN;
      void main() { vM = _mascara.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vM; varying vec3 vN;
      void main() {
        float light = 0.55 + 0.45 * max(0.0, dot(normalize(vN), normalize(vec3(-0.3, 0.6, 0.8))));
        vec3 color = mix(vec3(0.82), vec3(0.25, 0.45, 0.95), vM.z);
        color = mix(color, vec3(0.1, 0.72, 0.35), vM.y);
        color = mix(color, vec3(0.9, 0.1, 0.1), vM.x);
        gl_FragColor = vec4(color * light, 1.0);
      }`,
  });
}
