// Cuero, latón y cartón entelado. Un solo parche sobre los materiales físicos de three.js:
// el relieve se proyecta por cajas en milímetros, así el grano mide lo mismo en todas las piezas.
import { Color, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, ShaderMaterial, type Material, type Texture } from 'three';
import { assembly } from './spec';
import type { Textures } from './textures';

/** Datos que comparten todos los materiales y cambian con la escena. */
export interface SurfaceUniforms {
  /** Pasa del mundo a los milímetros del maletín. Sirve para oscurecer lo que está dentro. */
  uAMaletin: { value: Matrix4 };
  /** 1 cuando el maletín apoya en el suelo: oscurece la base. */
  uApoyo: { value: number };
  /** 1 cuando el maletín está en escena. Si no, nada se oscurece por estar dentro. */
  uDentro: { value: number };
  /** 1 con la tapa cerrada. */
  uCerrada: { value: number };
}

export const createSurfaceUniforms = (): SurfaceUniforms => ({ uAMaletin: { value: new Matrix4() }, uApoyo: { value: 1 }, uCerrada: { value: 1 }, uDentro: { value: 1 } });

const VERTEX_HEAD = /* glsl */ `
  attribute vec4 _mascara;
  uniform mat4 uAMaletin;
  varying vec3 vMm;
  varying vec3 vNormalMm;
  varying vec4 vMascara;
  varying vec3 vEnMaletin;
`;
const VERTEX_BODY = /* glsl */ `
  vMm = position;
  vNormalMm = normal;
  vMascara = _mascara;
  vEnMaletin = (uAMaletin * modelMatrix * vec4(position, 1.0)).xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
  uniform mat3 normalMatrix;
  uniform sampler2D uRelieve;
  uniform float uApoyo, uCerrada, uDentro;
  varying vec3 vMm;
  varying vec3 vNormalMm;
  varying vec4 vMascara;
  varying vec3 vEnMaletin;

  // Lo que calcula cada material y usa después el sombreado.
  vec3 sNormal;
  float sRugosidad, sBrillo, sOclusion, sBarniz;

  struct Caja { vec2 uv; vec2 dx; vec2 dy; vec3 t; vec3 b; };
  Caja proyectar(vec3 n) {
    vec3 a = abs(n), dx = dFdx(vMm), dy = dFdy(vMm);
    if (a.x > a.y && a.x > a.z) return Caja(vMm.yz, dx.yz, dy.yz, vec3(0, 1, 0), vec3(0, 0, 1));
    if (a.y > a.z) return Caja(vMm.xz, dx.xz, dy.xz, vec3(1, 0, 0), vec3(0, 0, 1));
    return Caja(vMm.xy, dx.xy, dy.xy, vec3(1, 0, 0), vec3(0, 1, 0));
  }
  // Muestra la textura con una baldosa de «mm» milímetros. El giro evita que se note la repetición.
  vec4 muestra(Caja c, float mm, float giro) {
    mat2 r = mat2(cos(giro), sin(giro), -sin(giro), cos(giro)) / mm;
    return textureGrad(uRelieve, r * c.uv, r * c.dx, r * c.dy);
  }
  vec3 inclinar(vec3 n, Caja c, vec4 tex, float giro, float fuerza) {
    vec2 s = (tex.xy * 2.0 - 1.0) * fuerza;
    s = mat2(cos(giro), -sin(giro), sin(giro), cos(giro)) * s;
    return normalize(n + c.t * s.x + c.b * s.y);
  }
  // Cielo que ve un punto a cierta profundidad dentro del maletín.
  float hundido(float ancho) {
    vec3 p = vEnMaletin;
    float dentro = uDentro * step(abs(p.x), 53.2) * step(-24.3, p.y) * step(p.y, 20.1) * step(2.0, p.z);
    float hondo = max(0.0, 86.0 - p.z) / ancho;
    return mix(1.0, 1.0 / sqrt(1.0 + hondo * hondo), dentro);
  }
`;

