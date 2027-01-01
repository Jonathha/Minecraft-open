/**
 * Open World Manager Start & Config Bootstrap Helper
 */

import { OWSlotItem, getInitialHotbar } from './../blocks';
import { WorldSampler } from '../biomes';
import { OpenWorldConfig, parseSeedInput } from '../seedRng';
import { OpenWorldChunks } from '../chunkEngine';
import { getOpenWorldAtlas, OpenWorldAtlasBundle } from '../textureAtlas';
import type { StartOpenWorldOptions } from './owTypes';

export interface BootstrappedWorld {
  config: OpenWorldConfig;
  atlas: OpenWorldAtlasBundle;
  sampler: WorldSampler;
  chunks: OpenWorldChunks;
  spawnPos: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  health: number;
  timeOfDay: number;
  hotbar: (OWSlotItem | null)[];
}

export function bootstrapOpenWorld(options: StartOpenWorldOptions): BootstrappedWorld {
  const s = options.saved;
  const ps = s ? { seed: BigInt(s.seedString), normalizedInput: s.seedInput } : parseSeedInput(options.seedInput || '');
  const config: OpenWorldConfig = {
    id: s?.id ?? `ow_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    name: (s?.name || options.name || 'Novo Mundo').trim().slice(0, 32),
    seedInput: ps.normalizedInput,
    seed: ps.seed,
    mode: s?.mode ?? options.mode ?? 'survival',
    worldType: s?.worldType ?? options.worldType ?? 'normal',
    // Old saves contain edits relative to the original seed, not complete chunks.
    region: s?.region ?? 'home',
    generationVersion: s ? (s.generationVersion ?? 1) : 3,
    renderDistance: s?.renderDistance ?? options.renderDistance ?? 5,
    createdAt: s?.createdAt ?? Date.now(),
    lastPlayedAt: Date.now(),
  };
  const atlas = getOpenWorldAtlas();
  const sampler = createRegionSampler(config);
  const chunks = new OpenWorldChunks(sampler, atlas, config.renderDistance);
  if (s?.deltas?.length) chunks.loadDeltas(s.deltas);
  if (s?.crops) chunks.devices.restoreCrops(s.crops);
  const sp = sampler.findSpawnPoint();
  const hotbar = Array.isArray(s?.hotbar) && s.hotbar.length === 9
    ? s.hotbar.map((it) => (it ? { ...it } : null))
    : getInitialHotbar(config.mode);
  // Keep indices 0–8 bound to the hotbar, including in older worlds.
  for (let i = 0; i < 27; i++) {
    const item = s?.backpack?.[i];
    hotbar.push(item ? { ...item } : null);
  }

  return {
    config,
    atlas,
    sampler,
    chunks,
    spawnPos: { x: s?.playerPos?.x ?? sp.x, y: s?.playerPos?.y ?? sp.y, z: s?.playerPos?.z ?? sp.z },
    yaw: s?.yaw ?? 0,
    pitch: s?.pitch ?? -0.08,
    health: s?.health ?? 20,
    timeOfDay: s?.timeOfDay ?? 0.22,
    hotbar,
  };
}

export function createRegionSampler(config: OpenWorldConfig) {
  const frost = config.region === 'frost', geode = config.region === 'geode';
  return new WorldSampler(config.seed ^ (frost ? 70531n : geode ? 37847n : 0n),
    frost ? 'islands' : geode ? 'mountains' : config.worldType, config.generationVersion, config.region);
}
