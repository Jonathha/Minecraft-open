/**
 * Open World IndexedDB Save Serializer
 */

import * as THREE from 'three';
import { OWSlotItem } from '../blocks';
import { OpenWorldChunks } from '../chunkEngine';
import { OpenWorldConfig } from '../seedRng';
import { SavedOpenWorld, saveWorldToDB } from '../worldStorage';

export async function persistOpenWorld(
  config: OpenWorldConfig,
  chunks: OpenWorldChunks,
  position: THREE.Vector3,
  yaw: number,
  pitch: number,
  health: number,
  timeOfDay: number,
  hotbar: (OWSlotItem | null)[]
): Promise<boolean> {
  const saved: SavedOpenWorld = {
    id: config.id,
    name: config.name,
    seedInput: config.seedInput,
    seedString: config.seed.toString(),
    mode: config.mode,
    worldType: config.worldType,
    renderDistance: config.renderDistance,
    createdAt: config.createdAt,
    lastPlayedAt: Date.now(),
    playerPos: { x: position.x, y: position.y, z: position.z },
    yaw,
    pitch,
    health,
    timeOfDay,
    hotbar: hotbar.map((it) => (it ? { ...it } : null)),
    deltas: chunks.exportDeltas(),
  };
  return saveWorldToDB(saved);
}
