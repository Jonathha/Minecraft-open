/**
 * Deterministic Chunk Vegetation Pass (trees, cacti, reeds, flowers, pumpkins)
 */

import { OWBlock } from '../blocks';
import { BiomeDef, SEA_LEVEL, WorldSampler } from '../biomes';
import { JavaRandom, chunkSeed } from '../seedRng';
import { CHUNK_HEIGHT, CHUNK_SIZE, localIdx } from './chunkBuffers';
import { placeTree } from './chunkTreePlacer';

export function populateVegetation(
  sampler: WorldSampler,
  cx: number,
  cz: number,
  blocks: Uint8Array,
  heights: Int16Array,
  biomes: BiomeDef[]
) {
  const rng = new JavaRandom(chunkSeed(sampler.seed, cx, cz, 777));
  for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
    for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
      const idx2 = lz * CHUNK_SIZE + lx;
      const h = heights[idx2];
      const biome = biomes[idx2];
      if (h <= SEA_LEVEL || h >= CHUNK_HEIGHT - 12) continue;

      const surf = blocks[localIdx(lx, h, lz)];
      if (surf !== OWBlock.GRASS && surf !== OWBlock.SAND && surf !== OWBlock.SNOW_GRASS) continue;

      const roll = rng.nextFloat();
      if (roll < biome.treeDensity && biome.treeType !== 'none') {
        if (biome.treeType === 'cactus' && surf === OWBlock.SAND) {
          const ch = 2 + rng.nextInt(3);
          for (let y = 1; y <= ch && h + y < CHUNK_HEIGHT; y++) {
            blocks[localIdx(lx, h + y, lz)] = OWBlock.CACTUS;
          }
        } else if (biome.treeType !== 'cactus' && (surf === OWBlock.GRASS || surf === OWBlock.SNOW_GRASS)) {
          placeTree(blocks, lx, h + 1, lz, biome.treeType, rng);
        }
      } else if (surf === OWBlock.SAND && biome.id === 'desert' && roll < biome.treeDensity + 0.015) {
        blocks[localIdx(lx, h + 1, lz)] = OWBlock.DEADBUSH;
      } else if (surf === OWBlock.GRASS) {
        const nearWater =
          h === SEA_LEVEL + 1 &&
          (blocks[localIdx(lx + 1, SEA_LEVEL, lz)] === OWBlock.WATER ||
            blocks[localIdx(lx - 1, SEA_LEVEL, lz)] === OWBlock.WATER ||
            blocks[localIdx(lx, SEA_LEVEL, lz + 1)] === OWBlock.WATER ||
            blocks[localIdx(lx, SEA_LEVEL, lz - 1)] === OWBlock.WATER);
        if (nearWater && roll < 0.25) {
          const rh = 2 + rng.nextInt(2);
          for (let y = 1; y <= rh && h + y < CHUNK_HEIGHT; y++) {
            blocks[localIdx(lx, h + y, lz)] = OWBlock.REEDS;
          }
        } else if (roll < biome.treeDensity + biome.flowerChance) {
          blocks[localIdx(lx, h + 1, lz)] = rng.nextBoolean() ? OWBlock.FLOWER_YELLOW : OWBlock.FLOWER_RED;
        } else if (roll < biome.treeDensity + biome.flowerChance + biome.tallGrassChance) {
          blocks[localIdx(lx, h + 1, lz)] = OWBlock.TALLGRASS;
        }
      }
    }
  }

  if (rng.nextFloat() < 0.08) {
    const lx = 3 + rng.nextInt(CHUNK_SIZE - 6);
    const lz = 3 + rng.nextInt(CHUNK_SIZE - 6);
    const h = heights[lz * CHUNK_SIZE + lx];
    if (h > SEA_LEVEL && blocks[localIdx(lx, h, lz)] === OWBlock.GRASS && blocks[localIdx(lx, h + 1, lz)] === OWBlock.AIR) {
      blocks[localIdx(lx, h + 1, lz)] = OWBlock.PUMPKIN;
    }
  }
}
