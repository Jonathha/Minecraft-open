/**
 * Open World Manager — Thin Orchestrator
 */

import * as THREE from 'three';
import { CraftRecipe, OWBlock, OWSlotItem, OW_BLOCK_META, getInitialHotbar } from './blocks';
import { ClimateSample, SEA_LEVEL, WorldSampler } from './biomes';
import { OpenWorldConfig } from './seedRng';
import { OpenWorldChunks } from './chunkEngine';
import { OpenWorldAtlasBundle } from './textureAtlas';
import { openWorldAudio } from './openWorldAudio';
import { OpenWorldPhysics } from './openWorldPhysics';
import { AtmosphereRig } from './manager/owAtmosphere';
import { bootstrapOpenWorld } from './manager/owBootstrap';
import { mountBootstrappedScene, resetPlayerToSpawn } from './manager/owWorldSession';
import { dispatchKeyDown, dispatchKeyUp, dispatchMouseMove } from './manager/owInputDispatch';
import { executePlaceOrUse, stepInteraction, tryStartBreak, type InteractionDeps, type InteractionState } from './manager/owInteraction';
import { canCraftRecipe, countBlockInHotbar, executeCraftRecipe, giveBlockToHotbar } from './manager/owInventory';
import { SelectionOverlays } from './manager/owOverlayMeshes';
import { BreakParticleSystem } from './manager/owParticles';
import { createDefaultPlayerState, stepPlayerPhysics } from './manager/owPlayerMotion';
import { persistOpenWorld } from './manager/owSave';
import { buildOpenWorldSnapshot } from './manager/owSnapshot';
import { createEmptyKeys, type OpenWorldSnapshot, type StartOpenWorldOptions } from './manager/owTypes';

export { SEA_LEVEL, type OpenWorldSnapshot };
const _camDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();

