import * as THREE from 'three';

function hash2D(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Tileable 2D value noise (period = repeat) so procedural textures wrap seamlessly without edges.
 */
function tileableNoise2D(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const px0 = ((x0 % period) + period) % period;
  const py0 = ((y0 % period) + period) % period;
  const px1 = (px0 + 1) % period;
  const py1 = (py0 + 1) % period;

  const v00 = hash2D(px0, py0, seed);
  const v10 = hash2D(px1, py0, seed);
  const v01 = hash2D(px0, py1, seed);
  const v11 = hash2D(px1, py1, seed);

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

/**
 * Multi-octave tileable Fractal Brownian Motion (fBM) noise in [0, 1].
 */
export function fbmTileable(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number
): number {
  let total = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    total += tileableNoise2D(u * freq, v * freq, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? total / norm : 0;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D, ImageData] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx, ctx.createImageData(size, size)];
}

function writeGray(img: ImageData, idx: number, value: number): void {
  const b = clampByte(value);
  img.data[idx] = b;
  img.data[idx + 1] = b;
  img.data[idx + 2] = b;
  img.data[idx + 3] = 255;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

export interface ProceduralMaterialTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

/**
 * Sunlit Courtyard carved travertine & mosaic tiles with recessed brass sun medallion and beveled joints.
 */
export function createQuartzArenaTextures(): ProceduralMaterialTextures {
  const size = 512;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  const tiles = 10;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const tv = (v * tiles) % 1;
    const tileY = Math.floor(v * tiles);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tu = (u * tiles) % 1;
      const tileX = Math.floor(u * tiles);
      const i = (y * size + x) * 4;

      const macro = fbmTileable(u, v, 5, 4, 11);
      const vein = fbmTileable(u + macro * 0.08, v - macro * 0.06, 12, 4, 43);
      const fine = fbmTileable(u, v, 32, 2, 97);
      const tileTint = hash2D(tileX, tileY, 5) * 16 - 8;

      const edgeDist = Math.min(tu, 1 - tu, tv, 1 - tv);
      const isSeam = edgeDist < 0.026;
      const isBevel = !isSeam && edgeDist < 0.062;
      const checker = (tileX + tileY) % 2 === 0 ? 8 : -7;

      // Warm sunlit sandstone / travertine palette with strong readability for bright fighters
      let r = 224 + tileTint + checker + (macro - 0.5) * 32 + (vein - 0.5) * 20 + (fine - 0.5) * 14;
      let g = 212 + tileTint + checker + (macro - 0.5) * 28 + (vein - 0.5) * 18 + (fine - 0.5) * 12;
      let b = 191 + tileTint + checker + (macro - 0.5) * 24 + (vein - 0.5) * 16 + (fine - 0.5) * 12;
      let h = 152 + (macro - 0.5) * 50 + (fine - 0.5) * 35;
      let rough = 148 + (macro - 0.5) * 44 + (fine - 0.5) * 26;

      // Center radial sun compass mosaic
      const dx = u - 0.5;
      const dy = v - 0.5;
      const cDist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const rays = Math.abs(Math.sin(angle * 8));
      const arenaEdge = Math.max(Math.abs(dx), Math.abs(dy));

      if (cDist < 0.052) {
        r = 212 + fine * 18;
        g = 146 + fine * 14;
        b = 42 + fine * 10;
        h = 168;
        rough = 88;
      } else if (cDist < 0.078) {
        r = 58 + fine * 14;
        g = 94 + fine * 14;
        b = 132 + fine * 16;
        h = 128;
        rough = 104;
      } else if (cDist < 0.145 && cDist >= 0.088 && rays > 0.72) {
        r = 205 + fine * 16;
        g = 138 + fine * 12;
        b = 38;
        h = 160;
        rough = 96;
      } else if (Math.abs(cDist - 0.21) < 0.008 || Math.abs(cDist - 0.228) < 0.004) {
        r = 186; g = 122; b = 32; h = 122; rough = 92;
      }

      // Cardinal cross stone runners
      if ((Math.abs(dx) < 0.013 || Math.abs(dy) < 0.013) && cDist > 0.08 && arenaEdge < 0.415) {
        r = 196 + (fine - 0.5) * 16;
        g = 142 + (fine - 0.5) * 14;
        b = 62;
        h = 124;
        rough = 102;
      }

      if (isSeam) {
        r -= 62; g -= 58; b -= 50; h = 28; rough = 225;
      } else if (isBevel) {
        const s = tu < 0.062 || tv < 0.062 ? 16 : -16;
        r += s; g += s; b += s; h += s * 1.4;
      }

      // Clear royal blue & gold mosaic inner band + crisp hazard stone outer frame
      if (arenaEdge > 0.418 && arenaEdge <= 0.436) {
        const pat = (Math.floor((x + y) / 16) % 2) === 0;
        r = pat ? 28 : 42;
        g = pat ? 76 : 102;
        b = pat ? 128 : 158;
        h = 138;
        rough = 112;
      } else if (arenaEdge > 0.436 && arenaEdge <= 0.452) {
        r = 216; g = 144; b = 30; h = 166; rough = 82;
      } else if (arenaEdge > 0.452) {
        const stripe = Math.floor((x + y) / 22) % 2 === 0;
        if (stripe) {
          r = 228 + (fine - 0.5) * 18;
          g = 152 + (fine - 0.5) * 14;
          b = 28;
        } else {
          r = 56 + (fine - 0.5) * 16;
          g = 62 + (fine - 0.5) * 16;
          b = 72 + (fine - 0.5) * 16;
        }
        h = 188;
        rough = 155;
      }

      cImg.data[i] = clampByte(r);
      cImg.data[i + 1] = clampByte(g);
      cImg.data[i + 2] = clampByte(b);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, h);
      writeGray(rImg, i, rough);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, 1, 1, true),
    bumpMap: finalizeTexture(bCanvas, 1, 1, false),
    roughnessMap: finalizeTexture(rCanvas, 1, 1, false),
  };
}

