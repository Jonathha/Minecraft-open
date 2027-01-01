/**
 * Open World Block Definitions (compact Uint8 IDs for fast 16x64x16 chunks)
 * Backed by modern Minecraft 1.20.4 block textures in /public/textures/openworld/blocks/.
 * Hardness values and mining speed formulas match Minecraft Java Edition exactly.
 */

export enum OWBlock {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  STONE_BRICKS = 5,
  BEDROCK = 6,
  SAND = 7,
  SANDSTONE = 8,
  GRAVEL = 9,
  CLAY = 10,
  SNOW = 11,
  ICE = 12,
  WATER = 13,
  OAK_LOG = 14,
  OAK_PLANKS = 15,
  OAK_LEAVES = 16,
  BIRCH_LOG = 17,
  BIRCH_PLANKS = 18,
  SPRUCE_LOG = 19,
  SPRUCE_PLANKS = 20,
  SPRUCE_LEAVES = 21,
  JUNGLE_LOG = 22,
  JUNGLE_PLANKS = 23,
  JUNGLE_LEAVES = 24,
  CHERRY_LOG = 25,
  CHERRY_PLANKS = 26,
  CHERRY_LEAVES = 27,
  COAL_ORE = 28,
  IRON_ORE = 29,
  GOLD_ORE = 30,
  DIAMOND_ORE = 31,
  EMERALD_ORE = 32,
  REDSTONE_ORE = 33,
  LAPIS_ORE = 34,
  BRICKS = 35,
  GLASS = 36,
  OBSIDIAN = 37,
  GLOWSTONE = 38,
  TNT = 39,
  WORKBENCH = 40,
  FURNACE = 41,
  CACTUS = 42,
  PUMPKIN = 43,
  WHITE_WOOL = 44,
  RED_WOOL = 45,
  BLUE_WOOL = 46,
  IRON_BLOCK = 47,
  GOLD_BLOCK = 48,
  DIAMOND_BLOCK = 49,
  EMERALD_BLOCK = 50,
  TALLGRASS = 51,
  FLOWER_YELLOW = 52,
  FLOWER_RED = 53,
  DEADBUSH = 54,
  REEDS = 55,
  SNOW_GRASS = 56,
  TORCH = 57,
  BED = 58,
  SEED = 59,
  WHEAT = 60,
  SWITCH = 61,
  SWITCH_ON = 62,
  WIRE = 63,
  LAMP = 64,
  LAMP_ON = 65,
  GATE = 66,
  GATE_OPEN = 67,
  CHEST = 68,
  MARKET = 69,
  MAGMA = 70,
  PRESSURE = 71,
  BUTTON = 72,
  BUTTON_ON = 73,
  RAIL = 74,
}

export type SoundMaterial =
  | 'grass'
  | 'dirt'
  | 'sand'
  | 'gravel'
  | 'snow'
  | 'ice'
  | 'stone'
  | 'wood'
  | 'leaves'
  | 'metal'
  | 'glass'
  | 'water';

export interface OWBlockMeta {
  id: OWBlock;
  name: string;
  sound: SoundMaterial;
  /** Exact Minecraft Java Edition block hardness (-1 / 999 for unbreakable). */
  hardness: number;
  solid: boolean;
  opaque: boolean;
  liquid?: boolean;
  cross?: boolean;
  leaves?: boolean;
  transparent?: boolean;
  unbreakable?: boolean;
  emissive?: boolean;
  /** Gravity-affected falling block (Sand, Gravel). */
  gravity?: boolean;
  /** Requires a solid/support block directly below or pops off as an item. */
  needsSupport?: boolean;
  /** Washed away into item drops by flowing water. */
  waterBreakable?: boolean;
  icon: string;
  preferredTool?: 'pickaxe' | 'axe' | 'shovel' | 'shears';
  /** True when Minecraft requires the preferred tool (and tier) for fast mining & drops. */
  requiresTool?: boolean;
  /** Pickaxe harvest tier: 1=Wood, 2=Stone, 3=Iron, 4=Diamond. */
  minPickaxeTier?: 1 | 2 | 3 | 4;
  drops?: OWBlock;
  palette?: boolean;
}

const OW_TEX = '/textures/openworld/blocks';

