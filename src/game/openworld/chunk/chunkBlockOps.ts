/**
 * Chunk Voxel Read/Write, Sync Creation & Mesh Rebuild Operations
 */

import * as THREE from 'three';
import { OWBlock } from '../blocks';
import { WorldSampler } from '../biomes';
import { OpenWorldAtlasBundle } from '../textureAtlas';
import { CHUNK_HEIGHT, CHUNK_SIZE, buildChunkMeshBuffers, generateChunkPayload, localIdx } from '../chunkMeshBuilder';
import { ChunkDeltaStore } from './chunkDeltaIndex';
import { applyMeshBuffers } from './chunkMeshApply';
import { ChunkData, chunkKey } from './chunkTypes';
import { ChunkWorkerBridge } from './chunkWorkerBridge';

export function readBlock(chunks: Map<string, ChunkData>, deltaStore: ChunkDeltaStore, bx: number, by: number, bz: number): OWBlock {
  const y = Math.floor(by);
  if (y < 0 || y >= CHUNK_HEIGHT) return OWBlock.AIR;
  const x = Math.floor(bx), z = Math.floor(bz);
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
  const chunk = chunks.get(chunkKey(cx, cz));
  if (!chunk) {
    const d = deltaStore.deltas.get(`${x},${y},${z}`);
    return (d !== undefined ? d : OWBlock.AIR) as OWBlock;
  }
  return chunk.blocks[localIdx(x - cx * CHUNK_SIZE, y, z - cz * CHUNK_SIZE)] as OWBlock;
}

export function readWaterLevel(chunks: Map<string, ChunkData>, bx: number, by: number, bz: number): number {
  const y = Math.floor(by);
  if (y < 0 || y >= CHUNK_HEIGHT) return 0;
  const x = Math.floor(bx), z = Math.floor(bz);
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
  const chunk = chunks.get(chunkKey(cx, cz));
  return chunk ? chunk.waterLevel[localIdx(x - cx * CHUNK_SIZE, y, z - cz * CHUNK_SIZE)] : 0;
}

export function writeBlock(
  chunks: Map<string, ChunkData>,
  deltaStore: ChunkDeltaStore,
  bridge: ChunkWorkerBridge,
  dirtyQueue: Set<string>,
  rebuildMesh: (c: ChunkData) => void,
  wx: number, wy: number, wz: number,
  type: OWBlock, recordDelta: boolean, waterLevel: number, immediateMesh: boolean
): boolean {
  const x = Math.floor(wx), y = Math.floor(wy), z = Math.floor(wz);
  if (y < 0 || y >= CHUNK_HEIGHT) return false;
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
  const ck = chunkKey(cx, cz), chunk = chunks.get(ck);
  if (!chunk) return false;
  const lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE, i = localIdx(lx, y, lz);
  const wl = type === OWBlock.WATER ? Math.max(0, Math.min(8, waterLevel)) : 0;
  if (chunk.blocks[i] === type && chunk.waterLevel[i] === wl) return false;
  chunk.blocks[i] = type; chunk.waterLevel[i] = wl;
  if (recordDelta) deltaStore.record(x, y, z, type, wl);
  bridge.postSetBlock(cx, cz, lx, y, lz, type, wl);
  if (immediateMesh) rebuildMesh(chunk); else { chunk.dirty = true; dirtyQueue.add(ck); }
  const markNb = (ncx: number, ncz: number) => {
    const nk = chunkKey(ncx, ncz), nb = chunks.get(nk);
    if (!nb) return;
    if (immediateMesh) rebuildMesh(nb); else { nb.dirty = true; dirtyQueue.add(nk); }
  };
  const dx = lx === 0 ? -1 : lx === CHUNK_SIZE - 1 ? 1 : 0;
  const dz = lz === 0 ? -1 : lz === CHUNK_SIZE - 1 ? 1 : 0;
  if (dx) markNb(cx + dx, cz);
  if (dz) markNb(cx, cz + dz);
  // Corner AO and sloped water sample diagonally adjacent voxels too.
  if (dx && dz) markNb(cx + dx, cz + dz);
  return true;
}

export function createChunkSyncOp(
  chunks: Map<string, ChunkData>,
  sceneGroup: THREE.Group,
  sampler: WorldSampler,
  deltaStore: ChunkDeltaStore,
  cx: number, cz: number
): ChunkData {
  const k = chunkKey(cx, cz), existing = chunks.get(k);
  if (existing) return existing;
  const p = generateChunkPayload(sampler, cx, cz, deltaStore.getForChunk(cx, cz));
  const group = new THREE.Group();
  group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
  sceneGroup.add(group);
  const chunk: ChunkData = {
    cx, cz, key: k, blocks: p.blocks, waterLevel: p.waterLevel,
    grassTint: p.grassTint, foliageTint: p.foliageTint,
    group, opaqueMesh: null, cutoutMesh: null, waterMesh: null, dirty: true,
  };
  chunks.set(k, chunk);
  return chunk;
}

export function rebuildChunkMeshOp(
  chunks: Map<string, ChunkData>,
  deltaStore: ChunkDeltaStore,
  atlas: OpenWorldAtlasBundle,
  chunk: ChunkData
) {
  chunk.dirty = false;
  const buf = buildChunkMeshBuffers(
    chunk.blocks, chunk.waterLevel, chunk.grassTint, chunk.foliageTint,
    (lx, y, lz) => (y < 0 ? OWBlock.BEDROCK : y >= CHUNK_HEIGHT ? OWBlock.AIR : readBlock(chunks, deltaStore, chunk.cx * CHUNK_SIZE + lx, y, chunk.cz * CHUNK_SIZE + lz)),
    (lx, y, lz) => (y < 0 || y >= CHUNK_HEIGHT ? 0 : readWaterLevel(chunks, chunk.cx * CHUNK_SIZE + lx, y, chunk.cz * CHUNK_SIZE + lz))
  );
  applyMeshBuffers(chunk, buf, atlas);
}
