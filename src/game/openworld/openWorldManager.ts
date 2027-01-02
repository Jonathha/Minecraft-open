/**
 * Open World Manager — Thin Orchestrator
 */

import * as THREE from 'three';
import { CraftRecipe, OWBlock, OWSlotItem, OW_TOOL_PRESETS, OW_BLOCK_META, getInitialHotbar } from './blocks';
import { ClimateSample, SEA_LEVEL, WorldSampler } from './biomes';
import { OpenWorldConfig } from './seedRng';
import { OpenWorldChunks } from './chunkEngine';
import { OpenWorldAtlasBundle } from './textureAtlas';
import { openWorldAudio } from './openWorldAudio';
import { OpenWorldPhysics } from './openWorldPhysics';
import { BuildRoom } from './manager/owBuildRoom';
import { Wildlife } from './manager/owWildlife';
import { AtmosphereRig } from './manager/owAtmosphere';
import { bootstrapOpenWorld, createRegionSampler } from './manager/owBootstrap';
import { mountBootstrappedScene, resetPlayerToSpawn } from './manager/owWorldSession';
import { dispatchKeyDown, dispatchKeyUp, dispatchMouseMove } from './manager/owInputDispatch';
import { executePlaceOrUse, stepInteraction, tryStartBreak, type InteractionDeps, type InteractionState } from './manager/owInteraction';
import { canCraftRecipe, countBlockInHotbar, executeCraftRecipe, giveBlockToHotbar } from './manager/owInventory';
import { SelectionOverlays } from './manager/owOverlayMeshes';
import { BreakParticleSystem } from './manager/owParticles';
import { createDefaultPlayerState, stepPlayerPhysics } from './manager/owPlayerMotion';
import { initialStats, eatFood, stepNutrition } from './manager/owPlayerVitals';
import { snapshotWorld } from './manager/owSave';
import { saveWorldToDB, type SavedOpenWorld } from './worldStorage';
import type { Region } from './seedRng';
import { buildOpenWorldSnapshot } from './manager/owSnapshot';
import { createEmptyKeys, type OpenWorldSnapshot, type StartOpenWorldOptions } from './manager/owTypes';

export { SEA_LEVEL, type OpenWorldSnapshot };
const _camDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();

