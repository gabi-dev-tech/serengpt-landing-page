// El estudio: paneles de luz para los reflejos, tres luces directas y sombra de contacto.
import {
  BackSide,
  Box3,
  Color,
  CustomBlending,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SrcAlphaFactor,
  Vector3,
  Vector4,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { LAYER_BACK, LAYER_FRONT } from './backdrop';
import type { SectionScene } from './sections';

/** Entorno generado en código, como un set de fotografía de producto. */
function createEnvironment(renderer: WebGLRenderer): Texture {
  const set = new Scene();
  set.add(
    new Mesh(
      new SphereGeometry(20, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec3 vP;
          void main() {
            float y = normalize(vP).y;
            vec3 arriba = vec3(0.5, 0.5, 0.52), medio = vec3(0.3, 0.29, 0.29), abajo = vec3(0.2, 0.18, 0.165);
            gl_FragColor = vec4(y > 0.0 ? mix(medio, arriba, smoothstep(0.0, 0.8, y)) : mix(medio, abajo, smoothstep(0.0, 0.6, -y)), 1.0);
          }`,
      }),
    ),
  );
  const panel = (w: number, h: number, at: [number, number, number], color: string, power: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(...at);
    m.lookAt(0, 0.6, 0);
    set.add(m);
  };
  panel(6, 5, [-7, 6, 5], '#fff5ea', 9); // caja grande, arriba a la izquierda
  panel(2.6, 5, [7.2, 3.6, 9], '#fffaf2', 18); // ventana frontal: el brillo que cruza el cuero
  panel(1.6, 7, [10, 2, 1], '#ffffff', 3); // relleno lateral
  panel(1.1, 9, [6, 4, -8], '#f6f7ff', 13); // tira de contorno derecha
  panel(1.1, 8, [-9, 3, -5], '#f6f7ff', 9); // tira de contorno izquierda
  panel(8, 0.8, [0, 10, 1.5], '#ffffff', 9); // línea cenital: dibuja la manija
  panel(2.4, 9, [1.2, 2, 11], '#050505', 1); // banderas negras: dan contraste al latón
  panel(2, 9, [-3.2, 1, 11], '#050505', 1);
  panel(14, 8, [0, -9, 2], '#1a1410', 1);
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(set, 0.015).texture;
  pmrem.dispose();
  set.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as ShaderMaterial).dispose();
    }
  });
  return texture;
}

const MAX_BLOBS = 3;

/** Sombra de contacto calculada: rectángulos desenfocados según la altura. No usa mapa de sombras. */
class ContactShadow extends Mesh<PlaneGeometry, ShaderMaterial> {
  private used = 0;

  constructor() {
    super(
      new PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        // Se dibuja primero y no tapa nada: con mezcla propia entra en la lista de opacos.
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
        depthWrite: false,
        uniforms: {
          uPlaca: { value: Array.from({ length: MAX_BLOBS }, () => new Vector4()) },
          uMedida: { value: Array.from({ length: MAX_BLOBS }, () => new Vector4()) },
          uColor: { value: new Color() },
          uFuerza: { value: 0 },
          uLuz: { value: new Vector3() },
        },
        vertexShader: `varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
        fragmentShader: /* glsl */ `
          uniform vec4 uPlaca[${MAX_BLOBS}];  // x, z, coseno, seno
          uniform vec4 uMedida[${MAX_BLOBS}]; // medio ancho, medio fondo, altura de la base, alto
          uniform vec3 uColor, uLuz;
          uniform float uFuerza;
          varying vec3 vP;
          vec2 erf2(vec2 x) { vec2 a = abs(x); vec2 t = 1.0 + (0.278393 + (0.230389 + 0.078108 * a * a) * a) * a; t *= t; return sign(x) * (1.0 - 1.0 / (t * t)); }
          float placa(vec2 p, vec2 medio, float s) {
            vec2 k = 0.5 * (erf2((p + medio) / s) - erf2((p - medio) / s));
            return k.x * k.y;
          }
          void main() {
            float luz = 1.0;
            for (int i = 0; i < ${MAX_BLOBS}; i++) {
              vec4 q = uPlaca[i], m = uMedida[i];
              if (m.x <= 0.0) continue;
              mat2 r = mat2(q.z, q.w, -q.w, q.z);
              vec2 p = r * (vP.xz - q.xy), l = r * uLuz.xz / max(uLuz.y, 0.2);
              float alto = m.z, cuerpo = m.w;
              float apoyo = 1.0 / (1.0 + alto * 5.0);
              luz *= 1.0 - 0.72 * apoyo * placa(p, m.xy - 0.012, 0.035 + alto * 0.6);
              luz *= 1.0 - 0.42 * placa(p, m.xy, 0.16 + alto * 0.55);
              // La sombra que proyecta la luz principal, larga y muy suave.
              luz *= 1.0 - 0.34 * placa(p + l * (alto + cuerpo * 0.42), m.xy + abs(l) * cuerpo * 0.36, 0.26 + (alto + cuerpo) * 0.24);
            }
            float a = (1.0 - luz) * uFuerza;
            // Un ruido mínimo evita las bandas en el degradado.
            a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0 * step(0.002, a);
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.renderOrder = -1;
  }

  begin(y: number, color: Color, strength: number, lightDirection: Vector3): void {
    this.position.y = y;
    const u = this.material.uniforms;
    u.uColor.value.copy(color);
    u.uFuerza.value = strength;
    u.uLuz.value.copy(lightDirection);
    this.used = 0;
    for (const m of u.uMedida.value as Vector4[]) m.set(0, 0, 0, 0);
  }

  addSlab(x: number, z: number, angle: number, halfW: number, halfD: number, bottom: number, height: number): void {
    if (this.used >= MAX_BLOBS) return;
    this.material.uniforms.uPlaca.value[this.used].set(x, z, Math.cos(angle), Math.sin(angle));
    this.material.uniforms.uMedida.value[this.used].set(halfW, halfD, Math.max(0, bottom), height);
    this.used++;
  }
}

export class Studio {
  readonly group = new Group();
  readonly shadow = new ContactShadow();
  readonly key = new DirectionalLight('#fff4e8');
  private readonly rim = new DirectionalLight('#fffaf4');
  private readonly rimLeft = new DirectionalLight('#fff1ea');
  private readonly bounce = new HemisphereLight('#ffffff', '#ffffff');
  private readonly box = new Box3();
  private readonly v = new Vector3();
  private readonly tint = new Color();
  private readonly shade = new Color();
  private strength = 0;

  constructor(
    renderer: WebGLRenderer,
    private readonly scene: Scene,
  ) {
    scene.environment = createEnvironment(renderer);
    const s = this.key.shadow;
    this.key.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.radius = 4;
    s.bias = -0.0004;
    s.normalBias = 0.006;
    Object.assign(s.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 0.5, far: 11 });
    this.group.add(this.key, this.key.target, this.rim, this.rim.target, this.rimLeft, this.rimLeft.target, this.bounce, this.shadow);
    // Las luces y la sombra del suelo valen para las dos capas de dibujo.
    for (const light of [this.key, this.rim, this.rimLeft, this.bounce]) {
      light.layers.enable(LAYER_BACK);
      light.layers.enable(LAYER_FRONT);
    }
    this.shadow.layers.set(LAYER_BACK);
    scene.add(this.group);
  }

  /** Mezcla la luz de dos secciones y la centra en lo que se mira. */
  setMood(from: SectionScene, to: SectionScene, t: number, focus: Vector3): void {
    const a = from.mood;
    const b = to.mood;
    const mix = (key: 'key' | 'rim' | 'rimLeft' | 'environment' | 'bounce' | 'shadowStrength') => a[key] + (b[key] - a[key]) * t;
    const aim = (light: DirectionalLight, x: number, y: number, z: number, power: number) => {
      light.position.set(focus.x + x, focus.y + y, focus.z + z);
      light.target.position.copy(focus);
      light.target.updateMatrixWorld();
      light.intensity = power;
    };
    aim(this.key, -3, 4.2, 3.6, mix('key'));
    aim(this.rim, 3.4, 2.6, -4, mix('rim'));
    aim(this.rimLeft, -4, 1.6, -3, mix('rimLeft'));
    this.scene.environmentIntensity = mix('environment');
    // El fondo tiñe lo que mira hacia abajo, como en un ciclorama de color.
    this.bounce.groundColor.set(from.background).lerp(this.tint.set(to.background), t);
    this.bounce.color.set('#ffffff').lerp(this.bounce.groundColor, 0.35);
    this.bounce.intensity = mix('bounce');
    this.shade.set(a.shadow).lerp(this.tint.set(b.shadow), t);
    this.strength = mix('shadowStrength');
  }

  updateShadow(caseRoot: Object3D, lidDegrees: number, floating: Object3D[]): void {
    const floor = caseRoot.position.y;
    const direction = this.v.copy(this.key.position).sub(this.key.target.position).normalize();
    this.shadow.begin(floor + 0.001, this.shade, this.strength, direction);
    const a = caseRoot.rotation.y;
    const at = (z: number) => new Vector3(Math.sin(a) * z, 0, Math.cos(a) * z).add(caseRoot.position);
    const base = at(0.02);
    this.shadow.addSlab(base.x, base.z, a, 0.58, 0.245, 0, 0.89);
    if (lidDegrees > 45) {
      // La sombra de la tapa aparece mientras se abre, sin saltos.
      const lid = at(-0.52);
      const open = Math.min(1, (lidDegrees - 45) / 60);
      this.shadow.addSlab(lid.x, lid.z, a, 0.58 * open, 0.3 * open, 0.95, 0.4);
    }
    for (const o of floating) {
      this.box.setFromObject(o);
      const c = this.box.getCenter(new Vector3());
      const s = this.box.getSize(new Vector3());
      const bottom = this.box.min.y - floor + s.y * 0.3;
      // Dentro del maletín no proyecta sombra propia; crece al salir.
      const out = Math.min(1, Math.max(0, (o.userData.fuera as number) ?? 1));
      if (out > 0.01) this.shadow.addSlab(c.x, c.z, 0, s.x * 0.46 * out, s.z * 0.46 * out, bottom, s.y * 0.4);
    }
  }
}
