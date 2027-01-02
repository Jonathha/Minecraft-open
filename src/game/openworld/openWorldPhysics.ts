/**
 * Open World Physics Engine (Minecraft Java Edition Rules)
 *
 * - Fluid simulation (water spread up to 7 blocks, falling level 8, infinite
 *   2x2/2x1 source creation, drying/receding when source removed, washing away
 *   flora, 5-tick = 0.25s cadence, capped work/tick for zero lag)
 * - Gravity-affected falling blocks (Sand & Gravel: -0.04 blk/tick², drag 0.98)
 * - Dropped item entities (gravity, drag, bounce, water buoyancy + current
 *   carrying, spinning mini textured cubes, magnetic pickup into hotbar)
 * - Support-block validation cascade for flora, reeds, and cacti
 */

import * as THREE from 'three';
import {
  OWBlock,
  OW_BLOCK_META,
  isGravityOW,
  isLiquidOW,
  isSolidOW,
  isWaterBreakableOW,
  needsSupportOW,
} from './blocks';
import type { LostItems } from './worldStorage';
import type { OWSlotItem } from './blocks';
import { WORLD_HEIGHT } from './biomes';
import { OpenWorldChunks } from './chunkEngine';
import { OpenWorldAtlasBundle, getFaceTile, getTileUV, isTileBiomeTinted } from './textureAtlas';

const WATER_TICK_INTERVAL = 0.25; // 5 Minecraft game ticks (20 TPS)
const MAX_WATER_UPDATES_PER_TICK = 64;
const GRAVITY_PER_SEC2 = 16.0; // -0.04 blocks/tick² * 400 ticks²/s²
const TERMINAL_FALL_SPEED = 39.2; // -1.96 blocks/tick * 20 ticks/s
const MAX_DROPPED_ITEMS = 120;
const ITEM_LIFETIME_SEC = 300; // 5 minutes matching Minecraft

interface FallingBlock {
  block: OWBlock;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

interface DroppedItem {
  block: OWBlock;
  count: number;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  pickupDelay: number;
  spinPhase: number;
}

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function parsePosKey(k: string): [number, number, number] {
  const p = k.split(',');
  return [Number(p[0]), Number(p[1]), Number(p[2])];
}

/** Builds a textured 6-face unit cube geometry mapped cleanly to the modern 1.20.4 atlas. */
function buildBlockCubeGeometry(block: OWBlock, size: number): THREE.BufferGeometry {
  const half = size * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];

  const faces: Array<{ n: [number, number, number]; corners: Array<[number, number, number]>; shade: number }> = [
    { n: [1, 0, 0], corners: [[half, -half, half], [half, -half, -half], [half, half, -half], [half, half, half]], shade: 0.78 },
    { n: [-1, 0, 0], corners: [[-half, -half, -half], [-half, -half, half], [-half, half, half], [-half, half, -half]], shade: 0.78 },
    { n: [0, 1, 0], corners: [[-half, half, half], [half, half, half], [half, half, -half], [-half, half, -half]], shade: 1.0 },
    { n: [0, -1, 0], corners: [[-half, -half, -half], [half, -half, -half], [half, -half, half], [-half, -half, half]], shade: 0.58 },
    { n: [0, 0, 1], corners: [[-half, -half, half], [half, -half, half], [half, half, half], [-half, half, half]], shade: 0.86 },
    { n: [0, 0, -1], corners: [[half, -half, -half], [-half, -half, -half], [-half, half, -half], [half, half, -half]], shade: 0.86 },
  ];

  for (let f = 0; f < 6; f++) {
    const face = faces[f];
    const t = getFaceTile(block, f);
    const tileUv = getTileUV(t);
    const tint = isTileBiomeTinted(block, f);
    let r = 1, g = 1, b = 1;
    if (tint === 'grass') { r = 0.25; g = 0.54; b = 0.11; }
    else if (tint === 'foliage') { r = 0.18; g = 0.45; b = 0.08; }
    else if (tint === 'spruce') { r = 0.12; g = 0.32; b = 0.12; }

    const baseV = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      pos.push(face.corners[i][0], face.corners[i][1], face.corners[i][2]);
      norm.push(face.n[0], face.n[1], face.n[2]);
      col.push(r * face.shade, g * face.shade, b * face.shade);
    }
    uv.push(tileUv.u0, tileUv.v0, tileUv.u1, tileUv.v0, tileUv.u1, tileUv.v1, tileUv.u0, tileUv.v1);
    idx.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

export class OpenWorldPhysics {
  public readonly group = new THREE.Group();
  private waterQueue = new Set<string>();
  private waterTickTimer = 0;
  private fallingBlocks: FallingBlock[] = [];
  private droppedItems: DroppedItem[] = [];
  private geoCacheFull = new Map<OWBlock, THREE.BufferGeometry>();
  private geoCacheDrop = new Map<OWBlock, THREE.BufferGeometry>();
  private atlas: OpenWorldAtlasBundle | null = null;

