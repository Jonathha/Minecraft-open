/**
 * Pure Chunk Constants, Types & Re-exported Buffer Accumulators
 */

import { WORLD_HEIGHT } from '../biomes';

export { FloatBuf, UintBuf, MeshAcc } from './chunkGrowBufs';

export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = WORLD_HEIGHT;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE;

// Precomputed sRGB -> Linear lookup table (eliminates thousands of Math.pow calls per chunk)
export const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  SRGB_TO_LINEAR[i] = Math.pow(i / 255, 2.2);
}

// Minecraft evergreen spruce foliage tint (#619961) in linear space
export const SPRUCE_LIN_R = SRGB_TO_LINEAR[0x61];
export const SPRUCE_LIN_G = SRGB_TO_LINEAR[0x99];
export const SPRUCE_LIN_B = SRGB_TO_LINEAR[0x61];

// Exact Minecraft Java Edition water surface heights (relative to block bottom y-0.5):
// Level 0 (source) & 8 (falling) = 8/9 (~0.8889); flowing 1..7 = (8 - level) / 9
export function waterSurfaceHeight(level: number): number {
  if (level <= 0 || level >= 8) return 8 / 9;
  return Math.max(1 / 9, (8 - level) / 9);
}

export function localIdx(lx: number, y: number, lz: number): number {
  return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
}

export interface LayerBuffers {
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
  idx: Uint32Array;
}

export interface ChunkMeshBuffers {
  opaque: LayerBuffers;
  cutout: LayerBuffers;
  water: LayerBuffers;
}

export interface GeneratedChunkPayload {
  blocks: Uint8Array;
  waterLevel: Uint8Array;
  grassTint: Uint8Array;
  foliageTint: Uint8Array;
}
