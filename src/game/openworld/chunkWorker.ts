/**
 * Dedicated Chunk Generation & Meshing Web Worker
 *
 * Offloads all 3D cave noise, ore generation, tree placement, face culling,
 * vertex AO, and sloped water geometry off the main thread. Transfers typed
 * arrays back with zero-copy Transferables so moving across chunks never stutters.
 */

import { OWBlock } from './blocks';
import { WorldSampler } from './biomes';
import { OpenWorldConfig } from './seedRng';
import {
  CHUNK_SIZE,
  CHUNK_HEIGHT,
  buildChunkMeshBuffers,
  generateChunkPayload,
  localIdx,
} from './chunkMeshBuilder';

interface CachedChunk {
  blocks: Uint8Array;
  waterLevel: Uint8Array;
  grassTint: Uint8Array;
  foliageTint: Uint8Array;
}

type WorkerRequest =
  | { type: 'init'; seedString: string; worldType: OpenWorldConfig['worldType']; generationVersion: 1 | 2 | 3; region: OpenWorldConfig['region'] }
  | { type: 'generate'; cx: number; cz: number; deltas?: Array<[number, number]>; editRevision: number }
  | { type: 'setBlock'; cx: number; cz: number; lx: number; y: number; lz: number; block: number; waterLevel: number }
  | { type: 'unload'; cx: number; cz: number }
  | { type: 'reset' };

let sampler: WorldSampler | null = null;
const cache = new Map<string, CachedChunk>();

function key(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function getNeighborSampler(cx: number, cz: number, self: CachedChunk) {
  const sampleBlock = (lx: number, y: number, lz: number): OWBlock => {
    if (y < 0) return OWBlock.BEDROCK;
    if (y >= CHUNK_HEIGHT) return OWBlock.AIR;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
      return self.blocks[localIdx(lx, y, lz)] as OWBlock;
    }
    const wx = cx * CHUNK_SIZE + lx;
    const wz = cz * CHUNK_SIZE + lz;
    const ncx = Math.floor(wx / CHUNK_SIZE);
    const ncz = Math.floor(wz / CHUNK_SIZE);
    const nb = cache.get(key(ncx, ncz));
    if (!nb) return OWBlock.AIR;
    return nb.blocks[localIdx(wx - ncx * CHUNK_SIZE, y, wz - ncz * CHUNK_SIZE)] as OWBlock;
  };

  const sampleWaterLevel = (lx: number, y: number, lz: number): number => {
    if (y < 0 || y >= CHUNK_HEIGHT) return 0;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
      return self.waterLevel[localIdx(lx, y, lz)];
    }
    const wx = cx * CHUNK_SIZE + lx;
    const wz = cz * CHUNK_SIZE + lz;
    const ncx = Math.floor(wx / CHUNK_SIZE);
    const ncz = Math.floor(wz / CHUNK_SIZE);
    const nb = cache.get(key(ncx, ncz));
    if (!nb) return 0;
    return nb.waterLevel[localIdx(wx - ncx * CHUNK_SIZE, y, wz - ncz * CHUNK_SIZE)];
  };

  return { sampleBlock, sampleWaterLevel };
}

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    sampler = new WorldSampler(BigInt(msg.seedString), msg.worldType, msg.generationVersion, msg.region);
    cache.clear();
    return;
  }
  if (msg.type === 'reset') {
    cache.clear();
    return;
  }
  if (msg.type === 'unload') {
    cache.delete(key(msg.cx, msg.cz));
    return;
  }
  if (msg.type === 'setBlock') {
    const c = cache.get(key(msg.cx, msg.cz));
    if (c && msg.y >= 0 && msg.y < CHUNK_HEIGHT) {
      const i = localIdx(msg.lx, msg.y, msg.lz);
      c.blocks[i] = msg.block;
      c.waterLevel[i] = msg.waterLevel;
    }
    return;
  }
  if (msg.type === 'generate' && sampler) {
    const k = key(msg.cx, msg.cz);
    let c = cache.get(k);
    if (!c) {
      c = generateChunkPayload(sampler, msg.cx, msg.cz, msg.deltas);
      cache.set(k, c);
    }
    const meshNeighborKeys: string[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const neighbor = key(msg.cx + dx, msg.cz + dz);
      if (cache.has(neighbor)) meshNeighborKeys.push(neighbor);
    }
    const { sampleBlock, sampleWaterLevel } = getNeighborSampler(msg.cx, msg.cz, c);
    const mesh = buildChunkMeshBuffers(
      c.blocks,
      c.waterLevel,
      c.grassTint,
      c.foliageTint,
      sampleBlock,
      sampleWaterLevel
    );

    // Clone voxel payload slices for transfer so worker keeps its cache intact
    const blocksCopy = c.blocks.slice();
    const waterCopy = c.waterLevel.slice();
    const grassCopy = c.grassTint.slice();
    const foliageCopy = c.foliageTint.slice();

    const transferList: Transferable[] = [
      blocksCopy.buffer,
      waterCopy.buffer,
      grassCopy.buffer,
      foliageCopy.buffer,
      mesh.opaque.pos.buffer,
      mesh.opaque.norm.buffer,
      mesh.opaque.uv.buffer,
      mesh.opaque.col.buffer,
      mesh.opaque.idx.buffer,
      mesh.cutout.pos.buffer,
      mesh.cutout.norm.buffer,
      mesh.cutout.uv.buffer,
      mesh.cutout.col.buffer,
      mesh.cutout.idx.buffer,
      mesh.water.pos.buffer,
      mesh.water.norm.buffer,
      mesh.water.uv.buffer,
      mesh.water.col.buffer,
      mesh.water.idx.buffer,
    ];

    (self as unknown as Worker).postMessage(
      {
        type: 'chunkReady',
        cx: msg.cx,
        cz: msg.cz,
        blocks: blocksCopy,
        waterLevel: waterCopy,
        grassTint: grassCopy,
        foliageTint: foliageCopy,
        mesh,
        meshNeighborKeys,
        editRevision: msg.editRevision,
      },
      transferList
    );
  }
};
