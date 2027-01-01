import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OWBlock, createBlockSlot } from '../src/game/openworld/blocks';
import { ChunkDeltaStore } from '../src/game/openworld/chunk/chunkDeltaIndex';
import { CHUNK_VOLUME, CHUNK_SIZE, localIdx } from '../src/game/openworld/chunk/chunkBuffers';
import { chunkKey, type ChunkData, type OWBlockHit } from '../src/game/openworld/chunk/chunkTypes';
import { writeBlock } from '../src/game/openworld/chunk/chunkBlockOps';
import { stepStreamingQueues, refreshChunkCenter, type StreamingContext } from '../src/game/openworld/chunk/chunkStreaming';
import { executePlaceOrUse, tryStartBreak, stepInteraction, type InteractionDeps, type InteractionState } from '../src/game/openworld/manager/owInteraction';
import { buildChunkMeshBuffers } from '../src/game/openworld/chunkMeshBuilder';
import { OpenWorldChunks } from '../src/game/openworld/chunkEngine';
import { WorldSampler } from '../src/game/openworld/biomes';
import { OpenWorldPhysics } from '../src/game/openworld/openWorldPhysics';
import type { OpenWorldAtlasBundle } from '../src/game/openworld/textureAtlas';
import { sweepPlayerY } from '../src/game/openworld/manager/owVerticalSweep';
import { sweepPlayerX, sweepPlayerZ } from '../src/game/openworld/manager/owHorizontalSweep';
import { createDefaultPlayerState, stepPlayerPhysics } from '../src/game/openworld/manager/owPlayerMotion';
import { BreakParticleSystem } from '../src/game/openworld/manager/owParticles';
import { createEmptyKeys } from '../src/game/openworld/manager/owTypes';

function chunk(cx = 0, cz = 0): ChunkData {
  return {
    key: chunkKey(cx, cz), cx, cz, group: new THREE.Group(),
    blocks: new Uint8Array(CHUNK_VOLUME), waterLevel: new Uint8Array(CHUNK_VOLUME),
    grassTint: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3).fill(128),
    foliageTint: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3).fill(128),
    opaqueMesh: null, cutoutMesh: null, waterMesh: null, dirty: false,
  };
}
const mat = new THREE.MeshBasicMaterial();
const atlas = { opaqueMaterial: mat, cutoutMaterial: mat, waterMaterial: mat } as unknown as OpenWorldAtlasBundle;
function tinyWorld() {
  const result = new OpenWorldChunks(new WorldSampler(123n, 'normal'), atlas);
  const c = chunk();
  result.chunks.set(c.key, c);
  result.sceneGroup.add(c.group);
  return result;
}
function put(world: OpenWorldChunks, x: number, y: number, z: number, b: OWBlock, level = 0) {
  assert.equal(world.setBlock(x, y, z, b, true, level, false), true);
}
function hit(type = OWBlock.DIRT): OWBlockHit {
  return { bx: 5, by: 5, bz: 5, nx: 0, ny: 1, nz: 0, px: 5, py: 6, pz: 5, distance: 2, type };
}
function miningType(st: InteractionState) { return st.miningTarget?.type; }
function state(): InteractionState {
  return { miningHeld: true, placeHeld: false, breakCooldown: 0, placeCooldown: 0,
    miningTarget: null, miningProgress: 0, hitSoundCooldown: 0, targetBlockName: '' };
}
function interactionFixture() {
  let crackVisible = false;
  let mutations = 0, drops = 0, swings = 0, particles = 0;
  const deps = {
    hit: hit(), selectedSlot: 0, hotbar: [createBlockSlot(OWBlock.DIRT, 3)], mode: 'survival',
    position: new THREE.Vector3(0, 1.501, 0), health: 20, maxHealth: 20,
    underwater: false, onGroundOrFlying: true, setHealth: () => {},
    chunks: { getBlock: () => OWBlock.AIR, setBlock: () => false },
    physics: { notifyBlockChanged: () => mutations++, spawnDrop: () => drops++ },
    particles: { spawn: () => particles++ },
    overlays: { setHighlight: () => {}, showCrack: () => { crackVisible = true; }, hideCrack: () => { crackVisible = false; } },
    onHandSwing: () => swings++,
  } as unknown as InteractionDeps;
  return { deps, get crackVisible() { return crackVisible; }, get effects() { return { mutations, drops, swings, particles }; } };
}