  public bindAtlas(atlas: OpenWorldAtlasBundle) {
    this.atlas = atlas;
  }

  private bags = new Map<LostItems, THREE.Mesh>();

  public addBag(bag: LostItems) {
    if (!this.atlas || !bag.items.length) return;
    const mesh = new THREE.Mesh(this.getGeo(OWBlock.WORKBENCH, false), this.atlas.opaqueMaterial);
    mesh.position.set(bag.x, bag.y + 0.35, bag.z);
    mesh.scale.setScalar(1.7);
    this.group.add(mesh);
    this.bags.set(bag, mesh);
  }

  public savedBags() { return Array.from(this.bags.keys()); }

  public collectBags(position: THREE.Vector3, slots: (OWSlotItem | null)[]) {
    let collected = false;
    for (const [bag, mesh] of this.bags) {
      if (position.distanceToSquared(mesh.position) > 2.25) continue;
      while (bag.items.length) {
        const next = bag.items[0];
        if (next.kind !== 'tool') {
          for (let i = 0; i < slots.length && next.count > 0; i++) {
            const existing = slots[i];
            if (existing && existing.kind === next.kind && existing.id === next.id && existing.count < 64) {
              const add = Math.min(64 - existing.count, next.count);
              existing.count += add;
              next.count -= add;
              collected = true;
            }
          }
          if (next.count <= 0) {
            bag.items.shift();
            continue;
          }
        }
        const index = slots.indexOf(null);
        if (index < 0) return collected;
        slots[index] = bag.items.shift()!;
        collected = true;
      }
      this.group.remove(mesh);
      this.bags.delete(bag);
    }
    return collected;
  }

  public clear() {
    for (const mesh of this.bags.values()) this.group.remove(mesh);
    this.bags.clear();
    this.waterQueue.clear();
    this.waterTickTimer = 0;
    for (const f of this.fallingBlocks) this.group.remove(f.mesh);
    for (const d of this.droppedItems) this.group.remove(d.mesh);
    this.fallingBlocks = [];
    this.droppedItems = [];
  }

  private getGeo(block: OWBlock, full: boolean): THREE.BufferGeometry {
    const cache = full ? this.geoCacheFull : this.geoCacheDrop;
    let g = cache.get(block);
    if (!g) {
      g = buildBlockCubeGeometry(block, full ? 0.998 : 0.28);
      cache.set(block, g);
    }
    return g;
  }

  /** Schedule fluid updates around (x, y, z) after a player/physics block change. */
  public scheduleWaterAround(x: number, y: number, z: number) {
    const offsets: Array<[number, number, number]> = [
      [0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0],
    ];
    for (const [dx, dy, dz] of offsets) {
      const ny = y + dy;
      if (ny >= 0 && ny < WORLD_HEIGHT) {
        this.waterQueue.add(posKey(x + dx, ny, z + dz));
      }
    }
  }

  /** Spawn a physical dropped item entity (pops up with random velocity). */
  public spawnDrop(chunks: OpenWorldChunks, block: OWBlock, x: number, y: number, z: number, count = 1) {
    if (!this.atlas || block === OWBlock.AIR || block === OWBlock.WATER) return;
    if (this.droppedItems.length >= MAX_DROPPED_ITEMS) {
      const oldest = this.droppedItems.shift();
      if (oldest) this.group.remove(oldest.mesh);
    }
    const mat = OW_BLOCK_META[block]?.leaves || OW_BLOCK_META[block]?.transparent
      ? this.atlas.cutoutMaterial
      : this.atlas.opaqueMaterial;
    const mesh = new THREE.Mesh(this.getGeo(block, false), mat);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.droppedItems.push({
      block,
      count,
      mesh,
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 2.6 + Math.random() * 1.1,
      vz: (Math.random() - 0.5) * 2.2,
      age: 0,
      pickupDelay: 0.32,
      spinPhase: Math.random() * Math.PI * 2,
    });
    void chunks;
  }

