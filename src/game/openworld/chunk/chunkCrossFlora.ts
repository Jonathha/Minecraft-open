/**
 * Crossed Flora Mesh Emitter (Grass, Flowers, Reeds, Deadbush)
 */

import { OWBlock } from '../blocks';
import { getFaceTile, getTileUV, isTileBiomeTinted } from '../openWorldTileMap';
import { MeshAcc } from './chunkBuffers';

export function emitCrossFlora(
  cu: MeshAcc,
  lx: number,
  y: number,
  lz: number,
  block: OWBlock,
  gR: number,
  gG: number,
  gB: number
) {
  const tile = getFaceTile(block, 4);
  const uv = getTileUV(tile);
  const tint = isTileBiomeTinted(block, 4);
  const cr = tint === 'grass' ? gR : 1;
  const cg = tint === 'grass' ? gG : 1;
  const cb = tint === 'grass' ? gB : 1;

  const pushCross = (ax: number, az: number, bx: number, bz: number) => {
    const v = cu.pos.len / 3;
    cu.pos.push3(lx + ax, y - 0.5, lz + az);
    cu.pos.push3(lx + bx, y - 0.5, lz + bz);
    cu.pos.push3(lx + bx, y + 0.45, lz + bz);
    cu.pos.push3(lx + ax, y + 0.45, lz + az);
    for (let k = 0; k < 4; k++) {
      cu.norm.push3(0, 1, 0);
      cu.col.push3(cr * 0.92, cg * 0.92, cb * 0.92);
    }
    cu.uv.push2(uv.u0, uv.v0);
    cu.uv.push2(uv.u1, uv.v0);
    cu.uv.push2(uv.u1, uv.v1);
    cu.uv.push2(uv.u0, uv.v1);
    cu.idx.push6(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  pushCross(-0.42, -0.42, 0.42, 0.42);
  pushCross(-0.42, 0.42, 0.42, -0.42);
}
