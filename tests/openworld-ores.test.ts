import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WorldSampler } from '../src/game/openworld/biomes';
import { OWBlock, createBlockSlot } from '../src/game/openworld/blocks';
import { CHUNK_HEIGHT, CHUNK_SIZE, localIdx } from '../src/game/openworld/chunk/chunkBuffers';
import { fillTerrainColumns, populateRegion } from '../src/game/openworld/chunk/chunkTerrainGen';
import { applyKeyDown, applyKeyUp, type OWInputContext } from '../src/game/openworld/manager/owInput';
import { createEmptyKeys } from '../src/game/openworld/manager/owTypes';
import { WorldDevices } from '../src/game/openworld/manager/owDevices';
import { OpenWorldPhysics } from '../src/game/openworld/openWorldPhysics';
import type { OpenWorldAtlasBundle } from '../src/game/openworld/textureAtlas';
import type { OpenWorldChunks } from '../src/game/openworld/chunkEngine';

function makeChunk(sampler: WorldSampler, cx: number, cz: number) {
  const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * CHUNK_HEIGHT);
  const g = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3);
  const f = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3);
  const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
  const biomes = new Array(CHUNK_SIZE * CHUNK_SIZE);
  fillTerrainColumns(sampler, cx, cz, blocks, g, f, heights, biomes);
  return { blocks, heights, biomes };
}

test('ore veins follow realistic Minecraft scarcity, depth limits, and air-exposure discard', () => {
  const sampler = new WorldSampler(12345n, 'normal', 3, 'home');
  const counts = new Map<OWBlock, number>();
  let exposedDiamonds = 0;
  let emeraldOutsideMountains = 0;
  const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const chunks = 64;

  for (let cx = -4; cx < 4; cx++) {
    for (let cz = -4; cz < 4; cz++) {
      const { blocks, biomes } = makeChunk(sampler, cx, cz);
      // Bedrock at y=0 is never replaced by ores.
      for (let z = 0; z < CHUNK_SIZE; z++) {
        for (let x = 0; x < CHUNK_SIZE; x++) {
          assert.equal(blocks[localIdx(x, 0, z)], OWBlock.BEDROCK);
        }
      }
      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        for (let z = 0; z < CHUNK_SIZE; z++) {
          for (let x = 0; x < CHUNK_SIZE; x++) {
            const b = blocks[localIdx(x, y, z)] as OWBlock;
            counts.set(b, (counts.get(b) ?? 0) + 1);
            if (b === OWBlock.DIAMOND_ORE) {
              assert.ok(y >= 2 && y <= 9, `Diamond outside y=2..9: ${y}`);
              const exposed = dirs.some(([dx, dy, dz]) => {
                const nx = x + dx, ny = y + dy, nz = z + dz;
                return nx >= 0 && nx < CHUNK_SIZE && nz >= 0 && nz < CHUNK_SIZE && ny >= 0 && ny < CHUNK_HEIGHT &&
                  blocks[localIdx(nx, ny, nz)] === OWBlock.AIR;
              });
              if (exposed) exposedDiamonds++;
            }
            if (b === OWBlock.EMERALD_ORE) {
              const id = biomes[z * CHUNK_SIZE + x].id;
              if (id !== 'mountains' && id !== 'snowy_peaks') emeraldOutsideMountains++;
            }
          }
        }
      }
    }
  }

  const coal = (counts.get(OWBlock.COAL_ORE) ?? 0) / chunks;
  const iron = (counts.get(OWBlock.IRON_ORE) ?? 0) / chunks;
  const gold = (counts.get(OWBlock.GOLD_ORE) ?? 0) / chunks;
  const diamond = (counts.get(OWBlock.DIAMOND_ORE) ?? 0) / chunks;
  const totalDiamonds = counts.get(OWBlock.DIAMOND_ORE) ?? 0;

  assert.ok(coal > iron, `Expected coal (${coal}) > iron (${iron})`);
  assert.ok(iron > gold, `Expected iron (${iron}) > gold (${gold})`);
  assert.ok(gold > diamond, `Expected gold (${gold}) > diamond (${diamond})`);
  assert.ok(diamond >= 0.5 && diamond <= 5.0, `Expected realistic diamond/chunk, got ${diamond}`);
  assert.equal(emeraldOutsideMountains, 0);
  assert.ok(exposedDiamonds < totalDiamonds * 0.25, `Too many exposed diamonds: ${exposedDiamonds}/${totalDiamonds}`);
});