/**
 * Carved travertine / limestone ashlar masonry for terrace walls, pillars, parapets, arches & curbs.
 */
export function createTravertineMasonryTextures(
  baseRgb: [number, number, number] = [226, 217, 199],
  seed = 131,
  repeatX = 3,
  repeatY = 1
): ProceduralMaterialTextures {
  const size = 512;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  const rows = 6;
  const cols = 3;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rv = (v * rows) % 1;
    const uShift = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const su = (u * cols + uShift) % cols;
      const col = Math.floor(su);
      const cu = su % 1;
      const i = (y * size + x) * 4;

      const macro = fbmTileable(u, v, 6, 4, seed);
      const vein = fbmTileable(u * 2, v, 14, 3, seed + 29);
      const fine = fbmTileable(u, v, 32, 2, seed + 73);
      const blockShift = hash2D(col, row, seed + 9) * 20 - 10;

      // Subtle vertical weathering darker near base
      const weather = Math.sin(v * Math.PI) * 6 - 3;
      const d = (macro - 0.5) * 34 + (vein - 0.5) * 18 + (fine - 0.5) * 16 + blockShift + weather;

      let r = baseRgb[0] + d;
      let g = baseRgb[1] + d * 0.96;
      let b = baseRgb[2] + d * 0.9;
      let h = 152 + (macro - 0.5) * 55 + (fine - 0.5) * 40;
      let rough = 175 + (macro - 0.5) * 45 + (fine - 0.5) * 28;

      const mortar = rv < 0.042 || rv > 0.965 || cu < 0.022 || cu > 0.978;
      const bevel = !mortar && (rv < 0.085 || cu < 0.046);
      if (mortar) {
        r -= 54; g -= 50; b -= 46; h = 32; rough = 235;
      } else if (bevel) {
        r += 14; g += 13; b += 11; h += 22;
      }

      cImg.data[i] = clampByte(r);
      cImg.data[i + 1] = clampByte(g);
      cImg.data[i + 2] = clampByte(b);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, h);
      writeGray(rImg, i, rough);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(rCanvas, repeatX, repeatY, false),
  };
}

