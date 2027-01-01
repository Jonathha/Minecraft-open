/**
 * Chunk Terrain Column Generator (bedrock, caves, biomes, ores, sea water/ice)
 */

import { OWBlock } from '../blocks';
import { BiomeDef, SEA_LEVEL, WorldSampler } from '../biomes';
import { chunkSeed, hash2D } from '../seedRng';
import { CHUNK_SIZE, localIdx } from './chunkBuffers';

export function fillTerrainColumns(
  sampler: WorldSampler,
  cx: number,
  cz: number,
  blocks: Uint8Array,
  grassTint: Uint8Array,
  foliageTint: Uint8Array,
  heights: Int16Array,
  biomes: BiomeDef[]
) {
  const baseWx = cx * CHUNK_SIZE;
  const baseWz = cz * CHUNK_SIZE;
  const seedInt = Number(chunkSeed(sampler.seed, cx, cz, 1) & 0xffffffffn) | 0;

  for (let lz = 0; lz < CHUNK_SIZE; lz++) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = baseWx + lx;
      const wz = baseWz + lz;
      const s = sampler.sampleClimate(wx, wz);
      const idx2 = lz * CHUNK_SIZE + lx;
      heights[idx2] = s.height;
      biomes[idx2] = s.biome;

      const tintIdx = idx2 * 3;
      grassTint[tintIdx] = s.biome.grassColor[0];
      grassTint[tintIdx + 1] = s.biome.grassColor[1];
      grassTint[tintIdx + 2] = s.biome.grassColor[2];
      foliageTint[tintIdx] = s.biome.foliageColor[0];
      foliageTint[tintIdx + 1] = s.biome.foliageColor[1];
      foliageTint[tintIdx + 2] = s.biome.foliageColor[2];

      const h = s.height;
      const biome = s.biome;

      blocks[localIdx(lx, 0, lz)] = OWBlock.BEDROCK;

      for (let y = 1; y <= h; y++) {
        if (y === 1 && hash2D(wx, wz, seedInt + 11) < 0.45) {
          blocks[localIdx(lx, y, lz)] = OWBlock.BEDROCK;
          continue;
        }
        if (sampler.isCave(wx, y, wz, h)) {
          blocks[localIdx(lx, y, lz)] = OWBlock.AIR;
          continue;
        }

        if (y === h) {
          blocks[localIdx(lx, y, lz)] = pickSurfaceBlock(h, biome);
        } else if (y >= h - 3) {
          blocks[localIdx(lx, y, lz)] = pickSubsurfaceBlock(h, y, biome);
        } else {
          blocks[localIdx(lx, y, lz)] = pickUndergroundBlock(sampler, wx, y, wz, biome, seedInt);
        }
      }

      if (h < SEA_LEVEL) {
        for (let y = h + 1; y <= SEA_LEVEL; y++) {
          const isTopIce = y === SEA_LEVEL && (biome.id === 'snowy_plains' || biome.id === 'snowy_peaks' || s.temperature < -0.45);
          blocks[localIdx(lx, y, lz)] = isTopIce ? OWBlock.ICE : OWBlock.WATER;
        }
        if (h >= SEA_LEVEL - 3 && hash2D(wx, wz, seedInt + 42) > 0.86) {
          blocks[localIdx(lx, h, lz)] = OWBlock.CLAY;
        }
      }
    }
  }
}

function pickSurfaceBlock(h: number, biome: BiomeDef): OWBlock {
  if (h <= SEA_LEVEL && biome.id !== 'ocean' && biome.id !== 'beach') return OWBlock.SAND;
  if (biome.id === 'snowy_plains' || biome.id === 'snowy_peaks') return OWBlock.SNOW_GRASS;
  if (biome.id === 'mountains' && h >= 42) return OWBlock.SNOW;
  if (biome.id === 'taiga' && h >= 38) return OWBlock.SNOW_GRASS;
  return biome.surfaceBlock;
}

function pickSubsurfaceBlock(h: number, y: number, biome: BiomeDef): OWBlock {
  if (h <= SEA_LEVEL && biome.id === 'ocean') return y === h - 1 ? OWBlock.SAND : OWBlock.GRAVEL;
  if (biome.id === 'desert') return y >= h - 2 ? OWBlock.SAND : OWBlock.SANDSTONE;
  if (biome.id === 'beach') return OWBlock.SAND;
  if (biome.id === 'mountains' || (biome.id === 'snowy_peaks' && h >= 36)) return OWBlock.STONE;
  return biome.subBlock;
}

function pickUndergroundBlock(
  sampler: WorldSampler,
  wx: number,
  y: number,
  wz: number,
  biome: BiomeDef,
  seedInt: number
): OWBlock {
  const oreRoll = sampler.oreNoise.sample3D(wx * 0.17, y * 0.21, wz * 0.17);
  const orePick = hash2D(wx + y * 13, wz - y * 7, seedInt + 99);
  if (y <= 10 && oreRoll > 0.43 && orePick < 0.28) return OWBlock.DIAMOND_ORE;
  if (y <= 16 && oreRoll > 0.42 && orePick < 0.34) return OWBlock.REDSTONE_ORE;
  if (y <= 18 && oreRoll > 0.42 && orePick < 0.36) return OWBlock.GOLD_ORE;
  if (y <= 22 && oreRoll > 0.44 && orePick < 0.22) return OWBlock.LAPIS_ORE;
  if (y <= 28 && (biome.id === 'mountains' || biome.id === 'snowy_peaks') && oreRoll > 0.46) return OWBlock.EMERALD_ORE;
  if (y <= 36 && oreRoll > 0.37 && orePick < 0.45) return OWBlock.IRON_ORE;
  if (oreRoll > 0.33 && orePick < 0.55) return OWBlock.COAL_ORE;
  if (y <= 14 && oreRoll < -0.45) return OWBlock.GRAVEL;
  return OWBlock.STONE;
}
