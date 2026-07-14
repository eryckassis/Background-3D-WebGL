import type GUI from "lil-gui";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

import { VignetteRGBShiftShader } from "./Effects/VignetteRGBShiftShader";
import type Sizes from "./Utils/Sizes";

interface VignetteUniforms {
  shiftAmount: THREE.IUniform<number>;
  vignetteRadius: THREE.IUniform<number>;
  vignetteSoftness: THREE.IUniform<number>;
}

export default class Renderer {
  readonly instance: THREE.WebGLRenderer;

  private readonly sizes: Sizes;
  private readonly composer: EffectComposer;
  private readonly vignetteUniforms: VignetteUniforms;

  constructor(
    canvas: HTMLCanvasElement,
    sizes: Sizes,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    debugUI: GUI | null,
  ) {
    this.sizes = sizes;
    this.instance = this.createRenderer(canvas);

    const { composer, vignettePass } = this.createPostProcessing(scene, camera);

    this.composer = composer;
    this.vignetteUniforms =
      vignettePass.uniforms as unknown as VignetteUniforms;

    this.createDebugControls(debugUI);
  }

  private createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor("#808080");
    renderer.setSize(this.sizes.width, this.sizes.height);
    renderer.setPixelRatio(this.sizes.pixelRatio);

    return renderer;
  }

  private createPostProcessing(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ): {
    composer: EffectComposer;
    vignettePass: ShaderPass;
  } {
    const composer = new EffectComposer(this.instance);

    composer.setSize(this.sizes.width, this.sizes.height);
    composer.setPixelRatio(this.sizes.pixelRatio);
    composer.addPass(new RenderPass(scene, camera));

    const vignettePass = new ShaderPass(VignetteRGBShiftShader);

    composer.addPass(vignettePass);
    composer.addPass(new OutputPass());

    return { composer, vignettePass };
  }

  private createDebugControls(debugUI: GUI | null): void {
    if (!debugUI) {
      return;
    }

    const folder = debugUI.addFolder("Post Processing");

    folder
      .add(this.vignetteUniforms.shiftAmount, "value", 0, 0.02, 0.001)
      .name("Shift Amount");

    folder
      .add(this.vignetteUniforms.vignetteRadius, "value", 0, 1, 0.01)
      .name("Vignette Radius");

    folder
      .add(this.vignetteUniforms.vignetteSoftness, "value", 0, 1, 0.01)
      .name("Vignette Softness");
  }

  resize(): void {
    this.instance.setSize(this.sizes.width, this.sizes.height);
    this.instance.setPixelRatio(this.sizes.pixelRatio);
    this.composer.setSize(this.sizes.width, this.sizes.height);
    this.composer.setPixelRatio(this.sizes.pixelRatio);
  }

  update(): void {
    this.composer.render();
  }

  destroy(): void {
    this.instance.setAnimationLoop(null);
    this.composer.dispose();
    this.instance.dispose();
  }
}
