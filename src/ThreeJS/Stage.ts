import type GUI from "lil-gui";
import * as THREE from "three";

import MouseTrail, { MAX_TRAIL_POINTS } from "./Effects/MouseTrail";

interface WaveParameters {
  gap: number;
  waveAmplitude: number;
  waveSpeed: number;
  waveFrequency: number;
  waveWidth: number;
  waveJitter: number;
  waveMaxHeight: number;
  colorBase: string;
  colorHigh: string;
}

interface LightingParameters {
  ambientColor: string;
  ambientIntensity: number;
  directionalColor: string;
  directionalIntensity: number;
  directional2Color: string;
  directional2Intensity: number;
}

type CompiledShader = Parameters<THREE.Material["onBeforeCompile"]>[0];

export default class Stage {
  private readonly scene: THREE.Scene;
  private readonly mouseTrail: MouseTrail;
  private readonly gridSize = 40;
  private readonly cubeWidth = 0.8;
  private readonly cubeHeight = 3;
  private readonly params: WaveParameters = {
    gap: 0.01,
    waveAmplitude: 0.4,
    waveSpeed: 6,
    waveFrequency: 1.2,
    waveWidth: 3,
    waveJitter: 0.2,
    waveMaxHeight: 0.4,
    colorBase: "#1e1e1e",
    colorHigh: "#a855f7",
  };

  private readonly lightingParams: LightingParameters = {
    ambientColor: "#ffffff",
    ambientIntensity: 0.5,
    directionalColor: "#ffffff",
    directionalIntensity: 4,
    directional2Color: "#ffffff",
    directional2Intensity: 1,
  };