export class OpenWorldManager {
  public active = false;
  public paused = false;
  public config: OpenWorldConfig | null = null;
  public sampler: WorldSampler | null = null;
  public chunks: OpenWorldChunks | null = null;
  public p = createDefaultPlayerState();
  public keys = createEmptyKeys();
  public mobileMove = { x: 0, y: 0 };
  public mobileSneak = false;
  public mouseSensitivity = 1.0;
  private cloudMode: 'off' | 'fast' | 'fancy' = 'fancy';
  public hotbar: (OWSlotItem | null)[] = getInitialHotbar('survival');
  public selectedSlot = 0;
  private vehicle?: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  private showVehicle(kind?: 'boat' | 'cart') {
    if (!kind) {
      if (this.vehicle) this.vehicle.visible = false;
      return;
    }
    if (!this.vehicle) {
      this.vehicle = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 5);
      this.vehicle.frustumCulled = false;
      this.worldGroup.add(this.vehicle);
    }
    const mesh = this.vehicle;
    if (mesh.name !== kind) {
      mesh.name = kind;
      const boat = kind === 'boat';
      mesh.material.color.setHex(boat ? 0xb3723f : 0x87929c);
      const length = boat ? 1.95 : 1.06, height = boat ? .34 : .65;
      const matrix = new THREE.Matrix4();
      mesh.setMatrixAt(0, matrix.makeScale(.94,.12,length));
      for (const side of [-1,1]) {
        mesh.setMatrixAt(side + 2, matrix.makeScale(.09,height,length).setPosition(.43 * side,height/2,0));
        mesh.setMatrixAt(side + 3, matrix.makeScale(.82,height,.09).setPosition(0,height/2,(length-.09)*side/2));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.visible = true;
    mesh.position.copy(this.position);
    mesh.position.y += .08;
    mesh.rotation.y = kind === 'boat' ? this.p.yaw : 0;
  }
  private equipment: (OWSlotItem | null)[] = [];
  private stations: number[] = [];
  private chests: NonNullable<SavedOpenWorld['chests']> = {};
  private chestKey?: string;
  private nearbyStations() {
    const stations = new Set<number>();
    this.chestKey = undefined;
    let closest = Infinity;
    const { x, y, z } = this.position;
    if (this.chunks) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
      const block = this.chunks.getBlockAtWorld(x + dx, y + dy, z + dz);
      if (block === OWBlock.WORKBENCH || block === OWBlock.FURNACE || block === OWBlock.MARKET) stations.add(block);
      const d = dx*dx+dy*dy+dz*dz;
      if (block === OWBlock.CHEST && d < closest && this.config?.mode === 'survival') {
        this.chestKey = [Math.floor(x+dx+.5), Math.floor(y+dy+.5), Math.floor(z+dz+.5)].join(',');
        closest = d;
      }
    }
    return [...stations];
  }
  private regions: SavedOpenWorld['regions'] = {};
  private bed?: { x: number; y: number; z: number };
  private stats = initialStats();
  public health = 20;
  public maxHealth = 20;
  public timeOfDay = 0.22;
  public dayNumber = 1;
  public onHandSwing?: () => void;
  public onSyncUI?: () => void;
  private atlas: OpenWorldAtlasBundle | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private worldGroup = new THREE.Group();
  private room: BuildRoom | null = null;
  private wildlife: Wildlife | null = null;
  private atmosphere: AtmosphereRig | null = null;
  private overlays: SelectionOverlays;
  private particles = new BreakParticleSystem();
  private physics = new OpenWorldPhysics();
  private interact: InteractionState = { miningHeld: false, placeHeld: false, breakCooldown: 0, placeCooldown: 0, miningTarget: null, miningProgress: 0, hitSoundCooldown: 0, targetBlockName: '' };
  private lastSpaceTap = 0; private lastWTap = 0; private hurtFlashUntil = 0;
  private waterAnimTimer = 0; private autoSaveTimer = 0; private savedToastAt = 0;
  private distanceTimer = 0;
  private fps = 60; private fpsAccum = 0; private fpsFrames = 0;
  private lastClimate: ClimateSample | null = null; private climateTimer = 0;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) { this.scene = scene; this.camera = camera; this.overlays = new SelectionOverlays(scene); }
  public get position() { return this.p.position; }
  public get velocity() { return this.p.velocity; }
  public get isGrounded() { return this.p.isGrounded; }
  public get isMoving() { return this.p.isMoving; }
  public get isFlying() { return this.p.isFlying; }
  public get inWater() { return this.p.inWater; }
  public get underwater() { return this.p.underwater; }
  public get yaw() { return this.p.yaw; }
  public get pitch() { return this.p.pitch; }

  public start(options: StartOpenWorldOptions) {
    this.stop(); openWorldAudio.preload();
    const b = bootstrapOpenWorld(options);
    this.distanceTimer = 0;
    this.config = b.config; this.atlas = b.atlas; this.sampler = b.sampler; this.chunks = b.chunks;
    this.paused = false;
    this.dayNumber = options.saved?.dayNumber ?? 1;
    this.equipment = Array.from({ length: 5 }, (_, i) => {
      const item = options.saved?.equipment?.[i];
      return item ? { ...item } : null;
    });
    this.stations = [];
    this.chestKey = undefined;
    this.chests = structuredClone(options.saved?.chests ?? {});
    this.chunks.onRemoveChest = (x,y,z) => {
      const key = [x,y,z].join(',');
      const items = this.chests[key]?.filter((it): it is OWSlotItem => !!it);
      if (items?.length) this.physics.addBag({ x,y,z,items });
      delete this.chests[key];
      if (key === this.chestKey) this.chestKey = undefined;
    };
    this.regions = options.saved?.regions ?? {};
    this.bed = options.saved?.bed;
    this.stats = initialStats(options.saved?.stats);
    this.health = b.health; this.timeOfDay = b.timeOfDay; this.hotbar = b.hotbar; this.selectedSlot = 0;
    this.clearInputs(); this.lastClimate = this.sampler.sampleClimate(b.spawnPos.x, b.spawnPos.z);
    this.atmosphere = mountBootstrappedScene(b, this.p, this.scene, this.camera, this.worldGroup, this.physics, this.particles, this.overlays);
    for (const bag of options.saved?.lostItems ?? []) this.physics.addBag({ ...bag, items: bag.items.map((item) => ({ ...item })) });
    if (options.room && !options.saved && this.config.mode === 'creative') {
      this.room = new BuildRoom(options.room, this.chunks, this.worldGroup);
    } else this.wildlife = new Wildlife(this.worldGroup);
    this.atmosphere.setCloudMode(this.cloudMode);
    this.active = true; void this.saveWorld(false); this.onSyncUI?.();
  }
  public stop() {
    this.active = false; this.stopBreak(); this.stopPlace(); this.clearInputs(); this.physics.clear(); this.particles.clear();
    this.chunks?.disposeAll(); this.chunks = null; this.overlays.dispose(); this.scene.remove(this.worldGroup);
    this.vehicle?.geometry.dispose(); this.vehicle?.material.dispose(); this.vehicle?.dispose(); this.vehicle = undefined;
    this.room?.dispose(); this.room = null;
    this.wildlife?.dispose(); this.wildlife = null;
    this.atmosphere?.dispose(); openWorldAudio.stop();
    this.worldGroup.clear(); this.atmosphere = null; this.scene.fog = null;
    this.camera.fov = this.p.baseFov; this.camera.far = 200; this.camera.updateProjectionMatrix();
  }
  public clearInputs() { this.keys = createEmptyKeys(); this.mobileMove = { x: 0, y: 0 }; this.mobileSneak = false; this.interact.miningHeld = false; this.interact.placeHeld = false; this.interact.miningTarget = null; this.interact.miningProgress = 0; this.overlays.hideCrack(); }
  private inputHost() { return { keys: this.keys, isCreative: this.config?.mode === 'creative', p: this.p, lastSpaceTap: this.lastSpaceTap, lastWTap: this.lastWTap, selectedSlot: this.selectedSlot, mouseSensitivity: this.mouseSensitivity, onSyncUI: this.onSyncUI }; }
  private syncHost(h: ReturnType<OpenWorldManager['inputHost']>) { this.lastSpaceTap = h.lastSpaceTap; this.lastWTap = h.lastWTap; this.selectedSlot = h.selectedSlot; }
  public handleKeyDown(e: KeyboardEvent) { const h = this.inputHost(); dispatchKeyDown(h, e); this.syncHost(h); }
  public handleKeyUp(e: KeyboardEvent) { const h = this.inputHost(); dispatchKeyUp(h, e); this.syncHost(h); }
  public handleMouseMove(dx: number, dy: number) { const h = this.inputHost(); dispatchMouseMove(h, dx, dy); this.syncHost(h); }
  private getDeps(): InteractionDeps | null {
    if (!this.chunks || !this.config || this.paused || this.health <= 0) return null;
    // Input can arrive between render frames: target from the live player pose.
    const { position, yaw, pitch, eyeOffset } = this.p;
    _rayOrigin.set(position.x, position.y + eyeOffset, position.z);
    _camDir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    return { chunks: this.chunks, physics: this.physics, particles: this.particles, overlays: this.overlays, hotbar: this.hotbar, selectedSlot: this.selectedSlot, mode: this.config.mode, position: this.p.position, underwater: this.p.underwater, onGroundOrFlying: this.p.isGrounded || this.p.isFlying, hit: this.chunks.raycast(_rayOrigin, _camDir, 5.5), eat: (nutrition) => eatFood(this.stats, nutrition), onHandSwing: this.onHandSwing, onSyncUI: this.onSyncUI };
  }
  public startBreak() {
    const d = this.getDeps();
    if (!d) return;
    const animal = this.wildlife?.target(_rayOrigin, _camDir, d.hit?.distance ?? Infinity);
    if (animal && this.wildlife) {
      const held = this.hotbar[this.selectedSlot];
      if (this.wildlife.strike(animal, held, d.mode === 'creative')) {
        this.onHandSwing?.();
        if (d.mode === 'survival') {
          if (held?.durability && --held.durability === 0) this.hotbar[this.selectedSlot] = null;
          if (animal.hp <= 0) {
            this.stats.experience += animal.species === 'brasa' ? 5 : 1;
            this.physics.spawnDrop(d.chunks, animal.species === 'brasa' ? OWBlock.COAL_ORE : OWBlock.WHITE_WOOL,
              animal.pos.x, animal.pos.y + 0.4, animal.pos.z);
          }
        }
        this.onSyncUI?.();
      }
      return;
    }
    this.interact.miningHeld = true;
    tryStartBreak(this.interact, d);
  }
  public stopBreak() { this.interact.miningHeld = false; this.interact.miningTarget = null; this.interact.miningProgress = 0; this.overlays.hideCrack(); }
  public startPlace() {
    const d = this.getDeps();
    if (!d) return;
    const held = this.hotbar[this.selectedSlot];
    const animal = this.wildlife?.target(_rayOrigin, _camDir, d.hit?.distance ?? Infinity);
    if (held?.id === 'ow_rod') {
      const slot = this.hotbar.findIndex(item => item?.id === 'ow_fish' && item.count < 64);
      const dest = slot >= 0 ? slot : this.hotbar.indexOf(null);
      if (dest >= 0 && this.wildlife?.catchFish(_rayOrigin, _camDir, d.chunks.raycast(_rayOrigin,_camDir,10)?.distance ?? 10)) {
        if (slot >= 0) this.hotbar[slot]!.count++;
        else this.hotbar[dest] = { ...OW_TOOL_PRESETS.find(i => i.id === 'ow_fish')! };
        if (d.mode === 'survival' && held.durability && --held.durability <= 0) this.hotbar[this.selectedSlot] = null;
        this.onSyncUI?.();
      }
      this.onHandSwing?.();
      return;
    }
    if (held?.id === 'ow_elixir' && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + 8);
      if (d.mode === 'survival' && --held.count === 0) this.hotbar[this.selectedSlot] = null;
      openWorldAudio.playSplash();
      this.onSyncUI?.();
      return;
    }
    if (animal && this.wildlife?.feed(animal, held)) {
      if (held && d.mode === 'survival' && --held.count === 0) this.hotbar[this.selectedSlot] = null;
      this.onSyncUI?.();
      return;
    }
    if (d.hit) {
      const { bx: x, by: y, bz: z, type } = d.hit;
      if (!this.p.isSneaking && type === OWBlock.BED) {
        this.bed = { x, y, z };
        if (this.timeOfDay > .5) { this.dayNumber++; this.setTimePreset('morning'); }
        this.onHandSwing?.();
        void this.saveWorld(true);
        return;
      }
      if (!this.p.isSneaking && type === OWBlock.BUTTON) {
        d.chunks.setBlock(x, y, z, OWBlock.BUTTON_ON);
        openWorldAudio.playHit('metal', { x, y, z });
        this.onHandSwing?.();
        return;
      }
      if (!this.p.isSneaking && (type === OWBlock.SWITCH || type === OWBlock.SWITCH_ON)) {
        d.chunks.setBlock(x, y, z, type === OWBlock.SWITCH ? OWBlock.SWITCH_ON : OWBlock.SWITCH);
        openWorldAudio.playHit('metal', { x, y, z });
        this.onHandSwing?.();
        return;
      }
      if (type === OWBlock.TNT && held?.blockId === OWBlock.TORCH) {
        d.chunks.devices.ignite(x, y, z);
        this.onHandSwing?.();
        return;
      }
    }
    this.interact.placeHeld = held?.kind !== 'food';
    executePlaceOrUse(d);
    this.interact.placeCooldown = 0.2;
  }
  public stopPlace() { this.interact.placeHeld = false; this.interact.placeCooldown = 0; }
  public setCloudMode(mode: 'off' | 'fast' | 'fancy') { this.cloudMode = mode; this.atmosphere?.setCloudMode(mode); }
  public setEffectVolume(volume: number) { openWorldAudio.setVolume(volume); }
  public setMode(mode: 'survival' | 'creative') { if (!this.config || this.room) return; this.config.mode = mode; if (mode === 'survival') this.p.isFlying = false; else this.health = this.maxHealth; this.onSyncUI?.(); }
  public setTimePreset(preset: 'morning' | 'noon' | 'sunset' | 'night') { this.timeOfDay = preset === 'morning' ? 0.08 : preset === 'noon' ? 0.25 : preset === 'sunset' ? 0.52 : 0.78; this.onSyncUI?.(); }
  public setRenderDistance(rd: number) { if (!this.config || !this.chunks) return; const c = Math.max(3, Math.min(8, Math.round(rd))); this.distanceTimer = 0; this.config.renderDistance = c; this.chunks.setRenderDistance(c); this.onSyncUI?.(); }
  public teleportToSpawn() { if (!this.sampler || !this.chunks) return; resetPlayerToSpawn(this.sampler, this.chunks, this.p); this.health = this.maxHealth; this.onSyncUI?.(); }
  public selectInventorySlot(slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.hotbar.length) return;
    if (slot < 9) this.selectedSlot = slot;
    else if (this.config?.mode === 'survival') {
      const active = this.selectedSlot;
      [this.hotbar[active], this.hotbar[slot]] = [this.hotbar[slot], this.hotbar[active]];
    }
    this.onSyncUI?.();
  }

  public moveItem(from: number, to: number, split = false) {
    if (this.health <= 0 || this.config?.mode !== 'survival' || from === to) return;
    const chest = this.chestKey;
    if (from >= 41 || to >= 41) {
      this.nearbyStations();
      if (!chest || chest !== this.chestKey) return;
    }
    const slots = this.hotbar.concat(this.equipment, chest ? this.chests[chest] ?? Array(18).fill(null) : []);
    if (![from, to].every(i => Number.isInteger(i) && i >= 0 && i < slots.length)) return;
    const item = slots[from], target = slots[to];
    if (!item) return;
    const accepts = (index: number, value: OWSlotItem | null) =>
      !value || index < 36 || index >= 40 || value.armor === ['head', 'body', 'legs', 'feet'][index - 36];
    if (!accepts(to, item) || !accepts(from, target)) return;
    if (split && item.count > 1 && !target) {
      const count = Math.floor(item.count / 2);
      slots[to] = { ...item, count };
      item.count -= count;
    } else if (target?.id === item.id && item.kind !== 'tool') {
      const amount = Math.min(64 - target.count, item.count);
      target.count += amount;
      if ((item.count -= amount) === 0) slots[from] = null;
    } else {
      slots[to] = item;
      slots[from] = target;
    }
    this.hotbar = slots.slice(0, 36);
    this.equipment = slots.slice(36,41);
    if (chest) this.chests[chest] = slots.slice(41);
    this.onSyncUI?.();
  }

  public enchant() {
    const item = this.hotbar[this.selectedSlot];
    if (!item?.tool || item.enchanted || this.stats.experience < 20 || !this.nearbyStations().includes(OWBlock.WORKBENCH)) return;
    this.stats.experience -= 20;
    item.enchanted = true;
    this.onSyncUI?.();
  }

  public repair() {
    const item = this.hotbar[this.selectedSlot];
    const max = OW_TOOL_PRESETS.find(t => t.id === item?.id)?.durability;
    if (!item?.durability || !max || item.durability >= max || this.stats.experience < 5 ||
        !this.nearbyStations().includes(OWBlock.WORKBENCH)) return;
    this.stats.experience -= 5;
    item.durability = max;
    this.onSyncUI?.();
  }

  public setHotbarSlot(slot: number, item: OWSlotItem | null) { if (slot >= 0 && slot < 9) { this.hotbar[slot] = item ? { ...item } : null; this.onSyncUI?.(); } }
  public giveBlockToInventory(blockId: OWBlock, count = 1) { return giveBlockToHotbar(this.hotbar, blockId, count); }
  public countBlockInHotbar(blockId: OWBlock) { return countBlockInHotbar(this.hotbar, blockId); }
  public canCraft(recipe: CraftRecipe) {
    return (!recipe.station || this.config?.mode === 'creative' || this.nearbyStations().includes(recipe.station))
      && canCraftRecipe(this.hotbar, this.config?.mode ?? 'survival', recipe);
  }
  public craft(recipe: CraftRecipe) {
    if (recipe.station && this.config?.mode === 'survival' && !this.nearbyStations().includes(recipe.station)) return false;
    if (this.health <= 0 || !executeCraftRecipe(this.hotbar, this.config?.mode ?? 'survival', recipe)) return false;
    if (this.config?.mode === 'survival' && typeof recipe.output !== 'number') {
      this.stats.experience += recipe.output.tier ?? 1;
    }
    this.onSyncUI?.();
    return true;
  }
  private captureWorld() {
    if (!this.config || !this.chunks) return null;
    return snapshotWorld(this.config, this.chunks, this.position, this.p.yaw, this.p.pitch, this.health,
      this.timeOfDay, this.hotbar, this.stats, this.physics.savedBags(), this.dayNumber, this.equipment, this.bed, this.regions, this.chests);
  }
  public async saveWorld(showToast = true): Promise<boolean> {
    const saved = this.captureWorld();
    if (!saved || !await saveWorldToDB(saved)) return false;
    if (showToast) { this.savedToastAt = performance.now(); this.onSyncUI?.(); }
    return true;
  }
  public travel(region: Region) {
    if (this.room || this.health <= 0 || this.config?.region === region) return;
    const saved = this.captureWorld();
    if (!saved) return;
    const { playerPos, bed, lostItems, deltas, chests, crops } = saved;
    const regions = { ...this.regions, [saved.region ?? 'home']: { playerPos, bed, lostItems, deltas, chests, crops } };
    const next = regions[region];
    delete regions[region];
    this.start({ saved: { ...saved, regions, region, chests: next?.chests, crops: next?.crops, bed: next?.bed, lostItems: next?.lostItems,
      playerPos: next?.playerPos ?? createRegionSampler({ ...this.config!, region }).findSpawnPoint(),
      deltas: next?.deltas ?? [] } });
  }
  private takeDamage(dmg: number) {
    if (this.health <= 0 || this.config?.mode !== 'survival') return;
    this.health = Math.max(0, this.health - dmg);
    this.hurtFlashUntil = performance.now() + 260;
    openWorldAudio.playDamage();
    if (this.health === 0) {
      this.clearInputs();
      const { x, y, z } = this.p.position;
      const items = this.hotbar.concat(this.equipment).filter((slot): slot is OWSlotItem => slot !== null);
      this.physics.addBag({ x, y, z, items });
      this.hotbar.fill(null);
      this.equipment.fill(null);
      void this.saveWorld(false);
    }
    this.onSyncUI?.();
  }

  public respawn() {
    if (!this.active || this.health > 0) return;
    this.clearInputs();
    this.stats = initialStats({ experience: this.stats.experience });
    this.p.airSupply = 15;
    this.p.drownTimer = this.p.cactusDamageCooldown = 0;
    this.p.isSprinting = this.p.underwater = this.p.inWater = false;
    const bed = this.bed;
    if (bed && this.chunks) this.chunks.ensureSpawnArea(bed.x, bed.z, 1);
    if (bed && this.chunks && bed.y < 62 && this.chunks.getBlock(bed.x,bed.y,bed.z) === OWBlock.BED &&
        [1,2].every(h => this.chunks!.getBlock(bed.x,bed.y+h,bed.z) === OWBlock.AIR)) {
      this.position.set(bed.x,bed.y+.501,bed.z);
      this.p.velocity.set(0,0,0);
      this.p.highestAirY = this.position.y;
      this.health = this.maxHealth;
      this.onSyncUI?.();
    } else this.teleportToSpawn();
    this.camera.position.copy(this.p.position);
    this.camera.position.y += this.p.eyeOffset;
    void this.saveWorld(false);
  }
  public update(rawDelta: number) {
    this.room?.update(rawDelta, this.position, this.p.yaw);
    if (!this.active || this.paused || !this.chunks || !this.sampler || !this.config || this.health <= 0) return;
    const dt = Math.min(rawDelta, 0.05); this.fpsAccum += rawDelta; this.fpsFrames++;
    if (this.fpsAccum >= 0.4) { this.fps = Math.round(this.fpsFrames / this.fpsAccum); this.fpsAccum = 0; this.fpsFrames = 0; }
    const radius = this.chunks.getRenderDistance();
    if (this.fps < 24 && radius > 3) {
      this.distanceTimer = Math.min(0, this.distanceTimer) - dt;
      if (this.distanceTimer < -4) { this.chunks.setRenderDistance(radius - 1); this.distanceTimer = 0; }
    } else if (this.fps > 48 && radius < this.config.renderDistance) {
      this.distanceTimer = Math.max(0, this.distanceTimer) + dt;
      if (this.distanceTimer > 12) { this.chunks.setRenderDistance(radius + 1); this.distanceTimer = 0; }
    } else this.distanceTimer = 0;
    this.chunks.updateStreaming(this.p.position.x, this.p.position.z, 3.2);
    if ((this.waterAnimTimer += dt) >= 0.16 && this.atlas) { this.waterAnimTimer = 0; (this.atlas.waterCanvas as HTMLCanvasElement & { stepFrame?: () => void }).stepFrame?.(); }
    if ((this.timeOfDay += dt / 480) >= 1) { this.timeOfDay -= 1; this.dayNumber += 1; }
    this.atmosphere?.update(this.scene, this.p.position, this.timeOfDay, this.p.underwater, this.chunks.getRenderDistance());
    this.atmosphere?.updateWeather(this.chunks, this.p.position, dt, this.dayNumber + this.timeOfDay, this.config.region === 'frost' ? -1 : this.config.region === 'geode' ? 1 : this.lastClimate?.temperature ?? 0, this.p.underwater,
      this.hotbar[this.selectedSlot]?.blockId === OWBlock.TORCH || this.equipment[4]?.blockId === OWBlock.TORCH);
    const survival = this.config.mode === 'survival';
    if (survival && this.stats.hunger <= 5) this.p.isSprinting = false;
    const vehicle = stepPlayerPhysics(this.p, this.keys, this.mobileMove, this.mobileSneak, this.chunks, this.camera, survival, dt, (d) => this.takeDamage(d), () => { if (this.health > 0) this.teleportToSpawn(); }, this.hotbar[this.selectedSlot]?.id);
    this.showVehicle(vehicle);
    if (this.health <= 0) return;
    if (survival) {
      const change = stepNutrition(this.stats, this.p, dt, this.health < this.maxHealth);
      if (change > 0) this.health = Math.min(this.maxHealth, this.health + change);
      if (change < 0) this.takeDamage(-change);
      if (this.health <= 0) return;
      if (this.physics.collectBags(this.p.position, this.hotbar)) this.onSyncUI?.();
    }
    this.chunks.devices.update(this.chunks, dt, this.position, this.physics, this.particles, amount => this.takeDamage(amount), this.p.isSneaking);
    if (this.health <= 0) return;
    this.wildlife?.update(dt, this.chunks, this.p.position, this.timeOfDay > 0.53 && this.timeOfDay < 0.97, survival, (amount) => {
      const armorPieces = this.equipment.slice(0, 4).filter(Boolean).length;
      this.takeDamage(Math.max(1, amount - Math.floor(armorPieces / 2)));
    });
    if (this.health <= 0) return;
    openWorldAudio.updateListener(this.p.position, this.p.yaw, this.p.underwater);
    this.physics.update(dt, this.chunks, this.p.position, (b, n) => { const ok = this.giveBlockToInventory(b, n); if (ok) { openWorldAudio.playStep(OW_BLOCK_META[b]?.sound ?? 'grass', 0.22); this.onSyncUI?.(); } return ok; });
    if ((this.climateTimer += dt) >= 0.2) { this.climateTimer = 0; this.stations = this.nearbyStations(); this.lastClimate = this.sampler.sampleClimate(this.p.position.x, this.p.position.z); }
    const deps = this.getDeps(); if (deps) stepInteraction(this.interact, deps, dt);
    this.particles.update(dt, this.chunks); if ((this.autoSaveTimer += dt) >= 20) { this.autoSaveTimer = 0; void this.saveWorld(false); }
  }
  public getSnapshot(): OpenWorldSnapshot { return buildOpenWorldSnapshot({ active: this.active, config: this.config, climate: this.lastClimate, position: this.p.position, yaw: this.p.yaw, health: this.health, room: this.room?.status, equipment: this.equipment, chest: this.chestKey ? this.chests[this.chestKey] ?? Array(18).fill(null) : undefined, stations: this.stations, hunger: this.stats.hunger, experience: this.stats.experience, maxHealth: this.maxHealth, isFlying: this.p.isFlying, inWater: this.p.inWater, underwater: this.p.underwater, isSprinting: this.p.isSprinting, fps: this.fps, loadedChunks: this.chunks?.chunks.size ?? 0, timeOfDay: this.timeOfDay, dayNumber: this.dayNumber, hotbar: this.hotbar, selectedSlot: this.selectedSlot, miningActive: this.interact.miningTarget !== null, hurtFlashUntil: this.hurtFlashUntil, savedToastAt: this.savedToastAt, targetBlockName: this.interact.targetBlockName }); }
}
