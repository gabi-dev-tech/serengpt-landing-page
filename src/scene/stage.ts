// Dibuja la escena: modelo, materiales, luz y desenfoque. No sabe nada del scroll.
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer, type Material, type Object3D } from 'three';
import { Backdrop, LAYER_BACK, LAYER_FRONT } from './backdrop';
import { breathe } from './breathe';
import { Choreography } from './choreography';
import { Joints, outId } from './joints';
import { createMaterials, createSurfaceUniforms } from './materials';
import { loadRig, type Model, type Rig } from './rig';
import { sections, type SectionScene } from './sections';
import { assembly } from './spec';
import { Studio } from './studio';
import { createTextures } from './textures';

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.05, 40);
  readonly joints = new Joints();
  studio!: Studio;
  materials!: (name: string) => Material;
  readonly backdrop: Backdrop;
  /** Luz: de una sección a otra. */
  mood: { from: SectionScene; to: SectionScene; t: number } = { from: sections[0], to: sections[0], t: 1 };
  /** Desenfoque del maletín, de 0 a 1. */
  blur = 0;
  rig!: Rig;
  choreography!: Choreography;
  width = 1;
  height = 1;
  private readonly surface = createSurfaceUniforms();
  private front = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    // Neutral conserva los colores de la marca; ACES los vira a naranja.
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.84;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.autoClear = false;
    this.backdrop = new Backdrop(this.renderer);
  }

  async load(model: Model): Promise<void> {
    // El modelo llega mientras se preparan la luz y los materiales.
    const rig = loadRig(model);
    rig.catch(() => {});
    await breathe();
    this.studio = new Studio(this.renderer, this.scene);
    await breathe();
    this.materials = createMaterials(createTextures(this.renderer), this.surface);
    this.rig = await rig;
    await breathe();
    this.rig.setMaterials(this.materials);
    this.choreography = new Choreography(this.rig, this.joints);
    this.scene.add(this.rig.root);
    this.layer(this.rig.root, LAYER_BACK);
  }

  resize(width: number, height: number, ratio: number, blurScale = 0.5): void {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.backdrop.resize(width, height, ratio * blurScale);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private layer(object: Object3D, layer: number): void {
    object.traverse((o) => o.layers.set(layer));
  }

  /** Pasa al frente el portfolio que está fuera; los demás van con el maletín. */
  private bringForward(portfolio: number): void {
    if (portfolio === this.front) return;
    if (this.front) this.layer(this.rig.node(`portfolio_${this.front}`), LAYER_BACK);
    if (portfolio) this.layer(this.rig.node(`portfolio_${portfolio}`), LAYER_FRONT);
    this.front = portfolio;
  }

  render(): void {
    const { rig, joints, surface, choreography, renderer, camera, scene, mood } = this;
    surface.uAMaletin.value.copy(rig.node('maletin').matrixWorld).invert();
    surface.uCerrada.value = Math.max(0, 1 - joints.get('tapa').value / 8);
    const floating = assembly.portfolios
      .filter((p) => joints.get(outId(p.id)).value > 0.3)
      .map((p) => {
        const node = rig.node(`portfolio_${p.id}`);
        node.userData.fuera = (joints.get(outId(p.id)).value - 0.35) / 0.5;
        return node;
      });
    this.studio.setMood(mood.from, mood.to, mood.t, choreography.focus);
    this.studio.updateShadow(rig.root, joints.get('tapa').value, floating);
    this.bringForward(choreography.lead);
    if (this.blur > 0.02 && this.front) this.backdrop.render(scene, camera, this.blur * 0.0085);
    else {
      renderer.clear();
      camera.layers.set(LAYER_BACK);
      camera.layers.enable(LAYER_FRONT);
      renderer.render(scene, camera);
    }
  }
}
