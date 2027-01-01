/**
 * Continuous Horizontal Swept Collision (X & Z) with Chunk Load & Sneak Guards
 */

import * as THREE from 'three';
import { OpenWorldChunks } from '../chunkEngine';
import { checkAABBOverlap, hasSupportBelow } from './owCollision';

export function sweepPlayerX(
  chunks: OpenWorldChunks,
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  dt: number,
  r: number,
  h: number,
  guardSneakEdge: boolean
) {
  const stepX = vel.x * dt;
  if (stepX === 0) return;
  const nextX = pos.x + stepX;
  if (!chunks.isChunkLoadedAtWorld(nextX, pos.z)) { vel.x = 0; return; }
  if (!checkAABBOverlap(chunks, nextX, pos.y, pos.z, r, h, 0.001)) {
    if (guardSneakEdge && !hasSupportBelow(chunks, nextX, pos.y, pos.z)) vel.x = 0;
    else pos.x = nextX;
    return;
  }
  let clampedX = nextX;
  const minZ = Math.floor(pos.z - r + 0.5), maxZ = Math.floor(pos.z + r + 0.4999);
  const minY = Math.floor(pos.y + 0.5), maxY = Math.floor(pos.y + h + 0.4999);
  const startX = stepX > 0 ? Math.floor(pos.x + r + 0.5) : Math.floor(nextX - r + 0.5);
  const endX = stepX > 0 ? Math.floor(nextX + r + 0.4999) : Math.floor(pos.x - r + 0.4999);
  for (let bx = startX; bx <= endX; bx++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let by = minY; by <= maxY; by++) {
        if (!chunks.isSolid(bx, by, bz)) continue;
        if (pos.y + h > by - 0.5 + 0.001 && pos.y < by + 0.5 - 0.001 && pos.z + r > bz - 0.5 && pos.z - r < bz + 0.5) {
          if (stepX > 0 && bx - 0.5 > pos.x) clampedX = Math.min(clampedX, bx - 0.5 - r - 0.0001);
          if (stepX < 0 && bx + 0.5 < pos.x) clampedX = Math.max(clampedX, bx + 0.5 + r + 0.0001);
        }
      }
    }
  }
  clampedX = stepX > 0 ? Math.max(pos.x, clampedX) : Math.min(pos.x, clampedX);
  if (!checkAABBOverlap(chunks, clampedX, pos.y, pos.z, r, h, 0.001)) pos.x = clampedX;
  vel.x = 0;
}

export function sweepPlayerZ(
  chunks: OpenWorldChunks,
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  dt: number,
  r: number,
  h: number,
  guardSneakEdge: boolean
) {
  const stepZ = vel.z * dt;
  if (stepZ === 0) return;
  const nextZ = pos.z + stepZ;
  if (!chunks.isChunkLoadedAtWorld(pos.x, nextZ)) { vel.z = 0; return; }
  if (!checkAABBOverlap(chunks, pos.x, pos.y, nextZ, r, h, 0.001)) {
    if (guardSneakEdge && !hasSupportBelow(chunks, pos.x, pos.y, nextZ)) vel.z = 0;
    else pos.z = nextZ;
    return;
  }
  let clampedZ = nextZ;
  const minX = Math.floor(pos.x - r + 0.5), maxX = Math.floor(pos.x + r + 0.4999);
  const minY = Math.floor(pos.y + 0.5), maxY = Math.floor(pos.y + h + 0.4999);
  const startZ = stepZ > 0 ? Math.floor(pos.z + r + 0.5) : Math.floor(nextZ - r + 0.5);
  const endZ = stepZ > 0 ? Math.floor(nextZ + r + 0.4999) : Math.floor(pos.z - r + 0.4999);
  for (let bz = startZ; bz <= endZ; bz++) {
    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        if (!chunks.isSolid(bx, by, bz)) continue;
        if (pos.y + h > by - 0.5 + 0.001 && pos.y < by + 0.5 - 0.001 && pos.x + r > bx - 0.5 && pos.x - r < bx + 0.5) {
          if (stepZ > 0 && bz - 0.5 > pos.z) clampedZ = Math.min(clampedZ, bz - 0.5 - r - 0.0001);
          if (stepZ < 0 && bz + 0.5 < pos.z) clampedZ = Math.max(clampedZ, bz + 0.5 + r + 0.0001);
        }
      }
    }
  }
  clampedZ = stepZ > 0 ? Math.max(pos.z, clampedZ) : Math.min(pos.z, clampedZ);
  if (!checkAABBOverlap(chunks, pos.x, pos.y, clampedZ, r, h, 0.001)) pos.z = clampedZ;
  vel.z = 0;
}
