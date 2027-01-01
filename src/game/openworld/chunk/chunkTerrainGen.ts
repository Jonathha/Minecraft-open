/**
 * Chunk Terrain Column Generator (bedrock, caves, biomes, ores, sea water/ice)
 */

import { OWBlock } from '../blocks';
import { BiomeDef, SEA_LEVEL, WorldSampler } from '../biomes';
import { JavaRandom, chunkSeed, hash2D } from '../seedRng';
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
          blocks[localIdx(lx, y, lz)] = sampler.generationVersion >= 3 && y <= 4 ? OWBlock.MAGMA : OWBlock.AIR;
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
  if (sampler.generationVersion >= 2) carveMine(sampler.seed, cx, cz, blocks, heights);
}

// One candidate per 8×8 chunks. The furthest tunnel stays inside its region,
// so each chunk can reconstruct its own section without loading its neighbors.
function carveMine(seed: bigint, cx: number, cz: number, blocks: Uint8Array, heights: Int16Array) {
  const rx = Math.floor(cx / 8);
  const rz = Math.floor(cz / 8);
  const rng = new JavaRandom(chunkSeed(seed, rx, rz, 1481));
  if (rng.nextFloat() > 0.68) return;
  const centerX = (rx * 8 - cx) * CHUNK_SIZE + 48 + rng.nextInt(32);
  const centerZ = (rz * 8 - cz) * CHUNK_SIZE + 48 + rng.nextInt(32);
  const floor = 5 + rng.nextInt(6);
  const rotated = rng.nextBoolean();
  const west = 27 + rng.nextInt(18);
  const east = 27 + rng.nextInt(18);
  const branchA = -12 - rng.nextInt(9);
  const branchB = 12 + rng.nextInt(9);
  const north = 15 + rng.nextInt(18);
  const south = 15 + rng.nextInt(18);

  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const u = rotated ? z - centerZ : x - centerX;
      const v = rotated ? x - centerX : z - centerZ;
      const hall = Math.abs(u) <= 4 && Math.abs(v) <= 3;
      const main = u >= -west && u <= east && Math.abs(v) <= 2;
      const branch = v >= -north && v <= south && (Math.abs(u - branchA) <= 2 || Math.abs(u - branchB) <= 2);
      if (!hall && !main && !branch) continue;

      const roof = floor + (hall ? 5 : 4);
      if (heights[z * CHUNK_SIZE + x] < roof + 4) continue;
      const set = (y: number, block: OWBlock) => { blocks[localIdx(x, y, z)] = block; };
      const cross = main && branch;
      const post = hall ? Math.abs(u) === 4 && Math.abs(v) === 3
        : !cross && (main ? u % 6 === 0 && Math.abs(v) === 2
          : v % 6 === 0 && (Math.abs(u - branchA) === 2 || Math.abs(u - branchB) === 2));
      const beam = hall ? Math.abs(u) === 4 : !cross && (main ? u : v) % 6 === 0;
      const ground = blocks[localIdx(x, floor, z)];
      if (hall) set(floor, OWBlock.STONE_BRICKS);
      else if (ground === OWBlock.AIR || ground === OWBlock.GRAVEL || beam) set(floor, OWBlock.SPRUCE_PLANKS);
      for (let y = floor + 1; y < roof; y++) set(y, post ? OWBlock.SPRUCE_LOG : OWBlock.AIR);
      if (beam) set(roof, OWBlock.SPRUCE_PLANKS);
      if (hall && v === -3 && u === -2) set(floor + 1, OWBlock.WORKBENCH);
      if (hall && v === -3 && u === -1) set(floor + 1, OWBlock.FURNACE);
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

// Both alternate regions use the existing height map and underground sampler.
export function populateRegion(sampler: WorldSampler, cx: number, cz: number, blocks: Uint8Array, heights: Int16Array) {
  if (sampler.region === 'home') {
    if (sampler.generationVersion < 3 || (Math.abs(cx) < 2 && Math.abs(cz) < 2)) return;
    const rng = new JavaRandom(chunkSeed(sampler.seed,cx,cz,338));
    if (rng.nextFloat() > .12) return;
    const ground = heights[8*16+8];
    if (ground <= SEA_LEVEL || ground > 52) return;
    for (let z=2; z<=13; z++) for (let x=1; x<=14; x++) {
      if (Math.abs(heights[z*16+x]-ground)>2) return;
    }
    const ruin = rng.nextBoolean();
    const floor = ground+1;
    for (let z=2; z<=13; z++) for (let x=1; x<=14; x++) {
      const dx = Math.abs(x-(x<8 ? 4 : 11)), dz = Math.abs(z-7);
      const house = dx<=2 && dz<=3;
      if (!house && z!==11 && z!==12) continue;
      const set = (dy: number, block: OWBlock) => { blocks[localIdx(x,floor+dy,z)] = block; };
      for (let dy=-3; dy<=6; dy++) set(dy,dy<=0 ? OWBlock.COBBLESTONE : OWBlock.AIR);
      if (!house) continue;
      set(0, ruin ? OWBlock.STONE_BRICKS : OWBlock.SPRUCE_PLANKS);
      for (let h=1; h<=3; h++) {
        if (dx!==2 && dz!==3) continue;
        if (z===10 && dx===0 && h<=2) continue;
        if (ruin && rng.nextFloat() < .23*h) continue;
        set(h,ruin ? OWBlock.STONE_BRICKS : dx===2 && dz===3 ? OWBlock.OAK_LOG :
          h===2 && (dz===0 || dx===0) ? OWBlock.GLASS : OWBlock.OAK_PLANKS);
      }
      if (!ruin) {
        set(6-dx,OWBlock.SPRUCE_PLANKS);
        if (dz===3) for (let y=4; y<6-dx; y++) set(y,OWBlock.OAK_PLANKS);
      }
    }
    if (!ruin) blocks[localIdx(7,floor+1,12)] = OWBlock.MARKET;
    blocks[localIdx(4,floor+1,5)] = ruin ? OWBlock.GOLD_ORE : OWBlock.WORKBENCH;
    blocks[localIdx(11,floor+1,5)] = OWBlock.FURNACE;
    blocks[localIdx(10,floor+1,7)] = ruin ? OWBlock.GLOWSTONE : OWBlock.BED;
    return;
  }

  for (let z=0; z<16; z++) for (let x=0; x<16; x++) {
    const h = heights[z*16+x];
    if (sampler.region === 'frost') {
      blocks[localIdx(x, Math.max(h,SEA_LEVEL), z)] = h <= SEA_LEVEL ? OWBlock.ICE : OWBlock.SNOW;
      continue;
    }
    const wx = cx*16+x, wz = cz*16+z;
    const noise = sampler.caveCheeseNoise.sample2D(wx*.055,wz*.055);
    const base = Math.max(SEA_LEVEL,h);
    const ceiling = Math.min(63,base+6+Math.floor((1+noise)*5));
    for (let y=ceiling; y<64; y++) blocks[localIdx(x,y,z)] = y===63 ? OWBlock.BEDROCK : OWBlock.STONE;
    blocks[localIdx(x,h,z)] = OWBlock.STONE;
    if (noise > .38 && (wx*wx+wz*wz)>16) {
      const peak = Math.min(ceiling-1,base+1+Math.floor((noise-.38)*18));
      for (let y=base+1; y<=peak; y++) blocks[localIdx(x,y,z)] = y===peak ? OWBlock.GLOWSTONE : OWBlock.OBSIDIAN;
    }
  }
}
