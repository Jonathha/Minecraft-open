/**
 * Open World IndexedDB Save Serializer
 */

import * as THREE from 'three';
import { OWSlotItem } from '../blocks';
import { OpenWorldChunks } from '../chunkEngine';
import { OpenWorldConfig } from '../seedRng';
import { SavedOpenWorld, saveWorldToDB } from '../worldStorage';

export function snapshotWorld(
  config: OpenWorldConfig,
  chunks: OpenWorldChunks,
  position: THREE.Vector3,
  yaw: number,
  pitch: number,
  health: number,
  timeOfDay: number,
  hotbar: (OWSlotItem | null)[],
  stats?: SavedOpenWorld['stats'],
  lostItems?: SavedOpenWorld['lostItems'],
  dayNumber = 1,
  equipment: (OWSlotItem | null)[] = [],
  bed?: SavedOpenWorld['bed'],
  regions?: SavedOpenWorld['regions'],
  chests?: SavedOpenWorld['chests']
): SavedOpenWorld {
  const saved: SavedOpenWorld = {
    region: config.region, regions, chests: structuredClone(chests), crops: chunks.devices.cropAges(),
    id: config.id,
    name: config.name,
    seedInput: config.seedInput,
    seedString: config.seed.toString(),
    mode: config.mode,
    worldType: config.worldType,
    generationVersion: config.generationVersion,
    renderDistance: config.renderDistance,
    createdAt: config.createdAt,
    lastPlayedAt: Date.now(),
    playerPos: { x: position.x, y: position.y, z: position.z },
    yaw,
    pitch,
    health,
    stats: stats && { ...stats },
    lostItems: lostItems?.map((bag) => ({ ...bag, items: bag.items.map((item) => ({ ...item })) })),
    timeOfDay,
    dayNumber,
    bed,
    equipment: equipment.map(item => item && { ...item }),
    hotbar: hotbar.slice(0, 9).map((it) => (it ? { ...it } : null)),
    backpack: hotbar.slice(9).map((it) => (it ? { ...it } : null)),
    deltas: chunks.exportDeltas(),
  };
  return saved;
}

export function persistOpenWorld(...args: Parameters<typeof snapshotWorld>) {
  return saveWorldToDB(snapshotWorld(...args));
}
