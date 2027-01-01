/**
 * Player Survival Vitals (Drowning, Cactus Damage), Footsteps & Camera Sync
 */

import * as THREE from 'three';
import { OWBlock, OW_BLOCK_META } from '../blocks';
import { OpenWorldChunks } from '../chunkEngine';
import { openWorldAudio } from '../openWorldAudio';
import type { PlayerMotionState } from './owPlayerMotion';

const _quatY = new THREE.Quaternion();
const _quatX = new THREE.Quaternion();
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3(1, 0, 0);

export interface SurvivalStats {
  hunger: number;
  saturation: number;
  exhaustion: number;
  experience: number;
  recoveryTime: number;
}

export function initialStats(saved?: Partial<SurvivalStats>): SurvivalStats {
  return {
    hunger: saved?.hunger ?? 20, saturation: saved?.saturation ?? 5,
    exhaustion: saved?.exhaustion ?? 0, experience: saved?.experience ?? 0, recoveryTime: saved?.recoveryTime ?? 0,
  };
}

export function eatFood(stats: SurvivalStats, nutrition: number) {
  if (stats.hunger >= 20) return false;
  stats.hunger = Math.min(20, stats.hunger + nutrition);
  stats.saturation = Math.min(stats.hunger, stats.saturation + Math.ceil(nutrition / 2));
  stats.recoveryTime = 0;
  return true;
}

export function stepNutrition(stats: SurvivalStats, player: PlayerMotionState, dt: number, injured: boolean) {
  if (player.isMoving) {
    const exertion = player.inWater ? 0.08 : player.isSprinting ? 0.12 : 0.025;
    stats.exhaustion += dt * exertion;
  }
  if (stats.exhaustion >= 1) {
    stats.exhaustion -= 1;
    if (stats.saturation > 0) stats.saturation--;
    else if (stats.hunger > 0) stats.hunger--;
  }
  const recovering = injured && stats.hunger >= 16 && !player.underwater;
  if (!recovering && stats.hunger > 0) {
    stats.recoveryTime = 0;
    return 0;
  }
  stats.recoveryTime += dt;
  if (stats.recoveryTime < (recovering ? 4 : 8)) return 0;
  stats.recoveryTime = 0;
  if (recovering) stats.exhaustion += 0.75;
  return recovering ? 1 : -1;
}

export function stepPlayerVitals(
  state: PlayerMotionState,
  chunks: OpenWorldChunks,
  dt: number,
  onDamage: (dmg: number) => void
) {
  if (state.underwater) {
    state.airSupply = Math.max(0, state.airSupply - dt);
    if (state.airSupply <= 0 && (state.drownTimer += dt) >= 1.0) {
      state.drownTimer = 0;
      onDamage(2);
    }
  } else {
    state.airSupply = Math.min(15.0, state.airSupply + dt * 5.0);
    state.drownTimer = 0;
  }
  if (state.cactusDamageCooldown > 0) state.cactusDamageCooldown -= dt;
  else if (
    chunks.getBlockAtWorld(state.position.x + 0.32, state.position.y + 0.5, state.position.z) === OWBlock.CACTUS ||
    chunks.getBlockAtWorld(state.position.x - 0.32, state.position.y + 0.5, state.position.z) === OWBlock.CACTUS ||
    chunks.getBlockAtWorld(state.position.x, state.position.y + 0.5, state.position.z + 0.32) === OWBlock.CACTUS ||
    chunks.getBlockAtWorld(state.position.x, state.position.y + 0.5, state.position.z - 0.32) === OWBlock.CACTUS
  ) {
    state.cactusDamageCooldown = 0.5;
    onDamage(1);
  }
}

export function stepFootstepsAndCamera(
  state: PlayerMotionState,
  chunks: OpenWorldChunks,
  camera: THREE.PerspectiveCamera,
  moving: boolean,
  sprinting: boolean,
  moved: number,
  dt: number
) {
  if (moving && state.isGrounded && !state.isFlying) {
    if ((state.stepDist += moved) >= (sprinting ? 1.55 : state.isSneaking ? 1.9 : 1.7)) {
      state.stepDist = 0;
      const under = chunks.getBlockAtWorld(state.position.x, state.position.y - 0.25, state.position.z);
      openWorldAudio.playStep(OW_BLOCK_META[under]?.sound ?? 'grass', state.isSneaking ? 0.14 : 0.3);
    }
  } else if (moving && state.inWater && (state.stepDist += moved) >= 1.8) {
    state.stepDist = 0;
    openWorldAudio.playStep('water', 0.24);
  }

  state.eyeOffset += ((state.isSneaking && !state.isFlying ? 1.44 : 1.62) - state.eyeOffset) * (1 - Math.exp(-dt * 12));
  camera.position.set(state.position.x, state.position.y + state.eyeOffset, state.position.z);
  _quatY.setFromAxisAngle(_axisY, state.yaw);
  _quatX.setFromAxisAngle(_axisX, state.pitch);
  camera.quaternion.copy(_quatY).multiply(_quatX);
  const desiredFov = state.baseFov + (sprinting && moving ? 7 : 0);
  if (Math.abs(camera.fov - desiredFov) > 0.05) {
    camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-dt * 10));
    camera.updateProjectionMatrix();
  }
}
