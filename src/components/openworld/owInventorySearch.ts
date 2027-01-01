import { OWBlock, OW_PALETTE_BLOCKS, OW_TOOL_PRESETS, createBlockSlot, type OWSlotItem } from '../../game/openworld/blocks';

export type InventoryCategory = 'construction' | 'nature' | 'ores' | 'utility' | 'tools' | 'food';

export const INVENTORY_CATEGORIES: ReadonlyArray<{ id: InventoryCategory; label: string }> = [
  { id: 'construction', label: 'Construção' },
  { id: 'nature', label: 'Natureza' },
  { id: 'ores', label: 'Minérios' },
  { id: 'utility', label: 'Utilidades' },
  { id: 'tools', label: 'Ferramentas' },
  { id: 'food', label: 'Alimentos' },
];

const CONSTRUCTION = new Set([
  OWBlock.STONE, OWBlock.COBBLESTONE, OWBlock.STONE_BRICKS, OWBlock.SANDSTONE,
  OWBlock.OAK_PLANKS, OWBlock.BIRCH_PLANKS, OWBlock.SPRUCE_PLANKS, OWBlock.JUNGLE_PLANKS,
  OWBlock.CHERRY_PLANKS, OWBlock.BRICKS, OWBlock.GLASS, OWBlock.OBSIDIAN,
  OWBlock.WHITE_WOOL, OWBlock.RED_WOOL, OWBlock.BLUE_WOOL,
]);
const ORES = new Set([
  OWBlock.COAL_ORE, OWBlock.IRON_ORE, OWBlock.GOLD_ORE, OWBlock.DIAMOND_ORE, OWBlock.EMERALD_ORE,
  OWBlock.REDSTONE_ORE, OWBlock.LAPIS_ORE, OWBlock.IRON_BLOCK, OWBlock.GOLD_BLOCK,
  OWBlock.DIAMOND_BLOCK, OWBlock.EMERALD_BLOCK,
]);
const UTILITIES = new Set([OWBlock.GLOWSTONE, OWBlock.TNT, OWBlock.WORKBENCH, OWBlock.FURNACE]);

function categoryForItem(item: OWSlotItem): InventoryCategory {
  if (item.kind === 'tool') return 'tools';
  if (item.kind === 'food') return 'food';
  const id = item.blockId!;
  if (CONSTRUCTION.has(id)) return 'construction';
  if (ORES.has(id)) return 'ores';
  if (UTILITIES.has(id)) return 'utility';
  return 'nature';
}

export function normalizeInventoryText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Ignore word order, accents and punctuation. Match every nonempty term.
export function matchesInventoryQuery(query: string, ...fields: string[]): boolean {
  const terms = normalizeInventoryText(query).split(' ').filter(Boolean);
  const haystack = normalizeInventoryText(fields.join(' '));
  return terms.every((term) => haystack.includes(term));
}

export const INVENTORY_CATALOG = [
  ...OW_PALETTE_BLOCKS.map((id) => createBlockSlot(id)),
  ...OW_TOOL_PRESETS,
].map((item) => {
  const category = categoryForItem(item);
  return {
    item,
    category,
    searchKeys: [
      item.name, item.id, item.tool ?? '',
      item.blockId !== undefined ? OWBlock[item.blockId] : '',
      item.icon.split('/').pop()?.replace(/([a-z])([A-Z])/g, '$1 $2') ?? '',
      INVENTORY_CATEGORIES.find((c) => c.id === category)?.label ?? '',
      ...(item.blockId === OWBlock.TNT ? ['TNT'] : []),
    ],
  };
});