/**
 * Rich volcanic basalt & glowing magma fissures with emissive crack map & roughness contrast.
 */
export function createLavaArenaTextures(): ProceduralMaterialTextures {
  const size = 512;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);
  const [eCanvas, eCtx, eImg] = makeCanvas(size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      const rock = fbmTileable(u, v, 8, 4, 211);
      const ridgeSrc = fbmTileable(u, v, 6, 4, 307);
      const ridge2 = fbmTileable(u, v, 14, 3, 353);
      const crack = Math.max(1 - Math.abs(ridgeSrc * 2 - 1), (1 - Math.abs(ridge2 * 2 - 1)) * 0.94);
      const fine = fbmTileable(u, v, 32, 2, 419);

      const arenaEdge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
      const isHotRim = arenaEdge > 0.452;
      const lavaVeins = crack > 0.875 ? (crack - 0.875) / 0.125 : 0;

      // Cracked volcanic ash-basalt stone
      let r = 48 + rock * 44 + fine * 18;
      let g = 42 + rock * 36 + fine * 14;
      let b = 46 + rock * 34 + fine * 14;
      let h = 115 + rock * 95 + fine * 42;
      let rough = 205 + (rock - 0.5) * 42;
      let er = 0;
      let eg = 0;
      let eb = 0;

      if (lavaVeins > 0 || isHotRim) {
        const intensity = isHotRim ? Math.min(1, 0.62 + (arenaEdge - 0.452) * 14) : lavaVeins;
        r = 220 + intensity * 35;
        g = 68 + intensity * 148;
        b = 14 + intensity * 42;
        er = r;
        eg = g * 0.9;
        eb = b * 0.35;
        h = isHotRim ? 42 : 24;
        rough = 72;
      }

      if (Math.abs(arenaEdge - 0.25) < 0.012) {
        r = 92; g = 38; b = 26;
        er = 200; eg = 68; eb = 14;
        h = 192;
        rough = 140;
      }

      cImg.data[i] = clampByte(r);
      cImg.data[i + 1] = clampByte(g);
      cImg.data[i + 2] = clampByte(b);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, h);
      writeGray(rImg, i, rough);
      eImg.data[i] = clampByte(er);
      eImg.data[i + 1] = clampByte(eg);
      eImg.data[i + 2] = clampByte(eb);
      eImg.data[i + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, 1, 1, true),
    bumpMap: finalizeTexture(bCanvas, 1, 1, false),
    roughnessMap: finalizeTexture(rCanvas, 1, 1, false),
    emissiveMap: finalizeTexture(eCanvas, 1, 1, true),
  };
}

/**
 * Animated molten lava texture used for surrounding crater lava lake.
 */
export function createMoltenLavaTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx, img] = makeCanvas(size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n1 = fbmTileable(u, v, 4, 4, 521);
      const n2 = fbmTileable(u + n1 * 0.14, v + n1 * 0.14, 8, 3, 613);
      const heat = Math.min(1, Math.max(0, n2 * 1.18));

      let r = 152 + heat * 103;
      let g = 28 + Math.pow(heat, 1.5) * 212;
      let b = Math.pow(heat, 3.0) * 95;
      if (heat < 0.30) {
        r = 56 + heat * 190;
        g = 18 + heat * 42;
        b = 12;
      }
      img.data[i] = clampByte(r);
      img.data[i + 1] = clampByte(g);
      img.data[i + 2] = clampByte(b);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, 6, 6, true);
}

/**
 * Glacial Ice & Packed Snow arena floor with crystalline fractures, deep ice hue & specular roughness map.
 */
