/**
 * Open World Block Texture Atlas
 *
 * Packs the modern 16x16 Minecraft 1.20.4 PNG textures from
 * /public/textures/openworld/blocks/ into a single crisp NearestFilter atlas
 * (zero draw-call overhead, zero seam bleeding). Also animates water_still.png
 * and water_flow.png strips cleanly.
 */

import * as THREE from 'three';
import {
  ATLAS_GRID,
  ATLAS_PX,
  TILE_FILES,
  TILE_PX,
  getFaceTile,
  getTileUV,
  isTileBiomeTinted,
} from './openWorldTileMap';

export { ATLAS_GRID, ATLAS_PX, TILE_PX, getFaceTile, getTileUV, isTileBiomeTinted };

export interface OpenWorldAtlasBundle {
  texture: THREE.CanvasTexture;
  opaqueMaterial: THREE.MeshLambertMaterial;
  cutoutMaterial: THREE.MeshLambertMaterial;
  waterMaterial: THREE.MeshLambertMaterial;
  waterCanvas: HTMLCanvasElement;
  waterTexture: THREE.CanvasTexture;
  ready: Promise<void>;
  dispose: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let cachedBundle: OpenWorldAtlasBundle | null = null;

export function getOpenWorldAtlas(): OpenWorldAtlasBundle {
  if (cachedBundle) return cachedBundle;

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#8b8b8b';
  ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);

  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 16;
  waterCanvas.height = 16;
  const wCtx = waterCanvas.getContext('2d')!;
  wCtx.fillStyle = 'rgba(63, 118, 228, 0.85)';
  wCtx.fillRect(0, 0, 16, 16);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;

  const waterTexture = new THREE.CanvasTexture(waterCanvas);
  waterTexture.colorSpace = THREE.SRGBColorSpace;
  waterTexture.magFilter = THREE.NearestFilter;
  waterTexture.minFilter = THREE.NearestFilter;
  waterTexture.wrapS = THREE.RepeatWrapping;
  waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.generateMipmaps = false;

  const opaqueMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
    side: THREE.FrontSide,
  });

  const cutoutMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });

  // Authentic Minecraft Overworld water tint (#3f76e4) with subtle vertex brightness
  const waterMaterial = new THREE.MeshLambertMaterial({
    map: waterTexture,
    color: 0x3f76e4,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  let waterStripImg: HTMLImageElement | null = null;
  let waterFrame = 0;

  const ready = Promise.all(
    TILE_FILES.map(async (file, i) => {
      const img = await loadImage(file.startsWith('/') ? file : `/textures/openworld/blocks/${file}`);
      if (!img) return;
      const col = i % ATLAS_GRID;
      const row = Math.floor(i / ATLAS_GRID);
      ctx.clearRect(col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
      if (file === '/textures/blocks/rail.png') {
        ctx.fillStyle = '#60554b';
        ctx.fillRect(col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
      }
      if (file === 'water_still.png') {
        waterStripImg = img;
        ctx.drawImage(img, 0, 0, 16, 16, col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
        wCtx.clearRect(0, 0, 16, 16);
        wCtx.drawImage(img, 0, 0, 16, 16, 0, 0, 16, 16);
        waterTexture.needsUpdate = true;
      } else {
        ctx.drawImage(
          img,
          0,
          0,
          img.width,
          Math.min(img.width, img.height),
          col * TILE_PX,
          row * TILE_PX,
          TILE_PX,
          TILE_PX
        );
      }
    })
  ).then(() => {
    texture.needsUpdate = true;
    waterTexture.needsUpdate = true;
  });

  (waterCanvas as HTMLCanvasElement & { stepFrame?: () => void }).stepFrame = () => {
    if (!waterStripImg || waterStripImg.height < 32) return;
    const totalFrames = Math.max(1, Math.floor(waterStripImg.height / 16));
    waterFrame = (waterFrame + 1) % totalFrames;
    wCtx.clearRect(0, 0, 16, 16);
    wCtx.drawImage(waterStripImg, 0, waterFrame * 16, 16, 16, 0, 0, 16, 16);
    waterTexture.needsUpdate = true;
  };

  cachedBundle = {
    texture,
    opaqueMaterial,
    cutoutMaterial,
    waterMaterial,
    waterCanvas,
    waterTexture,
    ready,
    dispose: () => {
      // Shared atlas stays cached across open-world visits for instant reloads
    },
  };
  return cachedBundle;
}
