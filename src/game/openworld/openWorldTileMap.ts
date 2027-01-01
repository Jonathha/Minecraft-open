/**
 * Open World Modern 1.20.4 Block Texture Tile Map (Pure, Zero-Three)
 *
 * Shared single source of truth between textureAtlas.ts (GPU canvas packing)
 * and chunkWorker.ts / chunkEngine.ts (face UV & biome tint lookup).
 */

import { OWBlock } from './blocks';

export const ATLAS_GRID = 12; // 12x12 = 144 slots of 16x16 -> 192x192 atlas
export const TILE_PX = 16;
export const ATLAS_PX = ATLAS_GRID * TILE_PX;

export interface TileUV {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export const TILE_FILES: string[] = [
  'grass_block_top.png',       // 0 (grayscale biome grass)
  'grass_block_side.png',      // 1
  'dirt.png',                  // 2
  'stone.png',                 // 3
  'cobblestone.png',           // 4
  'stone_bricks.png',          // 5
  'bedrock.png',               // 6
  'sand.png',                  // 7
  'sandstone_top.png',         // 8
  'sandstone.png',             // 9
  'sandstone_bottom.png',      // 10
  'gravel.png',                // 11
  'clay.png',                  // 12
  'snow.png',                  // 13
  'grass_block_snow.png',      // 14
  'ice.png',                   // 15
  'water_still.png',           // 16 (first 16x16 frame extracted from strip)
  'oak_log.png',               // 17
  'oak_log_top.png',           // 18
  'oak_planks.png',            // 19
  'oak_leaves.png',            // 20 (grayscale biome foliage)
  'birch_log.png',             // 21
  'birch_log_top.png',         // 22
  'birch_planks.png',          // 23
  'spruce_log.png',            // 24
  'spruce_log_top.png',        // 25
  'spruce_planks.png',         // 26
  'spruce_leaves.png',         // 27 (grayscale evergreen tint)
  'jungle_log.png',            // 28
  'jungle_log_top.png',        // 29
  'jungle_planks.png',         // 30
  'jungle_leaves.png',         // 31 (grayscale biome foliage)
  'cherry_log.png',            // 32
  'cherry_log_top.png',        // 33
  'cherry_planks.png',         // 34
  'cherry_leaves.png',         // 35 (pre-tinted pink)
  'coal_ore.png',              // 36
  'iron_ore.png',              // 37
  'gold_ore.png',              // 38
  'diamond_ore.png',           // 39
  'emerald_ore.png',           // 40
  'redstone_ore.png',          // 41
  'lapis_ore.png',             // 42
  'bricks.png',                // 43
  'glass.png',                 // 44
  'obsidian.png',              // 45
  'glowstone.png',             // 46
  'tnt_side.png',              // 47
  'tnt_top.png',               // 48
  'tnt_bottom.png',            // 49
  'crafting_table_front.png',  // 50
  'crafting_table_side.png',   // 51
  'crafting_table_top.png',    // 52
  'furnace_front.png',         // 53
  'furnace_side.png',          // 54
  'furnace_top.png',           // 55
  'cactus_side.png',           // 56
  'cactus_top.png',            // 57
  'cactus_bottom.png',         // 58
  'pumpkin_side.png',          // 59
  'pumpkin_top.png',           // 60
  'carved_pumpkin.png',        // 61
  'white_wool.png',            // 62
  'red_wool.png',              // 63
  'blue_wool.png',             // 64
  'iron_block.png',            // 65
  'gold_block.png',            // 66
  'diamond_block.png',         // 67
  'emerald_block.png',         // 68
  'short_grass.png',           // 69 (grayscale biome grass)
  'dandelion.png',             // 70
  'poppy.png',                 // 71
  'dead_bush.png',             // 72
  'sugar_cane.png',            // 73 (grayscale biome grass)
  '/textures/blocks/torch.png',
  '/textures/blocks/bed_head_top.png',
  '/textures/blocks/crops_0.png',
  '/textures/blocks/crops_7.png',
  '/textures/blocks/redstoneLight.png',
  '/textures/blocks/redstoneLight_lit.png',
  '/textures/blocks/blockRedstone.png',
  '/textures/blocks/redtorch.png',
  '/textures/blocks/redtorch_lit.png',
  '/textures/blocks/trapdoor.png',
  '/textures/blocks/doorWood_lower.png',
  '/textures/blocks/jukebox_top.png',
  '/textures/blocks/bookshelf.png',
  '/textures/blocks/lava.png',
  '/textures/blocks/rail.png',
];

const TILE_INDEX = new Map<string, number>();
TILE_FILES.forEach((f, i) => TILE_INDEX.set(f, i));

function idx(name: string): number {
  return TILE_INDEX.get(name) ?? 3;
}

export const T = {
  grassTop: idx('grass_block_top.png'),
  grassSide: idx('grass_block_side.png'),
  dirt: idx('dirt.png'),
  stone: idx('stone.png'),
  cobble: idx('cobblestone.png'),
  stoneBricks: idx('stone_bricks.png'),
  bedrock: idx('bedrock.png'),
  sand: idx('sand.png'),
  sandstoneTop: idx('sandstone_top.png'),
  sandstoneSide: idx('sandstone.png'),
  sandstoneBot: idx('sandstone_bottom.png'),
  gravel: idx('gravel.png'),
  clay: idx('clay.png'),
  snow: idx('snow.png'),
  snowSide: idx('grass_block_snow.png'),
  ice: idx('ice.png'),
  water: idx('water_still.png'),
  oakLog: idx('oak_log.png'),
  oakLogTop: idx('oak_log_top.png'),
  oakPlanks: idx('oak_planks.png'),
  oakLeaves: idx('oak_leaves.png'),
  birchLog: idx('birch_log.png'),
  birchLogTop: idx('birch_log_top.png'),
  birchPlanks: idx('birch_planks.png'),
  spruceLog: idx('spruce_log.png'),
  spruceLogTop: idx('spruce_log_top.png'),
  sprucePlanks: idx('spruce_planks.png'),
  spruceLeaves: idx('spruce_leaves.png'),
  jungleLog: idx('jungle_log.png'),
  jungleLogTop: idx('jungle_log_top.png'),
  junglePlanks: idx('jungle_planks.png'),
  jungleLeaves: idx('jungle_leaves.png'),
  cherryLog: idx('cherry_log.png'),
  cherryLogTop: idx('cherry_log_top.png'),
  cherryPlanks: idx('cherry_planks.png'),
  cherryLeaves: idx('cherry_leaves.png'),
  coalOre: idx('coal_ore.png'),
  ironOre: idx('iron_ore.png'),
  goldOre: idx('gold_ore.png'),
  diamondOre: idx('diamond_ore.png'),
  emeraldOre: idx('emerald_ore.png'),
  redstoneOre: idx('redstone_ore.png'),
  lapisOre: idx('lapis_ore.png'),
  bricks: idx('bricks.png'),
  glass: idx('glass.png'),
  obsidian: idx('obsidian.png'),
  glowstone: idx('glowstone.png'),
  tntSide: idx('tnt_side.png'),
  tntTop: idx('tnt_top.png'),
  tntBot: idx('tnt_bottom.png'),
  benchFront: idx('crafting_table_front.png'),
  benchSide: idx('crafting_table_side.png'),
  benchTop: idx('crafting_table_top.png'),
  furnaceFront: idx('furnace_front.png'),
  furnaceSide: idx('furnace_side.png'),
  furnaceTop: idx('furnace_top.png'),
  cactusSide: idx('cactus_side.png'),
  cactusTop: idx('cactus_top.png'),
  cactusBot: idx('cactus_bottom.png'),
  pumpkinSide: idx('pumpkin_side.png'),
  pumpkinTop: idx('pumpkin_top.png'),
  pumpkinFace: idx('carved_pumpkin.png'),
  whiteWool: idx('white_wool.png'),
  redWool: idx('red_wool.png'),
  blueWool: idx('blue_wool.png'),
  ironBlock: idx('iron_block.png'),
  goldBlock: idx('gold_block.png'),
  diamondBlock: idx('diamond_block.png'),
  emeraldBlock: idx('emerald_block.png'),
  tallgrass: idx('short_grass.png'),
  flowerYellow: idx('dandelion.png'),
  flowerRed: idx('poppy.png'),
  deadbush: idx('dead_bush.png'),
  reeds: idx('sugar_cane.png'),
};

/** Face index: 0:+X, 1:-X, 2:+Y (top), 3:-Y (bottom), 4:+Z (front), 5:-Z (back) */
export function getFaceTile(block: OWBlock, face: number): number {
  switch (block) {
    case OWBlock.GRASS:
      return face === 2 ? T.grassTop : face === 3 ? T.dirt : T.grassSide;
    case OWBlock.SNOW_GRASS:
      return face === 2 ? T.snow : face === 3 ? T.dirt : T.snowSide;
    case OWBlock.DIRT: return T.dirt;
    case OWBlock.STONE: return T.stone;
    case OWBlock.COBBLESTONE: return T.cobble;
    case OWBlock.STONE_BRICKS: return T.stoneBricks;
    case OWBlock.BEDROCK: return T.bedrock;
    case OWBlock.SAND: return T.sand;
    case OWBlock.SANDSTONE:
      return face === 2 ? T.sandstoneTop : face === 3 ? T.sandstoneBot : T.sandstoneSide;
    case OWBlock.GRAVEL: return T.gravel;
    case OWBlock.CLAY: return T.clay;
    case OWBlock.SNOW: return T.snow;
    case OWBlock.ICE: return T.ice;
    case OWBlock.WATER: return T.water;
    case OWBlock.OAK_LOG: return face === 2 || face === 3 ? T.oakLogTop : T.oakLog;
    case OWBlock.OAK_PLANKS: return T.oakPlanks;
    case OWBlock.OAK_LEAVES: return T.oakLeaves;
    case OWBlock.BIRCH_LOG: return face === 2 || face === 3 ? T.birchLogTop : T.birchLog;
    case OWBlock.BIRCH_PLANKS: return T.birchPlanks;
    case OWBlock.SPRUCE_LOG: return face === 2 || face === 3 ? T.spruceLogTop : T.spruceLog;
    case OWBlock.SPRUCE_PLANKS: return T.sprucePlanks;
    case OWBlock.SPRUCE_LEAVES: return T.spruceLeaves;
    case OWBlock.JUNGLE_LOG: return face === 2 || face === 3 ? T.jungleLogTop : T.jungleLog;
    case OWBlock.JUNGLE_PLANKS: return T.junglePlanks;
    case OWBlock.JUNGLE_LEAVES: return T.jungleLeaves;
    case OWBlock.CHERRY_LOG: return face === 2 || face === 3 ? T.cherryLogTop : T.cherryLog;
    case OWBlock.CHERRY_PLANKS: return T.cherryPlanks;
    case OWBlock.CHERRY_LEAVES: return T.cherryLeaves;
    case OWBlock.COAL_ORE: return T.coalOre;
    case OWBlock.IRON_ORE: return T.ironOre;
    case OWBlock.GOLD_ORE: return T.goldOre;
    case OWBlock.DIAMOND_ORE: return T.diamondOre;
    case OWBlock.EMERALD_ORE: return T.emeraldOre;
    case OWBlock.REDSTONE_ORE: return T.redstoneOre;
    case OWBlock.LAPIS_ORE: return T.lapisOre;
    case OWBlock.BRICKS: return T.bricks;
    case OWBlock.GLASS: return T.glass;
    case OWBlock.OBSIDIAN: return T.obsidian;
    case OWBlock.GLOWSTONE: return T.glowstone;
    case OWBlock.TNT: return face === 2 ? T.tntTop : face === 3 ? T.tntBot : T.tntSide;
    case OWBlock.WORKBENCH: return face === 2 ? T.benchTop : face === 3 ? T.oakPlanks : face === 4 ? T.benchFront : T.benchSide;
    case OWBlock.FURNACE: return face === 2 || face === 3 ? T.furnaceTop : face === 4 ? T.furnaceFront : T.furnaceSide;
    case OWBlock.CACTUS: return face === 2 ? T.cactusTop : face === 3 ? T.cactusBot : T.cactusSide;
    case OWBlock.PUMPKIN: return face === 2 || face === 3 ? T.pumpkinTop : face === 4 ? T.pumpkinFace : T.pumpkinSide;
    case OWBlock.WHITE_WOOL: return T.whiteWool;
    case OWBlock.RED_WOOL: return T.redWool;
    case OWBlock.BLUE_WOOL: return T.blueWool;
    case OWBlock.IRON_BLOCK: return T.ironBlock;
    case OWBlock.GOLD_BLOCK: return T.goldBlock;
    case OWBlock.DIAMOND_BLOCK: return T.diamondBlock;
    case OWBlock.EMERALD_BLOCK: return T.emeraldBlock;
    case OWBlock.TALLGRASS: return T.tallgrass;
    case OWBlock.FLOWER_YELLOW: return T.flowerYellow;
    case OWBlock.FLOWER_RED: return T.flowerRed;
    case OWBlock.DEADBUSH: return T.deadbush;
    case OWBlock.REEDS: return T.reeds;
    case OWBlock.TORCH: return idx('/textures/blocks/torch.png');
    case OWBlock.BED: return idx('/textures/blocks/bed_head_top.png');
    case OWBlock.SEED: return idx('/textures/blocks/crops_0.png');
    case OWBlock.WHEAT: return idx('/textures/blocks/crops_7.png');
    case OWBlock.SWITCH: return idx('/textures/blocks/redstoneLight.png');
    case OWBlock.SWITCH_ON: return idx('/textures/blocks/redstoneLight_lit.png');
    case OWBlock.WIRE: return idx('/textures/blocks/blockRedstone.png');
    case OWBlock.LAMP: return idx('/textures/blocks/redtorch.png');
    case OWBlock.LAMP_ON: return idx('/textures/blocks/redtorch_lit.png');
    case OWBlock.GATE: return idx('/textures/blocks/trapdoor.png');
    case OWBlock.GATE_OPEN: return idx('/textures/blocks/doorWood_lower.png');
    case OWBlock.CHEST: return face === 2 || face === 4 ? idx('/textures/blocks/jukebox_top.png') : T.sprucePlanks;
    case OWBlock.RAIL: return face === 2 ? idx('/textures/blocks/rail.png') : T.stoneBricks;
    case OWBlock.MAGMA: return idx('/textures/blocks/lava.png');
    case OWBlock.PRESSURE: return face === 2 ? T.ironBlock : T.stoneBricks;
    case OWBlock.BUTTON: return idx('/textures/blocks/redtorch.png');
    case OWBlock.BUTTON_ON: return idx('/textures/blocks/redtorch_lit.png');
    case OWBlock.MARKET: return face === 2 ? T.redWool : idx('/textures/blocks/bookshelf.png');
    default: return T.stone;
  }
}

export function isTileBiomeTinted(block: OWBlock, face: number): 'grass' | 'foliage' | 'spruce' | 'none' {
  if (block === OWBlock.GRASS && face === 2) return 'grass';
  if (block === OWBlock.TALLGRASS || block === OWBlock.REEDS) return 'grass';
  if (block === OWBlock.OAK_LEAVES || block === OWBlock.JUNGLE_LEAVES) return 'foliage';
  if (block === OWBlock.SPRUCE_LEAVES) return 'spruce';
  return 'none';
}

// Precomputed UV table (zero allocation per face)
export const TILE_UV_LUT: TileUV[] = Array.from({ length: ATLAS_GRID * ATLAS_GRID }, (_, tileIndex) => {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const pad = 0.08 / ATLAS_PX;
  const u0 = (col * TILE_PX) / ATLAS_PX + pad;
  const u1 = ((col + 1) * TILE_PX) / ATLAS_PX - pad;
  const vTop = 1 - (row * TILE_PX) / ATLAS_PX - pad;
  const vBot = 1 - ((row + 1) * TILE_PX) / ATLAS_PX + pad;
  return { u0, v0: vBot, u1, v1: vTop };
});

export function getTileUV(tileIndex: number): TileUV {
  return TILE_UV_LUT[tileIndex] ?? TILE_UV_LUT[3];
}
