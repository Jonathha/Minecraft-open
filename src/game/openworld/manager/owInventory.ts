/**
 * Open World Hotbar Inventory & Crafting Helpers
 */

import { CraftRecipe, OWBlock, OWSlotItem, OW_BLOCK_META, createBlockSlot } from '../blocks';
import { openWorldAudio } from '../openWorldAudio';

export function giveBlockToHotbar(hotbar: (OWSlotItem | null)[], blockId: OWBlock, count = 1): boolean {
  for (let i = 0; i < 9; i++) {
    const s = hotbar[i];
    if (s && s.kind === 'block' && s.blockId === blockId && s.count < 64) {
      s.count = Math.min(64, s.count + count);
      return true;
    }
  }
  for (let i = 0; i < 9; i++) {
    if (!hotbar[i]) {
      hotbar[i] = createBlockSlot(blockId, Math.min(64, count));
      return true;
    }
  }
  return false;
}

export function countBlockInHotbar(hotbar: (OWSlotItem | null)[], blockId: OWBlock): number {
  let total = 0;
  for (const s of hotbar) {
    if (s && s.kind === 'block' && s.blockId === blockId) total += s.count;
  }
  return total;
}

export function canCraftRecipe(
  hotbar: (OWSlotItem | null)[],
  mode: 'survival' | 'creative',
  recipe: CraftRecipe
): boolean {
  if (mode === 'creative') return true;
  return recipe.inputs.every((inp) => countBlockInHotbar(hotbar, inp.block) >= inp.count);
}

export function executeCraftRecipe(
  hotbar: (OWSlotItem | null)[],
  mode: 'survival' | 'creative',
  recipe: CraftRecipe
): boolean {
  if (!canCraftRecipe(hotbar, mode, recipe)) return false;
  if (mode !== 'creative') {
    for (const inp of recipe.inputs) {
      let need = inp.count;
      for (let i = 0; i < 9 && need > 0; i++) {
        const s = hotbar[i];
        if (s && s.kind === 'block' && s.blockId === inp.block) {
          const take = Math.min(need, s.count);
          s.count -= take;
          need -= take;
          if (s.count <= 0) hotbar[i] = null;
        }
      }
    }
  }
  giveBlockToHotbar(hotbar, recipe.output, recipe.outputCount);
  openWorldAudio.playPlace(OW_BLOCK_META[recipe.output]?.sound ?? 'wood');
  return true;
}