  /** Spawn a falling Sand/Gravel entity at integer voxel cell (bx, by, bz). */
  private spawnFalling(chunks: OpenWorldChunks, block: OWBlock, bx: number, by: number, bz: number) {
    if (!this.atlas) return;
    if (!chunks.setBlock(bx, by, bz, OWBlock.AIR, true, 0, false)) return;
    this.scheduleWaterAround(bx, by, bz);
    const mesh = new THREE.Mesh(this.getGeo(block, true), this.atlas.opaqueMaterial);
    mesh.position.set(bx, by, bz);
    this.group.add(mesh);
    this.fallingBlocks.push({
      block,
      mesh,
      x: bx,
      y: by,
      z: bz,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
    });
  }

  /**
   * Call after breaking or placing a block at (bx, by, bz):
   * triggers water flow, falling sand/gravel column cascade, and unsupported flora drops.
   */
  public notifyBlockChanged(chunks: OpenWorldChunks, bx: number, by: number, bz: number, placed: boolean) {
    this.scheduleWaterAround(bx, by, bz);

    // Check if placed block itself is gravity-affected with air/water below
    if (placed) {
      const self = chunks.getBlock(bx, by, bz);
      if (isGravityOW(self) && by > 0 && !isSolidOW(chunks.getBlock(bx, by - 1, bz))) {
        this.spawnFalling(chunks, self, bx, by, bz);
      }
      // Placing a solid block next to a cactus breaks the cactus (MC rule)
      if (isSolidOW(self)) {
        const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dz] of dirs) {
          if (chunks.getBlock(bx + dx, by, bz + dz) === OWBlock.CACTUS) {
            this.popUnsupportedColumn(chunks, bx + dx, by, bz + dz);
          }
        }
      }
    }

