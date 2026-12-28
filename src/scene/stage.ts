// Junta modelo, materiales, luz y cámara. Lo usan las páginas de prueba y, después, la landing.
import { Matrix4, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Material } from 'three';
import { Joints, flapId, outId } from './joints';
import { createMaterials, createSurfaceUniforms } from './materials';
import { PREVIEW_POSE, progressForLift, type Pose } from './path';
import { loadRig, type Rig } from './rig';
import { displayPose, type SectionScene } from './sections';
import { assembly } from './spec';
import { Studio } from './studio';
import { createTextures } from './textures';

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.05, 40);
  readonly joints = new Joints();
  readonly studio: Studio;
  readonly materials: (name: string) => Material;
  private readonly surface = createSurfaceUniforms();
  private readonly poses = new Map<number, Pose>();
  private readonly inverse = new Matrix4();
  section!: SectionScene;
  rig!: Rig;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    // Neutral conserva los colores de la marca; ACES los vira a naranja.
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.84;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.studio = new Studio(this.renderer, this.scene);
    this.materials = createMaterials(createTextures(this.renderer), this.surface);
  }

  async load(url: string): Promise<void> {
    this.rig = await loadRig(url);
    this.rig.setMaterials(this.materials);
    this.scene.add(this.rig.root);
  }

  resize(width: number, height: number, maxRatio = 2): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, maxRatio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Coloca el maletín, la luz y los objetivos de cada pieza para una sección. */
  setSection(section: SectionScene, placeCamera = true): void {
    this.section = section;
    const { root } = this.rig;
    root.position.set(...section.case.position);
    root.rotation.y = (section.case.turnY * Math.PI) / 180;
    root.updateMatrixWorld(true);
    this.inverse.copy(this.rig.node('maletin').matrixWorld).invert();

    const j = this.joints;
    for (const id of j.all.keys()) j.setTarget(id, 0);
    j.setTarget('cierre', section.case.open ? 0 : assembly.cierre.bloqueado);
    j.setTarget('tapa', section.case.open ? assembly.bisagra.abierta : 0);
    if (section.peek) for (const p of assembly.portfolios) j.setTarget(outId(p.id), progressForLift(section.peek));
    this.poses.clear();
    const view = section.portfolio;
    if (view) {
      this.poses.set(view.id, displayPose(view, this.inverse));
      j.setTarget(outId(view.id), 1);
      for (const [flap, degrees] of Object.entries(view.flaps)) j.setTarget(flapId(view.id, flap), degrees);
    }

    const focus = view ? new Vector3(...view.position) : new Vector3(0, 0.55, 0);
    this.studio.setMood(section, focus);
    if (placeCamera) {
      const { from, to, fov } = section.camera;
      this.camera.position.set(...from);
      this.camera.fov = fov;
      this.camera.lookAt(...to);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Lleva cada pieza a su posición actual, sin dibujar. */
  pose(): void {
    const { rig, section } = this;
    rig.apply(this.joints, (id) => this.poses.get(id) ?? PREVIEW_POSE);
    rig.showCase(section.case.visible, section.portfolio?.id);
    rig.root.updateMatrixWorld(true);
  }

  render(): void {
    const { rig, joints, section, surface } = this;
    this.pose();
    surface.uAMaletin.value.copy(rig.node('maletin').matrixWorld).invert();
    surface.uCerrada.value = Math.max(0, 1 - joints.get('tapa').value / 8);
    surface.uDentro.value = section.case.visible ? 1 : 0;
    const floating = assembly.portfolios
      .filter((p) => joints.get(outId(p.id)).value > 0.3)
      .map((p) => rig.node(`portfolio_${p.id}`));
    this.studio.updateShadow(section, rig.root, joints.get('tapa').value, floating);
    this.renderer.render(this.scene, this.camera);
  }
}
