/**
 * Procedural Weather Textures, Shaders, Biome Classifier & Lightning Geometry
 *
 * Faithful to Minecraft Java Edition's crossed vertical precipitation columns,
 * biome temperature thresholds, and jagged forked lightning bolts, upgraded
 * with GPU UV scrolling, wind sway/slant, radial horizon fading, nearby torch
 * glow, lightning flash illumination, water ripples, and blowing snow wisps.
 */

import * as THREE from 'three';
import type { WorldSampler } from '../biomes';

export type PrecipitationKind = 'none' | 'rain' | 'snow';

export interface ColumnWeatherProfile {
  precipitation: PrecipitationKind;
  /** World Y where rain transitions upward into falling snow (-9999 for all-altitude snow). */
  snowLineY: number;
  isPureSnow: boolean;
}

/**
 * Computes Minecraft-inspired altitude-dependent precipitation for a column.
 * In temperate/mountain/taiga biomes, temperature drops with altitude so rain
 * transitions into snow high in the sky — scaled cleanly to WORLD_HEIGHT=64
 * and OW_CLOUD_HEIGHT=73 with smooth organic climate wave variation.
 */
export function getColumnWeatherProfile(
  sampler: WorldSampler,
  wx: number,
  wz: number,
  surfaceY: number,
  region: 'home' | 'frost' | 'geode' = sampler.region
): ColumnWeatherProfile {
  if (region === 'frost') {
    return { precipitation: 'snow', snowLineY: -9999, isPureSnow: true };
  }
  if (region === 'geode') {
    return { precipitation: 'none', snowLineY: 9999, isPureSnow: false };
  }

  const climate = sampler.sampleClimate(wx, wz);
  const id = climate.biome.id;
  if (id === 'desert' || id === 'savanna') {
    return { precipitation: 'none', snowLineY: 9999, isPureSnow: false };
  }
  if (id === 'snowy_plains' || id === 'snowy_peaks' || climate.temperature < -0.3) {
    return { precipitation: 'snow', snowLineY: -9999, isPureSnow: true };
  }

  // Smooth organic front line wavering gently across chunks (never sharp per-block noise)
  const wave = climate.temperature * 2.8 + climate.weirdness * 1.4;
  let snowLineY: number;
  switch (id) {
    case 'taiga':
      snowLineY = 33 + wave * 0.75 - Math.max(0, -climate.temperature) * 6;
      break;
    case 'mountains':
      snowLineY = 35 + wave * 0.75 - Math.max(0, -climate.temperature) * 5;
      break;
    case 'cherry_grove':
      snowLineY = 42 + wave;
      break;
    case 'jungle':
      snowLineY = 58 + wave;
      break;
    default:
      // plains, forest, birch_forest, beach, ocean — rain below, snow high up toward clouds
      snowLineY = 50 + wave;
      break;
  }

  // Clamp into playable vertical sky band below cloud deck (OW_CLOUD_HEIGHT=73).
  snowLineY = Math.max(26, Math.min(64, snowLineY));
  if (surfaceY >= snowLineY) {
    return { precipitation: 'snow', snowLineY, isPureSnow: true };
  }
  return { precipitation: 'rain', snowLineY, isPureSnow: false };
}

export function classifyColumnWeather(
  sampler: WorldSampler,
  wx: number,
  wz: number,
  surfaceY: number,
  region: 'home' | 'frost' | 'geode' = sampler.region
): PrecipitationKind {
  return getColumnWeatherProfile(sampler, wx, wz, surfaceY, region).precipitation;
}