const LEATHER = /* glsl */ `
  uniform vec3 uGamuza, uHilo, uGastado, uTostado;
  void superficie(inout vec3 color) {
    vec3 n = normalize(vNormalMm);
    Caja c = proyectar(n);
    float px = length(c.dx) + length(c.dy);
    vec4 grano = muestra(c, 30.0, 0.0);
    vec4 lento = muestra(c, 171.0, 0.65);
    vec4 medio = muestra(c, 83.0, 2.1);
    float interior = step(0.5, vMascara.z);
    float hilo = step(0.5, vMascara.x);
    // En la bisagra no hay roce: las franjas entre nudillos quedarían a rayas.
    float canto = step(0.5, vMascara.y) * (1.0 - interior) * step(vMm.y, 21.9);

    // Distancia a la arista más cercana de la caja: ahí el cuero se redondea y se gasta.
    vec3 a = abs(n);
    float frente = n.z > 0.5 ? 29.4 : 26.5;
    vec3 d = vec3(58.4 - abs(vMm.x), min(vMm.y + frente, 22.3 - vMm.y), min(vMm.z, 87.6 - vMm.z));
    vec3 haciaFuera = vec3(sign(vMm.x), vMm.y + frente < 22.3 - vMm.y ? -1.0 : 1.0, vMm.z < 43.0 ? -1.0 : 1.0);
    if (a.x > 0.9) d.x = 99.0;
    if (a.y > 0.9) d.y = 99.0;
    if (a.z > 0.9) d.z = 99.0;
    d = max(d, 0.0);
    // El borde curvo de la solapa también se gasta.
    float labio = a.y > 0.9 && vMm.y < -29.0 ? max(0.0, vMm.z - 37.0) : 99.0;
    float borde = min(min(d.x, min(d.y, d.z)), labio);
    vec3 fuera = d.x < d.y && d.x < d.z ? vec3(haciaFuera.x, 0, 0) : d.y < d.z ? vec3(0, haciaFuera.y, 0) : vec3(0, 0, haciaFuera.z);
    float curva = 1.0 - clamp((min(d.x, min(d.y, d.z)) - 1.2) / 3.2, 0.0, 1.0);
    n = normalize(n + fuera * curva * curva * 0.55 * (1.0 - canto) * (1.0 - interior));

    float roce = clamp(exp(-max(0.0, borde - 1.4) / 1.1) * smoothstep(0.32, 0.62, medio.a) + canto * (0.55 + 0.45 * medio.a), 0.0, 1.0);
    float tostado = smoothstep(17.0, 1.0, borde) * (0.55 + 0.6 * lento.a);

    vec3 cuero = color * mix(0.78, 1.04, smoothstep(0.2, 0.8, lento.a));
    cuero *= mix(0.94, 1.06, smoothstep(0.25, 0.75, medio.a));
    cuero = mix(cuero, uTostado, tostado * 0.42);
    cuero *= mix(0.62, 1.07, smoothstep(0.25, 0.85, grano.b));
    cuero = mix(cuero, uGastado, roce * 0.5 * (0.55 + 0.45 * grano.b));

    // Grano, arrugas medias y una ondulación amplia para que el brillo no sea de espejo.
    vec3 relieve = inclinar(n, c, grano, 0.0, 0.85 * (1.0 - 0.5 * roce));
    relieve = inclinar(relieve, c, medio, 2.1, 0.07);
    relieve = inclinar(relieve, c, lento, 0.65, 0.07);

    // De lejos el grano ya no se ve, pero sigue repartiendo el brillo.
    float lejos = smoothstep(0.08, 0.5, px);
    sRugosidad = mix(0.4, 0.6, smoothstep(0.25, 0.75, lento.a)) + (1.0 - grano.b) * 0.12 + lejos * 0.03 - roce * 0.05;
    sBrillo = 1.0;
    sBarniz = 1.0 - 0.6 * roce;

    // Fuelle: los pliegues de los costados guardan sombra.
    float pliegue = step(54.6, abs(vMm.x)) * step(a.y, 0.95) * step(a.z, 0.5) * step(-25.0, vMm.y) * step(vMm.y, 21.0) * step(vMm.z, 84.9);
    sOclusion = mix(1.0, smoothstep(53.8, 57.6, abs(vMm.x)) * 0.62 + 0.38, pliegue);
    sOclusion *= mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 13.0, vMm.z), uApoyo * step(a.z, 0.9) * step(vMm.y, 22.6));
    // Sombra que guarda el borde de la tapa sobre el cuerpo cuando está cerrada.
    if (n.y < -0.9 && vMm.y > -27.0 && vMm.z < 37.2) sOclusion *= 1.0 - 0.6 * uCerrada * exp(-(37.2 - vMm.z) / 1.7);
    // Asiento de las dos bases de la manija.
    if (n.z > 0.5) {
      vec2 q = abs(vec2(abs(vMm.x) - 22.0, vMm.y + 2.09)) - vec2(7.0, 7.5);
      sOclusion *= 1.0 - 0.5 * exp(-length(max(q, 0.0)) / 1.6);
    }

    // Gamuza: mate, oscura, con el pelo peinado a manchas.
    vec3 gamuza = uGamuza * mix(0.92, 1.12, smoothstep(0.2, 0.8, medio.a)) * mix(0.9, 1.08, grano.b);
    vec3 pelo = inclinar(normalize(vNormalMm), c, muestra(c, 11.0, 0.4), 0.4, 0.35);

    // Hilo encerado: se invierte el surco para que se lea como una puntada con bulto.
    vec3 ejeCara = vMascara.w > 0.83 ? vec3(0, 0, 1) : vMascara.w > 0.5 ? vec3(0, 1, 0) : vec3(1, 0, 0);
    vec3 nHilo = normalize(vNormalMm);
    nHilo = normalize(mix(-nHilo, nHilo, ejeCara) * mix(vec3(0.75), vec3(1.0), ejeCara));
    float torsion = 0.5 + 0.5 * sin((c.uv.x + c.uv.y) * 11.0);

    color = mix(cuero, gamuza, interior);
    color = mix(color, uHilo * mix(0.72, 1.08, torsion), hilo);
    sNormal = normalize(mix(mix(relieve, pelo, interior), nHilo, hilo));
    sRugosidad = mix(mix(sRugosidad, 1.0, interior), 0.72, hilo);
    sBrillo = mix(mix(sBrillo, 0.25, interior), 0.7, hilo);
    sBarniz *= (1.0 - interior) * (1.0 - hilo);
    sOclusion *= interior > 0.5 ? hundido(26.0) : 1.0;
  }
`;