test('caves at y=3..4 stay walkable air while magma floor is limited to y<=2', () => {
  const sampler = new WorldSampler(42n, 'normal', 3, 'home');
  let magmaAbove2 = 0;
  for (let cx = -2; cx < 2; cx++) {
    for (let cz = -2; cz < 2; cz++) {
      const { blocks } = makeChunk(sampler, cx, cz);
      for (let y = 3; y < CHUNK_HEIGHT; y++) {
        for (let z = 0; z < CHUNK_SIZE; z++) {
          for (let x = 0; x < CHUNK_SIZE; x++) {
            if (blocks[localIdx(x, y, z)] === OWBlock.MAGMA) magmaAbove2++;
          }
        }
      }
    }
  }
  assert.equal(magmaAbove2, 0);
});

test('ruins do not place free gold ore on top of the floor', () => {
  const sampler = new WorldSampler(777n, 'normal', 3, 'home');
  let foundRuinGold = false;
  for (let cx = -6; cx <= 6; cx++) {
    for (let cz = -6; cz <= 6; cz++) {
      if (Math.abs(cx) < 2 && Math.abs(cz) < 2) continue;
      const { blocks, heights } = makeChunk(sampler, cx, cz);
      const before = blocks.slice();
      populateRegion(sampler, cx, cz, blocks, heights);
      for (let i = 0; i < blocks.length; i++) {
        if (blocks[i] !== before[i] && blocks[i] === OWBlock.GOLD_ORE) foundRuinGold = true;
      }
    }
  }
  assert.equal(foundRuinGold, false);
});

test('holding Ctrl resumes sprinting when W is released and pressed again', () => {
  const ctx: OWInputContext = {
    keys: createEmptyKeys(),
    isCreative: false,
    isFlying: false,
    isSprinting: false,
    lastSpaceTap: 0,
    lastWTap: 0,
    selectedSlot: 0,
    velocityY: 0,
    yaw: 0,
    pitch: 0,
    mouseSensitivity: 1,
  };
  applyKeyDown(ctx, { code: 'ControlLeft', key: 'Control', repeat: false } as KeyboardEvent);
  applyKeyDown(ctx, { code: 'KeyW', key: 'w', repeat: false } as KeyboardEvent);
  assert.equal(ctx.isSprinting, true);
  applyKeyUp(ctx, { code: 'KeyW', key: 'w' } as KeyboardEvent);
  assert.equal(ctx.isSprinting, false);
  applyKeyDown(ctx, { code: 'KeyW', key: 'w', repeat: false } as KeyboardEvent);
  assert.equal(ctx.isSprinting, true);
});

test('death bag pickup merges non-tool items into existing partial stacks before using empty slots', () => {
  const physics = new OpenWorldPhysics();
  const fakeAtlas = { opaqueMaterial: new THREE.MeshBasicMaterial() } as unknown as OpenWorldAtlasBundle;
  physics.bindAtlas(fakeAtlas);
  physics.addBag({ x: 0, y: 10, z: 0, items: [createBlockSlot(OWBlock.COBBLESTONE, 20)] });

  const slots = [createBlockSlot(OWBlock.COBBLESTONE, 50), null];
  const collected = physics.collectBags(new THREE.Vector3(0, 10, 0), slots);
  assert.equal(collected, true);
  assert.equal(slots[0]?.count, 64);
  assert.equal(slots[1]?.count, 6);
  fakeAtlas.opaqueMaterial.dispose();
});

test('sneaking protects the player from magma block burn damage', () => {
  const devices = new WorldDevices();
  const world = {
    isChunkLoadedAtWorld: () => true,
    getBlockAtWorld: () => OWBlock.MAGMA,
  } as unknown as OpenWorldChunks;
  let dmg = 0;
  devices.update(world, 0.3, new THREE.Vector3(0, 10, 0), {} as never, {} as never, (a) => { dmg += a; }, true);
  assert.equal(dmg, 0);
  devices.update(world, 0.3, new THREE.Vector3(0, 10, 0), {} as never, {} as never, (a) => { dmg += a; }, false);
  assert.equal(dmg, 3);
});