function seededRandom(seed: number) {
  let s = (seed | 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function configureTexture(canvas: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export interface WeatherTextures {
  rain: THREE.CanvasTexture | THREE.DataTexture;
  snow: THREE.CanvasTexture | THREE.DataTexture;
  ripple: THREE.CanvasTexture | THREE.DataTexture;
  splash: THREE.CanvasTexture | THREE.DataTexture;
}

function fallbackWhiteTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export function createWeatherTextures(): WeatherTextures {
  const rainCanvas = makeCanvas(128, 256);
  const snowCanvas = makeCanvas(128, 256);
  const rippleCanvas = makeCanvas(32, 32);
  const splashCanvas = makeCanvas(16, 16);

  if (!rainCanvas || !snowCanvas || !rippleCanvas || !splashCanvas) {
    return {
      rain: fallbackWhiteTexture(),
      snow: fallbackWhiteTexture(),
      ripple: fallbackWhiteTexture(),
      splash: fallbackWhiteTexture(),
    };
  }

  // 1. Rain streak sheet (128x256, thin crisp streaks with soft tails for clear visibility)
  {
    const ctx = rainCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 256);
    const rand = seededRandom(14071);
    const streakCount = 34;
    for (let i = 0; i < streakCount; i++) {
      const x = Math.floor(rand() * 128);
      const y = Math.floor(rand() * 256);
      const len = 8 + Math.floor(rand() * 11);
      const baseAlpha = 0.2 + rand() * 0.26;
      const bright = Math.floor(205 + rand() * 44);
      for (let dy = 0; dy < len; dy++) {
        // Taper top tail to 0 and brighten slightly toward the bottom falling head.
        const t = dy / Math.max(1, len - 1);
        const headShape = t < 0.8 ? Math.pow(t / 0.8, 1.45) : (1 - t) / 0.2 * 0.85 + 0.15;
        const a = baseAlpha * headShape;
        const yy = (y + dy) & 255;
        ctx.fillStyle = `rgba(${Math.min(255, bright - 16)}, ${Math.min(255, bright)}, 255, ${a.toFixed(3)})`;
        ctx.fillRect(x, yy, 1, 1);
      }
    }
  }

  // 2. Snow flake sheet (128x256, fine airy pixel flakes so snowfall never whites out the view)
  {
    const ctx = snowCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 256);
    const rand = seededRandom(83921);
    const flakeCount = 72;
    const drawPixel = (x: number, y: number, r: number, g: number, b: number, a: number) => {
      const px = ((x % 128) + 128) % 128;
      const py = ((y % 256) + 256) % 256;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
      ctx.fillRect(px, py, 1, 1);
    };
    for (let i = 0; i < flakeCount; i++) {
      const x = Math.floor(rand() * 128);
      const y = Math.floor(rand() * 256);
      const kind = rand();
      const cool = rand() < 0.35;
      const r = cool ? 225 : 248;
      const g = cool ? 240 : 252;
      const b = 255;
      const alpha = 0.36 + rand() * 0.34;
      if (kind < 0.5) {
        // Fine 1x1 snow dust
        drawPixel(x, y, r, g, b, alpha * 0.72);
      } else if (kind < 0.85) {
        // Classic crisp 2x2 Minecraft snowflake
        drawPixel(x, y, r, g, b, alpha);
        drawPixel(x + 1, y, r, g, b, alpha * 0.88);
        drawPixel(x, y + 1, r, g, b, alpha * 0.85);
        drawPixel(x + 1, y + 1, r, g, b, alpha * 0.72);
      } else {
        // Delicate crystalline cross flake
        drawPixel(x, y, 255, 255, 255, alpha * 0.95);
        drawPixel(x - 1, y, r, g, b, alpha * 0.52);
        drawPixel(x + 1, y, r, g, b, alpha * 0.52);
        drawPixel(x, y - 1, r, g, b, alpha * 0.52);
        drawPixel(x, y + 1, r, g, b, alpha * 0.52);
      }
    }
  }

  // 3. Water surface ripple ring (32x32 concentric pixel-art ring)
  {
    const ctx = rippleCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 32, 32);
    const c = 15.5;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x - c, y - c);
        const outer = Math.exp(-((d - 12.2) ** 2) / 1.5);
        const inner = Math.exp(-((d - 7.8) ** 2) / 1.2) * 0.42;
        const a = Math.min(1, outer + inner);
        if (a > 0.06) {
          ctx.fillStyle = `rgba(218, 240, 255, ${(a * 0.85).toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  // 4. Rain splash droplet (16x16 crisp square-round pixel droplet)
  {
    const ctx = splashCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    const c = 7.5;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - c, y - c);
        if (d < 5.8) {
          const a = Math.max(0, 1 - d / 5.8);
          ctx.fillStyle = `rgba(215, 238, 255, ${(Math.pow(a, 0.7) * 0.95).toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  return {
    rain: configureTexture(rainCanvas, true),
    snow: configureTexture(snowCanvas, true),
    ripple: configureTexture(rippleCanvas, false),
    splash: configureTexture(splashCanvas, false),
  };
}

export function createPrecipitationMaterial(
  texture: THREE.Texture,
  mode: 'rain' | 'snow',
  radius: number
): THREE.ShaderMaterial {
  const isSnow = mode === 'snow';
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uSpeed: { value: isSnow ? 0.16 : 1.75 },
      uWind: { value: new THREE.Vector2(isSnow ? 0.12 : 0.08, isSnow ? 0.06 : 0.03) },
      uPlayerPos: { value: new THREE.Vector3() },
      uRadius: { value: radius },
      uColor: { value: new THREE.Color(isSnow ? 0xf6fbff : 0xc6ddff) },
      uFlash: { value: 0 },
      uTorchPos: { value: new THREE.Vector3() },
      uTorchIntensity: { value: 0 },
      uIsSnow: { value: isSnow ? 1 : 0 },
    },
    vertexShader: `
      attribute float aSeed;
      attribute float aBottomY;
      attribute float aSplitY;
      uniform float uTime;
      uniform vec2 uWind;
      uniform float uIsSnow;
      varying vec2 vUv;
      varying float vSeed;
      varying float vBottomY;
      varying float vSplitY;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        if (uIsSnow > 0.5) {
          // Keep total sway strictly bounded (±0.14) so crossed quad (diag ~0.311)
          // never crosses the ±0.5 voxel boundary into adjacent walls or roofs.
          float swayA = sin(uTime * 0.9 + aSeed * 18.84 + pos.y * 0.25) * 0.095;
          float swayB = cos(uTime * 0.72 + aSeed * 12.56 + pos.y * 0.2) * 0.085;
          float gust = clamp(uWind.x * 0.25, -0.04, 0.04);
          pos.x += clamp(swayA + gust, -0.14, 0.14);
          pos.z += clamp(swayB + clamp(uWind.y * 0.25, -0.04, 0.04), -0.14, 0.14);
        }
        // Rain columns stay strictly vertical inside their own voxel column (matching Java MC)
        // so precipitation never clips sideways through walls, overhangs, or roofs.
        vUv = uv;
        vSeed = aSeed;
        vBottomY = aBottomY;
        vSplitY = aSplitY;
        vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform vec3 uPlayerPos;
      uniform float uRadius;
      uniform vec3 uColor;
      uniform float uFlash;
      uniform vec3 uTorchPos;
      uniform float uTorchIntensity;
      uniform float uIsSnow;
      varying vec2 vUv;
      varying float vSeed;
      varying float vBottomY;
      varying float vSplitY;
      varying vec3 vWorldPos;
      void main() {
        float distXZ = length(vWorldPos.xz - uPlayerPos.xz);
        // Smooth radial falloff matching Minecraft's round precipitation curtain with zero harsh box edge.
        float distFade = 1.0 - smoothstep(uRadius * 0.30, uRadius * 0.96, distXZ);
        if (distFade <= 0.01) discard;

        // Keep immediate space around the eyes/crosshair clear so rain and snow never obstruct sightlines.
        float nearFade = uIsSnow > 0.5
          ? smoothstep(1.2, 2.7, distXZ)
          : smoothstep(1.3, 3.0, distXZ);
        // Strictly flush with the exact ground/water surface (no pixels below vBottomY).
        if (vWorldPos.y < vBottomY) discard;
        float bottomFade = smoothstep(vBottomY, vBottomY + 0.32, vWorldPos.y);
        float topFade = 1.0 - smoothstep(uPlayerPos.y + 12.0, uPlayerPos.y + 22.0, vWorldPos.y);
        // Altitude freezing-level crossfade: snow melts smoothly into rain across [vSplitY - 1.6, vSplitY + 1.6].
        float altFade = uIsSnow > 0.5
          ? (vSplitY < -100.0 ? 1.0 : smoothstep(vSplitY - 1.6, vSplitY + 1.6, vWorldPos.y))
          : (1.0 - smoothstep(vSplitY - 1.6, vSplitY + 1.6, vWorldPos.y));
        if (altFade <= 0.01) discard;
        // Soften quad lateral edges so streaks/flakes never clip harshly across adjacent block borders.
        float edgeFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));

        vec2 sampleUv = vUv;
        sampleUv.x += vSeed * 0.87;
        sampleUv.y += uTime * uSpeed * (0.86 + fract(vSeed * 7.13) * 0.28) + vSeed * 3.17;
        if (uIsSnow > 0.5) {
          sampleUv.x += sin(uTime * 0.65 + vSeed * 19.0 + sampleUv.y * 1.4) * 0.06;
        }

        vec4 tex = texture2D(uMap, sampleUv);
        float alpha = tex.a * distFade * nearFade * bottomFade * topFade * altFade * edgeFade * uOpacity;
        if (alpha < 0.02) discard;

        // Subtle warm glow near carried torch or glowing block at night/storms.
        float torchDist = length(vWorldPos - uTorchPos);
        float torchGlow = uTorchIntensity * max(0.0, 1.0 - torchDist / 9.5);
        vec3 col = tex.rgb * uColor;
        col = mix(col, vec3(1.0, 0.83, 0.52), torchGlow * 0.62);
        col += vec3(0.75, 0.86, 1.0) * uFlash * 0.9;

        gl_FragColor = vec4(col, min(0.72, alpha * (1.0 + uFlash * 0.35)));
        #include <colorspace_fragment>
      }
    `,
  });
}