const BRASS = /* glsl */ `
  uniform vec3 uPatina;
  void superficie(inout vec3 color) {
    vec3 n = normalize(vNormalMm);
    Caja c = proyectar(n);
    vec4 metal = muestra(c, 38.0, 0.35);
    vec4 lento = muestra(c, 97.0, 1.9);
    float canto = step(0.5, vMascara.y);

    // Las caras planas se abomban un poco: así el reflejo corre por la pieza, como en el latón fundido.
    vec2 lado = vec2(0.0);
    if (vMm.z > 90.0 && abs(n.y) > 0.9) {
      // Manija: distancia firmada a la línea media del arco.
      vec2 q = vec2(abs(vMm.x), vMm.z - 60.0) - vec2(22.0 - 15.0, 104.7 - 60.0 - 15.0);
      vec2 g = max(q, 0.0);
      float d = q.x > 0.0 || q.y > 0.0 ? length(g) - 15.0 : max(q.x, q.y) - 15.0;
      vec2 r = length(g) > 0.0 ? normalize(g) : q.x > q.y ? vec2(1, 0) : vec2(0, 1);
      lado = vec2(r.x * sign(vMm.x), r.y) * clamp(d / 3.4, -1.0, 1.0);
    } else if (abs(vMm.z) < 9.0 && abs(vMm.x) < 5.0 && abs(n.y) > 0.9) {
      // Cierre: distancia al eje de la cápsula.
      lado = vec2(vMm.x, sign(vMm.z) * max(abs(vMm.z) - 3.5, 0.0)) / 3.6;
    }
    n = normalize(n + vec3(lado.x, 0.0, lado.y) * 0.42);

    // La pátina se queda en manchas suaves; los cantos y lo que se toca siguen pulidos.
    float patina = smoothstep(0.3, 0.8, metal.a * 0.4 + lento.a * 0.6) * (1.0 - 0.8 * canto);
    color = mix(color * vec3(1.26, 1.19, 1.26), uPatina, patina * 0.45);
    color = min(mix(color, color * 1.18 + 0.03, canto * 0.7), 0.95);
    sNormal = inclinar(n, c, metal, 0.35, 0.22);
    sRugosidad = 0.27 + 0.16 * patina + 0.05 * metal.b;
    sBrillo = 1.0;
    sBarniz = 0.0;
    sOclusion = 1.0;
  }
`;

