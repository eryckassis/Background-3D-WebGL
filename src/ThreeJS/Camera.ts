import type GUI from "lil-gui";
import * as THREE from "three";

import type Sizes from "./Utils/Sizes";

export default class Camera {
  readonly instance: THREE.PerspectiveCamera;

  private readonly sizes: Sizes;
  private readonly scene: THREE.Scene;

  private readonly mouse = new THREE.Vector2();
  private readonly lerpedMouse = new THREE.Vector2();

  private readonly alphaRange = Math.PI * 0.03;
  private readonly betaRange = Math.PI * 0.05;

  radius = 12;

  constructor(sizes: Sizes, scene: THREE.Scene, debugUI: GUI | null) {
    this.sizes = sizes;
    this.scene = scene;

    this.instance = this.createCamera();
    this.scene.add(this.instance);
    this.createDebugControls(debugUI);
  }

  private createCamera(): THREE.PerspectiveCamera {
    const camera = new THREE.PerspectiveCamera(
      40,
      this.sizes.width / this.sizes.height,
      0.1,
      200,
    );

    camera.up.set(0, 0, -1);

    this.updatePosition(camera, 0, 0);

    return camera;
  }

  handlePointerMove(clientX: number, clientY: number): void {
    this.mouse.set(
      (clientX / this.sizes.width) * 2 - 1,
      -(clientY / this.sizes.height) * 2 + 1,
    );
  }

  private updatePosition(
    camera: THREE.PerspectiveCamera,
    mouseX: number,
    mouseY: number,
  ): void {
    const alpha = mouseY * this.alphaRange;
    const beta = mouseX * this.betaRange;

    camera.position.set(
      -this.radius * Math.cos(alpha) * Math.sin(beta),
      this.radius * Math.cos(alpha) * Math.cos(beta),
      this.radius * Math.sin(alpha),
    );

    camera.lookAt(0, 0, 0);
  }

  private createDebugControls(debugUI: GUI | null): void {
    if (!debugUI) {
      return;
    }

    const cameraFolder = debugUI.addFolder("Camera");

    cameraFolder.add(this, "radius", 10, 20, 0.01).name("Distance");
  }

  resize(): void {
    this.instance.aspect = this.sizes.width / this.sizes.height;

    this.instance.updateProjectionMatrix();
  }

  update(): void {
    const smoothing = 0.04;

    this.lerpedMouse.x += (this.mouse.x - this.lerpedMouse.x) * smoothing;

    this.lerpedMouse.y += (this.mouse.y - this.lerpedMouse.y) * smoothing;

    this.updatePosition(this.instance, this.lerpedMouse.x, this.lerpedMouse.y);
  }

  destroy(): void {
    this.scene.remove(this.instance);
  }
}