function pushRibbonSegment(
  pos: number[],
  glow: number[],
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  halfWidth: number,
  glowVal: number
) {
  // Two perpendicular crossed ribbons so the bolt is volumetric from any yaw.
  const dirs = [
    [halfWidth, 0, 0],
    [0, 0, halfWidth],
  ];
  for (const [ox, oy, oz] of dirs) {
    pos.push(
      x0 - ox, y0 - oy, z0 - oz,
      x0 + ox, y0 + oy, z0 + oz,
      x1 + ox, y1 + oy, z1 + oz,

      x0 - ox, y0 - oy, z0 - oz,
      x1 + ox, y1 + oy, z1 + oz,
      x1 - ox, y1 - oy, z1 - oz,
    );
    for (let i = 0; i < 6; i++) glow.push(glowVal);
  }
}

export function buildLightningGeometry(
  strikeX: number,
  groundY: number,
  strikeZ: number,
  topY: number,
  seed: number
): THREE.BufferGeometry {
  const rand = seededRandom(seed);
  const pos: number[] = [];
  const glow: number[] = [];

  const mainSegs = 12;
  const pts: [number, number, number][] = [[strikeX, groundY, strikeZ]];
  let cx = strikeX;
  let cz = strikeZ;
  for (let i = 1; i <= mainSegs; i++) {
    const t = i / mainSegs;
    const y = THREE.MathUtils.lerp(groundY, topY, t);
    const jitter = i === mainSegs ? 0 : 1.15 + t * 2.2;
    cx += (rand() - 0.5) * jitter;
    cz += (rand() - 0.5) * jitter;
    pts.push([cx, y, cz]);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0, z0] = pts[i];
    const [x1, y1, z1] = pts[i + 1];
    const coreW = 0.14 + (i / pts.length) * 0.08;
    const haloW = coreW * 3.4;
    pushRibbonSegment(pos, glow, x0, y0, z0, x1, y1, z1, haloW, 0.0);
    pushRibbonSegment(pos, glow, x0, y0, z0, x1, y1, z1, coreW, 1.0);

    // Forked side branches (2-5 per bolt)
    if (i >= 2 && i <= mainSegs - 2 && rand() < 0.42) {
      let bx = x1;
      let by = y1;
      let bz = z1;
      const angle = rand() * Math.PI * 2;
      const bSteps = 3 + Math.floor(rand() * 3);
      for (let s = 0; s < bSteps; s++) {
        const nx = bx + Math.cos(angle) * (0.9 + rand() * 0.9) + (rand() - 0.5) * 0.7;
        const ny = by - (1.8 + rand() * 1.9);
        const nz = bz + Math.sin(angle) * (0.9 + rand() * 0.9) + (rand() - 0.5) * 0.7;
        const bw = (0.09 - s * 0.012);
        pushRibbonSegment(pos, glow, bx, by, bz, nx, ny, nz, Math.max(0.14, bw * 2.8), 0.0);
        pushRibbonSegment(pos, glow, bx, by, bz, nx, ny, nz, Math.max(0.05, bw), 1.0);
        bx = nx;
        by = ny;
        bz = nz;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  geo.computeBoundingSphere();
  return geo;
}

export function createLightningMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uOpacity: { value: 1 },
    },
    vertexShader: `
      attribute float aGlow;
      varying float vGlow;
      void main() {
        vGlow = aGlow;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vGlow;
      void main() {
        vec3 col = mix(vec3(0.45, 0.65, 1.0), vec3(1.0, 1.0, 1.0), vGlow);
        float a = mix(0.28, 1.0, vGlow) * uOpacity;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
  });
}