    // Cascade upward for sand/gravel and unsupported plants/reeds/cactus
    for (let y = by + 1; y < WORLD_HEIGHT; y++) {
      const above = chunks.getBlock(bx, y, bz);
      if (isGravityOW(above)) {
        const below = chunks.getBlock(bx, y - 1, bz);
        if (!isSolidOW(below)) {
          this.spawnFalling(chunks, above, bx, y, bz);
          continue;
        }
      } else if (needsSupportOW(above)) {
        if (!this.hasValidPlantSupport(chunks, above, bx, y, bz)) {
          this.popUnsupportedColumn(chunks, bx, y, bz);
          continue;
        }
      }
      break;
    }
  }

  private hasValidPlantSupport(chunks: OpenWorldChunks, block: OWBlock, bx: number, by: number, bz: number): boolean {
    if (by <= 0) return false;
    const below = chunks.getBlock(bx, by - 1, bz);
    if (block === OWBlock.CACTUS) {
      if (below !== OWBlock.SAND && below !== OWBlock.CACTUS) return false;
      return (
        !isSolidOW(chunks.getBlock(bx + 1, by, bz)) &&
        !isSolidOW(chunks.getBlock(bx - 1, by, bz)) &&
        !isSolidOW(chunks.getBlock(bx, by, bz + 1)) &&
        !isSolidOW(chunks.getBlock(bx, by, bz - 1))
      );
    }
    if (block === OWBlock.REEDS) {
      return below === OWBlock.GRASS || below === OWBlock.DIRT || below === OWBlock.SAND || below === OWBlock.REEDS;
    }
    return isSolidOW(below);
  }

  private popUnsupportedColumn(chunks: OpenWorldChunks, bx: number, startY: number, bz: number) {
    for (let y = startY; y < WORLD_HEIGHT; y++) {
      const b = chunks.getBlock(bx, y, bz);
      if (!needsSupportOW(b)) break;
      chunks.setBlock(bx, y, bz, OWBlock.AIR, true, 0, false);
      this.spawnDrop(chunks, OW_BLOCK_META[b]?.drops ?? b, bx, y, bz, 1);
      this.scheduleWaterAround(bx, y, bz);
    }
  }

  /** Step water flow ticks, falling blocks, and dropped items. */
  public update(
    dt: number,
    chunks: OpenWorldChunks,
    playerPos: THREE.Vector3,
    onPickup: (block: OWBlock, count: number) => boolean
  ) {
    // 1. Water flow simulation (exact 5-tick = 0.25s interval)
    if (this.waterQueue.size > 0) {
      this.waterTickTimer += dt;
      if (this.waterTickTimer >= WATER_TICK_INTERVAL) {
        this.waterTickTimer -= WATER_TICK_INTERVAL;
        this.stepWaterSimulation(chunks);
      }
    }

    const dragFactor = Math.pow(0.98, dt * 20);
    const groundFriction = Math.pow(0.6, dt * 20);

    // 2. Falling sand/gravel physics (-0.04 blk/tick², drag 0.98, water current)
    for (let i = this.fallingBlocks.length - 1; i >= 0; i--) {
      const f = this.fallingBlocks[i];
      f.age += dt;
      f.vy = Math.max(-TERMINAL_FALL_SPEED, f.vy - GRAVITY_PER_SEC2 * dt);

      const bx = Math.floor(f.x + 0.5);
      const by = Math.floor(f.y + 0.5);
      const bz = Math.floor(f.z + 0.5);
      if (chunks.isLiquid(bx, by, bz)) {
        const flow = chunks.getWaterFlowVector(bx, by, bz);
        f.vx += flow.x * flow.strength * 2.4 * dt;
        f.vz += flow.z * flow.strength * 2.4 * dt;
        f.vy *= 0.94;
      }

      f.vx *= dragFactor;
      f.vz *= dragFactor;
      f.vy *= dragFactor;

      const nx = f.x + f.vx * dt;
      const nz = f.z + f.vz * dt;
      const ny = f.y + f.vy * dt;

      const cBx = Math.floor(nx + 0.5);
      const cBz = Math.floor(nz + 0.5);
      if (!chunks.isSolid(cBx, Math.floor(f.y + 0.5), cBz)) {
        f.x = nx;
        f.z = nz;
      } else {
        f.vx = 0;
        f.vz = 0;
      }

      // A 50ms frame at terminal speed can cross more than one voxel.
      // Sweep every crossed support top so a fast sand block cannot tunnel.
      const placeX = Math.floor(f.x + 0.5);
      const placeZ = Math.floor(f.z + 0.5);
      let supportY = -1;
      for (let y = Math.floor(f.y - 1 + 0.001); y >= Math.max(0, Math.ceil(ny - 1 - 0.001)); y--) {
        if (chunks.isSolid(placeX, y, placeZ)) { supportY = y; break; }
      }
      if (ny < 1 || f.age > 12 || supportY >= 0) {
        const placeY = supportY + 1;
        const existing = chunks.getBlock(placeX, placeY, placeZ);
        const replaceable = existing === OWBlock.AIR || isLiquidOW(existing) || isWaterBreakableOW(existing);
        if (supportY >= 0 && placeY < WORLD_HEIGHT && replaceable &&
            chunks.setBlock(placeX, placeY, placeZ, f.block, true, 0, true)) {
          if (isWaterBreakableOW(existing)) this.spawnDrop(chunks, existing, placeX, placeY, placeZ, 1);
          this.scheduleWaterAround(placeX, placeY, placeZ);
        } else {
          this.spawnDrop(chunks, f.block, f.x, f.y, f.z, 1);
        }
        this.group.remove(f.mesh);
        this.fallingBlocks.splice(i, 1);
        continue;
      }

      f.y = ny;
      f.mesh.position.set(f.x, f.y, f.z);
    }

    // 3. Dropped item entities (gravity, water buoyancy + current, spin, magnetic pickup)
    for (let i = this.droppedItems.length - 1; i >= 0; i--) {
      const it = this.droppedItems[i];
      it.age += dt;
      if (it.pickupDelay > 0) it.pickupDelay -= dt;
      if (it.age >= ITEM_LIFETIME_SEC) {
        this.group.remove(it.mesh);
        this.droppedItems.splice(i, 1);
        continue;
      }

      // Magnetic pull toward player when within 1.9 blocks
      const dxp = playerPos.x - it.x;
      const dyp = playerPos.y + 0.9 - it.y;
      const dzp = playerPos.z - it.z;
      const distSq = dxp * dxp + dyp * dyp + dzp * dzp;
      if (it.pickupDelay <= 0 && distSq < 0.85 * 0.85) {
        if (onPickup(it.block, it.count)) {
          this.group.remove(it.mesh);
          this.droppedItems.splice(i, 1);
          continue;
        }
      } else if (it.pickupDelay <= 0 && distSq < 1.9 * 1.9) {
        const dist = Math.max(0.05, Math.sqrt(distSq));
        it.vx += (dxp / dist) * 18 * dt;
        it.vy += (dyp / dist) * 18 * dt;
        it.vz += (dzp / dist) * 18 * dt;
      }

      const bx = Math.floor(it.x + 0.5);
      const by = Math.floor(it.y + 0.5);
      const bz = Math.floor(it.z + 0.5);
      const inWater = chunks.isLiquid(bx, by, bz);

      if (inWater) {
        const flow = chunks.getWaterFlowVector(bx, by, bz);
        it.vx += flow.x * flow.strength * 6.5 * dt;
        it.vz += flow.z * flow.strength * 6.5 * dt;
        it.vy += 6.2 * dt; // Float gently upward
        it.vy = Math.min(2.2, it.vy);
        it.vx *= Math.pow(0.88, dt * 20);
        it.vz *= Math.pow(0.88, dt * 20);
      } else {
        it.vy = Math.max(-TERMINAL_FALL_SPEED, it.vy - GRAVITY_PER_SEC2 * dt);
        it.vx *= dragFactor;
        it.vz *= dragFactor;
      }

      const nx = it.x + it.vx * dt;
      const nz = it.z + it.vz * dt;
      if (!chunks.isSolid(Math.floor(nx + 0.5), by, bz)) it.x = nx;
      else it.vx *= -0.35;
      if (!chunks.isSolid(Math.floor(it.x + 0.5), by, Math.floor(nz + 0.5))) it.z = nz;
      else it.vz *= -0.35;

      const ny = it.y + it.vy * dt;
      const floorBlockY = Math.floor(ny - 0.14 + 0.5);
      if (it.vy <= 0 && chunks.isSolid(Math.floor(it.x + 0.5), floorBlockY, Math.floor(it.z + 0.5))) {
        it.y = floorBlockY + 0.5 + 0.14;
        if (Math.abs(it.vy) > 2.2) it.vy *= -0.32;
        else it.vy = 0;
        it.vx *= groundFriction;
        it.vz *= groundFriction;
      } else {
        it.y = ny;
      }

      // Spin + gentle Minecraft bobbing
      const bob = Math.sin(it.age * 3.1 + it.spinPhase) * 0.06;
      it.mesh.position.set(it.x, it.y + bob, it.z);
      it.mesh.rotation.y = it.age * 1.9 + it.spinPhase;
    }
  }

  private canFlowInto(chunks: OpenWorldChunks, bx: number, by: number, bz: number): boolean {
    if (by < 0 || by >= WORLD_HEIGHT || !chunks.isChunkLoadedAtWorld(bx, bz)) return false;
    const b = chunks.getBlock(bx, by, bz);
    return b === OWBlock.AIR || isWaterBreakableOW(b);
  }

  private stepWaterSimulation(chunks: OpenWorldChunks) {
    const batch: string[] = [];
    for (const k of this.waterQueue) {
      batch.push(k);
      if (batch.length >= MAX_WATER_UPDATES_PER_TICK) break;
    }
    for (const k of batch) this.waterQueue.delete(k);

    const horizDirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (const k of batch) {
      const [bx, by, bz] = parsePosKey(k);
      if (!chunks.isChunkLoadedAtWorld(bx, bz)) continue;
      const b = chunks.getBlock(bx, by, bz);
      if (!isLiquidOW(b)) continue;
      for (const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]]) {
        if (chunks.getBlock(bx+dx,by+dy,bz+dz) === OWBlock.MAGMA) {
          chunks.setBlock(bx+dx,by+dy,bz+dz,OWBlock.OBSIDIAN,true,0,false);
        }
      }

      let lvl = chunks.getWaterLevel(bx, by, bz);

      // Infinite source rule (2+ horizontally adjacent source blocks over solid/source)
      if (lvl >= 1 && lvl < 8) {
        let adjSources = 0;
        for (const [dx, dz] of horizDirs) {
          if (chunks.isChunkLoadedAtWorld(bx + dx, bz + dz) && chunks.isLiquid(bx + dx, by, bz + dz) && chunks.getWaterLevel(bx + dx, by, bz + dz) === 0) {
            adjSources++;
          }
        }
        const below = chunks.getBlock(bx, by - 1, bz);
        const belowSource = isLiquidOW(below) && chunks.getWaterLevel(bx, by - 1, bz) === 0;
        if (adjSources >= 2 && (isSolidOW(below) || belowSource)) {
          chunks.setBlock(bx, by, bz, OWBlock.WATER, true, 0, false);
          this.scheduleWaterAround(bx, by, bz);
          continue;
        }
      }

      // Recede / dry up flowing water whose feeding source disappeared
      if (lvl > 0) {
        const aboveIsWater = chunks.isLiquid(bx, by + 1, bz);
        let bestNeighborLevel = 99;
        for (const [dx, dz] of horizDirs) {
          const nx = bx + dx, nz = bz + dz;
          if (chunks.isChunkLoadedAtWorld(nx, nz) && chunks.isLiquid(nx, by, nz)) {
            const nl = chunks.getWaterLevel(nx, by, nz);
            // Only a waterfall still fed from above acts as a strong feeder.
            // Orphan level-8 cells must not sustain one another forever.
            if (nl >= 8 && !chunks.isLiquid(nx, by + 1, nz)) continue;
            const eff = nl >= 8 ? 0 : nl;
            if (eff < bestNeighborLevel) bestNeighborLevel = eff;
          }
        }
        const expectedLevel = aboveIsWater ? 8 : bestNeighborLevel < 7 ? bestNeighborLevel + 1 : 99;
        if (expectedLevel !== lvl) {
          if (expectedLevel === 99) {
            chunks.setBlock(bx, by, bz, OWBlock.AIR, true, 0, false);
          } else {
            chunks.setBlock(bx, by, bz, OWBlock.WATER, true, expectedLevel, false);
          }
          this.scheduleWaterAround(bx, by, bz);
          continue;
        }
        lvl = chunks.getWaterLevel(bx, by, bz);
      }

      // 1. Flow straight downward first (becomes falling water level 8)
      if (by > 0) {
        const below = chunks.getBlock(bx, by - 1, bz);
        if (this.canFlowInto(chunks, bx, by - 1, bz)) {
          if (isWaterBreakableOW(below)) {
            this.spawnDrop(chunks, below, bx, by - 1, bz, 1);
          }
          chunks.setBlock(bx, by - 1, bz, OWBlock.WATER, true, 8, false);
          this.scheduleWaterAround(bx, by - 1, bz);
          // Only spread sideways if source or resting on something
          if (lvl >= 8) continue;
        } else if (isLiquidOW(below) && chunks.getWaterLevel(bx, by - 1, bz) !== 8 && chunks.getWaterLevel(bx, by - 1, bz) !== 0) {
          chunks.setBlock(bx, by - 1, bz, OWBlock.WATER, true, 8, false);
          this.scheduleWaterAround(bx, by - 1, bz);
          if (lvl >= 8) continue;
        }
      }

      // 2. Spread horizontally up to 7 blocks (falling water resting on ground resets to level 1)
      const nextLvl = lvl === 0 || lvl >= 8 ? 1 : lvl + 1;
      if (nextLvl > 7) continue;

      for (const [dx, dz] of horizDirs) {
        const nx = bx + dx;
        const nz = bz + dz;
        if (!chunks.isChunkLoadedAtWorld(nx, nz)) continue;
        const nb = chunks.getBlock(nx, by, nz);
        if (this.canFlowInto(chunks, nx, by, nz)) {
          if (isWaterBreakableOW(nb)) {
            this.spawnDrop(chunks, nb, nx, by, nz, 1);
          }
          chunks.setBlock(nx, by, nz, OWBlock.WATER, true, nextLvl, false);
          this.scheduleWaterAround(nx, by, nz);
        } else if (isLiquidOW(nb)) {
          const curNl = chunks.getWaterLevel(nx, by, nz);
          if (curNl > nextLvl && curNl < 8) {
            chunks.setBlock(nx, by, nz, OWBlock.WATER, true, nextLvl, false);
            this.scheduleWaterAround(nx, by, nz);
          }
        }
      }
    }
  }
}