export class OpenWorldManager {
  public active = false;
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
  private atmosphere: AtmosphereRig | null = null;
  private overlays: SelectionOverlays;
  private particles = new BreakParticleSystem();
  private physics = new OpenWorldPhysics();
  private interact: InteractionState = { miningHeld: false, placeHeld: false, breakCooldown: 0, placeCooldown: 0, miningTarget: null, miningProgress: 0, hitSoundCooldown: 0, targetBlockName: '' };
  private lastSpaceTap = 0; private lastWTap = 0; private hurtFlashUntil = 0;
  private waterAnimTimer = 0; private autoSaveTimer = 0; private savedToastAt = 0;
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
    this.config = b.config; this.atlas = b.atlas; this.sampler = b.sampler; this.chunks = b.chunks;
    this.health = b.health; this.timeOfDay = b.timeOfDay; this.hotbar = b.hotbar; this.selectedSlot = 0;
    this.clearInputs(); this.lastClimate = this.sampler.sampleClimate(b.spawnPos.x, b.spawnPos.z);
    this.atmosphere = mountBootstrappedScene(b, this.p, this.scene, this.camera, this.worldGroup, this.physics, this.particles, this.overlays);
    this.atmosphere.setCloudMode(this.cloudMode);
    this.active = true; void this.saveWorld(false); this.onSyncUI?.();
  }
  public stop() {
    this.active = false; this.stopBreak(); this.stopPlace(); this.clearInputs(); this.physics.clear(); this.particles.clear();
    this.chunks?.disposeAll(); this.chunks = null; this.overlays.dispose(); this.scene.remove(this.worldGroup);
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
    if (!this.chunks || !this.config) return null;
    // Input can arrive between render frames: target from the live player pose.
    const { position, yaw, pitch, eyeOffset } = this.p;
    _rayOrigin.set(position.x, position.y + eyeOffset, position.z);
    _camDir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    return { chunks: this.chunks, physics: this.physics, particles: this.particles, overlays: this.overlays, hotbar: this.hotbar, selectedSlot: this.selectedSlot, mode: this.config.mode, position: this.p.position, health: this.health, maxHealth: this.maxHealth, underwater: this.p.underwater, onGroundOrFlying: this.p.isGrounded || this.p.isFlying, hit: this.chunks.raycast(_rayOrigin, _camDir, 5.5), setHealth: (h) => { this.health = h; }, onHandSwing: this.onHandSwing, onSyncUI: this.onSyncUI };
  }
  public startBreak() { this.interact.miningHeld = true; const d = this.getDeps(); if (d) tryStartBreak(this.interact, d); }
  public stopBreak() { this.interact.miningHeld = false; this.interact.miningTarget = null; this.interact.miningProgress = 0; this.overlays.hideCrack(); }
  public startPlace() { this.interact.placeHeld = true; const d = this.getDeps(); if (d) executePlaceOrUse(d); this.interact.placeCooldown = 0.2; }
  public stopPlace() { this.interact.placeHeld = false; this.interact.placeCooldown = 0; }
  public setCloudMode(mode: 'off' | 'fast' | 'fancy') { this.cloudMode = mode; this.atmosphere?.setCloudMode(mode); }
  public setEffectVolume(volume: number) { openWorldAudio.setVolume(volume); }
  public setMode(mode: 'survival' | 'creative') { if (!this.config) return; this.config.mode = mode; if (mode === 'survival') this.p.isFlying = false; else this.health = this.maxHealth; this.onSyncUI?.(); }
  public setTimePreset(preset: 'morning' | 'noon' | 'sunset' | 'night') { this.timeOfDay = preset === 'morning' ? 0.08 : preset === 'noon' ? 0.25 : preset === 'sunset' ? 0.52 : 0.78; this.onSyncUI?.(); }
  public setRenderDistance(rd: number) { if (!this.config || !this.chunks) return; const c = Math.max(3, Math.min(8, Math.round(rd))); this.config.renderDistance = c; this.chunks.setRenderDistance(c); this.onSyncUI?.(); }
  public teleportToSpawn() { if (!this.sampler || !this.chunks) return; resetPlayerToSpawn(this.sampler, this.chunks, this.p); this.health = this.maxHealth; this.onSyncUI?.(); }
  public setHotbarSlot(slot: number, item: OWSlotItem | null) { if (slot >= 0 && slot < 9) { this.hotbar[slot] = item ? { ...item } : null; this.onSyncUI?.(); } }
  public giveBlockToInventory(blockId: OWBlock, count = 1) { return giveBlockToHotbar(this.hotbar, blockId, count); }
  public countBlockInHotbar(blockId: OWBlock) { return countBlockInHotbar(this.hotbar, blockId); }
  public canCraft(recipe: CraftRecipe) { return canCraftRecipe(this.hotbar, this.config?.mode ?? 'survival', recipe); }
  public craft(recipe: CraftRecipe) { const ok = executeCraftRecipe(this.hotbar, this.config?.mode ?? 'survival', recipe); if (ok) this.onSyncUI?.(); return ok; }
  public async saveWorld(showToast = true): Promise<boolean> { if (!this.config || !this.chunks) return false; const ok = await persistOpenWorld(this.config, this.chunks, this.p.position, this.p.yaw, this.p.pitch, this.health, this.timeOfDay, this.hotbar); if (ok && showToast) { this.savedToastAt = performance.now(); this.onSyncUI?.(); } return ok; }
  private takeDamage(dmg: number) { this.health = Math.max(0, this.health - dmg); this.hurtFlashUntil = performance.now() + 260; openWorldAudio.playDamage(); if (this.health <= 0) this.teleportToSpawn(); this.onSyncUI?.(); }
  public update(rawDelta: number) {
    if (!this.active || !this.chunks || !this.sampler || !this.config) return;
    const dt = Math.min(rawDelta, 0.05); this.fpsAccum += rawDelta; this.fpsFrames++;
    if (this.fpsAccum >= 0.4) { this.fps = Math.round(this.fpsFrames / this.fpsAccum); this.fpsAccum = 0; this.fpsFrames = 0; }
    this.chunks.updateStreaming(this.p.position.x, this.p.position.z, 3.2);
    if ((this.waterAnimTimer += dt) >= 0.16 && this.atlas) { this.waterAnimTimer = 0; (this.atlas.waterCanvas as HTMLCanvasElement & { stepFrame?: () => void }).stepFrame?.(); }
    if ((this.timeOfDay += dt / 480) >= 1) { this.timeOfDay -= 1; this.dayNumber += 1; }
    this.atmosphere?.update(this.scene, this.p.position, this.timeOfDay, this.p.underwater, this.config.renderDistance);
    stepPlayerPhysics(this.p, this.keys, this.mobileMove, this.mobileSneak, this.chunks, this.camera, this.config.mode === 'survival', dt, (d) => this.takeDamage(d), () => this.teleportToSpawn());
    openWorldAudio.updateListener(this.p.position, this.p.yaw, this.p.underwater);
    this.physics.update(dt, this.chunks, this.p.position, (b, n) => { const ok = this.giveBlockToInventory(b, n); if (ok) { openWorldAudio.playStep(OW_BLOCK_META[b]?.sound ?? 'grass', 0.22); this.onSyncUI?.(); } return ok; });
    if ((this.climateTimer += dt) >= 0.2) { this.climateTimer = 0; this.lastClimate = this.sampler.sampleClimate(this.p.position.x, this.p.position.z); }
    const deps = this.getDeps(); if (deps) stepInteraction(this.interact, deps, dt);
    this.particles.update(dt, this.chunks); if ((this.autoSaveTimer += dt) >= 20) { this.autoSaveTimer = 0; void this.saveWorld(false); }
  }
  public getSnapshot(): OpenWorldSnapshot { return buildOpenWorldSnapshot({ active: this.active, config: this.config, climate: this.lastClimate, position: this.p.position, yaw: this.p.yaw, health: this.health, maxHealth: this.maxHealth, isFlying: this.p.isFlying, inWater: this.p.inWater, underwater: this.p.underwater, isSprinting: this.p.isSprinting, fps: this.fps, loadedChunks: this.chunks?.chunks.size ?? 0, timeOfDay: this.timeOfDay, dayNumber: this.dayNumber, hotbar: this.hotbar, selectedSlot: this.selectedSlot, miningActive: this.interact.miningTarget !== null, hurtFlashUntil: this.hurtFlashUntil, savedToastAt: this.savedToastAt, targetBlockName: this.interact.targetBlockName }); }
}
