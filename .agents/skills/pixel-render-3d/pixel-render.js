// pixel-render.js - render a three.js scene as true pixel art (GameSkill pixel-render-3d, MIT)
import * as THREE from 'three';

// Palette and outline hex values are used as raw sRGB numbers (no colour management), so the pixels on screen are
// exactly the palette's hex codes.
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const MAX_COLOURS = 32;
// the shader array always has 32 entries; unused ones are never read
const pad = (cols) => Array.from({ length: MAX_COLOURS }, (_, i) => (cols && cols[i] ? cols[i].clone() : new THREE.Color(0, 0, 0)));

export class PixelRenderer {
  constructor(renderer, { width = 160, height = 120, palette = null, outline = '#1b1a24', outlineDepth = 0.02, dither = 0 } = {}) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    if (palette && palette.length > MAX_COLOURS) throw new Error(`palette has ${palette.length} colours; max ${MAX_COLOURS}`);
    this.palette = palette ? palette.map(raw) : null;
    this.outline = outline ? raw(outline) : null;
    this.outlineDepth = outlineDepth;
    this.dither = dither;
    this._scale = 1;

    const rtOpts = {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
      colorSpace: THREE.LinearSRGBColorSpace,
    };

    this.sceneRT = new THREE.WebGLRenderTarget(width, height, {
      ...rtOpts,
      depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
    });
    this.sceneRT.depthTexture.minFilter = THREE.NearestFilter;
    this.sceneRT.depthTexture.magFilter = THREE.NearestFilter;

    this.postRT = new THREE.WebGLRenderTarget(width, height, rtOpts);

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      tColor: { value: this.sceneRT.texture },
      tDepth: { value: this.sceneRT.depthTexture },
      uNear: { value: 0.1 },
      uFar: { value: 100 },
      uOutline: { value: this.outline ? this.outline : new THREE.Color(0, 0, 0) },
      uOutlineEnabled: { value: this.outline ? 1 : 0 },
      uOutlineDepth: { value: this.outlineDepth },
      uPalette: { value: pad(this.palette) },
      uPaletteCount: { value: this.palette ? this.palette.length : 0 },
      uDither: { value: this.dither },
      uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
    };

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform float uNear;
        uniform float uFar;
        uniform vec3 uOutline;
        uniform int uOutlineEnabled;
        uniform float uOutlineDepth;
        uniform vec3 uPalette[32];
        uniform int uPaletteCount;
        uniform int uDither;
        uniform vec2 uTexel;

        float linearDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
        }

        vec3 linearToSrgb(vec3 c) {
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), c));
        }

        float bayer4(vec2 p) {
          int x = int(mod(p.x, 4.0));
          int y = int(mod(p.y, 4.0));
          float m[16];
          m[0] = 0.0;  m[1] = 8.0;  m[2] = 2.0;  m[3] = 10.0;
          m[4] = 12.0; m[5] = 4.0;  m[6] = 14.0; m[7] = 6.0;
          m[8] = 3.0;  m[9] = 11.0; m[10] = 1.0; m[11] = 9.0;
          m[12] = 15.0; m[13] = 7.0; m[14] = 13.0; m[15] = 5.0;
          return m[y * 4 + x] / 16.0;
        }

        vec3 quantize(vec3 c, vec2 px) {
          if (uPaletteCount == 0) return c;
          vec3 target = c;
          if (uDither == 1) {
            target += (bayer4(px) - 0.5) * 0.08;
          }
          float best = 1e9;
          vec3 result = uPalette[0];
          for (int i = 0; i < 32; i++) {
            if (i >= uPaletteCount) break;
            vec3 p = uPalette[i];
            float d = dot(target - p, target - p);
            if (d < best) {
              best = d;
              result = p;
            }
          }
          return result;
        }

        void main() {
          vec2 px = floor(vUv * vec2(${width}.0, ${height}.0));
          vec2 uv = (px + 0.5) / vec2(${width}.0, ${height}.0);

          vec4 col = texture2D(tColor, uv);
          float depth = texture2D(tDepth, uv).r;
          float lin = linearDepth(depth);

          bool isBg = depth >= 0.9999;

          if (uOutlineEnabled == 1 && !isBg) {
            bool edge = false;
            for (int dx = -1; dx <= 1; dx++) {
              for (int dy = -1; dy <= 1; dy++) {
                if (dx == 0 && dy == 0) continue;
                if (abs(dx) + abs(dy) != 1) continue;
                vec2 nuv = uv + vec2(float(dx), float(dy)) * uTexel;
                float nd = texture2D(tDepth, nuv).r;
                float nlin = linearDepth(nd);
                if (nd >= 0.9999) {
                  edge = true;
                } else if ((nlin - lin) > uOutlineDepth * lin) {
                  edge = true;
                }
              }
            }
            if (edge) {
              gl_FragColor = vec4(uOutline, 1.0);
              return;
            }
          }

          vec3 srgb = linearToSrgb(col.rgb);
          vec3 q = quantize(srgb, px);
          gl_FragColor = vec4(q, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));

    this.blitScene = new THREE.Scene();
    this.blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blitMaterial = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: this.postRT.texture } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tColor;
        void main() {
          gl_FragColor = texture2D(tColor, vUv);
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMaterial));
  }

  setPalette(hexArray) {
    this.palette = hexArray ? hexArray.map(raw) : null;
    this.postMaterial.uniforms.uPalette.value = pad(this.palette);
    this.postMaterial.uniforms.uPaletteCount.value = this.palette ? this.palette.length : 0;
  }

  render(scene, camera) {
    const canvas = this.renderer.domElement;
    const cw = canvas.width;
    const ch = canvas.height;
    this._scale = Math.max(1, Math.floor(Math.min(cw / this.width, ch / this.height)));

    const prevToneMapping = this.renderer.toneMapping;
    const prevOutputColorSpace = this.renderer.outputColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    camera.aspect = this.width / this.height;
    camera.updateProjectionMatrix();

    this.postMaterial.uniforms.uNear.value = camera.near;
    this.postMaterial.uniforms.uFar.value = camera.far;

    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(this.postRT);
    this.renderer.render(this.postScene, this.postCamera);

    this.renderer.setRenderTarget(null);
    this.renderer.clear(true, true, true);
    const vw = this.width * this._scale;
    const vh = this.height * this._scale;
    const ox = Math.floor((cw - vw) / 2);
    const oy = Math.floor((ch - vh) / 2);
    this.renderer.setViewport(ox, oy, vw, vh);
    this.renderer.render(this.blitScene, this.blitCamera);
    this.renderer.setViewport(0, 0, cw, ch);

    this.renderer.toneMapping = prevToneMapping;
    this.renderer.outputColorSpace = prevOutputColorSpace;
  }

  get scale() {
    return this._scale;
  }

  dispose() {
    this.sceneRT.dispose();
    this.postRT.dispose();
    this.postMaterial.dispose();
    this.blitMaterial.dispose();
  }
}