test('mining cancellation clears progress and the crack when target is lost or unbreakable', () => {
  const { deps } = interactionFixture();
  const st = state();
  tryStartBreak(st, deps);
  stepInteraction(st, deps, 0.1);
  assert.ok(st.miningProgress > 0);
  deps.hit = null;
  stepInteraction(st, deps, 0.05);
  assert.equal(st.miningProgress, 0);
  assert.equal(st.miningTarget, null);
  deps.hit = hit(); stepInteraction(st, deps, 0.1);
  deps.hit = hit(OWBlock.BEDROCK); stepInteraction(st, deps, 0.05);
  assert.equal(st.miningTarget, null);
  assert.equal(st.miningProgress, 0);
  deps.hit = hit(); stepInteraction(st, deps, 0.1);
  const before = st.miningProgress;
  deps.hit = hit(OWBlock.STONE); stepInteraction(st, deps, 0.05);
  assert.ok(st.miningProgress < before);
  assert.equal(miningType(st), OWBlock.STONE);
});

test('failed break mutation emits no creative effect or survival reward', () => {
  const f = interactionFixture();
  const st = state();
  f.deps.mode = 'creative';
  tryStartBreak(st, f.deps);
  assert.deepEqual(f.effects, { mutations: 0, drops: 0, swings: 0, particles: 0 });
  f.deps.mode = 'survival'; f.deps.hit = hit(OWBlock.TALLGRASS);
  stepInteraction(st, f.deps, 0.05);
  assert.equal(f.effects.mutations, 0);
  assert.equal(f.effects.drops, 0);
});

test('valid break updates voxels, drop eligibility and clears overlays', () => {
  const f = interactionFixture();
  const st = state();
  f.deps.chunks.setBlock = () => true;
  f.deps.hit = hit(OWBlock.TALLGRASS);
  stepInteraction(st, f.deps, 0.05);
  assert.equal(f.effects.mutations, 1);
  assert.equal(f.effects.drops, 1);
  assert.equal(st.miningTarget, null);
  assert.equal(f.crackVisible, false);
});

test('placing cannot overlap player feet and consumes one block only after success', () => {
  const f = interactionFixture();
  f.deps.chunks.setBlock = () => true;
  f.deps.hit = hit();
  f.deps.position.set(5, 6.46, 5);
  assert.equal(executePlaceOrUse(f.deps), false);
  assert.equal(f.deps.hotbar[0]?.count, 3);
  f.deps.position.set(0, 1.501, 0);
  assert.equal(executePlaceOrUse(f.deps), true);
  assert.equal(f.deps.hotbar[0]?.count, 2);
  assert.equal(f.effects.mutations, 1);
});

test('delta round trip preserves flowing-water level and legacy block IDs at negative chunks', () => {
  const s = new ChunkDeltaStore();
  s.record(-1, 4, -1, OWBlock.WATER, 5);
  s.record(-16, 7, -16, OWBlock.AIR);
  const restored = new ChunkDeltaStore();
  restored.load(s.export());
  assert.equal(restored.deltas.get('-1,4,-1'), OWBlock.WATER);
  assert.equal(restored.getForChunk(-1, -1)?.find(([i]) => i === localIdx(15, 4, 15))?.[1], OWBlock.WATER | (5 << 8));
  restored.load([['1,2,3', OWBlock.STONE]]);
  assert.equal(restored.getForChunk(0, 0)?.[0]?.[1], OWBlock.STONE);
});

