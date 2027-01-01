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
  health: number;
  maxHealth: number;
  underwater: boolean;
  onGroundOrFlying: boolean;
  hit: OWBlockHit | null;
  setHealth: (h: number) => void;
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

  if (st.miningHeld) {
    if (deps.mode === 'creative') {
      if ((st.breakCooldown -= dt) <= 0 && hit) tryStartBreak(st, deps);
    } else if (hit) {
      const meta = OW_BLOCK_META[hit.type];
      if (!meta?.unbreakable) {
        if (!st.miningTarget || hit.bx !== st.miningTarget.bx || hit.by !== st.miningTarget.by || hit.bz !== st.miningTarget.bz) {
          st.miningTarget = { bx: hit.bx, by: hit.by, bz: hit.bz, type: hit.type };
          st.miningProgress = 0;
        }
        const held = deps.hotbar[deps.selectedSlot];
        st.miningProgress += dt * 20 * computeMiningDamagePerTick(hit.type, held, deps.underwater, deps.onGroundOrFlying);
        if ((st.hitSoundCooldown -= dt) <= 0) {
          st.hitSoundCooldown = 0.2;
          openWorldAudio.playHit(meta.sound);
          deps.onHandSwing?.();
          particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 3);
        }
        overlays.showCrack(hit.bx, hit.by, hit.bz, st.miningProgress);
        if (st.miningProgress >= 1) {
          const ok = canHarvestOWBlock(hit.type, held);
          chunks.setBlock(hit.bx, hit.by, hit.bz, OWBlock.AIR, true);
          physics.notifyBlockChanged(chunks, hit.bx, hit.by, hit.bz, false);
          openWorldAudio.playBreak(meta.sound);
          particles.spawn(hit.bx, hit.by, hit.bz, hit.type, 14);
          if (ok) physics.spawnDrop(chunks, meta.drops ?? hit.type, hit.bx, hit.by, hit.bz, 1);
          st.miningTarget = null;
          st.miningProgress = 0;
          overlays.hideCrack();
          deps.onSyncUI?.();
        }
      }
    } else overlays.hideCrack();
  }
  if (st.placeHeld && (st.placeCooldown -= dt) <= 0) {
    executePlaceOrUse(deps);
    st.placeCooldown = 0.16;
  }
}
