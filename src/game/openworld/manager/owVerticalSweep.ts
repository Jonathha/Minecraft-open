/**
 * Vertical Swept Collision (Exact Floor Top Snap, Fall Damage & Ceiling Clamp)
 */

import * as THREE from 'three';
import { OpenWorldChunks } from '../chunkEngine';
import { checkAABBOverlap } from './owCollision';

export interface VerticalSweepResult {
  grounded: boolean;
  fallDamage: number;
}

export function sweepPlayerY(
  chunks: OpenWorldChunks,
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  dt: number,
  r: number,
  h: number,
  wasGrounded: boolean,
  inWater: boolean,
  isFlying: boolean,
  isSurvival: boolean,
  highestAirY: number
): VerticalSweepResult {
  const nextY = pos.y + vel.y * dt;
  const minX = Math.floor(pos.x - r + 0.5), maxX = Math.floor(pos.x + r + 0.4999);
  const minZ = Math.floor(pos.z - r + 0.5), maxZ = Math.floor(pos.z + r + 0.4999);

  if (vel.y <= 0) {
    const checkMinY = Math.floor(nextY - 0.5);
    const checkMaxY = Math.floor(pos.y + 0.5);
    let highestTop = -999;

    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let by = checkMinY; by <= checkMaxY; by++) {
          if (!chunks.isSolid(bx, by, bz) || chunks.isSolid(bx, by + 1, bz)) continue;
          const top = by + 0.5;
          if (
            pos.x + r > bx - 0.5 && pos.x - r < bx + 0.5 &&
            pos.z + r > bz - 0.5 && pos.z - r < bz + 0.5 &&
            pos.y >= top - 0.02 && nextY <= top + 0.001
          ) {
            highestTop = Math.max(highestTop, top);
          }
        }
      }
    }

    if (highestTop > -900) {
      pos.y = highestTop + 0.001;
      let fallDamage = 0;
      if (!wasGrounded && !inWater && !isFlying && isSurvival) {
        const drop = highestAirY - pos.y;
        if (drop > 3.8) fallDamage = Math.max(1, Math.floor(drop - 3));
      }
      vel.y = 0;
      return { grounded: true, fallDamage };
    }
    pos.y = nextY;
    return { grounded: false, fallDamage: 0 };
  }

  if (!checkAABBOverlap(chunks, pos.x, nextY, pos.z, r, h, 0.001)) {
    pos.y = nextY;
  } else {
    const checkMinY = Math.floor(pos.y + h + 0.45);
    const checkMaxY = Math.floor(nextY + h + 0.4999);
    let lowestCeil = 999;
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let by = checkMinY; by <= checkMaxY; by++) {
          if (!chunks.isSolid(bx, by, bz)) continue;
          const bot = by - 0.5;
          if (
            bot >= pos.y + h - 0.06 &&
            pos.x + r > bx - 0.5 && pos.x - r < bx + 0.5 &&
            pos.z + r > bz - 0.5 && pos.z - r < bz + 0.5
          ) {
            lowestCeil = Math.min(lowestCeil, bot);
          }
        }
      }
    }
    if (lowestCeil < 900) pos.y = Math.max(pos.y, lowestCeil - h - 0.001);
    vel.y = 0;
  }
  return { grounded: false, fallDamage: 0 };
}
