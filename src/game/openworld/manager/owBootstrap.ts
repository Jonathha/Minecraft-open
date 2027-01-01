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
    renderDistance: s?.renderDistance ?? options.renderDistance ?? 5,
    createdAt: s?.createdAt ?? Date.now(),
    lastPlayedAt: Date.now(),
  };
  const atlas = getOpenWorldAtlas();
  const sampler = new WorldSampler(config.seed, config.worldType);
  const chunks = new OpenWorldChunks(sampler, atlas, config.renderDistance);
  if (s?.deltas?.length) chunks.loadDeltas(s.deltas);
  const sp = sampler.findSpawnPoint();
  const hotbar = Array.isArray(s?.hotbar) && s.hotbar.length === 9
    ? s.hotbar.map((it) => (it ? { ...it } : null))
    : getInitialHotbar(config.mode);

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
