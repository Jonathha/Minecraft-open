/**
 * Voxel AABB Overlap, Ground Snap, Depenetration & Sneak Support Helpers
 */

import * as THREE from 'three';
import { isSolidOW } from '../blocks';
import { WORLD_HEIGHT } from '../biomes';
import { OpenWorldChunks } from '../chunkEngine';

export function checkAABBOverlap(
  chunks: OpenWorldChunks,
  px: number,
  py: number,
  pz: number,
  r = 0.28,
  h = 1.72,
  marginY = 0.001
): boolean {
  const pMinX = px - r, pMaxX = px + r;
  const pMinY = py, pMaxY = py + h;
  const pMinZ = pz - r, pMaxZ = pz + r;

  const minX = Math.floor(pMinX + 0.5), maxX = Math.floor(pMaxX + 0.4999);
  const minY = Math.floor(pMinY + 0.5), maxY = Math.floor(pMaxY + 0.4999);
  const minZ = Math.floor(pMinZ + 0.5), maxZ = Math.floor(pMaxZ + 0.4999);

  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (!chunks.isSolid(bx, by, bz)) continue;
        if (
          pMaxX > bx - 0.5 && pMinX < bx + 0.5 &&
          pMaxY > by - 0.5 + marginY && pMinY < by + 0.5 - marginY &&
          pMaxZ > bz - 0.5 && pMinZ < bz + 0.5
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export function snapToGroundNear(chunks: OpenWorldChunks, pos: THREE.Vector3, x: number, z: number, approxY: number): boolean {
  const startY = Math.min(WORLD_HEIGHT - 2, Math.max(2, Math.floor(approxY + 2)));
  const bx = Math.floor(x + 0.5);
  const bz = Math.floor(z + 0.5);
  for (let by = startY; by >= 1; by--) {
    if (chunks.isSolid(bx, by, bz) && !chunks.isSolid(bx, by + 1, bz) && !chunks.isSolid(bx, by + 2, bz)) {
      pos.set(x, by + 0.5 + 0.001, z);
      return true;
    }
  }
  return false;
}

export function depenetratePlayer(chunks: OpenWorldChunks, pos: THREE.Vector3, r = 0.28, h = 1.72) {
  const pMinX = pos.x - r, pMaxX = pos.x + r;
  const pMinY = pos.y, pMaxY = pos.y + h;
  const pMinZ = pos.z - r, pMaxZ = pos.z + r;

  const minX = Math.floor(pMinX + 0.5), maxX = Math.floor(pMaxX + 0.4999);
  const minY = Math.floor(pMinY + 0.5), maxY = Math.floor(pMaxY + 0.4999);
  const minZ = Math.floor(pMinZ + 0.5), maxZ = Math.floor(pMaxZ + 0.4999);

  let pushNegX = 0, pushPosX = 0, pushNegY = 0, pushPosY = 0, pushNegZ = 0, pushPosZ = 0;

  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (!chunks.isSolid(bx, by, bz)) continue;
        const ox1 = pMaxX - (bx - 0.5), ox2 = (bx + 0.5) - pMinX;
        const oy1 = pMaxY - (by - 0.5), oy2 = (by + 0.5) - pMinY;
        const oz1 = pMaxZ - (bz - 0.5), oz2 = (bz + 0.5) - pMinZ;
        if (ox1 > 0.0001 && ox2 > 0.0001 && oy1 > 0.002 && oy2 > 0.002 && oz1 > 0.0001 && oz2 > 0.0001) {
          const mx = ox1 < ox2 ? -ox1 : ox2, my = oy1 < oy2 ? -oy1 : oy2, mz = oz1 < oz2 ? -oz1 : oz2;
          const ax = Math.abs(mx), ay = Math.abs(my), az = Math.abs(mz);
          if (ax <= az && ax <= ay) { if (mx < 0) pushNegX = Math.max(pushNegX, ax); else pushPosX = Math.max(pushPosX, ax); }
          else if (az <= ax && az <= ay) { if (mz < 0) pushNegZ = Math.max(pushNegZ, az); else pushPosZ = Math.max(pushPosZ, az); }
          else { if (my < 0) pushNegY = Math.max(pushNegY, ay); else pushPosY = Math.max(pushPosY, ay); }
        }
      }
    }
  }
  if (pushNegX > 0) pos.x -= pushNegX + 0.0002;
  if (pushPosX > 0) pos.x += pushPosX + 0.0002;
  if (pushNegZ > 0) pos.z -= pushNegZ + 0.0002;
  if (pushPosZ > 0) pos.z += pushPosZ + 0.0002;
  if (pushNegY > 0) pos.y -= pushNegY + 0.0002;
  if (pushPosY > 0) pos.y += pushPosY + 0.0002;
}

export function hasSupportBelow(chunks: OpenWorldChunks, x: number, y: number, z: number): boolean {
  const fy = y - 0.2;
  return (
    isSolidOW(chunks.getBlockAtWorld(x - 0.2, fy, z - 0.2)) ||
    isSolidOW(chunks.getBlockAtWorld(x + 0.2, fy, z - 0.2)) ||
    isSolidOW(chunks.getBlockAtWorld(x - 0.2, fy, z + 0.2)) ||
    isSolidOW(chunks.getBlockAtWorld(x + 0.2, fy, z + 0.2))
  );
}
