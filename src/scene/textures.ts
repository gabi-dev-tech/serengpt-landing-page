// Texturas generadas en la tarjeta gráfica al cargar. No se descargan: son código propio.
// Canales: RG = pendiente del relieve, B = altura (0 hueco, 1 cresta), A = variación lenta.
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';

const NOISE = /* glsl */ `
  // Todo el ruido es periódico: la textura se repite sin costuras.
  vec2 hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float valueNoise(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash2(mod(i, period)).x, b = hash2(mod(i + vec2(1, 0), period)).x;
    float c = hash2(mod(i + vec2(0, 1), period)).x, d = hash2(mod(i + vec2(1, 1), period)).x;
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 uv, float period, int octaves) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += amp * valueNoise(uv * period + float(i) * 17.0, period);
      period *= 2.0;
      amp *= 0.5;
    }
    return sum / (1.0 - amp * 2.0);
  }
  // Distancia al centro más cercano y al borde entre celdas.
  vec3 cells(vec2 uv, float period) {
    vec2 p = uv * period, i = floor(p), f = fract(p);
    float d1 = 9.0, d2 = 9.0;
    float id = 0.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(x, y);
        vec2 h = hash2(mod(i + g, period));
        float d = length(g + 0.15 + 0.7 * h - f);
        if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d;
      }
    return vec3(d1, d2 - d1, id);
  }
`;

const LEATHER = /* glsl */ `
  float height(vec2 uv) {
    vec2 warp = vec2(fbm(uv, 9.0, 3), fbm(uv + 0.37, 9.0, 3)) - 0.5;
    vec3 big = cells(uv + warp * 0.045, 34.0);
    vec3 small = cells(uv + warp * 0.03 + 0.21, 83.0);
    float pebble = smoothstep(0.0, 0.42, big.y) * (0.72 + 0.28 * big.z);
    float fine = smoothstep(0.0, 0.5, small.y);
    float wrinkle = smoothstep(0.0, 0.09, abs(fbm(uv + warp * 0.05, 11.0, 4) - 0.5));
    return pebble * 0.6 + fine * 0.2 + wrinkle * 0.12 + fbm(uv, 170.0, 2) * 0.08;
  }
  float slow(vec2 uv) { return fbm(uv + 0.5 * vec2(fbm(uv, 4.0, 3)), 4.0, 5); }
`;

const CLOTH = /* glsl */ `
  // Ligamento tafetán: la trama y la urdimbre se turnan por encima.
  float height(vec2 uv) {
    const float N = 40.0;
    vec2 p = uv * N;
    p += 0.32 * (vec2(fbm(uv, 13.0, 2), fbm(uv + 0.4, 13.0, 2)) - 0.5);
    vec2 cell = floor(p), f = fract(p) * 2.0 - 1.0;
    float over = mod(cell.x + cell.y, 2.0);
    vec2 thick = 0.78 + 0.22 * vec2(valueNoise(vec2(cell.x, p.y * 0.5), N), valueNoise(vec2(p.x * 0.5, cell.y), N));
    float warpT = sqrt(max(0.0, 1.0 - pow(f.x / thick.x, 2.0))) * (0.55 + 0.45 * (over > 0.5 ? cos(f.y * 1.4) : 0.0));
    float weftT = sqrt(max(0.0, 1.0 - pow(f.y / thick.y, 2.0))) * (0.55 + 0.45 * (over > 0.5 ? 0.0 : cos(f.x * 1.4)));
    float fibre = fbm(uv, 210.0, 2);
    return max(warpT, weftT) * 0.85 + fibre * 0.15;
  }
  float slow(vec2 uv) {
    float slubX = fbm(vec2(uv.x * 9.0, uv.y), 4.0, 2), slubY = fbm(vec2(uv.x, uv.y * 9.0), 4.0, 2);
    return 0.5 * fbm(uv, 5.0, 4) + 0.25 * (slubX + slubY);
  }
`;

const METAL = /* glsl */ `
  // Latón usado: ondulación muy suave del fundido y rayas finas de limpiarlo.
  float height(vec2 uv) {
    float dents = fbm(uv, 5.0, 2);
    float lines = valueNoise(vec2(uv.x * 260.0, uv.y * 4.0 + 7.0), 260.0) * 0.5 + valueNoise(vec2(uv.x * 6.0, uv.y * 190.0), 190.0) * 0.5;
    float scratch = smoothstep(0.012, 0.0, abs(fbm(uv + 0.13, 6.0, 1) - 0.5) - 0.001) * 0.5;
    return dents * 0.75 + lines * 0.05 - scratch * 0.03;
  }
  float slow(vec2 uv) { return fbm(uv + 0.4 * vec2(fbm(uv, 5.0, 3)), 6.0, 5); }
`;

function bake(renderer: WebGLRenderer, body: string, relief: number, size: number): Texture {
  const target = new WebGLRenderTarget(size, size, {
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    colorSpace: NoColorSpace,
    depthBuffer: false,
  });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const material = new ShaderMaterial({
    depthTest: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      ${NOISE}
      ${body}
      void main() {
        const float e = 1.0 / ${size.toFixed(1)};
        float h = height(vUv);
        vec2 slope = vec2(h - height(vUv + vec2(e, 0.0)), h - height(vUv + vec2(0.0, e))) * ${relief.toFixed(2)};
        slope = slope / sqrt(1.0 + dot(slope, slope));
        gl_FragColor = vec4(slope * 0.5 + 0.5, clamp(h, 0.0, 1.0), slow(vUv));
      }`,
  });
  const quad = new Mesh(new PlaneGeometry(1, 1), material);
  quad.frustumCulled = false;
  const scene = new Scene().add(quad);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera());
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  material.dispose();
  return target.texture;
}

export interface Textures {
  leather: Texture;
  cloth: Texture;
  metal: Texture;
}

export const createTextures = (renderer: WebGLRenderer, size = 1024): Textures => ({
  leather: bake(renderer, LEATHER, 9, size),
  cloth: bake(renderer, CLOTH, 7, size),
  metal: bake(renderer, METAL, 9, size / 2),
});
