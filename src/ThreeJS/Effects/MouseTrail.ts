import * as THREE from "three";

export const MAX_TRAIL_POINTS = 128;

export interface TrailPoint {
  x: number;
  z: number;
  age: number;
  distDelta: number;
}

interface PointPosition {
  x: number;
  z: number;
}

export interface MouseTrailParameters {
  fadeTime: number;
  trailSpacing: number;
}

interface Uniform<T> {
  value: T;
}

export interface MouseTrailUniforms {
  uTrailTexture: Uniform<THREE.DataTexture>;
  uTrailCount: Uniform<number>;
  uFadeTime: Uniform<number>;
}

export default class MouseTrail {
  readonly params: MouseTrailParameters;
  readonly uniforms: MouseTrailUniforms;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly bounds: number;

  private readonly trail: TrailPoint[] = [];
  private readonly mouseCoordinates = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();

  private readonly rayPlane: THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >;

  private readonly trailData: Float32Array;
  private readonly trailTexture: THREE.DataTexture;

  private lastPoint: PointPosition | null = null;
  private canvasRect: DOMRect;

  private timeSinceLastMove = 0;
  private randomPointTimer = 0;
  private isPlacingRandomPoints = true;

  private readonly randomPointStrength = 0.8;
  private readonly inactivityDelay = 3;
  private readonly randomPointInterval = 1.5;

  constructor(
    camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    bounds: number,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.bounds = bounds;

    this.params = {
      fadeTime: 2,
      trailSpacing: 0.1,
    };

    this.canvasRect = this.canvas.getBoundingClientRect();
    this.rayPlane = this.createRayPlane();

    this.trailData = new Float32Array(MAX_TRAIL_POINTS * 4);

    this.trailTexture = this.createTrailTexture();

    this.uniforms = {
      uTrailTexture: {
        value: this.trailTexture,
      },
      uTrailCount: {
        value: 0,
      },
      uFadeTime: {
        value: this.params.fadeTime,
      },
    };
  }

  private createRayPlane(): THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  > {
    const geometry = new THREE.PlaneGeometry(this.bounds, this.bounds);

    const material = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      visible: false,
    });

    const plane = new THREE.Mesh(geometry, material);

    plane.rotation.x = -Math.PI / 2;
    plane.updateMatrixWorld(true);

    return plane;
  }

  private createTrailTexture(): THREE.DataTexture {
    const texture = new THREE.DataTexture(
      this.trailData,
      MAX_TRAIL_POINTS,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );

    texture.needsUpdate = true;

    return texture;
  }

  handlePointerMove(clientX: number, clientY: number): void {
    const { left, top, width, height } = this.canvasRect;

    if (width === 0 || height === 0) {
      return;
    }

    this.mouseCoordinates.set(
      ((clientX - left) / width) * 2 - 1,
      -((clientY - top) / height) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.mouseCoordinates, this.camera);

    const [intersection] = this.raycaster.intersectObject(this.rayPlane);

    if (!intersection) {
      return;
    }

    const { x, z } = intersection.point;

    let distanceDelta = 0;

    if (this.lastPoint) {
      const deltaX = x - this.lastPoint.x;
      const deltaZ = z - this.lastPoint.z;

      distanceDelta = Math.hypot(deltaX, deltaZ);

      if (distanceDelta < this.params.trailSpacing) {
        return;
      }
    }

    this.addPoint({
      x,
      z,
      age: 0,
      distDelta: distanceDelta,
    });

    this.lastPoint = { x, z };
    this.resetInactivityTimer();
  }

  private addPoint(point: TrailPoint): void {
    if (this.trail.length >= MAX_TRAIL_POINTS) {
      this.trail.shift();
    }

    this.trail.push(point);
  }

  private resetInactivityTimer(): void {
    this.timeSinceLastMove = 0;
    this.randomPointTimer = 0;
    this.isPlacingRandomPoints = false;
  }

  private addRandomPoint(): void {
    const x = (Math.random() * 0.5 - 0.25) * this.bounds;

    const z = (Math.random() * 0.5 - 0.25) * this.bounds;

    const distanceDelta = this.randomPointStrength + Math.random() * 0.2;

    this.addPoint({
      x,
      z,
      age: 0,
      distDelta: distanceDelta,
    });
  }

  private updateTrailAges(delta: number): void {
    const expirationTime = this.params.fadeTime * 4;

    for (let index = this.trail.length - 1; index >= 0; index -= 1) {
      const point = this.trail[index];

      if (!point) {
        continue;
      }

      point.age += delta;

      if (point.age > expirationTime) {
        this.trail.splice(index, 1);
      }
    }
  }

  private updateRandomPoints(delta: number): void {
    this.timeSinceLastMove += delta;

    if (
      this.timeSinceLastMove >= this.inactivityDelay &&
      !this.isPlacingRandomPoints
    ) {
      this.isPlacingRandomPoints = true;
      this.randomPointTimer = 0;
    }

    if (!this.isPlacingRandomPoints) {
      return;
    }

    this.randomPointTimer += delta;

    if (this.randomPointTimer >= this.randomPointInterval) {
      this.addRandomPoint();
      this.randomPointTimer = 0;
    }
  }

  private uploadTrailData(): void {
    const pointCount = Math.min(this.trail.length, MAX_TRAIL_POINTS);

    const previousPointCount = this.uniforms.uTrailCount.value;

    if (pointCount === 0 && previousPointCount === 0) {
      return;
    }

    for (let index = 0; index < pointCount; index += 1) {
      const point = this.trail[index];

      if (!point) {
        continue;
      }

      const textureIndex = index * 4;

      this.trailData[textureIndex] = point.x;
      this.trailData[textureIndex + 1] = point.z;
      this.trailData[textureIndex + 2] = point.age;
      this.trailData[textureIndex + 3] = point.distDelta;
    }

    this.uniforms.uTrailCount.value = pointCount;
    this.trailTexture.needsUpdate = true;
  }

  resize(): void {
    this.canvasRect = this.canvas.getBoundingClientRect();
  }

  update(delta: number): void {
    this.updateTrailAges(delta);
    this.updateRandomPoints(delta);
    this.uploadTrailData();
  }

  destroy(): void {
    this.trail.length = 0;
    this.lastPoint = null;

    this.trailTexture.dispose();
    this.rayPlane.geometry.dispose();
    this.rayPlane.material.dispose();
  }
}
