/**
 * Fast Exact DDA Voxel Raycast Across Uint8Array Chunks
 */

import * as THREE from 'three';
import { OWBlock, isLiquidOW } from '../blocks';
import { CHUNK_HEIGHT } from './chunkBuffers';
import { OWBlockHit } from './chunkTypes';

export function raycastVoxels(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDistance: number,
  getBlock: (bx: number, by: number, bz: number) => OWBlock
): OWBlockHit | null {
  const dx = dir.x, dy = dir.y, dz = dir.z;
  const sx = origin.x + 0.5;
  const sy = origin.y + 0.5;
  const sz = origin.z + 0.5;

  let ix = Math.floor(sx);
  let iy = Math.floor(sy);
  let iz = Math.floor(sz);

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = dx > 0 ? (ix + 1 - sx) * tDeltaX : dx < 0 ? (sx - ix) * tDeltaX : Infinity;
  let tMaxY = dy > 0 ? (iy + 1 - sy) * tDeltaY : dy < 0 ? (sy - iy) * tDeltaY : Infinity;
  let tMaxZ = dz > 0 ? (iz + 1 - sz) * tDeltaZ : dz < 0 ? (sz - iz) * tDeltaZ : Infinity;

  let t = 0;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < 64 && t <= maxDistance; i++) {
    if (iy >= 0 && iy < CHUNK_HEIGHT) {
      const b = getBlock(ix, iy, iz);
      if (b !== OWBlock.AIR && !isLiquidOW(b)) {
        return {
          bx: ix, by: iy, bz: iz,
          nx, ny, nz,
          px: ix + nx, py: iy + ny, pz: iz + nz,
          type: b,
          distance: t,
        };
      }
    }
    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) { t = tMaxX; ix += stepX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0; }
      else { t = tMaxZ; iz += stepZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ; }
    } else if (tMaxY < tMaxZ) {
      t = tMaxY; iy += stepY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
    } else {
      t = tMaxZ; iz += stepZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}