test('breaking a chunk corner rebuilds all 4 meshes (including diagonal AO and water)', () => {
  const cells = new Map<string, ChunkData>();
  for (const [x,z] of [[0,0],[1,0],[0,1],[1,1]]) { const c = chunk(x,z); cells.set(c.key, c); }
  const origin = cells.get('0,0')!;
  origin.blocks[localIdx(15,3,15)] = OWBlock.STONE;
  const rebuilt = new Set<string>();
  writeBlock(cells, new ChunkDeltaStore(), { postSetBlock() {} } as any, new Set(),
    (c) => rebuilt.add(c.key), 15, 3, 15, OWBlock.AIR, true, 0, true);
  assert.equal(origin.blocks[localIdx(15,3,15)], OWBlock.AIR);
  assert.deepEqual([...rebuilt].sort(), ['0,0','0,1','1,0','1,1']);
});

test('fallback sync chunk streaming rebuilds existing neighbor border', () => {
  const c = chunk(); const rebuilt: string[] = [];
  const cells = new Map([[c.key,c]]);
  const ctx = {
    chunks: cells, sceneGroup: new THREE.Group(), atlas, deltaStore: new ChunkDeltaStore(),
    bridge: { ready: false, inFlight: new Set(), completedQueue: [], postUnload() {} },
    requestQueue: [{cx:1,cz:0,distSq:1}], dirtyQueue: new Set(), renderDistance: 3,
    createChunkSync(cx: number, cz: number) { const n = chunk(cx,cz); cells.set(n.key,n); return n; },
    rebuildChunkMesh(n: ChunkData) { rebuilt.push(n.key); n.dirty = false; }
  } as unknown as StreamingContext;
  stepStreamingQueues(ctx, 0, 0, 100);
  assert.ok(rebuilt.includes('0,0'));
  assert.ok(rebuilt.includes('1,0'));
  const edge = chunk(4,0); const retained = chunk(3,0);
  ctx.chunks.set(edge.key,edge); ctx.chunks.set(retained.key,retained);
  ctx.renderDistance = 2;
  refreshChunkCenter(ctx, 0, 0);
  assert.equal(ctx.chunks.has(edge.key), false);
  assert.equal(retained.dirty, true);
});

test('player floors, ceiling, walls, sneak edge, water and airborne gravity', () => {
  const world = tinyWorld();
  put(world, 5, 5, 5, OWBlock.STONE);
  put(world, 6, 6, 5, OWBlock.STONE);
  put(world, 5, 8, 5, OWBlock.STONE);
  const p = new THREE.Vector3(5, 6.1, 5), v = new THREE.Vector3(0,-10,0);
  const floor = sweepPlayerY(world,p,v,0.1,0.28,1.72,false,false,false,true,11);
  assert.equal(floor.grounded,true);
  assert.equal(floor.fallDamage,2);
  assert.ok(Math.abs(p.y-5.501)<0.0001);
  p.y=5.501; v.set(5,0,0);
  sweepPlayerX(world,p,v,0.1,0.28,1.72,false);
  assert.ok(p.x<=5.22);
  p.set(5,5.501,5); v.set(0,10,0);
  sweepPlayerY(world,p,v,0.1,0.28,1.72,true,false,false,true,5.501);
  assert.ok(p.y<=5.78); assert.equal(v.y,0);
  p.set(5,5.501,5); v.set(0,0,10);
  sweepPlayerZ(world,p,v,0.1,0.28,1.72,true);
  assert.equal(p.z,5);
  // Isolated deep-water sample.
  for(const y of [6,7,8]) put(world,10,y,10,OWBlock.WATER);
  const s=createDefaultPlayerState(); s.position.set(10,6,10);
  stepPlayerPhysics(s,createEmptyKeys(),{x:0,y:0},false,world,new THREE.PerspectiveCamera(),true,0.05,()=>{},()=>{});
  assert.equal(s.inWater,true); assert.equal(s.underwater,true);
  assert.ok(s.velocity.y<0);
});