const CLOTH = /* glsl */ `
  uniform vec3 uLinea, uCanto, uNumero;
  void superficie(inout vec3 color) {
    vec3 n = normalize(vNormalMm);
    Caja c = proyectar(n);
    float px = length(c.dx) + length(c.dy);
    vec4 tela = muestra(c, 22.0, 0.0);
    vec4 lento = muestra(c, 97.0, 0.0);
    float linea = step(0.5, vMascara.x);
    float canto = step(0.5, vMascara.y);
    float cerca = 1.0 - smoothstep(0.12, 0.7, px);
    color *= mix(1.0, mix(0.7, 1.12, tela.b), 0.35 + 0.65 * cerca) * mix(0.9, 1.08, smoothstep(0.25, 0.75, lento.a));
    color = mix(color, uCanto, canto * 0.5);
    // Las líneas son surcos en V. Los números tienen fondo plano: van más marcados para que se lean.
    vec3 ejeCara = vMascara.w > 0.83 ? vec3(0, 0, 1) : vMascara.w > 0.5 ? vec3(0, 1, 0) : vec3(1, 0, 0);
    float plano = step(0.95, abs(dot(n, ejeCara))) + step(abs(dot(n, ejeCara)), 0.1);
    color = mix(color, mix(uLinea, uNumero, min(plano, 1.0)), linea) * 0.93;
    sNormal = inclinar(n, c, tela, 0.0, 0.75 * (1.0 - linea));
    sRugosidad = 0.94;
    sBrillo = 0.22;
    sBarniz = 0.0;
    sOclusion = hundido(9.0);
  }
`;

function patch<T extends MeshStandardMaterial>(
  material: T,
  body: string,
  relief: Texture,
  shared: SurfaceUniforms,
  colors: Record<string, string | Color>,
): T {
  const own = Object.fromEntries(Object.entries(colors).map(([k, c]) => [k, { value: new Color(c) }]));
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own, { uRelieve: { value: relief } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}\n${body}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nsuperficie(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRugosidad;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * sNormal);')
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.6));\n#endif',
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        material.specularColorBlended *= sBrillo;
        material.specularF90 *= sBrillo;
        #ifdef USE_CLEARCOAT
          material.clearcoat *= sBarniz;
        #endif`,
      )
      .replace(
        '#include <aomap_fragment>',
        `reflectedLight.indirectDiffuse *= sOclusion;
        reflectedLight.indirectSpecular *= sOclusion * sOclusion;
        reflectedLight.directDiffuse *= mix(1.0, sOclusion, 0.5);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= sOclusion * sOclusion;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => body;
  return material;
}

export function createMaterials(textures: Textures, shared: SurfaceUniforms): (name: string) => Material {
  const map = new Map<string, Material>();
  map.set(
    'cuero',
    patch(
      new MeshPhysicalMaterial({ color: '#6a4128', clearcoat: 0.3, clearcoatRoughness: 0.32 }),
      LEATHER,
      textures.leather,
      shared,
      { uGamuza: '#3a2417', uHilo: '#cfae82', uGastado: '#93643e', uTostado: '#38200f' },
    ),
  );
  map.set(
    'laton',
    patch(new MeshStandardMaterial({ color: '#b8935a', metalness: 1 }), BRASS, textures.metal, shared, { uPatina: '#5f4326' }),
  );
  for (const p of assembly.portfolios) {
    const base = new Color(p.color);
    // Sobre el portfolio grafito, los grabados se aclaran; en el resto, se oscurecen.
    const dark = p.id === 4;
    const line = base.clone().lerp(new Color(dark ? '#ffffff' : '#1d1b1c'), dark ? 0.22 : 0.42);
    const digit = base.clone().lerp(new Color(dark ? '#ffffff' : '#1d1b1c'), dark ? 0.6 : 0.78);
    const edge = base.clone().lerp(new Color('#ffffff'), dark ? 0.03 : 0.16);
    map.set(
      `carton_${p.id}`,
      patch(new MeshStandardMaterial({ color: p.color }), CLOTH, textures.cloth, shared, { uLinea: line, uCanto: edge, uNumero: digit }),
    );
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
