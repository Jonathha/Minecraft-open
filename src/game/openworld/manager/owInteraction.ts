/**
 * Block Mining, Breaking, Placing & Food Use Interaction Controller
 */

import * as THREE from 'three';
import {
  OWBlock,
  OWSlotItem,
  OW_BLOCK_META,
  canHarvestOWBlock,
  computeMiningDamagePerTick,
} from '../blocks';
import { OpenWorldChunks, OWBlockHit } from '../chunkEngine';
import { OpenWorldPhysics } from '../openWorldPhysics';
import { openWorldAudio } from '../openWorldAudio';
import { BreakParticleSystem } from './owParticles';
import { SelectionOverlays } from './owOverlayMeshes';
import { executePlaceOrUse, tryStartBreak } from './owInteractActions';

export { executePlaceOrUse, tryStartBreak };

export interface InteractionState {
  miningHeld: boolean;
  placeHeld: boolean;
  breakCooldown: number;
  placeCooldown: number;
  miningTarget: { bx: number; by: number; bz: number; type: OWBlock } | null;
  miningProgress: number;
  hitSoundCooldown: number;
  targetBlockName: string;
}

export interface InteractionDeps {
  chunks: OpenWorldChunks;
  physics: OpenWorldPhysics;
  particles: BreakParticleSystem;
  overlays: SelectionOverlays;
  hotbar: (OWSlotItem | null)[];
  selectedSlot: number;
  mode: 'survival' | 'creative';
  position: THREE.Vector3;
  underwater: boolean;
  onGroundOrFlying: boolean;
  hit: OWBlockHit | null;
  eat: (nutrition: number) => boolean;
  onHandSwing?: () => void;
  onSyncUI?: () => void;
}

export function stepInteraction(st: InteractionState, deps: InteractionDeps, dt: number) {
  const { hit, chunks, physics, particles, overlays } = deps;
  if (hit) {
    overlays.setHighlight(hit.bx, hit.by, hit.bz, true);
    st.targetBlockName = OW_BLOCK_META[hit.type]?.name ?? '';
  } else {
    overlays.setHighlight(0, 0, 0, false);
    st.targetBlockName = '';
  }

  if (deps.mode === 'creative') st.breakCooldown = Math.max(0, st.breakCooldown - dt);
  const meta = hit ? OW_BLOCK_META[hit.type] : undefined;
  const resetMining = () => {
    st.miningTarget = null;
    st.miningProgress = 0;
    st.hitSoundCooldown = 0;
    overlays.hideCrack();
  };
  if (!st.miningHeld || !hit || !meta || meta.unbreakable) {
    resetMining();
  } else if (deps.mode === 'creative') {
    resetMining();
    if (st.breakCooldown <= 0) tryStartBreak(st, deps);
  } else {
    const source = { x: hit.bx, y: hit.by, z: hit.bz };
    if (!st.miningTarget || hit.bx !== st.miningTarget.bx || hit.by !== st.miningTarget.by ||
        hit.bz !== st.miningTarget.bz || hit.type !== st.miningTarget.type) {
      resetMining();
      st.miningTarget = { bx: hit.bx, by: hit.by, bz: hit.bz, type: hit.type };
    }
    const held = deps.hotbar[deps.selectedSlot];
    st.miningProgress += dt * 20 * computeMiningDamagePerTick(hit.type, held, deps.underwater, deps.onGroundOrFlying);
    if (st.miningProgress >= 1) {
      // The target may have disappeared (falling block, fluid, unload). Only
      // a successful voxel mutation can produce a break event or item drop.
      if (chunks.setBlock(hit.bx, hit.by, hit.bz, OWBlock.AIR, true)) {
        physics.notifyBlockChanged(chunks, hit.bx, hit.by, hit.bz, false);
        openWorldAudio.playBreak(meta.sound, source);
        deps.onHandSwing?.();
        particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 14, chunks.atlas);
        if (canHarvestOWBlock(hit.type, held)) physics.spawnDrop(chunks, meta.drops ?? hit.type, hit.bx, hit.by, hit.bz, 1);
        if (held?.kind === 'tool' && held.durability !== undefined && --held.durability <= 0) {
          deps.hotbar[deps.selectedSlot] = null;
        }
        deps.onSyncUI?.();
      }
      resetMining();
    } else {
      if ((st.hitSoundCooldown -= dt) <= 0) {
        st.hitSoundCooldown = 0.2;
        openWorldAudio.playHit(meta.sound, source);
        deps.onHandSwing?.();
        particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 3, chunks.atlas);
      }
      overlays.showCrack(hit.bx, hit.by, hit.bz, st.miningProgress);
    }
  }
  if (st.placeHeld && (st.placeCooldown -= dt) <= 0) {
    executePlaceOrUse(deps);
    st.placeCooldown = 0.16;
  }
}
