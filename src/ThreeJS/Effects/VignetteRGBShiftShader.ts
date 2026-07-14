import type * as THREE from "three";

export const VignetteRGBShiftShader = {
  name: "VignetteRGBShiftShader",
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    shiftAmount: { value: 0.005 },
    vignetteRadius: { value: 0.3 },
    vignetteSoftness: { value: 0.3 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float shiftAmount;
    uniform float vignetteRadius;
    uniform float vignetteSoftness;

    varying vec2 vUv;

    void main() {
      vec2 center = vec2(0.5);
      float dist = distance(vUv, center);
      float horizontalQuadrant = sign(vUv.x - center.x);
      float verticalQuadrant = sign(vUv.y - center.y);

      float vignetteFactor = smoothstep(
        vignetteRadius,
        vignetteRadius + vignetteSoftness,
        dist
      );

      float currentShift = shiftAmount * vignetteFactor;
      vec2 shiftDirection = vec2(
        currentShift * horizontalQuadrant,
        currentShift * verticalQuadrant
      );

      float red = texture2D(tDiffuse, vUv + shiftDirection).r;
      float green = texture2D(tDiffuse, vUv).g;
      float blue = texture2D(tDiffuse, vUv - shiftDirection).b;
      float darken = 1.0 - vignetteFactor * 0.5;

      gl_FragColor = vec4(vec3(red, green, blue) * darken, 1.0);
    }
  `,
};