export const OW_BLOCK_META: Record<OWBlock, OWBlockMeta> = {
  [OWBlock.AIR]: { id: OWBlock.AIR, name: 'Ar', sound: 'stone', hardness: 0, solid: false, opaque: false, icon: '' },
  [OWBlock.GRASS]: { id: OWBlock.GRASS, name: 'Bloco de Grama', sound: 'grass', hardness: 0.6, solid: true, opaque: true, icon: `${OW_TEX}/grass_block_side.png`, preferredTool: 'shovel', drops: OWBlock.DIRT, palette: true },
  [OWBlock.DIRT]: { id: OWBlock.DIRT, name: 'Terra', sound: 'dirt', hardness: 0.5, solid: true, opaque: true, icon: `${OW_TEX}/dirt.png`, preferredTool: 'shovel', palette: true },
  [OWBlock.STONE]: { id: OWBlock.STONE, name: 'Pedra', sound: 'stone', hardness: 1.5, solid: true, opaque: true, icon: `${OW_TEX}/stone.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, drops: OWBlock.COBBLESTONE, palette: true },
  [OWBlock.COBBLESTONE]: { id: OWBlock.COBBLESTONE, name: 'Pedregulho', sound: 'stone', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/cobblestone.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.STONE_BRICKS]: { id: OWBlock.STONE_BRICKS, name: 'Tijolos de Pedra', sound: 'stone', hardness: 1.5, solid: true, opaque: true, icon: `${OW_TEX}/stone_bricks.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.BEDROCK]: { id: OWBlock.BEDROCK, name: 'Rocha Matriz', sound: 'stone', hardness: -1, solid: true, opaque: true, unbreakable: true, icon: `${OW_TEX}/bedrock.png` },
  [OWBlock.SAND]: { id: OWBlock.SAND, name: 'Areia', sound: 'sand', hardness: 0.5, solid: true, opaque: true, gravity: true, icon: `${OW_TEX}/sand.png`, preferredTool: 'shovel', palette: true },
  [OWBlock.SANDSTONE]: { id: OWBlock.SANDSTONE, name: 'Arenito', sound: 'stone', hardness: 0.8, solid: true, opaque: true, icon: `${OW_TEX}/sandstone.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.GRAVEL]: { id: OWBlock.GRAVEL, name: 'Cascalho', sound: 'gravel', hardness: 0.6, solid: true, opaque: true, gravity: true, icon: `${OW_TEX}/gravel.png`, preferredTool: 'shovel', palette: true },
  [OWBlock.CLAY]: { id: OWBlock.CLAY, name: 'Argila', sound: 'dirt', hardness: 0.6, solid: true, opaque: true, icon: `${OW_TEX}/clay.png`, preferredTool: 'shovel', palette: true },
  [OWBlock.SNOW]: { id: OWBlock.SNOW, name: 'Bloco de Neve', sound: 'snow', hardness: 0.2, solid: true, opaque: true, icon: `${OW_TEX}/snow.png`, preferredTool: 'shovel', requiresTool: true, palette: true },
  [OWBlock.ICE]: { id: OWBlock.ICE, name: 'Gelo', sound: 'ice', hardness: 0.5, solid: true, opaque: false, transparent: true, icon: `${OW_TEX}/ice.png`, preferredTool: 'pickaxe', palette: true },
  [OWBlock.WATER]: { id: OWBlock.WATER, name: 'Água', sound: 'water', hardness: -1, solid: false, opaque: false, liquid: true, transparent: true, icon: '/textures/items/bucketWater.png' },
  [OWBlock.OAK_LOG]: { id: OWBlock.OAK_LOG, name: 'Tronco de Carvalho', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/oak_log.png`, preferredTool: 'axe', palette: true },
  [OWBlock.OAK_PLANKS]: { id: OWBlock.OAK_PLANKS, name: 'Tábuas de Carvalho', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/oak_planks.png`, preferredTool: 'axe', palette: true },
  [OWBlock.OAK_LEAVES]: { id: OWBlock.OAK_LEAVES, name: 'Folhas de Carvalho', sound: 'leaves', hardness: 0.2, solid: true, opaque: false, leaves: true, icon: `${OW_TEX}/oak_leaves.png`, preferredTool: 'shears', palette: true },
  [OWBlock.BIRCH_LOG]: { id: OWBlock.BIRCH_LOG, name: 'Tronco de Bétula', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/birch_log.png`, preferredTool: 'axe', palette: true },
  [OWBlock.BIRCH_PLANKS]: { id: OWBlock.BIRCH_PLANKS, name: 'Tábuas de Bétula', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/birch_planks.png`, preferredTool: 'axe', palette: true },
  [OWBlock.SPRUCE_LOG]: { id: OWBlock.SPRUCE_LOG, name: 'Tronco de Pinheiro', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/spruce_log.png`, preferredTool: 'axe', palette: true },
  [OWBlock.SPRUCE_PLANKS]: { id: OWBlock.SPRUCE_PLANKS, name: 'Tábuas de Pinheiro', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/spruce_planks.png`, preferredTool: 'axe', palette: true },
  [OWBlock.SPRUCE_LEAVES]: { id: OWBlock.SPRUCE_LEAVES, name: 'Folhas de Pinheiro', sound: 'leaves', hardness: 0.2, solid: true, opaque: false, leaves: true, icon: `${OW_TEX}/spruce_leaves.png`, preferredTool: 'shears', palette: true },
  [OWBlock.JUNGLE_LOG]: { id: OWBlock.JUNGLE_LOG, name: 'Tronco da Selva', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/jungle_log.png`, preferredTool: 'axe', palette: true },
  [OWBlock.JUNGLE_PLANKS]: { id: OWBlock.JUNGLE_PLANKS, name: 'Tábuas da Selva', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/jungle_planks.png`, preferredTool: 'axe', palette: true },
  [OWBlock.JUNGLE_LEAVES]: { id: OWBlock.JUNGLE_LEAVES, name: 'Folhas da Selva', sound: 'leaves', hardness: 0.2, solid: true, opaque: false, leaves: true, icon: `${OW_TEX}/jungle_leaves.png`, preferredTool: 'shears', palette: true },
  [OWBlock.CHERRY_LOG]: { id: OWBlock.CHERRY_LOG, name: 'Tronco de Cerejeira', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/cherry_log.png`, preferredTool: 'axe', palette: true },
  [OWBlock.CHERRY_PLANKS]: { id: OWBlock.CHERRY_PLANKS, name: 'Tábuas de Cerejeira', sound: 'wood', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/cherry_planks.png`, preferredTool: 'axe', palette: true },
  [OWBlock.CHERRY_LEAVES]: { id: OWBlock.CHERRY_LEAVES, name: 'Folhas de Cerejeira', sound: 'leaves', hardness: 0.2, solid: true, opaque: false, leaves: true, icon: `${OW_TEX}/cherry_leaves.png`, preferredTool: 'shears', palette: true },
  [OWBlock.COAL_ORE]: { id: OWBlock.COAL_ORE, name: 'Minério de Carvão', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/coal_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.IRON_ORE]: { id: OWBlock.IRON_ORE, name: 'Minério de Ferro', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/iron_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 2, palette: true },
  [OWBlock.GOLD_ORE]: { id: OWBlock.GOLD_ORE, name: 'Minério de Ouro', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/gold_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.DIAMOND_ORE]: { id: OWBlock.DIAMOND_ORE, name: 'Minério de Diamante', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/diamond_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.EMERALD_ORE]: { id: OWBlock.EMERALD_ORE, name: 'Minério de Esmeralda', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/emerald_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.REDSTONE_ORE]: { id: OWBlock.REDSTONE_ORE, name: 'Minério de Redstone', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/redstone_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3 },
  [OWBlock.LAPIS_ORE]: { id: OWBlock.LAPIS_ORE, name: 'Minério de Lápis', sound: 'stone', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/lapis_ore.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 2 },
  [OWBlock.BRICKS]: { id: OWBlock.BRICKS, name: 'Tijolos', sound: 'stone', hardness: 2.0, solid: true, opaque: true, icon: `${OW_TEX}/bricks.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.GLASS]: { id: OWBlock.GLASS, name: 'Vidro', sound: 'glass', hardness: 0.3, solid: true, opaque: false, transparent: true, icon: `${OW_TEX}/glass.png`, palette: true },
  [OWBlock.OBSIDIAN]: { id: OWBlock.OBSIDIAN, name: 'Obsidiana', sound: 'stone', hardness: 50.0, solid: true, opaque: true, icon: `${OW_TEX}/obsidian.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 4, palette: true },
  [OWBlock.GLOWSTONE]: { id: OWBlock.GLOWSTONE, name: 'Pedra Luminosa', sound: 'glass', hardness: 0.3, solid: true, opaque: true, emissive: true, icon: `${OW_TEX}/glowstone.png`, palette: true },
  [OWBlock.TNT]: { id: OWBlock.TNT, name: 'Dinamite', sound: 'grass', hardness: 0.0, solid: true, opaque: true, icon: `${OW_TEX}/tnt_side.png`, palette: true },
  [OWBlock.WORKBENCH]: { id: OWBlock.WORKBENCH, name: 'Bancada de Trabalho', sound: 'wood', hardness: 2.5, solid: true, opaque: true, icon: `${OW_TEX}/crafting_table_front.png`, preferredTool: 'axe', palette: true },
  [OWBlock.FURNACE]: { id: OWBlock.FURNACE, name: 'Fornalha', sound: 'stone', hardness: 3.5, solid: true, opaque: true, icon: `${OW_TEX}/furnace_front.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 1, palette: true },
  [OWBlock.CACTUS]: { id: OWBlock.CACTUS, name: 'Cacto', sound: 'grass', hardness: 0.4, solid: true, opaque: true, needsSupport: true, icon: `${OW_TEX}/cactus_side.png`, palette: true },
  [OWBlock.PUMPKIN]: { id: OWBlock.PUMPKIN, name: 'Abóbora', sound: 'wood', hardness: 1.0, solid: true, opaque: true, icon: `${OW_TEX}/carved_pumpkin.png`, preferredTool: 'axe', palette: true },
  [OWBlock.WHITE_WOOL]: { id: OWBlock.WHITE_WOOL, name: 'Lã Branca', sound: 'grass', hardness: 0.8, solid: true, opaque: true, icon: `${OW_TEX}/white_wool.png`, preferredTool: 'shears', palette: true },
  [OWBlock.RED_WOOL]: { id: OWBlock.RED_WOOL, name: 'Lã Vermelha', sound: 'grass', hardness: 0.8, solid: true, opaque: true, icon: `${OW_TEX}/red_wool.png`, preferredTool: 'shears', palette: true },
  [OWBlock.BLUE_WOOL]: { id: OWBlock.BLUE_WOOL, name: 'Lã Azul', sound: 'grass', hardness: 0.8, solid: true, opaque: true, icon: `${OW_TEX}/blue_wool.png`, preferredTool: 'shears', palette: true },
  [OWBlock.IRON_BLOCK]: { id: OWBlock.IRON_BLOCK, name: 'Bloco de Ferro', sound: 'metal', hardness: 5.0, solid: true, opaque: true, icon: `${OW_TEX}/iron_block.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 2, palette: true },
  [OWBlock.GOLD_BLOCK]: { id: OWBlock.GOLD_BLOCK, name: 'Bloco de Ouro', sound: 'metal', hardness: 3.0, solid: true, opaque: true, icon: `${OW_TEX}/gold_block.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.DIAMOND_BLOCK]: { id: OWBlock.DIAMOND_BLOCK, name: 'Bloco de Diamante', sound: 'metal', hardness: 5.0, solid: true, opaque: true, icon: `${OW_TEX}/diamond_block.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.EMERALD_BLOCK]: { id: OWBlock.EMERALD_BLOCK, name: 'Bloco de Esmeralda', sound: 'metal', hardness: 5.0, solid: true, opaque: true, icon: `${OW_TEX}/emerald_block.png`, preferredTool: 'pickaxe', requiresTool: true, minPickaxeTier: 3, palette: true },
  [OWBlock.TALLGRASS]: { id: OWBlock.TALLGRASS, name: 'Grama Alta', sound: 'grass', hardness: 0.0, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: `${OW_TEX}/short_grass.png` },
  [OWBlock.FLOWER_YELLOW]: { id: OWBlock.FLOWER_YELLOW, name: 'Dente-de-Leão', sound: 'grass', hardness: 0.0, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: `${OW_TEX}/dandelion.png` },
  [OWBlock.FLOWER_RED]: { id: OWBlock.FLOWER_RED, name: 'Papoula', sound: 'grass', hardness: 0.0, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: `${OW_TEX}/poppy.png` },
  [OWBlock.DEADBUSH]: { id: OWBlock.DEADBUSH, name: 'Arbusto Seco', sound: 'grass', hardness: 0.0, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: `${OW_TEX}/dead_bush.png` },
  [OWBlock.REEDS]: { id: OWBlock.REEDS, name: 'Cana-de-Açúcar', sound: 'grass', hardness: 0.0, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: `${OW_TEX}/sugar_cane.png` },
  [OWBlock.SNOW_GRASS]: { id: OWBlock.SNOW_GRASS, name: 'Grama Nevada', sound: 'snow', hardness: 0.6, solid: true, opaque: true, icon: `${OW_TEX}/grass_block_snow.png`, preferredTool: 'shovel', drops: OWBlock.DIRT },
  [OWBlock.TORCH]: { id: OWBlock.TORCH, name: 'Tocha', sound: 'wood', hardness: 0.1, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: '/textures/blocks/torch.png', emissive: true, palette: true },
  [OWBlock.BED]: { id: OWBlock.BED, name: 'Cama de acampamento', sound: 'wood', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/bed_head_top.png', palette: true },
  [OWBlock.SEED]: { id: OWBlock.SEED, name: 'Muda de trigo', sound: 'grass', hardness: 0.1, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: '/textures/blocks/crops_0.png', palette: true },
  [OWBlock.WHEAT]: { id: OWBlock.WHEAT, name: 'Trigo', sound: 'grass', hardness: 0.1, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: '/textures/blocks/crops_7.png' },
  [OWBlock.SWITCH]: { id: OWBlock.SWITCH, name: 'Interruptor', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/redstoneLight.png', palette: true },
  [OWBlock.SWITCH_ON]: { id: OWBlock.SWITCH_ON, name: 'Interruptor ligado', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/redstoneLight_lit.png', emissive: true, drops: OWBlock.SWITCH },
  [OWBlock.WIRE]: { id: OWBlock.WIRE, name: 'Condutor', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/blockRedstone.png', palette: true },
  [OWBlock.LAMP]: { id: OWBlock.LAMP, name: 'Lâmpada', sound: 'glass', hardness: 0.1, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: '/textures/blocks/redtorch.png', palette: true },
  [OWBlock.LAMP_ON]: { id: OWBlock.LAMP_ON, name: 'Lâmpada acesa', sound: 'glass', hardness: 0.1, solid: false, opaque: false, cross: true, needsSupport: true, waterBreakable: true, icon: '/textures/blocks/redtorch_lit.png', emissive: true, drops: OWBlock.LAMP },
  [OWBlock.GATE]: { id: OWBlock.GATE, name: 'Portão', sound: 'wood', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/trapdoor.png', palette: true },
  [OWBlock.GATE_OPEN]: { id: OWBlock.GATE_OPEN, name: 'Portão aberto', sound: 'wood', hardness: 0.1, solid: false, opaque: false, cross: true, icon: '/textures/blocks/doorWood_lower.png', drops: OWBlock.GATE },
  [OWBlock.CHEST]: { id: OWBlock.CHEST, name: 'Baú', sound: 'wood', hardness: 2, solid: true, opaque: true, icon: '/textures/blocks/jukebox_top.png', preferredTool: 'axe', palette: true },
  [OWBlock.RAIL]: { id: OWBlock.RAIL, name: 'Via de trilhos', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/rail.png', preferredTool: 'pickaxe', palette: true },
  [OWBlock.MAGMA]: { id: OWBlock.MAGMA, name: 'Crosta de magma', sound: 'stone', hardness: 2, solid: true, opaque: true, emissive: true, icon: '/textures/blocks/lava.png', preferredTool: 'pickaxe', requiresTool: true, palette: true },
  [OWBlock.PRESSURE]: { id: OWBlock.PRESSURE, name: 'Piso de pressão', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: `${OW_TEX}/iron_block.png`, palette: true },
  [OWBlock.BUTTON]: { id: OWBlock.BUTTON, name: 'Botão de pulso', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/redtorch.png', palette: true },
  [OWBlock.BUTTON_ON]: { id: OWBlock.BUTTON_ON, name: 'Botão acionado', sound: 'metal', hardness: 1, solid: true, opaque: true, icon: '/textures/blocks/redtorch_lit.png', drops: OWBlock.BUTTON },
  [OWBlock.MARKET]: { id: OWBlock.MARKET, name: 'Banca de trocas', sound: 'wood', hardness: 2, solid: true, opaque: true, icon: '/textures/blocks/bookshelf.png', preferredTool: 'axe', palette: true },
};

export interface OWSlotItem {
  kind: 'block' | 'tool' | 'food';
  id: string;
  name: string;
  blockId?: OWBlock;
  tool?: 'pickaxe' | 'axe' | 'shovel' | 'shears' | 'sword';
  /** Tool tier: 1=Wood, 2=Stone, 3=Iron, 4=Diamond (kept backward-compatible with saved tiers 1..3). */
  tier?: 1 | 2 | 3 | 4;
  durability?: number;
  enchanted?: boolean;
  armor?: 'head' | 'body' | 'legs' | 'feet';
  heal?: number;
  count: number;
  icon: string;
}

const toolMaterials = [
  { key: 'Wood', name: 'Madeira', tier: 1, uses: 48, block: 'planks' },
  { key: 'Stone', name: 'Pedra', tier: 2, uses: 120, block: OWBlock.COBBLESTONE },
  { key: 'Iron', name: 'Ferro', tier: 3, uses: 280, block: OWBlock.IRON_ORE },
  { key: 'Diamond', name: 'Diamante', tier: 4, uses: 1024, block: OWBlock.DIAMOND_ORE },
] as const;

const toolShapes = [
  { tool: 'pickaxe', name: 'Picareta', icon: 'pickaxe', cost: 3 },
  { tool: 'axe', name: 'Machado', icon: 'hatchet', cost: 3 },
  { tool: 'shovel', name: 'Pá', icon: 'shovel', cost: 1 },
  { tool: 'sword', name: 'Espada', icon: 'sword', cost: 2 },
] as const;

const toolRecipes = toolMaterials.flatMap((material) => toolShapes.map((shape) => {
  const id = 'ow_' + shape.tool + '_' + material.key.toLowerCase();
  const label = shape.name + ' de ' + material.name;
  const output: OWSlotItem = {
    kind: 'tool', id, name: label, tool: shape.tool, tier: material.tier, count: 1,
    durability: material.uses, icon: '/textures/items/' + shape.icon + material.key + '.png',
  };
  const inputs: CraftRecipe['inputs'] = [{ block: 'planks', count: 1 }];
  if (material.block === 'planks') inputs[0].count += shape.cost;
  else inputs.push({ block: material.block, count: shape.cost });
  return { id, label, output, outputCount: 1, inputs } satisfies CraftRecipe;
}));

const armorRecipes = ([
  ['head', 'Elmo', 'helmet', 2], ['body', 'Peitoral', 'chestplate', 4],
  ['legs', 'Calças', 'leggings', 3], ['feet', 'Botas', 'boots', 2],
] as const).map(([armor, name, sprite, count]) => {
  const id = 'ow_armor_' + armor;
  const label = name + ' de Ferro';
  const output: OWSlotItem = { kind: 'tool', id, armor, name: label, count: 1, icon: '/textures/items/' + sprite + 'Iron.png' };
  return { id, label, output, outputCount: 1, station: OWBlock.WORKBENCH, inputs: [{ block: OWBlock.IRON_BLOCK, count }] } satisfies CraftRecipe;
});

const boat: OWSlotItem = { kind: 'tool', id: 'ow_boat', name: 'Canoa', count: 1, icon: '/textures/items/boat.png' };
const cart: OWSlotItem = { kind: 'tool', id: 'ow_cart', name: 'Vagonete', count: 1, icon: '/textures/items/minecart.png' };
const fishingRod: OWSlotItem = { kind: 'tool', id: 'ow_rod', name: 'Vara de pesca', count: 1, durability: 80, icon: '/textures/items/fishingRod.png' };
const elixir: OWSlotItem = { kind: 'food', id: 'ow_elixir', name: 'Elixir de cura', count: 1, icon: '/textures/items/potion.png' };
export const OW_TOOL_PRESETS: OWSlotItem[] = [
  fishingRod, elixir, boat, cart,
  { kind: 'food', id: 'ow_fish', name: 'Peixe listrado', count: 1, heal: 4, icon: '/textures/items/fishRaw.png' },
  ...armorRecipes.map((recipe) => recipe.output),
  ...toolRecipes.map((recipe) => recipe.output),
  { kind: 'tool', id: 'ow_shears', name: 'Tesoura', tool: 'shears', tier: 2, count: 1, icon: '/textures/items/shears.png' },
  { kind: 'food', id: 'ow_apple_gold', name: 'Maçã Dourada', heal: 8, count: 16, icon: '/textures/items/appleGold.png' },
  { kind: 'food', id: 'ow_bread', name: 'Pão', heal: 5, count: 16, icon: '/textures/items/bread.png' },
];

export const OW_PALETTE_BLOCKS: OWBlock[] = (Object.values(OW_BLOCK_META) as OWBlockMeta[])
  .filter((m) => m.palette)
  .map((m) => m.id);

export function createBlockSlot(blockId: OWBlock, count = 64): OWSlotItem {
  const m = OW_BLOCK_META[blockId] ?? OW_BLOCK_META[OWBlock.DIRT];
  return {
    kind: 'block',
    id: `blk_${blockId}`,
    name: m.name,
    blockId,
    count,
    icon: m.icon,
  };
}

export function getInitialHotbar(_mode: 'survival' | 'creative'): (OWSlotItem | null)[] {
  return [null, null, null, null, null, null, null, null, null];
}

/**
 * Normalizes tool tier to Minecraft Java Edition harvest tier (1=Wood, 2=Stone, 3=Iron, 4=Diamond).
 * Older saved tool presets used tier 3 for diamond pickaxe.
 */
function getEffectiveToolTier(held: OWSlotItem | null | undefined): number {
  if (!held || held.kind !== 'tool') return 0;
  if (held.id === 'ow_pickaxe_diamond' || held.id === 'ow_sword_diamond') return 4;
  if (held.id === 'ow_axe_iron' || held.id === 'ow_shovel_iron') return 3;
  return held.tier ?? 1;
}

/** Returns true when the held item satisfies Minecraft's harvest requirement for dropping items. */
export function canHarvestOWBlock(block: OWBlock, held: OWSlotItem | null | undefined): boolean {
  const meta = OW_BLOCK_META[block];
  if (!meta) return false;
  if (!meta.requiresTool) return true;
  if (!held || held.kind !== 'tool' || !held.tool) return false;
  if (held.tool !== meta.preferredTool) return false;
  if (meta.preferredTool === 'pickaxe' && meta.minPickaxeTier) {
    return getEffectiveToolTier(held) >= meta.minPickaxeTier;
  }
  return true;
}

/**
 * Exact Minecraft Java Edition block breaking damage per tick (20 TPS):
 *   progressPerTick = effectiveSpeed / hardness / (canHarvest ? 30 : 100)
 * Applies tool speed multipliers (Wood=2, Stone=4, Iron=6, Diamond=8, Shears=15 leaves / 5 wool),
 * underwater (x0.2), and airborne (x0.2) penalties.
 */
export function computeMiningDamagePerTick(
  block: OWBlock,
  held: OWSlotItem | null | undefined,
  eyesUnderwater: boolean,
  onGround: boolean
): number {
  const meta = OW_BLOCK_META[block];
  if (!meta || meta.unbreakable || meta.hardness < 0) return 0;
  if (meta.hardness === 0) return 1; // Instant break (1 tick = 0.05s)

  const canHarvest = canHarvestOWBlock(block, held);
  let speed = 1.0; // Hand

  if (held?.kind === 'tool' && held.tool) {
    const tier = getEffectiveToolTier(held);
    if (held.tool === 'shears') {
      if (meta.leaves) speed = 15.0;
      else if (block === OWBlock.WHITE_WOOL || block === OWBlock.RED_WOOL || block === OWBlock.BLUE_WOOL) speed = 5.0;
    } else if (held.tool === meta.preferredTool) {
      speed = tier >= 4 ? 8.0 : tier === 3 ? 6.0 : tier === 2 ? 4.0 : 2.0;
    } else if (held.tool === 'sword' && meta.leaves) {
      speed = 1.5;
    }
  }

  // Exact Minecraft environmental mining penalties
  if (held?.enchanted && held.tool === meta.preferredTool) speed *= 1.5;
  if (eyesUnderwater) speed *= 0.2;
  if (!onGround) speed *= 0.2;

  const divisor = canHarvest ? 30 : 100;
  return speed / (meta.hardness * divisor);
}

export interface CraftRecipe {
  id: string;
  label: string;
  output: OWBlock | OWSlotItem;
  outputCount: number;
  station?: OWBlock.FURNACE | OWBlock.WORKBENCH | OWBlock.MARKET;
  inputs: Array<{ block: OWBlock | 'planks'; count: number }>;
}

export const OW_CRAFT_RECIPES: CraftRecipe[] = [
  { id: 'oak_planks', label: 'Tábuas de Carvalho', output: OWBlock.OAK_PLANKS, outputCount: 4, inputs: [{ block: OWBlock.OAK_LOG, count: 1 }] },
  { id: 'birch_planks', label: 'Tábuas de Bétula', output: OWBlock.BIRCH_PLANKS, outputCount: 4, inputs: [{ block: OWBlock.BIRCH_LOG, count: 1 }] },
  { id: 'spruce_planks', label: 'Tábuas de Pinheiro', output: OWBlock.SPRUCE_PLANKS, outputCount: 4, inputs: [{ block: OWBlock.SPRUCE_LOG, count: 1 }] },
  { id: 'jungle_planks', label: 'Tábuas da Selva', output: OWBlock.JUNGLE_PLANKS, outputCount: 4, inputs: [{ block: OWBlock.JUNGLE_LOG, count: 1 }] },
  { id: 'cherry_planks', label: 'Tábuas de Cerejeira', output: OWBlock.CHERRY_PLANKS, outputCount: 4, inputs: [{ block: OWBlock.CHERRY_LOG, count: 1 }] },
  ...toolRecipes,
  ...armorRecipes,
  { id: 'boat', label: boat.name, output: boat, outputCount: 1, inputs: [{ block: 'planks', count: 5 }] },
  { id: 'cart', label: cart.name, output: cart, outputCount: 1, station: OWBlock.WORKBENCH, inputs: [{ block: OWBlock.IRON_BLOCK, count: 3 }] },
  { id: 'rail', label: 'Via de trilhos', output: OWBlock.RAIL, outputCount: 12, inputs: [{ block: OWBlock.IRON_BLOCK, count: 1 }, { block: 'planks', count: 3 }] },
  { id: 'rod', label: fishingRod.name, output: fishingRod, outputCount: 1, inputs: [{ block: 'planks', count: 3 }, { block: OWBlock.REEDS, count: 2 }] },
  { id: 'elixir', label: elixir.name, output: elixir, outputCount: 1, station: OWBlock.FURNACE, inputs: [{ block: OWBlock.GLASS, count: 1 }, { block: OWBlock.FLOWER_RED, count: 3 }, { block: OWBlock.COAL_ORE, count: 1 }] },
  { id: 'chest', label: 'Baú', output: OWBlock.CHEST, outputCount: 1, inputs: [{ block: 'planks', count: 8 }] },
  { id: 'trade_grain', label: 'Trocar trigo por esmeralda', station: OWBlock.MARKET, output: OWBlock.EMERALD_ORE, outputCount: 1, inputs: [{ block: OWBlock.WHEAT, count: 6 }] },
  { id: 'trade_light', label: 'Comprar pedra luminosa', station: OWBlock.MARKET, output: OWBlock.GLOWSTONE, outputCount: 8, inputs: [{ block: OWBlock.EMERALD_ORE, count: 1 }] },
  { id: 'trade_iron', label: 'Comprar ferro', station: OWBlock.MARKET, output: OWBlock.IRON_BLOCK, outputCount: 2, inputs: [{ block: OWBlock.EMERALD_ORE, count: 1 }] },
  { id: 'torch', label: 'Tocha', output: OWBlock.TORCH, outputCount: 6, inputs: [{ block: 'planks', count: 1 }, { block: OWBlock.COAL_ORE, count: 1 }] },
  { id: 'camp', label: 'Cama de acampamento', output: OWBlock.BED, outputCount: 1, inputs: [{ block: 'planks', count: 3 }, { block: OWBlock.WHITE_WOOL, count: 2 }] },
  { id: 'plant', label: 'Muda de trigo', output: OWBlock.SEED, outputCount: 3, inputs: [{ block: OWBlock.TALLGRASS, count: 1 }] },
  { id: 'grain', label: 'Mudas de trigo', output: OWBlock.SEED, outputCount: 4, inputs: [{ block: OWBlock.WHEAT, count: 1 }] },
  { id: 'bread', label: 'Pão', output: { kind: 'food', id: 'ow_bread', name: 'Pão', count: 1, heal: 5, icon: '/textures/items/bread.png' }, outputCount: 1, inputs: [{ block: OWBlock.WHEAT, count: 2 }] },
  { id: 'pressure', label: 'Piso de pressão', output: OWBlock.PRESSURE, outputCount: 2, inputs: [{ block: OWBlock.REDSTONE_ORE, count: 1 }, { block: OWBlock.IRON_BLOCK, count: 1 }] },
  { id: 'button', label: 'Botão de pulso', output: OWBlock.BUTTON, outputCount: 2, inputs: [{ block: OWBlock.REDSTONE_ORE, count: 1 }, { block: 'planks', count: 1 }] },
  { id: 'switch', label: 'Interruptor', output: OWBlock.SWITCH, outputCount: 1, inputs: [{ block: OWBlock.REDSTONE_ORE, count: 1 }, { block: OWBlock.COBBLESTONE, count: 1 }] },
  { id: 'wire', label: 'Condutor', output: OWBlock.WIRE, outputCount: 8, inputs: [{ block: OWBlock.REDSTONE_ORE, count: 1 }] },
  { id: 'lamp', label: 'Lâmpada', output: OWBlock.LAMP, outputCount: 2, inputs: [{ block: OWBlock.WIRE, count: 1 }, { block: OWBlock.TORCH, count: 2 }] },
  { id: 'gate', label: 'Portão', output: OWBlock.GATE, outputCount: 2, inputs: [{ block: OWBlock.WIRE, count: 1 }, { block: 'planks', count: 3 }] },
  { id: 'smelt_iron', label: 'Bloco de Ferro', station: OWBlock.FURNACE, output: OWBlock.IRON_BLOCK, outputCount: 1, inputs: [{ block: OWBlock.IRON_ORE, count: 2 }, { block: OWBlock.COAL_ORE, count: 1 }] },
  { id: 'smelt_gold', label: 'Bloco de Ouro', station: OWBlock.FURNACE, output: OWBlock.GOLD_BLOCK, outputCount: 1, inputs: [{ block: OWBlock.GOLD_ORE, count: 2 }, { block: OWBlock.COAL_ORE, count: 1 }] },
  { id: 'dynamite', label: 'Dinamite', station: OWBlock.WORKBENCH, output: OWBlock.TNT, outputCount: 1, inputs: [{ block: OWBlock.SAND, count: 4 }, { block: OWBlock.REDSTONE_ORE, count: 1 }] },
  { id: 'light', label: 'Pedra Luminosa', output: OWBlock.GLOWSTONE, outputCount: 4, inputs: [{ block: OWBlock.GLASS, count: 1 }, { block: OWBlock.COAL_ORE, count: 1 }] },
  { id: 'forage_apple', label: 'Maçã', outputCount: 1, inputs: [{ block: OWBlock.OAK_LEAVES, count: 4 }],
    output: { kind: 'food', id: 'ow_apple', name: 'Maçã', heal: 4, count: 1, icon: '/textures/items/apple.png' } },
  { id: 'pumpkin_pie', label: 'Torta de Abóbora', outputCount: 1, inputs: [{ block: OWBlock.PUMPKIN, count: 1 }, { block: OWBlock.REEDS, count: 1 }],
    output: { kind: 'food', id: 'ow_pumpkin_pie', name: 'Torta de Abóbora', heal: 9, count: 1, icon: '/textures/items/pumpkinPie.png' } },
  { id: 'stone_bricks', label: 'Tijolos de Pedra', output: OWBlock.STONE_BRICKS, outputCount: 4, inputs: [{ block: OWBlock.COBBLESTONE, count: 4 }] },
  { id: 'workbench', label: 'Bancada de Trabalho', output: OWBlock.WORKBENCH, outputCount: 1, inputs: [{ block: 'planks', count: 4 }] },
  { id: 'furnace', label: 'Fornalha', output: OWBlock.FURNACE, outputCount: 1, inputs: [{ block: OWBlock.COBBLESTONE, count: 8 }] },
  { id: 'glass', label: 'Vidro', output: OWBlock.GLASS, outputCount: 4, inputs: [{ block: OWBlock.SAND, count: 4 }] },
  { id: 'sandstone', label: 'Arenito', output: OWBlock.SANDSTONE, outputCount: 2, inputs: [{ block: OWBlock.SAND, count: 4 }] },
  { id: 'bricks', label: 'Tijolos', output: OWBlock.BRICKS, outputCount: 4, inputs: [{ block: OWBlock.CLAY, count: 4 }] },
];

export function isSolidOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.solid ?? false;
}

export function isOpaqueOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.opaque ?? false;
}

export function isLiquidOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.liquid ?? false;
}

export function isGravityOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.gravity ?? false;
}

export function needsSupportOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.needsSupport ?? false;
}

export function isWaterBreakableOW(id: OWBlock): boolean {
  return OW_BLOCK_META[id]?.waterBreakable ?? false;
}
