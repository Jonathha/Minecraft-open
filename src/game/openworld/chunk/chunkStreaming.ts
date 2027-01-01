/**
 * Budgeted Non-Blocking Chunk Streaming & Deferred Dirty Border Queue
 */

import * as THREE from 'three';
import { OpenWorldAtlasBundle } from '../textureAtlas';
import { CHUNK_SIZE } from './chunkBuffers';
import { ChunkDeltaStore } from './chunkDeltaIndex';
import { applyMeshBuffers, disposeChunkMeshes } from './chunkMeshApply';
import { ChunkData, chunkKey } from './chunkTypes';
import { ChunkWorkerBridge } from './chunkWorkerBridge';

export interface StreamingContext {
  chunks: Map<string, ChunkData>;
  sceneGroup: THREE.Group;
  atlas: OpenWorldAtlasBundle;
  deltaStore: ChunkDeltaStore;
  bridge: ChunkWorkerBridge;
  requestQueue: Array<{ cx: number; cz: number; distSq: number }>;
  dirtyQueue: Set<string>;
  renderDistance: number;
  createChunkSync: (cx: number, cz: number) => ChunkData;
  rebuildChunkMesh: (chunk: ChunkData) => void;
}

const NB_OFFSETS: Array<[number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
];

function markNeighborsDirty(ctx: StreamingContext, cx: number, cz: number) {
  for (const [dx, dz] of NB_OFFSETS) {
    const k = chunkKey(cx + dx, cz + dz);
    const neighbor = ctx.chunks.get(k);
    if (neighbor) {
      neighbor.dirty = true;
      ctx.dirtyQueue.add(k);
    }
  }
}

export function refreshChunkCenter(ctx: StreamingContext, ccx: number, ccz: number) {
  const rd = ctx.renderDistance;
  const maxKeep = rd + 1;
  for (const [k, chunk] of ctx.chunks) {
    if (Math.abs(chunk.cx - ccx) > maxKeep || Math.abs(chunk.cz - ccz) > maxKeep) {
      disposeChunkMeshes(chunk, ctx.sceneGroup);
      ctx.chunks.delete(k);
      ctx.dirtyQueue.delete(k);
      ctx.bridge.postUnload(chunk.cx, chunk.cz);
      markNeighborsDirty(ctx, chunk.cx, chunk.cz);
    }
  }

  ctx.requestQueue = [];
  for (let dz = -rd; dz <= rd; dz++) {
    for (let dx = -rd; dx <= rd; dx++) {
      if (dx * dx + dz * dz > rd * rd + 1) continue;
      const cx = ccx + dx;
      const cz = ccz + dz;
      const k = chunkKey(cx, cz);
      if (!ctx.chunks.has(k) && !ctx.bridge.inFlight.has(k)) {
        ctx.requestQueue.push({ cx, cz, distSq: dx * dx + dz * dz });
      }
    }
  }
  ctx.requestQueue.sort((a, b) => a.distSq - b.distSq);
}

export function stepStreamingQueues(ctx: StreamingContext, ccx: number, ccz: number, frameBudgetMs: number) {
  const startMs = performance.now();
  const rd = ctx.renderDistance;

  if (ctx.bridge.ready) {
    while (ctx.bridge.inFlight.size < 4 && ctx.requestQueue.length > 0) {
      const next = ctx.requestQueue.shift()!;
      const k = chunkKey(next.cx, next.cz);
      if (!ctx.chunks.has(k) && !ctx.bridge.inFlight.has(k)) {
        ctx.bridge.postGenerate(next.cx, next.cz, ctx.deltaStore.getForChunk(next.cx, next.cz));
      }
    }

    let uploaded = 0;
    while (uploaded < 2 && ctx.bridge.completedQueue.length > 0) {
      const msg = ctx.bridge.completedQueue.shift()!;
      const k = chunkKey(msg.cx, msg.cz);
      if (Math.abs(msg.cx - ccx) > rd + 1 || Math.abs(msg.cz - ccz) > rd + 1) {
        ctx.bridge.postUnload(msg.cx, msg.cz);
        continue;
      }
      if (ctx.chunks.has(k)) continue;

      const group = new THREE.Group();
      group.position.set(msg.cx * CHUNK_SIZE, 0, msg.cz * CHUNK_SIZE);
      ctx.sceneGroup.add(group);
      const chunk: ChunkData = {
        cx: msg.cx, cz: msg.cz, key: k,
        blocks: msg.blocks, waterLevel: msg.waterLevel,
        grassTint: msg.grassTint, foliageTint: msg.foliageTint,
        group, opaqueMesh: null, cutoutMesh: null, waterMesh: null, dirty: false,
      };
      applyMeshBuffers(chunk, msg.mesh, ctx.atlas);
      if (msg.editRevision !== ctx.bridge.editRevision) {
        for (const [idx,packed] of ctx.deltaStore.getForChunk(msg.cx,msg.cz) ?? []) {
          chunk.blocks[idx] = packed & 255;
          chunk.waterLevel[idx] = packed >> 8;
        }
      }
      ctx.chunks.set(k, chunk);

      markNeighborsDirty(ctx, msg.cx, msg.cz);
      // Worker cache and main-thread streaming can differ (notably sync
      // spawn chunks). Correct this chunk too, only if its mesh snapshot
      // disagrees with the loaded neighbors or edits occurred meanwhile.
      const neighborKeys = new Set(msg.meshNeighborKeys);
      const mismatchedNeighbors = NB_OFFSETS.some(([dx, dz]) => {
        const nk = chunkKey(msg.cx + dx, msg.cz + dz);
        return ctx.chunks.has(nk) !== neighborKeys.has(nk);
      });
      if (mismatchedNeighbors || msg.editRevision !== ctx.bridge.editRevision) {
        chunk.dirty = true;
        ctx.dirtyQueue.add(k);
      }
      uploaded++;
      if (performance.now() - startMs >= frameBudgetMs) break;
    }
  } else if (ctx.requestQueue.length > 0) {
    const next = ctx.requestQueue.shift()!;
    if (!ctx.chunks.has(chunkKey(next.cx, next.cz))) {
      const chunk = ctx.createChunkSync(next.cx, next.cz);
      ctx.rebuildChunkMesh(chunk);
      markNeighborsDirty(ctx, next.cx, next.cz);
    }
  }

  if (ctx.dirtyQueue.size > 0 && performance.now() - startMs < frameBudgetMs) {
    let rebuilt = 0;
    for (const k of ctx.dirtyQueue) {
      ctx.dirtyQueue.delete(k);
      const c = ctx.chunks.get(k);
      if (c && c.dirty) {
        ctx.rebuildChunkMesh(c);
        rebuilt++;
        if (rebuilt >= 2 || performance.now() - startMs >= frameBudgetMs) break;
      }
    }
  }
}
