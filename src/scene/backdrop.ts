// Desenfoque del maletín de fondo. Solo se desenfoca lo que está atrás: se dibuja aparte,
// a media resolución, se suaviza en dos pasadas y se compone detrás del portfolio nítido.
import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }';

/** Capas de dibujo: lo que se puede desenfocar y lo que siempre está en foco. */
export const LAYER_BACK = 1;
export const LAYER_FRONT = 2;

export class Backdrop {
  private readonly sharp = this.target(4);
  private readonly half = this.target(0);
  private readonly soft = this.target(0);
  private readonly flat = new OrthographicCamera();
  private readonly quad = new Mesh(new PlaneGeometry(1, 1));
  private readonly stage = new Scene().add(this.quad);
  private readonly blur = new ShaderMaterial({
    uniforms: { uImagen: { value: null }, uPaso: { value: new Vector2() } },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D uImagen;
      uniform vec2 uPaso;
      varying vec2 vUv;
      void main() {
        vec4 suma = texture2D(uImagen, vUv) * 0.1329;
        float pesos[6];
        pesos[0] = 0.1258; pesos[1] = 0.1067; pesos[2] = 0.0811; pesos[3] = 0.0553; pesos[4] = 0.0337; pesos[5] = 0.0309;
        for (int i = 0; i < 6; i++) {
          vec2 d = uPaso * float(i + 1);
          suma += (texture2D(uImagen, vUv + d) + texture2D(uImagen, vUv - d)) * pesos[i];
        }
        gl_FragColor = suma;
      }`,
  });
  private readonly compose = new ShaderMaterial({
    uniforms: { uImagen: { value: null } },
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D uImagen;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(uImagen, vUv);
        gl_FragColor = vec4(c.rgb / max(c.a, 1e-4), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
      }`,
  });

  constructor(private readonly renderer: WebGLRenderer) {
    this.quad.frustumCulled = false;
  }

  private target(samples: number): WebGLRenderTarget {
    return new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples, depthBuffer: samples > 0 });
  }

  resize(width: number, height: number, scale: number): void {
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    for (const t of [this.sharp, this.half, this.soft]) t.setSize(w, h);
  }

  /** `radius` en fracciones del alto de la pantalla. */
  render(scene: Scene, camera: PerspectiveCamera, radius: number): void {
    const { renderer, quad, blur, compose } = this;
    const { width, height } = this.sharp;
    const step = (radius * height) / 5;

    renderer.setRenderTarget(this.sharp);
    renderer.clear();
    camera.layers.set(LAYER_BACK);
    renderer.render(scene, camera);

    quad.material = blur;
    blur.uniforms.uImagen.value = this.sharp.texture;
    blur.uniforms.uPaso.value.set(step / width, 0);
    renderer.setRenderTarget(this.half);
    renderer.render(this.stage, this.flat);
    blur.uniforms.uImagen.value = this.half.texture;
    blur.uniforms.uPaso.value.set(0, step / height);
    renderer.setRenderTarget(this.soft);
    renderer.render(this.stage, this.flat);

    renderer.setRenderTarget(null);
    renderer.clear();
    quad.material = compose;
    compose.uniforms.uImagen.value = this.soft.texture;
    renderer.render(this.stage, this.flat);
    camera.layers.set(LAYER_FRONT);
    renderer.render(scene, camera);
  }
}
