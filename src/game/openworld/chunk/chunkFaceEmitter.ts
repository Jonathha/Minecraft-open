/**
 * Cube Face Emitter with Baked 4-Corner Ambient Occlusion & Diagonal Flip
 */

import { OWBlock } from '../blocks';
import { getFaceTile, getTileUV } from '../openWorldTileMap';
import { MeshAcc } from './chunkBuffers';

export const FACE_DIRS: Array<[number, number, number]> = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];

const FACE_SHADE = [0.78, 0.78, 1.0, 0.58, 0.86, 0.86];

function vertexAO(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return 0.56;
  const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
  return occ === 0 ? 1.0 : occ === 1 ? 0.84 : occ === 2 ? 0.69 : 0.56;
}

export function pushCubeFace(
  acc: MeshAcc,
  lx: number,
  y: number,
  lz: number,
  face: number,
  block: OWBlock,
  baseR: number,
  baseG: number,
  baseB: number,
  isOcc: (lx: number, y: number, lz: number) => boolean
) {
  const tile = getFaceTile(block, face);
  const uv = getTileUV(tile);
  const shade = FACE_SHADE[face];
  const baseV = acc.pos.len / 3;

  const x0 = lx - 0.5, x1 = lx + 0.5;
  const y0 = y - 0.5, y1 = y + 0.5;
  const z0 = lz - 0.5, z1 = lz + 0.5;

  let nx = 0, ny = 0, nz = 0;
  let c0x = 0, c0y = 0, c0z = 0;
  let c1x = 0, c1y = 0, c1z = 0;
  let c2x = 0, c2y = 0, c2z = 0;
  let c3x = 0, c3y = 0, c3z = 0;
  let a0 = 1, a1 = 1, a2 = 1, a3 = 1;

  switch (face) {
    case 0: // +X
      nx = 1;
      c0x = x1; c0y = y0; c0z = z1; c1x = x1; c1y = y0; c1z = z0; c2x = x1; c2y = y1; c2z = z0; c3x = x1; c3y = y1; c3z = z1;
      a0 = vertexAO(isOcc(lx + 1, y - 1, lz), isOcc(lx + 1, y, lz + 1), isOcc(lx + 1, y - 1, lz + 1));
      a1 = vertexAO(isOcc(lx + 1, y - 1, lz), isOcc(lx + 1, y, lz - 1), isOcc(lx + 1, y - 1, lz - 1));
      a2 = vertexAO(isOcc(lx + 1, y + 1, lz), isOcc(lx + 1, y, lz - 1), isOcc(lx + 1, y + 1, lz - 1));
      a3 = vertexAO(isOcc(lx + 1, y + 1, lz), isOcc(lx + 1, y, lz + 1), isOcc(lx + 1, y + 1, lz + 1));
      break;
    case 1: // -X
      nx = -1;
      c0x = x0; c0y = y0; c0z = z0; c1x = x0; c1y = y0; c1z = z1; c2x = x0; c2y = y1; c2z = z1; c3x = x0; c3y = y1; c3z = z0;
      a0 = vertexAO(isOcc(lx - 1, y - 1, lz), isOcc(lx - 1, y, lz - 1), isOcc(lx - 1, y - 1, lz - 1));
      a1 = vertexAO(isOcc(lx - 1, y - 1, lz), isOcc(lx - 1, y, lz + 1), isOcc(lx - 1, y - 1, lz + 1));
      a2 = vertexAO(isOcc(lx - 1, y + 1, lz), isOcc(lx - 1, y, lz + 1), isOcc(lx - 1, y + 1, lz + 1));
      a3 = vertexAO(isOcc(lx - 1, y + 1, lz), isOcc(lx - 1, y, lz - 1), isOcc(lx - 1, y + 1, lz - 1));
      break;
    case 2: // +Y
      ny = 1;
      c0x = x0; c0y = y1; c0z = z1; c1x = x1; c1y = y1; c1z = z1; c2x = x1; c2y = y1; c2z = z0; c3x = x0; c3y = y1; c3z = z0;
      a0 = vertexAO(isOcc(lx - 1, y + 1, lz), isOcc(lx, y + 1, lz + 1), isOcc(lx - 1, y + 1, lz + 1));
      a1 = vertexAO(isOcc(lx + 1, y + 1, lz), isOcc(lx, y + 1, lz + 1), isOcc(lx + 1, y + 1, lz + 1));
      a2 = vertexAO(isOcc(lx + 1, y + 1, lz), isOcc(lx, y + 1, lz - 1), isOcc(lx + 1, y + 1, lz - 1));
      a3 = vertexAO(isOcc(lx - 1, y + 1, lz), isOcc(lx, y + 1, lz - 1), isOcc(lx - 1, y + 1, lz - 1));
      break;
    case 3: // -Y
      ny = -1;
      c0x = x0; c0y = y0; c0z = z0; c1x = x1; c1y = y0; c1z = z0; c2x = x1; c2y = y0; c2z = z1; c3x = x0; c3y = y0; c3z = z1;
      a0 = vertexAO(isOcc(lx - 1, y - 1, lz), isOcc(lx, y - 1, lz - 1), isOcc(lx - 1, y - 1, lz - 1));
      a1 = vertexAO(isOcc(lx + 1, y - 1, lz), isOcc(lx, y - 1, lz - 1), isOcc(lx + 1, y - 1, lz - 1));
      a2 = vertexAO(isOcc(lx + 1, y - 1, lz), isOcc(lx, y - 1, lz + 1), isOcc(lx + 1, y - 1, lz + 1));
      a3 = vertexAO(isOcc(lx - 1, y - 1, lz), isOcc(lx, y - 1, lz + 1), isOcc(lx - 1, y - 1, lz + 1));
      break;
    case 4: // +Z
      nz = 1;
      c0x = x0; c0y = y0; c0z = z1; c1x = x1; c1y = y0; c1z = z1; c2x = x1; c2y = y1; c2z = z1; c3x = x0; c3y = y1; c3z = z1;
      a0 = vertexAO(isOcc(lx - 1, y, lz + 1), isOcc(lx, y - 1, lz + 1), isOcc(lx - 1, y - 1, lz + 1));
      a1 = vertexAO(isOcc(lx + 1, y, lz + 1), isOcc(lx, y - 1, lz + 1), isOcc(lx + 1, y - 1, lz + 1));
      a2 = vertexAO(isOcc(lx + 1, y, lz + 1), isOcc(lx, y + 1, lz + 1), isOcc(lx + 1, y + 1, lz + 1));
      a3 = vertexAO(isOcc(lx - 1, y, lz + 1), isOcc(lx, y + 1, lz + 1), isOcc(lx - 1, y + 1, lz + 1));
      break;
    default: // -Z
      nz = -1;
      c0x = x1; c0y = y0; c0z = z0; c1x = x0; c1y = y0; c1z = z0; c2x = x0; c2y = y1; c2z = z0; c3x = x1; c3y = y1; c3z = z0;
      a0 = vertexAO(isOcc(lx + 1, y, lz - 1), isOcc(lx, y - 1, lz - 1), isOcc(lx + 1, y - 1, lz - 1));
      a1 = vertexAO(isOcc(lx - 1, y, lz - 1), isOcc(lx, y - 1, lz - 1), isOcc(lx - 1, y - 1, lz - 1));
      a2 = vertexAO(isOcc(lx - 1, y, lz - 1), isOcc(lx, y + 1, lz - 1), isOcc(lx - 1, y + 1, lz - 1));
      a3 = vertexAO(isOcc(lx + 1, y, lz - 1), isOcc(lx, y + 1, lz - 1), isOcc(lx + 1, y + 1, lz - 1));
      break;
  }

  acc.pos.push3(c0x, c0y, c0z);
  acc.pos.push3(c1x, c1y, c1z);
  acc.pos.push3(c2x, c2y, c2z);
  acc.pos.push3(c3x, c3y, c3z);

  acc.norm.push3(nx, ny, nz);
  acc.norm.push3(nx, ny, nz);
  acc.norm.push3(nx, ny, nz);
  acc.norm.push3(nx, ny, nz);

  acc.uv.push2(uv.u0, uv.v0);
  acc.uv.push2(uv.u1, uv.v0);
  acc.uv.push2(uv.u1, uv.v1);
  acc.uv.push2(uv.u0, uv.v1);

  const s0 = shade * a0, s1 = shade * a1, s2 = shade * a2, s3 = shade * a3;
  acc.col.push3(baseR * s0, baseG * s0, baseB * s0);
  acc.col.push3(baseR * s1, baseG * s1, baseB * s1);
  acc.col.push3(baseR * s2, baseG * s2, baseB * s2);
  acc.col.push3(baseR * s3, baseG * s3, baseB * s3);

  if (a0 + a2 > a1 + a3) acc.idx.push6(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
  else acc.idx.push6(baseV + 1, baseV + 2, baseV + 3, baseV + 1, baseV + 3, baseV);
}
