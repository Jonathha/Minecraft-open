/**
 * Discrete Block Break Start & Place/Food Use Actions
 */

import { OWBlock, OW_BLOCK_META, isLiquidOW } from '../blocks';
import { WORLD_HEIGHT } from '../biomes';
import { openWorldAudio } from '../openWorldAudio';
import type { InteractionDeps, InteractionState } from './owInteraction';

export function tryStartBreak(st: InteractionState, deps: InteractionDeps) {
  const { hit, chunks, physics, particles, mode } = deps;
  if (!hit) return;
  const meta = OW_BLOCK_META[hit.type];
  if (!meta || meta.unbreakable) return;
  const source = { x: hit.bx, y: hit.by, z: hit.bz };
  if (mode === 'creative') {
    if (!chunks.setBlock(hit.bx, hit.by, hit.bz, OWBlock.AIR, true)) return;
    deps.onHandSwing?.();
    physics.notifyBlockChanged(chunks, hit.bx, hit.by, hit.bz, false);
    openWorldAudio.playBreak(meta.sound, source);
    particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 10, chunks.atlas);
    st.breakCooldown = 0.16;
    return;
  }
  deps.onHandSwing?.();
  st.miningTarget = { bx: hit.bx, by: hit.by, bz: hit.bz, type: hit.type };
  st.miningProgress = 0;
  st.hitSoundCooldown = 0.18;
  openWorldAudio.playHit(meta.sound, source);
  particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 3, chunks.atlas);
}

export function executePlaceOrUse(deps: InteractionDeps): boolean {
  const item = deps.hotbar[deps.selectedSlot];
  if (!item || item.count <= 0) return false;
  if (item.kind === 'food' && item.heal) {
    if (deps.mode === 'survival' && !deps.eat(item.heal)) return false;
    openWorldAudio.playHit('grass');
    deps.onHandSwing?.();
    if (deps.mode === 'survival' && --item.count <= 0) deps.hotbar[deps.selectedSlot] = null;
    deps.onSyncUI?.();
    return true;
  }
  if (item.kind !== 'block' || item.blockId === undefined || !deps.hit) return false;
  const { px, py, pz } = deps.hit;
  if (py < 0 || py >= WORLD_HEIGHT) return false;
  if (item.blockId === OWBlock.SEED && ![OWBlock.DIRT, OWBlock.GRASS].includes(deps.chunks.getBlock(px, py - 1, pz))) return false;
  if (OW_BLOCK_META[item.blockId].needsSupport && !deps.chunks.isSolid(px, py - 1, pz)) return false;
  const p = deps.position;
  if (
    p.x - 0.28 < px + 0.5 && p.x + 0.28 > px - 0.5 &&
    p.z - 0.28 < pz + 0.5 && p.z + 0.28 > pz - 0.5 &&
    p.y < py + 0.5 - 0.001 && p.y + 1.72 > py - 0.5 + 0.001
  ) return false;
  const existing = deps.chunks.getBlock(px, py, pz);
  if (existing !== OWBlock.AIR && !isLiquidOW(existing)) return false;
  if (!deps.chunks.setBlock(px, py, pz, item.blockId, true)) return false;
  deps.physics.notifyBlockChanged(deps.chunks, px, py, pz, true);
  openWorldAudio.playPlace(OW_BLOCK_META[item.blockId]?.sound ?? 'stone', { x: px, y: py, z: pz });
  deps.onHandSwing?.();
  if (deps.mode === 'survival' && --item.count <= 0) deps.hotbar[deps.selectedSlot] = null;
  deps.onSyncUI?.();
  return true;
}
