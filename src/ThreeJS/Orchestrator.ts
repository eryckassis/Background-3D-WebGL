import * as THREE from "three";
import Stats from "stats.js";

import Camera from "./Camera";
import Renderer from "./Renderer";
import Stage from "./Stage";
import Debug from "./Utils/Debug";
import Sizes from "./Utils/Sizes";

export default class Orchestrator {
  private readonly debug: Debug;
  private readonly sizes: Sizes;
  private readonly scene: THREE.Scene;
  private readonly camera: Camera;
  private readonly renderer: Renderer;
  private readonly stage: Stage;
  private readonly clock: THREE.Timer;
  private readonly stats: Stats | null;

  private destroyed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.debug = new Debug();
    this.sizes = new Sizes();
    this.scene = new THREE.Scene();

    this.camera = new Camera(
      this.sizes,
      this.scene,
      this.debug.ui,
    );

    this.renderer = new Renderer(
      canvas,
      this.sizes,
      this.scene,
      this.camera.instance,
      this.debug.ui,
    );

    this.stage = new Stage(
      this.scene,
      this.camera.instance,
      canvas,
      this.debug.ui,
    );

    this.clock = new THREE.Timer();
    this.clock.connect(document);

    this.stats = this.createStats();

    this.sizes.emitter.on("resize", this.handleResize);
    this.renderer.instance.setAnimationLoop(this.animate);
  }

  private createStats(): Stats | null {
    if (!this.debug.active) {
      return null;
    }

    const stats = new Stats();

    stats.showPanel(0);
    stats.dom.style.left = "0";
    stats.dom.style.top = "0";
    document.body.append(stats.dom);

    return stats;
  }

  private readonly handleResize = (): void => {
    if (this.destroyed) {
      return;
    }

    this.camera.resize();
    this.stage.resize();
    this.renderer.resize();
  };

  private readonly animate = (): void => {
    if (this.destroyed) {
      return;
    }

    this.clock.update();

    const delta = this.clock.getDelta();

    this.stats?.begin();
    this.camera.update();
    this.stage.update(delta);
    this.renderer.update();
    this.stats?.end();
  };

  handlePointerMove(
    clientX: number,
    clientY: number,
  ): void {
    if (this.destroyed) {
      return;
    }

    this.camera.handlePointerMove(clientX, clientY);
    this.stage.handlePointerMove(clientX, clientY);
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.renderer.instance.setAnimationLoop(null);
    this.sizes.emitter.off("resize", this.handleResize);

    this.clock.disconnect();
    this.clock.dispose();

    this.stage.destroy();
    this.camera.destroy();
    this.renderer.destroy();
    this.sizes.destroy();

    this.stats?.dom.remove();
    this.debug.destroy();
    this.scene.clear();
  }
}
