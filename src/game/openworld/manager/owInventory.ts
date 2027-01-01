/**
 * Open World Hotbar Inventory & Crafting Helpers
 */

import { CraftRecipe, OWBlock, OWSlotItem, OW_BLOCK_META, createBlockSlot } from '../blocks';
import { openWorldAudio } from '../openWorldAudio';

export function giveBlockToHotbar(hotbar: (OWSlotItem | null)[], blockId: OWBlock, count = 1): boolean {
  if (!Number.isInteger(count) || count < 1) return false;
  // Validate capacity before modifying any stack. A partial pickup would lose
  // blocks because callers only receive a success/failure, not a remainder.
  let capacity = 0;
  for (let i = 0; i < hotbar.length; i++) {
    const s = hotbar[i];
    if (!s) capacity += 64;
    else if (s.kind === 'block' && s.blockId === blockId) capacity += Math.max(0, 64 - s.count);
  }
  if (capacity < count) return false;

  let remaining = count;
  for (let i = 0; i < hotbar.length && remaining > 0; i++) {
    const s = hotbar[i];
    if (s && s.kind === 'block' && s.blockId === blockId && s.count < 64) {
      const add = Math.min(64 - s.count, remaining);
      s.count += add;
      remaining -= add;
    }
  }
  for (let i = 0; i < hotbar.length && remaining > 0; i++) {
    if (!hotbar[i]) {
      const add = Math.min(64, remaining);
      hotbar[i] = createBlockSlot(blockId, add);
      remaining -= add;
    }
  }
  return true;
}

function matchesBlock(id: OWBlock | undefined, wanted: OWBlock | 'planks'): boolean {
  return wanted === 'planks'
    ? id !== undefined && [OWBlock.OAK_PLANKS, OWBlock.BIRCH_PLANKS, OWBlock.SPRUCE_PLANKS, OWBlock.JUNGLE_PLANKS, OWBlock.CHERRY_PLANKS].includes(id)
    : id === wanted;
}

export function countBlockInHotbar(hotbar: (OWSlotItem | null)[], blockId: OWBlock | 'planks'): number {
  let total = 0;
  for (const s of hotbar) {
    if (s && s.kind === 'block' && matchesBlock(s.blockId, blockId)) total += s.count;
  }
  return total;
}

// Plan on a copy so both the button state and the actual craft check space
// *after* ingredients are consumed, including any newly available slots.
function planCraft(
  hotbar: (OWSlotItem | null)[],
  mode: 'survival' | 'creative',
  recipe: CraftRecipe
): (OWSlotItem | null)[] | null {
  // Creative mode only displays the nine quick slots.
  const slots = mode === 'creative' ? hotbar.slice(0, 9) : hotbar;
  const next = slots.map((s) => s ? { ...s } : null);
  if (mode !== 'creative') {
    for (const inp of recipe.inputs) {
      let need = inp.count;
      for (let i = 0; i < next.length && need > 0; i++) {
        const s = next[i];
        if (s && s.kind === 'block' && matchesBlock(s.blockId, inp.block)) {
          const take = Math.min(need, s.count);
          s.count -= take;
          need -= take;
          if (s.count <= 0) next[i] = null;
        }
      }
      if (need > 0) return null;
    }
  }
  if (typeof recipe.output !== 'number') {
    const output = recipe.output;
    if (output.kind === 'food') {
      const stack = next.find((item) => item?.id === output.id && item.count + output.count <= 64);
      if (stack) {
        stack.count += output.count;
        return next;
      }
    }
    const slot = next.indexOf(null);
    if (slot < 0) return null;
    next[slot] = { ...recipe.output };
    return next;
  }
  return giveBlockToHotbar(next, recipe.output, recipe.outputCount) ? next : null;
}

export function canCraftRecipe(
  hotbar: (OWSlotItem | null)[],
  mode: 'survival' | 'creative',
  recipe: CraftRecipe
): boolean {
  return planCraft(hotbar, mode, recipe) !== null;
}

export function executeCraftRecipe(
  hotbar: (OWSlotItem | null)[],
  mode: 'survival' | 'creative',
  recipe: CraftRecipe
): boolean {
  const next = planCraft(hotbar, mode, recipe);
  if (!next) return false;
  for (let i = 0; i < next.length; i++) hotbar[i] = next[i] ?? null;
  openWorldAudio.playPlace(typeof recipe.output === 'number' ? OW_BLOCK_META[recipe.output].sound : 'wood');
  return true;
}