test('gravity block lands on support instead of penetrating it at long fall', () => {
  for (let y=1; y<=12; y++) {
    const world = tinyWorld();
    put(world, 5, y, 5, OWBlock.STONE);
    put(world, 5, 62, 5, OWBlock.SAND);
    const physics = new OpenWorldPhysics(); physics.bindAtlas(atlas);
    physics.notifyBlockChanged(world,5,61,5,false);
    for(let i=0;i<160;i++) physics.update(0.05,world,new THREE.Vector3(100,100,100),()=>false);
    assert.equal(world.getBlock(5,y+1,5),OWBlock.SAND,'support y='+y);
    assert.equal(world.getBlock(5,y,5),OWBlock.STONE);
  }
});

test('raycast sees immediately removed and placed voxels at a chunk border', () => {
  const world=tinyWorld(); const n=chunk(1,0); world.chunks.set(n.key,n);
  put(world,15,5,5,OWBlock.DIRT); put(world,16,5,5,OWBlock.STONE);
  const origin=new THREE.Vector3(13,5,5); const dir=new THREE.Vector3(1,0,0);
  assert.equal(world.raycast(origin,dir)?.bx,15);
  put(world,15,5,5,OWBlock.AIR);
  const next=world.raycast(origin,dir); assert.equal(next?.bx,16); assert.equal(next?.px,15);
  put(world,15,5,5,OWBlock.GLASS);
  assert.equal(world.raycast(origin,dir)?.type,OWBlock.GLASS);
});

test('analog joystick deflection controls walking speed and diagonal input is bounded', () => {
  const world = tinyWorld();
  for (let x=1;x<=12;x++) for(let z=1;z<=12;z++) put(world,x,5,z,OWBlock.STONE);
  const move = (x: number, y: number) => {
    const s=createDefaultPlayerState(); s.position.set(6,5.501,6); s.isGrounded=true;
    const camera=new THREE.PerspectiveCamera();
    for(let i=0;i<30;i++) stepPlayerPhysics(s,createEmptyKeys(),{x,y},false,world,camera,true,1/60,()=>{},()=>{});
    return Math.hypot(s.velocity.x,s.velocity.z);
  };
  const full=move(1,0);
  const partial=move(0.25,0);
  assert.ok(partial>0.22*full && partial<0.28*full, `full=${full}, partial=${partial}`);
  assert.ok(Math.abs(move(1,-1)-full)<0.001);
});

test('voxel water spreads on support and a removed source recedes rather than leaving permanent water', () => {
  const world=tinyWorld();
  for(let x=2;x<=13;x++) for(let z=2;z<=13;z++) put(world,x,5,z,OWBlock.STONE);
  put(world,7,6,7,OWBlock.WATER);
  const physics=new OpenWorldPhysics(); physics.bindAtlas(atlas);
  physics.notifyBlockChanged(world,7,6,7,true);
  const tick=(n:number) => {for(let i=0;i<n;i++) physics.update(0.05,world,new THREE.Vector3(100,100,100),()=>false);};
  tick(25);
  assert.equal(world.getBlock(8,6,7),OWBlock.WATER);
  assert.ok(world.getWaterLevel(8,6,7)>0);
  put(world,7,6,7,OWBlock.AIR);
  physics.notifyBlockChanged(world,7,6,7,false);
  tick(400);
  assert.equal(world.getBlock(8,6,7),OWBlock.AIR);
  assert.equal(world.getBlock(7,6,7),OWBlock.AIR);
});

test('block break at a real chunk border exposes next chunk face immediately', () => {
  const world=tinyWorld(); const n=chunk(1,0); world.chunks.set(n.key,n);
  assert.equal(world.setBlock(15,5,5,OWBlock.STONE),true);
  assert.equal(world.setBlock(16,5,5,OWBlock.STONE),true);
  assert.equal(n.opaqueMesh?.geometry.index?.count,30);
  assert.equal(world.setBlock(15,5,5,OWBlock.AIR),true);
  assert.equal(n.opaqueMesh?.geometry.index?.count,36);
  assert.equal(world.chunks.get('0,0')?.opaqueMesh,null);
});