export function createIceArenaTextures(): ProceduralMaterialTextures {
  const size = 512;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      const swirl = fbmTileable(u, v, 5, 4, 733);
      const detail = fbmTileable(u, v, 24, 3, 811);
      const ridgeSrc = fbmTileable(u, v, 7, 4, 907);
      const ridge2 = fbmTileable(u, v, 15, 3, 947);
      const fracture = Math.max(1 - Math.abs(ridgeSrc * 2 - 1), (1 - Math.abs(ridge2 * 2 - 1)) * 0.92);
      const arenaEdge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));

      let r = 138 + swirl * 68 + detail * 24;
      let g = 204 + swirl * 40 + detail * 16;
      let b = 242 + swirl * 13;
      let h = 132 + swirl * 52 + detail * 34;
      let rough = 52 + detail * 38;

      if (fracture > 0.895) {
        r = 242; g = 252; b = 255; h = 48; rough = 165;
      }

      // Frosted snow-packed outer rim
      if (arenaEdge > 0.448) {
        const snowNoise = fbmTileable(u, v, 18, 3, 991);
        r = 228 + snowNoise * 26;
        g = 241 + snowNoise * 14;
        b = 255;
        h = 205;
        rough = 212;
      } else if (arenaEdge > 0.428 && arenaEdge <= 0.448) {
        r = 14; g = 148; b = 224; h = 112; rough = 68;
      }

      const cDist = Math.hypot(u - 0.5, v - 0.5);
      const angle = Math.atan2(v - 0.5, u - 0.5);
      const star = Math.abs(Math.sin(angle * 4));
      if (Math.abs(cDist - 0.145) < 0.011 || (cDist < 0.14 && star > 0.92)) {
        r = 232; g = 248; b = 255; h = 158; rough = 135;
      }

      cImg.data[i] = clampByte(r);
      cImg.data[i + 1] = clampByte(g);
      cImg.data[i + 2] = clampByte(b);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, h);
      writeGray(rImg, i, rough);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, 1, 1, true),
    bumpMap: finalizeTexture(bCanvas, 1, 1, false),
    roughnessMap: finalizeTexture(rCanvas, 1, 1, false),
  };
}

/**
 * Fine-grain teak/cedar deck planks with bevel highlights, subtle seams, knots & brass nails.
 */
export function createTerraceWoodTextures(repeatX = 6, repeatY = 3): ProceduralMaterialTextures {
  const size = 512;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  const planks = 10;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankIdx = Math.floor(v * planks);
    const pv = (v * planks) % 1;
    const plankShift = hash2D(plankIdx, 3, 71) * 24 - 12;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;

      const grain = fbmTileable(u, v * 0.25, 12, 4, 149 + plankIdx * 17);
      const micro = fbmTileable(u, v, 32, 2, 263 + plankIdx * 7);
      const streak = Math.sin((u * 5 + grain * 4.8) * Math.PI * 2) * 0.5 + 0.5;
      const isRowSeam = pv < 0.028 || pv > 0.972;
      const isBevel = !isRowSeam && (pv < 0.07 || pv > 0.93);
      const xJoin = (plankIdx * 0.37 + 0.14) % 1;
      const isEndSeam = Math.abs(u - xJoin) < 0.0045;

      let r = 166 + plankShift + grain * 32 - streak * 16 + (micro - 0.5) * 14;
      let g = 114 + plankShift * 0.78 + grain * 24 - streak * 14 + (micro - 0.5) * 10;
      let b = 70 + plankShift * 0.55 + grain * 16 - streak * 10 + (micro - 0.5) * 8;
      let h = 148 + grain * 40 - streak * 14 + (micro - 0.5) * 22;
      let rough = 162 + (micro - 0.5) * 32 + streak * 24;

      // Brass nail heads flanking end seams
      const nearNailX = Math.abs(u - (xJoin + 0.022)) < 0.006 || Math.abs(u - (xJoin - 0.022)) < 0.006;
      const nearNailY = Math.abs(pv - 0.26) < 0.045 || Math.abs(pv - 0.74) < 0.045;
      if (nearNailX && nearNailY) {
        r = 185; g = 152; b = 78; h = 195; rough = 78;
      }

      if (isRowSeam || isEndSeam) {
        r -= 48; g -= 38; b -= 26; h = 42; rough = 228;
      } else if (isBevel) {
        const s = pv < 0.07 ? 11 : -11;
        r += s; g += s * 0.85; b += s * 0.65; h += s;
      }

      cImg.data[i] = clampByte(r);
      cImg.data[i + 1] = clampByte(g);
      cImg.data[i + 2] = clampByte(b);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, h);
      writeGray(rImg, i, rough);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(rCanvas, repeatX, repeatY, false),
  };
}

