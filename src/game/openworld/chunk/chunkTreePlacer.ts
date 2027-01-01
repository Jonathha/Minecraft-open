/**
 * Deterministic Tree Generator (Oak, Birch, Jungle, Spruce, Cherry)
 */

import { OWBlock } from '../blocks';
import { BiomeDef } from '../biomes';
import { JavaRandom } from '../seedRng';
import { CHUNK_HEIGHT, CHUNK_SIZE, localIdx } from './chunkBuffers';

export function placeTree(
  blocks: Uint8Array,
  lx: number,
  baseY: number,
  lz: number,
  treeType: Exclude<BiomeDef['treeType'], 'none' | 'cactus'>,
  rng: JavaRandom
) {
  if (blocks[localIdx(lx, baseY, lz)] !== OWBlock.AIR) return;

  const setSafe = (x: number, y: number, z: number, b: OWBlock, onlyAir = false) => {
    if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE || y < 1 || y >= CHUNK_HEIGHT) return;
    const i = localIdx(x, y, z);
    if (onlyAir && blocks[i] !== OWBlock.AIR) return;
    blocks[i] = b;
  };

  if (treeType === 'spruce') {
    const trunkH = 6 + rng.nextInt(3);
    for (let y = 0; y < trunkH; y++) setSafe(lx, baseY + y, lz, OWBlock.SPRUCE_LOG);
    for (let layer = 2; layer <= trunkH; layer++) {
      const r = layer === trunkH ? 0 : layer % 2 === 0 ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && r >= 2) continue;
          setSafe(lx + dx, baseY + layer, lz + dz, OWBlock.SPRUCE_LEAVES, true);
        }
      }
    }
    setSafe(lx, baseY + trunkH, lz, OWBlock.SPRUCE_LEAVES, true);
    return;
  }

  if (treeType === 'cherry') {
    const trunkH = 4 + rng.nextInt(2);
    for (let y = 0; y < trunkH; y++) setSafe(lx, baseY + y, lz, OWBlock.CHERRY_LOG);
    for (let dy = -1; dy <= 2; dy++) {
      const r = dy >= 2 ? 1 : 2;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && rng.nextFloat() < 0.45) continue;
          setSafe(lx + dx, baseY + trunkH + dy, lz + dz, OWBlock.CHERRY_LEAVES, true);
        }
      }
    }
    return;
  }

  const trunkH = treeType === 'jungle' ? 6 + rng.nextInt(4) : treeType === 'birch' ? 5 + rng.nextInt(2) : 4 + rng.nextInt(2);
  const log = treeType === 'jungle' ? OWBlock.JUNGLE_LOG : treeType === 'birch' ? OWBlock.BIRCH_LOG : OWBlock.OAK_LOG;
  const leaves = treeType === 'jungle' ? OWBlock.JUNGLE_LEAVES : OWBlock.OAK_LEAVES;

  for (let y = 0; y < trunkH; y++) setSafe(lx, baseY + y, lz, log);
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy >= 0 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || rng.nextFloat() < 0.35)) continue;
        setSafe(lx + dx, baseY + trunkH + dy, lz + dz, leaves, true);
      }
    }
  }
}