test('raycast does not highlight edited voxels of unloaded chunks', () => {
  const world=tinyWorld();
  world.loadDeltas([['16,5,5',OWBlock.STONE]]);
  assert.equal(world.raycast(new THREE.Vector3(14,5,5),new THREE.Vector3(1,0,0)),null);
});

test('jump height stays near a 1.25-block jump independent of browser frame rate', () => {
  const world=tinyWorld(); put(world,6,5,6,OWBlock.STONE);
  function apex(hz:number) {
    const s=createDefaultPlayerState(); s.position.set(6,5.501,6); s.isGrounded=true; s.wasGrounded=true;
    const camera=new THREE.PerspectiveCamera(); const keys=createEmptyKeys(); keys.jump=true;
    let max=s.position.y;
    for(let i=0;i<hz;i++) {
      stepPlayerPhysics(s,keys,{x:0,y:0},false,world,camera,true,1/hz,()=>{},()=>{});
      keys.jump=false; max=Math.max(max,s.position.y);
    }
    return max-5.501;
  }
  const peaks=[20,30,60,120].map(apex);
  assert.ok(peaks.every(p=>p>1.19&&p<1.31),JSON.stringify(peaks));
  assert.ok(Math.max(...peaks)-Math.min(...peaks)<0.045,JSON.stringify(peaks));
});

test('break fragments share the existing atlas material, cap active count, and release resources', () => {
  const particles=new BreakParticleSystem();
  const texture=new THREE.CanvasTexture({} as HTMLCanvasElement);
  const visualAtlas={ ...atlas, texture };
  particles.spawn(5,6,5,OWBlock.STONE,200,visualAtlas);
  assert.equal(particles.group.children.length,160);
  const meshes=particles.group.children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[];
  assert.equal(new Set(meshes.map(m=>m.material)).size,1);
  assert.ok(new Set(meshes.map(m=>m.geometry)).size<=4);
  assert.equal(meshes[0].material.map,texture);
  assert.ok(meshes[0].geometry.getAttribute('color'));
  let disposed=false;
  meshes[0].material.addEventListener('dispose',()=>{disposed=true;});
  for(let i=0;i<20;i++) particles.update(0.05);
  assert.equal(particles.group.children.length,0);
  particles.clear();
  assert.equal(disposed,true);
});

test('worker chunk rebuilds its own border if the worker lacked the synchronous neighbor', () => {
  const existing=chunk(0,0);
  existing.blocks[localIdx(15,5,5)]=OWBlock.STONE;
  const generated=chunk(1,0);
  generated.blocks[localIdx(0,5,5)]=OWBlock.STONE;
  const mesh=buildChunkMeshBuffers(generated.blocks,generated.waterLevel,generated.grassTint,generated.foliageTint,
    (x,y,z)=>x===0&&y===5&&z===5?OWBlock.STONE:OWBlock.AIR,()=>0);
  const rebuilt:string[]=[];
  const cells=new Map([[existing.key,existing]]);
  const ctx={
    chunks:cells,sceneGroup:new THREE.Group(),atlas,deltaStore:new ChunkDeltaStore(),
    bridge:{ready:true,inFlight:new Set(),completedQueue:[{...generated,type:'chunkReady',mesh,meshNeighborKeys:[]}]},
    requestQueue:[],dirtyQueue:new Set(),renderDistance:3,
    rebuildChunkMesh(c:ChunkData){rebuilt.push(c.key);c.dirty=false;},
  } as unknown as StreamingContext;
  stepStreamingQueues(ctx,0,0,100);
  assert.ok(rebuilt.includes('0,0'));
  assert.ok(rebuilt.includes('1,0'));
});
