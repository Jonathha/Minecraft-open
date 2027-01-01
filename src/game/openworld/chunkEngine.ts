/**
 * High-Performance Zero-Stutter Chunk Engine Orchestrator
 */

import * as THREE from 'three';
import { OWBlock, isLiquidOW, isSolidOW } from './blocks';
import { WORLD_HEIGHT, WorldSampler } from './biomes';
import { OpenWorldAtlasBundle } from './textureAtlas';
import { CHUNK_HEIGHT, CHUNK_SIZE } from './chunkMeshBuilder';
import { createChunkSyncOp, readBlock, readWaterLevel, rebuildChunkMeshOp, writeBlock } from './chunk/chunkBlockOps';
import { ChunkDeltaStore } from './chunk/chunkDeltaIndex';
import { computeWaterFlowVector } from './chunk/chunkFlowVector';
import { disposeChunkMeshes } from './chunk/chunkMeshApply';
import { raycastVoxels } from './chunk/chunkRaycast';
import { refreshChunkCenter, stepStreamingQueues, type StreamingContext } from './chunk/chunkStreaming';
import { ChunkData, OWBlockHit, chunkKey } from './chunk/chunkTypes';
import { WorldDevices } from './manager/owDevices';
import { ChunkWorkerBridge } from './chunk/chunkWorkerBridge';

export { CHUNK_SIZE, CHUNK_HEIGHT, WORLD_HEIGHT, chunkKey, type ChunkData, type OWBlockHit };

export class OpenWorldChunks {
  public readonly sampler: WorldSampler;
  public readonly atlas: OpenWorldAtlasBundle;
  public readonly sceneGroup = new THREE.Group();
  public readonly chunks = new Map<string, ChunkData>();
  private readonly deltaStore = new ChunkDeltaStore();
  private readonly bridge = new ChunkWorkerBridge();
  private readonly ctx: StreamingContext;
  private lastCenterCx = Number.POSITIVE_INFINITY;
  private lastCenterCz = Number.POSITIVE_INFINITY;

  constructor(sampler: WorldSampler, atlas: OpenWorldAtlasBundle, renderDistance = 5) {
    this.sampler = sampler;
    this.atlas = atlas;
    this.bridge.init(sampler);
    this.ctx = {
      chunks: this.chunks, sceneGroup: this.sceneGroup, atlas,
      deltaStore: this.deltaStore, bridge: this.bridge,
      requestQueue: [], dirtyQueue: new Set(),
      renderDistance: Math.max(3, Math.min(8, renderDistance)),
      createChunkSync: (cx, cz) => createChunkSyncOp(this.chunks, this.sceneGroup, this.sampler, this.deltaStore, cx, cz),
      rebuildChunkMesh: (c) => this.rebuildChunkMesh(c),
    };
  }

  public get deltas() { return this.deltaStore.deltas; }
  public getRenderDistance() { return this.ctx.renderDistance; }
  public onRemoveChest?: (x:number, y:number, z:number) => void;
  public onEdit?: (edit: number[]) => void;
  public remoteEdit([x,y,z,b,level]: number[]) {
    if (this.isChunkLoadedAtWorld(x,z)) {
      writeBlock(this.chunks, this.deltaStore, this.bridge, this.ctx.dirtyQueue, c => this.rebuildChunkMesh(c),
        x,y,z,b,true,level,false);
    } else {
      this.deltaStore.record(x,y,z,b,level);
      this.bridge.postSetBlock(Math.floor(x/16),Math.floor(z/16),x&15,y,z&15,b,level);
    }
    this.devices.track([x,y,z].join(','), b);
  }

  public readonly devices = new WorldDevices();
  public loadDeltas(entries: Array<[string, number]>) {
    this.deltaStore.load(entries);
    for (const [key, value] of entries) this.devices.track(key, value & 255);
  }
  public exportDeltas() { return this.deltaStore.export(); }

  public setRenderDistance(rd: number) {
    const next = Math.max(3, Math.min(8, Math.round(rd)));
    if (next === this.ctx.renderDistance) return;
    this.ctx.renderDistance = next;
    this.lastCenterCx = Number.POSITIVE_INFINITY;
    this.lastCenterCz = Number.POSITIVE_INFINITY;
  }

