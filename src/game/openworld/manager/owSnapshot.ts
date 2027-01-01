/**
 * Open World UI Snapshot & Facing Direction Builder
 */

import * as THREE from 'three';
import { OWSlotItem } from '../blocks';
import { ClimateSample } from '../biomes';
import { CHUNK_SIZE } from '../chunkEngine';
import { OpenWorldConfig } from '../seedRng';
import { OpenWorldSnapshot } from './owTypes';

export function getFacingLabel(yaw: number): string {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  if (deg >= 315 || deg < 45) return 'Norte (-Z)';
  if (deg >= 45 && deg < 135) return 'Leste (+X)';
  if (deg >= 135 && deg < 225) return 'Sul (+Z)';
  return 'Oeste (-X)';
}

export function buildOpenWorldSnapshot(params: {
  active: boolean;
  config: OpenWorldConfig | null;
  climate: ClimateSample | null;
  position: THREE.Vector3;
  yaw: number;
  health: number;
  maxHealth: number;
  isFlying: boolean;
  inWater: boolean;
  underwater: boolean;
  isSprinting: boolean;
  fps: number;
  loadedChunks: number;
  timeOfDay: number;
  dayNumber: number;
  hotbar: (OWSlotItem | null)[];
  selectedSlot: number;
  miningActive: boolean;
  hurtFlashUntil: number;
  savedToastAt: number;
  targetBlockName: string;
}): OpenWorldSnapshot {
  const cfg = params.config;
  const c = params.climate;
  return {
    active: params.active,
    worldId: cfg?.id ?? '',
    worldName: cfg?.name ?? 'Mundo Aberto',
    seedInput: cfg?.seedInput ?? '0',
    seedNumeric: cfg?.seed.toString() ?? '0',
    mode: cfg?.mode ?? 'survival',
    worldType: cfg?.worldType ?? 'normal',
    renderDistance: cfg?.renderDistance ?? 5,
    x: params.position.x,
    y: params.position.y,
    z: params.position.z,
    chunkX: Math.floor(params.position.x / CHUNK_SIZE),
    chunkZ: Math.floor(params.position.z / CHUNK_SIZE),
    facing: getFacingLabel(params.yaw),
    biomeName: c?.biome.name ?? 'Planície',
    biomeId: c?.biome.id ?? 'plains',
    climate: {
      c: c?.continentalness ?? 0,
      e: c?.erosion ?? 0,
      pv: c?.peaksValleys ?? 0,
      w: c?.weirdness ?? 0,
      t: c?.temperature ?? 0,
      h: c?.humidity ?? 0,
    },
    health: params.health,
    maxHealth: params.maxHealth,
    flying: params.isFlying,
    inWater: params.inWater,
    underwater: params.underwater,
    sprinting: params.isSprinting,
    fps: params.fps,
    loadedChunks: params.loadedChunks,
    timeOfDay: params.timeOfDay,
    dayNumber: params.dayNumber,
    hotbar: params.hotbar.map((it) => (it ? { ...it } : null)),
    selectedSlot: params.selectedSlot,
    miningActive: params.miningActive,
    hurtFlash: performance.now() < params.hurtFlashUntil,
    savedToastAt: params.savedToastAt,
    targetBlockName: params.targetBlockName,
  };
}
