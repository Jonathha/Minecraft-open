/**
 * Sloped Water Mesh Emitter (re-exports emitCrossFlora for callers)
 */

import { OWBlock, isLiquidOW, isOpaqueOW } from '../blocks';
import { MeshAcc, waterSurfaceHeight } from './chunkBuffers';
export { emitCrossFlora } from './chunkCrossFlora';

function getCornerWaterY(
  lx: number,
  y: number,
  lz: number,
  cornerDx: number,
  cornerDz: number,
  sampleBlock: (lx: number, y: number, lz: number) => OWBlock,
  sampleWaterLevel: (lx: number, y: number, lz: number) => number
): number {
  let sum = 0;
  let count = 0;
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const nx = lx + (cornerDx > 0 ? dx : dx - 1);
      const nz = lz + (cornerDz > 0 ? dz : dz - 1);
      if (isLiquidOW(sampleBlock(nx, y + 1, nz))) return y + 0.5;
      const nb = sampleBlock(nx, y, nz);
      if (isLiquidOW(nb)) {
        const lvl = sampleWaterLevel(nx, y, nz);
        const h = waterSurfaceHeight(lvl);
        if (lvl === 0 || lvl >= 8) {
          sum += h * 10;
          count += 10;
        } else {
          sum += h;
          count += 1;
        }
      } else if (!isOpaqueOW(nb)) {
        count += 1;
      }
    }
  }
  const h = count > 0 ? Math.max(0.12, Math.min(8 / 9, sum / count)) : waterSurfaceHeight(0);
  return y - 0.5 + h;
}

export function emitWaterBlock(
  wa: MeshAcc,
  lx: number,
  y: number,
  lz: number,
  sampleBlock: (lx: number, y: number, lz: number) => OWBlock,
  sampleWaterLevel: (lx: number, y: number, lz: number) => number
) {
  const above = sampleBlock(lx, y + 1, lz);
  const topIsExposed = !isLiquidOW(above) && !isOpaqueOW(above);
  const x0 = lx - 0.5, x1 = lx + 0.5;
  const z0 = lz - 0.5, z1 = lz + 0.5;
  const wyBot = y - 0.5;

  const hNW = topIsExposed ? getCornerWaterY(lx, y, lz, -1, -1, sampleBlock, sampleWaterLevel) : y + 0.5;
  const hNE = topIsExposed ? getCornerWaterY(lx, y, lz, 1, -1, sampleBlock, sampleWaterLevel) : y + 0.5;
  const hSW = topIsExposed ? getCornerWaterY(lx, y, lz, -1, 1, sampleBlock, sampleWaterLevel) : y + 0.5;
  const hSE = topIsExposed ? getCornerWaterY(lx, y, lz, 1, 1, sampleBlock, sampleWaterLevel) : y + 0.5;

  if (topIsExposed) {
    const v = wa.pos.len / 3;
    wa.pos.push3(x0, hSW, z1);
    wa.pos.push3(x1, hSE, z1);
    wa.pos.push3(x1, hNE, z0);
    wa.pos.push3(x0, hNW, z0);
    for (let k = 0; k < 4; k++) {
      wa.norm.push3(0, 1, 0);
      wa.col.push3(1.0, 1.0, 1.0);
    }
    wa.uv.push2(0, 0); wa.uv.push2(1, 0); wa.uv.push2(1, 1); wa.uv.push2(0, 1);
    wa.idx.push6(v, v + 1, v + 2, v, v + 2, v + 3);
  }

  const emitSide = (sdx: number, sdz: number, snx: number, snz: number, ax: number, az: number, bx: number, bz: number, ha: number, hb: number, shade: number) => {
    const nb = sampleBlock(lx + sdx, y, lz + sdz);
    if (isLiquidOW(nb) || isOpaqueOW(nb)) return;
    const v = wa.pos.len / 3;
    wa.pos.push3(ax, wyBot, az);
    wa.pos.push3(bx, wyBot, bz);
    wa.pos.push3(bx, hb, bz);
    wa.pos.push3(ax, ha, az);
    for (let k = 0; k < 4; k++) {
      wa.norm.push3(snx, 0, snz);
      wa.col.push3(shade, shade, shade);
    }
    wa.uv.push2(0, 0); wa.uv.push2(1, 0); wa.uv.push2(1, 1); wa.uv.push2(0, 1);
    wa.idx.push6(v, v + 1, v + 2, v, v + 2, v + 3);
  };

  emitSide(1, 0, 1, 0, x1, z1, x1, z0, hSE, hNE, 0.8);
  emitSide(-1, 0, -1, 0, x0, z0, x0, z1, hNW, hSW, 0.8);
  emitSide(0, 1, 0, 1, x0, z1, x1, z1, hSW, hSE, 0.86);
  emitSide(0, -1, 0, -1, x1, z0, x0, z0, hNE, hNW, 0.86);
}