  public getBlock(bx: number, by: number, bz: number): OWBlock {
    return readBlock(this.chunks, this.deltaStore, bx, by, bz);
  }

  public getWaterLevel(bx: number, by: number, bz: number): number {
    return readWaterLevel(this.chunks, bx, by, bz);
  }

  public getBlockAtWorld(wx: number, wy: number, wz: number): OWBlock {
    return this.getBlock(Math.floor(wx + 0.5), Math.floor(wy + 0.5), Math.floor(wz + 0.5));
  }

  public isChunkLoadedAtWorld(wx: number, wz: number): boolean {
    const bx = Math.floor(wx + 0.5), bz = Math.floor(wz + 0.5);
    return this.chunks.has(chunkKey(Math.floor(bx / CHUNK_SIZE), Math.floor(bz / CHUNK_SIZE)));
  }

  public isSolid(bx: number, by: number, bz: number) { return isSolidOW(this.getBlock(bx, by, bz)); }
  public isLiquid(bx: number, by: number, bz: number) { return isLiquidOW(this.getBlock(bx, by, bz)); }

  public getWaterFlowVector(bx: number, by: number, bz: number) {
    return computeWaterFlowVector(bx, by, bz, (x, y, z) => this.getBlock(x, y, z), (x, y, z) => this.getWaterLevel(x, y, z));
  }

  public setBlock(wx: number, wy: number, wz: number, type: OWBlock, recordDelta = true, waterLevel = 0, immediateMesh = true): boolean {
    const wasChest = this.getBlock(wx, wy, wz) === OWBlock.CHEST;
    const changed = writeBlock(this.chunks, this.deltaStore, this.bridge, this.ctx.dirtyQueue, (c) => this.rebuildChunkMesh(c), wx, wy, wz, type, recordDelta, waterLevel, immediateMesh);
    if (changed) this.devices.track([Math.floor(wx), Math.floor(wy), Math.floor(wz)].join(','), type);
    if (changed && wasChest && type !== OWBlock.CHEST) this.onRemoveChest?.(wx,wy,wz);
    if (changed && recordDelta) this.onEdit?.([Math.floor(wx),Math.floor(wy),Math.floor(wz),type,waterLevel]);
    return changed;
  }

  public ensureSpawnArea(spawnX: number, spawnZ: number, radius = 2) {
    const scx = Math.floor(spawnX / CHUNK_SIZE), scz = Math.floor(spawnZ / CHUNK_SIZE);
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) createChunkSyncOp(this.chunks, this.sceneGroup, this.sampler, this.deltaStore, scx + dx, scz + dz);
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      const c = this.chunks.get(chunkKey(scx + dx, scz + dz)); if (c) this.rebuildChunkMesh(c);
    }
    this.lastCenterCx = Number.POSITIVE_INFINITY;
  }

  public updateStreaming(playerX: number, playerZ: number, frameBudgetMs = 3.2) {
    const ccx = Math.floor(playerX / CHUNK_SIZE), ccz = Math.floor(playerZ / CHUNK_SIZE);
    if (ccx !== this.lastCenterCx || ccz !== this.lastCenterCz) {
      this.lastCenterCx = ccx; this.lastCenterCz = ccz;
      refreshChunkCenter(this.ctx, ccx, ccz);
    }
    stepStreamingQueues(this.ctx, ccx, ccz, frameBudgetMs);
  }

  public rebuildChunkMesh(chunk: ChunkData) {
    rebuildChunkMeshOp(this.chunks, this.deltaStore, this.atlas, chunk);
  }

  public raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance = 6): OWBlockHit | null {
    return raycastVoxels(origin, dir, maxDistance, (x, y, z) =>
      this.isChunkLoadedAtWorld(x, z) ? this.getBlock(x, y, z) : OWBlock.AIR);
  }

  public disposeAll() {
    for (const chunk of this.chunks.values()) disposeChunkMeshes(chunk, this.sceneGroup);
    this.chunks.clear(); this.ctx.requestQueue = []; this.ctx.dirtyQueue.clear();
    this.lastCenterCx = Number.POSITIVE_INFINITY; this.lastCenterCz = Number.POSITIVE_INFINITY;
    this.bridge.terminate();
  }
}
