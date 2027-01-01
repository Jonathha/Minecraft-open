/**
 * Minecraft Java Edition Water Flow Push Vector Calculation
 */

import { OWBlock, isLiquidOW, isSolidOW } from '../blocks';
import { waterSurfaceHeight } from './chunkBuffers';

export function computeWaterFlowVector(
  bx: number,
  by: number,
  bz: number,
  getBlock: (bx: number, by: number, bz: number) => OWBlock,
  getWaterLevel: (bx: number, by: number, bz: number) => number
): { x: number; z: number; strength: number } {
  const b = getBlock(bx, by, bz);
  if (!isLiquidOW(b)) return { x: 0, z: 0, strength: 0 };

  const lvl = getWaterLevel(bx, by, bz);
  const hHere = lvl === 0 || lvl >= 8 ? 1.0 : waterSurfaceHeight(lvl);

  let vx = 0;
  let vz = 0;
  const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dz] of dirs) {
    const nb = getBlock(bx + dx, by, bz + dz);
    if (isLiquidOW(nb)) {
      const nl = getWaterLevel(bx + dx, by, bz + dz);
      const hN = nl === 0 || nl >= 8 ? 1.0 : waterSurfaceHeight(nl);
      const diff = hHere - hN;
      if (Math.abs(diff) > 0.001) {
        vx += dx * diff;
        vz += dz * diff;
      }
    } else if (!isSolidOW(nb)) {
      const below = getBlock(bx + dx, by - 1, bz + dz);
      if (isLiquidOW(below) || !isSolidOW(below)) {
        vx += dx * (hHere + 0.35);
        vz += dz * (hHere + 0.35);
      }
    }
  }

  const len = Math.hypot(vx, vz);
  if (len < 0.001) return { x: 0, z: 0, strength: 0 };
  return { x: vx / len, z: vz / len, strength: Math.min(1, len * 2.2) };
}