  private readonly ambientLight: THREE.AmbientLight;
  private readonly directionalLight: THREE.DirectionalLight;
  private readonly directionalLight2: THREE.DirectionalLight;
  private readonly shadowCameraHelper: THREE.CameraHelper;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshPhongMaterial;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly instancedMesh: THREE.InstancedMesh<
    THREE.BoxGeometry,
    THREE.MeshPhongMaterial
  >;
  private readonly offsetAttribute: THREE.InstancedBufferAttribute;
  private shaderRef: CompiledShader | null = null;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    debugUI: GUI | null,
  ) {
    this.scene = scene;
    this.scene.background = new THREE.Color(
      this.params.colorBase,
    ).multiplyScalar(0.5);

    const lights = this.createLighting();
    this.ambientLight = lights.ambient;
    this.directionalLight = lights.directional;
    this.directionalLight2 = lights.directional2;
    this.shadowCameraHelper = lights.helper;

    const bounds = this.gridSize * (this.cubeWidth + this.params.gap);
    this.mouseTrail = new MouseTrail(camera, canvas, bounds);

    const grid = this.createGrid();
    this.geometry = grid.geometry;
    this.material = grid.material;
    this.depthMaterial = grid.depthMaterial;
    this.instancedMesh = grid.mesh;
    this.offsetAttribute = grid.offsetAttribute;

    this.scene.add(this.instancedMesh);
    this.updateGrid();
    this.createDebugControls(debugUI);
  }

  private createLighting(): {
    ambient: THREE.AmbientLight;
    directional: THREE.DirectionalLight;
    directional2: THREE.DirectionalLight;
    helper: THREE.CameraHelper;
  } {
    const ambient = new THREE.AmbientLight(
      this.lightingParams.ambientColor,
      this.lightingParams.ambientIntensity,
    );

    const directional = new THREE.DirectionalLight(
      this.lightingParams.directionalColor,
      this.lightingParams.directionalIntensity,
    );

    directional.position.set(-20, 10, 6);
    directional.castShadow = true;
    directional.shadow.mapSize.set(1024, 1024);
    directional.shadow.radius = 6;
    directional.shadow.camera.near = 0.1;
    directional.shadow.camera.far = 60;
    directional.shadow.camera.left = -22;
    directional.shadow.camera.right = 22;
    directional.shadow.camera.top = 22;
    directional.shadow.camera.bottom = -22;
    directional.shadow.bias = 0.0001;

    const directional2 = new THREE.DirectionalLight(
      this.lightingParams.directional2Color,
      this.lightingParams.directional2Intensity,
    );

    directional2.position.set(10, 5, -3);
    directional2.castShadow = false;

    const helper = new THREE.CameraHelper(directional.shadow.camera);

    helper.visible = false;

    this.scene.add(ambient, directional, directional2, helper);

    return { ambient, directional, directional2, helper };
  }

  private overrideVertexShader(vertexShader: string): string {
    return vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
          varying float vHeight;
          attribute vec2 aOffset;
          uniform sampler2D uTrailTexture;
          uniform int uTrailCount;
          uniform float uWaveSpeed;
          uniform float uWaveFreq;
          uniform float uWaveWidth;
          uniform float uFadeTime;
          uniform float uAmplitude;
          uniform float uJitter;
          uniform float uMaxHeight;

          vec2 hash2(vec2 position) {
            position = vec2(
              dot(position, vec2(127.1, 311.7)),
              dot(position, vec2(269.5, 183.3))
            );

            return fract(sin(position) * 43758.5453123) - 0.5;
          }
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
          vHeight = 0.0;

          if (position.y > 0.0) {
            vec2 jitter = hash2(aOffset) * uJitter;
            vec2 worldXZ = aOffset + jitter;
            float waveHeight = 0.0;
            float totalWeight = 0.0;

            for (int index = 0; index < uTrailCount; index++) {
              vec4 trailData = texture2D(
                uTrailTexture,
                vec2(
                  (float(index) + 0.5) / ${MAX_TRAIL_POINTS.toFixed(1)},
                  0.5
                )
              );

              float distanceToPoint = length(worldXZ - trailData.rg);
              float wavefront = uWaveSpeed * trailData.b;
              float relativeDistance = distanceToPoint - wavefront;
              float waveWindow = exp(
                -(relativeDistance * relativeDistance) /
                (uWaveWidth * uWaveWidth)
              );
              float fade = exp(-trailData.b / uFadeTime);
              float attenuation = 1.0 / (1.0 + distanceToPoint * 0.1);
              float weight =
                fade * waveWindow * attenuation * trailData.a;

              waveHeight +=
                weight * cos(uWaveFreq * relativeDistance);
              totalWeight += weight;
            }

            waveHeight /= max(totalWeight, 1.0);

            float displacement = clamp(
              waveHeight * uAmplitude,
              -uMaxHeight,
              uMaxHeight
            );

            transformed.y += displacement;
            vHeight = displacement;
          }
        `,
      );
  }

  private createGrid(): {
    geometry: THREE.BoxGeometry;
    material: THREE.MeshPhongMaterial;
    depthMaterial: THREE.MeshDepthMaterial;
    mesh: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshPhongMaterial>;
    offsetAttribute: THREE.InstancedBufferAttribute;
  } {
    const instanceCount = this.gridSize * this.gridSize;
    const geometry = new THREE.BoxGeometry(
      this.cubeWidth,
      this.cubeHeight,
      this.cubeWidth,
    );

    const offsetAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(instanceCount * 2),
      2,
    );

    geometry.setAttribute("aOffset", offsetAttribute);

    const material = new THREE.MeshPhongMaterial({
      color: 0xffffff,
    });

    material.onBeforeCompile = (shader): void => {
      const trailUniforms = this.mouseTrail.uniforms;

      shader.uniforms.uTrailTexture = trailUniforms.uTrailTexture;
      shader.uniforms.uTrailCount = trailUniforms.uTrailCount;
      shader.uniforms.uFadeTime = trailUniforms.uFadeTime;
      shader.uniforms.uWaveSpeed = {
        value: this.params.waveSpeed,
      };
      shader.uniforms.uWaveFreq = {
        value: this.params.waveFrequency,
      };
      shader.uniforms.uWaveWidth = {
        value: this.params.waveWidth,
      };
      shader.uniforms.uAmplitude = {
        value: this.params.waveAmplitude,
      };
      shader.uniforms.uJitter = {
        value: this.params.waveJitter,
      };
      shader.uniforms.uMaxHeight = {
        value: this.params.waveMaxHeight,
      };
      shader.uniforms.uColorBase = {
        value: new THREE.Color(this.params.colorBase),
      };
      shader.uniforms.uColorHigh = {
        value: new THREE.Color(this.params.colorHigh),
      };

      shader.vertexShader = this.overrideVertexShader(shader.vertexShader);

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
            varying float vHeight;
            uniform vec3 uColorBase;
            uniform vec3 uColorHigh;
            uniform float uMaxHeight;
          `,
        )
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
            float heightRatio = clamp(
              vHeight / max(uMaxHeight, 0.0001),
              0.0,
              1.0
            );

            diffuseColor.rgb = mix(
              uColorBase,
              uColorHigh,
              heightRatio
            );
          `,
        );

      this.shaderRef = shader;
    };

    material.customProgramCacheKey = (): string => "wave-grid-phong-v1";

    const depthMaterial = new THREE.MeshDepthMaterial();

    depthMaterial.onBeforeCompile = (shader): void => {
      const trailUniforms = this.mouseTrail.uniforms;

      shader.uniforms.uTrailTexture = trailUniforms.uTrailTexture;
      shader.uniforms.uTrailCount = trailUniforms.uTrailCount;
      shader.uniforms.uFadeTime = trailUniforms.uFadeTime;
      shader.uniforms.uWaveSpeed = {
        value: this.params.waveSpeed,
      };
      shader.uniforms.uWaveFreq = {
        value: this.params.waveFrequency,
      };
      shader.uniforms.uWaveWidth = {
        value: this.params.waveWidth,
      };
      shader.uniforms.uAmplitude = {
        value: this.params.waveAmplitude,
      };
      shader.uniforms.uJitter = {
        value: this.params.waveJitter,
      };
      shader.uniforms.uMaxHeight = {
        value: this.params.waveMaxHeight,
      };

      shader.vertexShader = this.overrideVertexShader(shader.vertexShader);
    };

    depthMaterial.customProgramCacheKey = (): string => "wave-grid-depth-v1";

    const mesh = new THREE.InstancedMesh(geometry, material, instanceCount);

    mesh.customDepthMaterial = depthMaterial;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return {
      geometry,
      material,
      depthMaterial,
      mesh,
      offsetAttribute,
    };
  }

  private updateGrid(): void {
    const dummy = new THREE.Object3D();
    const spacing = this.cubeWidth + this.params.gap;
    const offset = ((this.gridSize - 1) * spacing) / 2;

    for (let row = 0; row < this.gridSize; row += 1) {
      for (let column = 0; column < this.gridSize; column += 1) {
        const index = row * this.gridSize + column;
        const x = row * spacing - offset;
        const z = column * spacing - offset;

        dummy.position.set(x, 0, z);
        dummy.updateMatrix();

        this.instancedMesh.setMatrixAt(index, dummy.matrix);
        this.offsetAttribute.setXY(index, x, z);
      }
    }

    this.instancedMesh.instanceMatrix.needsUpdate = true;
    this.offsetAttribute.needsUpdate = true;
  }

  private getUniform(name: string): THREE.IUniform | null {
    return this.shaderRef?.uniforms[name] ?? null;
  }

  private setNumericUniform(name: string, value: number): void {
    const uniform = this.getUniform(name);

    if (uniform) {
      uniform.value = value;
    }
  }

  private setColorUniform(name: string, value: string): void {
    const uniform = this.getUniform(name);

    if (uniform?.value instanceof THREE.Color) {
      uniform.value.set(value);
    }
  }

  private createDebugControls(debugUI: GUI | null): void {
    if (!debugUI) {
      return;
    }

    debugUI
      .add(this.params, "gap", 0, 1, 0.01)
      .name("Gap")
      .onChange(() => this.updateGrid());

    debugUI
      .add(this.params, "waveAmplitude", 0, 10, 0.01)
      .name("Wave Amplitude")
      .onChange((value: number) => {
        this.setNumericUniform("uAmplitude", value);
      });

    debugUI
      .add(this.params, "waveSpeed", 1, 20, 0.1)
      .name("Wave Speed")
      .onChange((value: number) => {
        this.setNumericUniform("uWaveSpeed", value);
      });

    debugUI
      .add(this.params, "waveFrequency", 0.1, 5, 0.05)
      .name("Wave Frequency")
      .onChange((value: number) => {
        this.setNumericUniform("uWaveFreq", value);
      });

    debugUI
      .add(this.params, "waveWidth", 0.5, 10, 0.1)
      .name("Wave Width")
      .onChange((value: number) => {
        this.setNumericUniform("uWaveWidth", value);
      });

    debugUI
      .add(this.params, "waveMaxHeight", 0, this.cubeHeight, 0.05)
      .name("Wave Max Height")
      .onChange((value: number) => {
        this.setNumericUniform("uMaxHeight", value);
      });

    debugUI
      .add(this.params, "waveJitter", 0, 2, 0.01)
      .name("Wave Jitter")
      .onChange((value: number) => {
        this.setNumericUniform("uJitter", value);
      });

    debugUI
      .addColor(this.params, "colorBase")
      .name("Base Color")
      .onChange((value: string) => {
        this.setColorUniform("uColorBase", value);
        this.scene.background = new THREE.Color(value).multiplyScalar(0.5);
      });

    debugUI
      .addColor(this.params, "colorHigh")
      .name("Wave Color")
      .onChange((value: string) => {
        this.setColorUniform("uColorHigh", value);
      });

    const trailFolder = debugUI.addFolder("Trail");

    trailFolder
      .add(this.mouseTrail.params, "fadeTime", 0.2, 6, 0.1)
      .name("Fade Time")
      .onChange((value: number) => {
        this.mouseTrail.uniforms.uFadeTime.value = value;
      });

    trailFolder
      .add(this.mouseTrail.params, "trailSpacing", 0.1, 3, 0.05)
      .name("Trail Spacing");

    trailFolder.open();

    const lightingFolder = debugUI.addFolder("Lighting");

    lightingFolder
      .addColor(this.lightingParams, "ambientColor")
      .name("Ambient Color")
      .onChange((value: string) => {
        this.ambientLight.color.set(value);
      });

    lightingFolder
      .add(this.lightingParams, "ambientIntensity", 0.1, 5, 0.01)
      .name("Ambient Intensity")
      .onChange((value: number) => {
        this.ambientLight.intensity = value;
      });

    lightingFolder
      .addColor(this.lightingParams, "directionalColor")
      .name("Key Light Color")
      .onChange((value: string) => {
        this.directionalLight.color.set(value);
      });

    lightingFolder
      .add(this.lightingParams, "directionalIntensity", 0.1, 10, 0.01)
      .name("Key Light Intensity")
      .onChange((value: number) => {
        this.directionalLight.intensity = value;
      });

    lightingFolder
      .addColor(this.lightingParams, "directional2Color")
      .name("Fill Light Color")
      .onChange((value: string) => {
        this.directionalLight2.color.set(value);
      });

    lightingFolder
      .add(this.lightingParams, "directional2Intensity", 0.1, 10, 0.01)
      .name("Fill Light Intensity")
      .onChange((value: number) => {
        this.directionalLight2.intensity = value;
      });

    lightingFolder
      .add(this.shadowCameraHelper, "visible")
      .name("Show Shadow Camera");
  }

  handlePointerMove(clientX: number, clientY: number): void {
    this.mouseTrail.handlePointerMove(clientX, clientY);
  }

  resize(): void {
    this.mouseTrail.resize();
  }

  update(delta: number): void {
    this.mouseTrail.update(delta);
  }

  destroy(): void {
    this.mouseTrail.destroy();

    this.scene.remove(
      this.instancedMesh,
      this.ambientLight,
      this.directionalLight,
      this.directionalLight2,
      this.shadowCameraHelper,
    );

    this.geometry.dispose();
    this.material.dispose();
    this.depthMaterial.dispose();
  }
}