/**
 * Rich dark walnut wood texture for benches, pergola rafters, archway doors & trim.
 */
export function createDarkWalnutTextures(repeatX = 2, repeatY = 1): ProceduralMaterialTextures {
  const size = 256;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n = fbmTileable(u, v * 0.5, 8, 4, 491);
      const streak = Math.sin((v * 8 + n * 4.5) * Math.PI * 2) * 0.5 + 0.5;
      const d = (n - 0.5) * 28 - streak * 14;

      cImg.data[i] = clampByte(116 + d);
      cImg.data[i + 1] = clampByte(78 + d * 0.78);
      cImg.data[i + 2] = clampByte(48 + d * 0.58);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, 145 + n * 45 - streak * 22);
      writeGray(rImg, i, 165 + streak * 32);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false),
    roughnessMap: finalizeTexture(rCanvas, repeatX, repeatY, false),
  };
}

/**
 * Procedural stone/rock/soil/foliage/snow PBR texture tinted per surface.
 */
export function createRockTextures(
  baseRgb: [number, number, number],
  seed: number,
  repeat = 2,
  contrast = 64,
  roughBase = 195
): ProceduralMaterialTextures {
  const size = 256;
  const [cCanvas, cCtx, cImg] = makeCanvas(size);
  const [bCanvas, bCtx, bImg] = makeCanvas(size);
  const [rCanvas, rCtx, rImg] = makeCanvas(size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n = fbmTileable(u, v, 8, 4, seed);
      const fine = fbmTileable(u, v, 24, 2, seed + 59);
      const delta = (n - 0.5) * contrast + (fine - 0.5) * (contrast * 0.45);

      cImg.data[i] = clampByte(baseRgb[0] + delta);
      cImg.data[i + 1] = clampByte(baseRgb[1] + delta);
      cImg.data[i + 2] = clampByte(baseRgb[2] + delta);
      cImg.data[i + 3] = 255;
      writeGray(bImg, i, 112 + n * 108 + fine * 35);
      writeGray(rImg, i, roughBase + (n - 0.5) * 45);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeTexture(cCanvas, repeat, repeat, true),
    bumpMap: finalizeTexture(bCanvas, repeat, repeat, false),
    roughnessMap: finalizeTexture(rCanvas, repeat, repeat, false),
  };
}

/**
 * Woven heraldic banner texture with trim border, diamond emblem & fabric grain.
 */
export function createBannerTexture(primaryHex: string, trimHex = '#f5d07a'): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven fabric horizontal/vertical shading
  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, w, 2);
  }

  // Gold side borders & bottom chevron
  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Central diamond crest
  ctx.fillStyle = trimHex;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.28);
  ctx.lineTo(w * 0.78, h * 0.48);
  ctx.lineTo(w / 2, h * 0.68);
  ctx.lineTo(w * 0.22, h * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = primaryHex;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.36);
  ctx.lineTo(w * 0.66, h * 0.48);
  ctx.lineTo(w / 2, h * 0.60);
  ctx.lineTo(w * 0.34, h * 0.48);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
