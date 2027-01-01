import * as THREE from 'three';
import { BlockType, ResourceCounts } from '../../types/game';
import {
  createIdleSoloState,
  loadSoloRecords,
  saveSoloRunResult,
  SoloRaiderKind,
  SoloWaveState,
} from '../../types/solo';
import { createCharacterModel, CharacterMesh } from '../graphics/characterModel';
import { VoxelWorld } from '../world/voxelWorld';
import { resolvePlayerMovement } from '../player/voxelCollision';
import { isRayBlockedByVoxels } from '../anticheat/espManager';
import { BlockParticleManager } from '../graphics/blockParticles';
import { sounds } from '../audio/soundManager';

interface RaiderConfig {
  kind: SoloRaiderKind;
  name: string;
  shirtColor: number;
  pantsColor: number;
  armorTier: number;
  swordId: 'sword_wood' | 'sword_stone' | 'sword_iron' | 'sword_diamond';
  maxHp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  blockBreakSpeed: number;
  scale: number;
  scoreValue: number;
  bountyIron: number;
  bountyGold: number;
  bountyDiamond: number;
  bountyEmerald: number;
}

interface ActiveRaider {
  id: number;
  config: RaiderConfig;
  mesh: CharacterMesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  isGrounded: boolean;
  hp: number;
  alive: boolean;
  hurtTimer: number;
  swingTimer: number;
  attackTimer: number;
  breakTimer: number;
  bedBreakTimer: number;
  jumpCooldown: number;
  laneX: number;
}

export interface SoloWaveCallbacks {
  onDamagePlayer: (amount: number, knockDir: THREE.Vector3) => void;
  onHealPlayer: (amount: number) => void;
  onDestroyRedBed: () => void;
  onAwardResources: (delta: Partial<ResourceCounts>) => void;
  onRecordKillStat: () => void;
  onRecordDamageDealt: (dmg: number) => void;
  onSyncUI: () => void;
}

const PREP_DURATION_MS = 4500;
const INTERMISSION_MS = 9500;
const COMBO_WINDOW_MS = 5500;
const SPAWN_INTERVAL_MS = 1350;
const RED_BED_TARGET = new THREE.Vector3(0, 11, 25);
const LANE_XS = [0, -6, 6];

export function buildWaveRoster(wave: number): SoloRaiderKind[] {
  const roster: SoloRaiderKind[] = [];
  if (wave === 1) {
    return ['scout', 'scout', 'scout'];
  }
  if (wave === 2) {
    return ['scout', 'scout', 'breaker', 'scout', 'bruiser'];
  }

  const isBossWave = wave % 3 === 0;
  const scouts = Math.min(6, 2 + Math.floor(wave * 0.55));
  const bruisers = Math.min(5, Math.floor((wave - 1) * 0.65));
  const breakers = Math.min(4, Math.floor(wave * 0.45));

  for (let i = 0; i < scouts; i++) roster.push('scout');
  for (let i = 0; i < bruisers; i++) roster.push('bruiser');
  for (let i = 0; i < breakers; i++) roster.push('breaker');
  const maxRegular = isBossWave ? 13 : 14;
  const trimmed = roster.slice(0, maxRegular);
  if (isBossWave) trimmed.push('boss');
  return trimmed;
}

function createRaiderConfig(kind: SoloRaiderKind, wave: number): RaiderConfig {
  const waveScale = Math.max(0, wave - 1);
  if (kind === 'scout') {
    return {
      kind,
      name: 'Batedor',
      shirtColor: 0x0ea5e9,
      pantsColor: 0x1e293b,
      armorTier: 0,
      swordId: wave >= 4 ? 'sword_stone' : 'sword_wood',
      maxHp: 12 + waveScale * 2,
      speed: Math.min(5.2, 4.1 + waveScale * 0.12),
      damage: 3 + Math.floor(waveScale / 3),
      attackCooldown: 0.72,
      blockBreakSpeed: 1.0,
      scale: 0.96,
      scoreValue: 100,
      bountyIron: 4,
      bountyGold: 1,
      bountyDiamond: 0,
      bountyEmerald: 0,
    };
  }
  if (kind === 'bruiser') {
    return {
      kind,
      name: 'Guerreiro',
      shirtColor: 0x4338ca,
      pantsColor: 0x0f172a,
      armorTier: wave >= 5 ? 2 : 1,
      swordId: wave >= 5 ? 'sword_iron' : 'sword_stone',
      maxHp: 22 + waveScale * 4,
      speed: Math.min(4.2, 3.35 + waveScale * 0.08),
      damage: 5 + Math.floor(waveScale / 2),
      attackCooldown: 0.85,
      blockBreakSpeed: 1.2,
      scale: 1.04,
      scoreValue: 180,
      bountyIron: 6,
      bountyGold: 2,
      bountyDiamond: wave >= 4 ? 1 : 0,
      bountyEmerald: 0,
    };
  }
  if (kind === 'breaker') {
    return {
      kind,
      name: 'Destruidor',
      shirtColor: 0xd97706,
      pantsColor: 0x292524,
      armorTier: 1,
      swordId: 'sword_iron',
      maxHp: 18 + waveScale * 3,
      speed: Math.min(4.4, 3.55 + waveScale * 0.09),
      damage: 4 + Math.floor(waveScale / 3),
      attackCooldown: 0.9,
      blockBreakSpeed: 2.35,
      scale: 1.0,
      scoreValue: 200,
      bountyIron: 5,
      bountyGold: 3,
      bountyDiamond: 1,
      bountyEmerald: 0,
    };
  }
  return {
    kind: 'boss',
    name: `★ Titã · Onda ${wave}`,
    shirtColor: 0x7e22ce,
    pantsColor: 0x1e1b4b,
    armorTier: 3,
    swordId: 'sword_diamond',
    maxHp: 56 + Math.max(0, wave - 3) * 18,
    speed: Math.min(3.9, 3.1 + Math.floor(wave / 3) * 0.14),
    damage: 7 + Math.floor(wave / 3),
    attackCooldown: 0.95,
    blockBreakSpeed: 2.8,
    scale: 1.18,
    scoreValue: 600,
    bountyIron: 12,
    bountyGold: 6,
    bountyDiamond: 2,
    bountyEmerald: 2,
  };
}

export class SoloWaveManager {
  private scene: THREE.Scene;
  private particles: BlockParticleManager;
  private raiders: ActiveRaider[] = [];
  private spawnQueue: SoloRaiderKind[] = [];
  private spawnTimerMs = 0;
  private nextId = 1;
  private state: SoloWaveState = createIdleSoloState();
  private waveStartBonusGiven = false;
  private tempVec = new THREE.Vector3();
  private tempDir = new THREE.Vector3();
  private tempPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, particles: BlockParticleManager) {
    this.scene = scene;
    this.particles = particles;
  }

  public get isActive(): boolean {
    return this.state.active;
  }

  public getSnapshot(): SoloWaveState {
    const boss = this.raiders.find((r) => r.alive && r.config.kind === 'boss');
    return {
      ...this.state,
      bossAlive: Boolean(boss),
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? boss.config.maxHp : 0,
      bossName: boss ? boss.config.name : '',
    };
  }

  public startRun(): void {
    this.clear();
    const records = loadSoloRecords();
    this.state = {
      active: true,
      wave: 1,
      phase: 'prep',
      timerRemainingMs: PREP_DURATION_MS,
      enemiesRemaining: 0,
      enemiesTotal: 0,
      kills: 0,
      score: 0,
      combo: 0,
      comboRemainingMs: 0,
      bestWave: records.bestWave,
      bestScore: records.bestScore,
      isNewRecord: false,
      eventText: 'Onda 1 em instantes — proteja sua cama!',
      eventUntil: performance.now() + PREP_DURATION_MS,
      bossAlive: false,
      bossHp: 0,
      bossMaxHp: 0,
      bossName: '',
    };
    this.waveStartBonusGiven = true;
  }

  public finishRun(): SoloWaveState {
    if (this.state.active) {
      const { records, isNewRecord } = saveSoloRunResult(
        this.state.wave,
        this.state.score,
        this.state.kills
      );
      this.state.bestWave = records.bestWave;
      this.state.bestScore = records.bestScore;
      this.state.isNewRecord = isNewRecord;
    }
    this.clearMeshes();
    this.spawnQueue = [];
    return this.getSnapshot();
  }

  public clear(): void {
    this.clearMeshes();
    this.spawnQueue = [];
    this.spawnTimerMs = 0;
    const records = loadSoloRecords();
    this.state = {
      ...createIdleSoloState(),
      bestWave: records.bestWave,
      bestScore: records.bestScore,
    };
  }

  private clearMeshes(): void {
    for (const r of this.raiders) {
      this.scene.remove(r.mesh);
    }
    this.raiders = [];
  }

  private setEvent(text: string, durationMs = 2600): void {
    this.state.eventText = text;
    this.state.eventUntil = performance.now() + durationMs;
  }

  private beginWave(wave: number): void {
    this.state.wave = wave;
    this.state.phase = 'combat';
    this.state.timerRemainingMs = 0;
    this.spawnQueue = buildWaveRoster(wave);
    this.state.enemiesTotal = this.spawnQueue.length;
    this.state.enemiesRemaining = this.spawnQueue.length;
    this.spawnTimerMs = 250;
    this.waveStartBonusGiven = false;

    const hasBoss = this.spawnQueue.includes('boss');
    if (hasBoss) {
      this.setEvent(`Onda ${wave} — Titã chegando!`, 3400);
      sounds.playBedBreak();
    } else {
      this.setEvent(`Onda ${wave} — ${this.spawnQueue.length} invasores!`, 2400);
      sounds.playClick();
    }
  }

  private spawnNextRaider(): void {
    const kind = this.spawnQueue.shift();
    if (!kind) return;
    const cfg = createRaiderConfig(kind, this.state.wave);
    const mesh = createCharacterModel(cfg.shirtColor, cfg.pantsColor, cfg.name);
    mesh.userData.isSceneActor = true;
    mesh.setArmorTier?.(cfg.armorTier);
    mesh.setHeldItem?.({ id: cfg.swordId, type: 'weapon' }, 'blue');
    mesh.scale.setScalar(cfg.scale);

    const laneX =
      kind === 'boss'
        ? 0
        : kind === 'breaker'
          ? (Math.random() < 0.5 ? -6 : 6)
          : LANE_XS[this.nextId % LANE_XS.length];
    const spawnX = laneX === 0 ? (Math.random() - 0.5) * 2 : laneX;
    const spawnZ = laneX === 0 ? -19 - Math.random() * 2 : -17.5 - Math.random() * 1.5;
    const position = new THREE.Vector3(spawnX, 10.5, spawnZ);
    mesh.position.copy(position);
    this.scene.add(mesh);

    this.raiders.push({
      id: this.nextId++,
      config: cfg,
      mesh,
      position,
      velocity: new THREE.Vector3(),
      isGrounded: true,
      hp: cfg.maxHp,
      alive: true,
      hurtTimer: 0,
      swingTimer: 0,
      attackTimer: 0.4,
      breakTimer: 0,
      bedBreakTimer: 0,
      jumpCooldown: 0,
      laneX,
    });
  }

  public getAlivePositions(): Array<{ x: number; y: number; z: number }> {
    return this.raiders
      .filter((r) => r.alive)
      .map((r) => ({ x: r.position.x, y: r.position.y, z: r.position.z }));
  }

  public tryMeleeHit(
    raycaster: THREE.Raycaster,
    bodyEyePos: THREE.Vector3,
    horizDir: THREE.Vector3,
    damage: number,
    world: VoxelWorld,
    callbacks: SoloWaveCallbacks
  ): boolean {
    if (!this.state.active || this.raiders.length === 0) return false;

    let closestRaider: ActiveRaider | null = null;
    let closestDist = Infinity;
    let closestPoint: THREE.Vector3 | null = null;

    for (const r of this.raiders) {
      if (!r.alive) continue;
      const hits = raycaster.intersectObject(r.mesh, true);
      if (hits.length === 0) continue;
      const dist = hits[0].distance;
      if (dist > 4.0 || dist >= closestDist) continue;
      closestRaider = r;
      closestDist = dist;
      closestPoint = hits[0].point;
    }

    if (!closestRaider || !closestPoint) return false;

    const blockHit = world.raycast(raycaster, closestDist);
    if (blockHit && blockHit.point.distanceTo(bodyEyePos) < closestDist - 0.15) return false;
    if (isRayBlockedByVoxels(bodyEyePos, closestPoint, world)) return false;

    closestRaider.hp -= damage;
    closestRaider.hurtTimer = 0.36;
    const kbPower = closestRaider.config.kind === 'boss' ? 4.2 : 6.8;
    closestRaider.velocity.x = horizDir.x * kbPower;
    closestRaider.velocity.z = horizDir.z * kbPower;
    closestRaider.velocity.y = Math.max(closestRaider.velocity.y, closestRaider.config.kind === 'boss' ? 2.6 : 4.2);
    closestRaider.isGrounded = false;
    callbacks.onRecordDamageDealt(damage);

    if (closestRaider.hp <= 0) {
      this.handleRaiderKilled(closestRaider, false, callbacks);
    }
    return true;
  }

  private handleRaiderKilled(
    raider: ActiveRaider,
    isVoidKill: boolean,
    callbacks: SoloWaveCallbacks
  ): void {
    if (!raider.alive) return;
    raider.alive = false;
    this.scene.remove(raider.mesh);

    const now = performance.now();
    this.state.combo = this.state.comboRemainingMs > 0 ? Math.min(6, this.state.combo + 1) : 1;
    this.state.comboRemainingMs = COMBO_WINDOW_MS;

    const voidMult = isVoidKill ? 1.5 : 1;
    const comboMult = 1 + (this.state.combo - 1) * 0.25;
    const points = Math.round(raider.config.scoreValue * voidMult * comboMult);
    this.state.score += points;
    this.state.kills += 1;
    callbacks.onRecordKillStat();

    const bonusGold = this.state.combo >= 3 ? Math.floor(this.state.combo / 2) : 0;
    callbacks.onAwardResources({
      iron: raider.config.bountyIron,
      gold: raider.config.bountyGold + bonusGold,
      diamond: raider.config.bountyDiamond,
      emerald: raider.config.bountyEmerald,
    });

    if (isVoidKill) {
      this.setEvent(`Queda no vazio! +${points} pts`, 2000);
      sounds.playPickup();
    } else if (raider.config.kind === 'boss') {
      this.setEvent(`Titã derrotado! +${points} pts · +2 Esmeralda`, 3200);
      sounds.playVictory();
    } else if (this.state.combo >= 2) {
      this.setEvent(`Combo x${this.state.combo}! +${points} pts`, 1900);
      if (now > this.state.eventUntil) this.state.eventUntil = now + 1900;
      sounds.playPickup();
    }

    this.raiders = this.raiders.filter((r) => r.id !== raider.id);
    this.state.enemiesRemaining = this.spawnQueue.length + this.raiders.length;
    callbacks.onSyncUI();
  }

  private tryBreakBlockingVoxel(raider: ActiveRaider, targetX: number, targetZ: number, world: VoxelWorld, dt: number): boolean {
    const dirX = targetX - raider.position.x;
    const dirZ = targetZ - raider.position.z;
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.05) return false;
    const stepX = Math.round(raider.position.x + (dirX / len) * 0.9);
    const stepZ = Math.round(raider.position.z + (dirZ / len) * 0.9);
    const baseY = Math.round(raider.position.y);

    for (const checkY of [baseY + 1, baseY]) {
      const bType = world.getBlock(stepX, checkY, stepZ);
      if (
        bType === BlockType.AIR ||
        bType === BlockType.BED_RED ||
        bType === BlockType.BED_BLUE
      ) {
        continue;
      }
      // Don't break the arena floor or spawn platforms underneath
      if (checkY <= 10) continue;
      if (bType === BlockType.GOLD_BLOCK || bType === BlockType.DIAMOND_BLOCK || bType === BlockType.EMERALD_BLOCK) {
        continue;
      }
      const hardness = bType === BlockType.OBSIDIAN ? 4.2 : bType === BlockType.WOOD ? 1.45 : bType === BlockType.STONE ? 1.85 : 0.75;
      raider.breakTimer += dt * raider.config.blockBreakSpeed;
      raider.swingTimer = 0.24;
      if (raider.breakTimer >= hardness) {
        raider.breakTimer = 0;
        world.removeBlock(stepX, checkY, stepZ);
        this.particles.spawnBreakExplosion(new THREE.Vector3(stepX, checkY, stepZ), bType);
        sounds.playBlockBreak();
      }
      return true;
    }
    raider.breakTimer = 0;
    return false;
  }

  public update(
    delta: number,
    time: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    redBedIntact: boolean,
    world: VoxelWorld,
    callbacks: SoloWaveCallbacks
  ): void {
    if (!this.state.active) return;
    const dt = Math.min(delta, 0.05);
    const dtMs = dt * 1000;

    if (this.state.comboRemainingMs > 0) {
      this.state.comboRemainingMs = Math.max(0, this.state.comboRemainingMs - dtMs);
      if (this.state.comboRemainingMs === 0) {
        this.state.combo = 0;
      }
    }

    if (this.state.phase === 'prep' || this.state.phase === 'intermission') {
      this.state.timerRemainingMs = Math.max(0, this.state.timerRemainingMs - dtMs);
      if (this.state.timerRemainingMs === 0) {
        const nextWave = this.state.phase === 'prep' ? 1 : this.state.wave + 1;
        this.beginWave(nextWave);
        callbacks.onSyncUI();
      }
      return;
    }

    // Combat phase: spawn raiders progressively
    if (this.spawnQueue.length > 0) {
      this.spawnTimerMs -= dtMs;
      if (this.spawnTimerMs <= 0) {
        this.spawnNextRaider();
        this.spawnTimerMs = Math.max(700, SPAWN_INTERVAL_MS - this.state.wave * 55);
      }
    }

    const aliveSnapshot = [...this.raiders];
    for (const r of aliveSnapshot) {
      if (!r.alive) continue;
      if (r.hurtTimer > 0) r.hurtTimer = Math.max(0, r.hurtTimer - dt);
      if (r.swingTimer > 0) r.swingTimer = Math.max(0, r.swingTimer - dt);
      if (r.attackTimer > 0) r.attackTimer = Math.max(0, r.attackTimer - dt);
      if (r.jumpCooldown > 0) r.jumpCooldown = Math.max(0, r.jumpCooldown - dt);

      const distToPlayer = playerAlive ? r.position.distanceTo(playerPos) : Infinity;
      const distToBed = r.position.distanceTo(RED_BED_TARGET);

      // Decide target: follow lane bridge until on Red island, then prioritize bed/player by archetype
      let targetX = r.laneX;
      let targetZ = 14;
      let chasingPlayer = false;

      if (r.position.z >= 12.5) {
        const aggroRange = r.config.kind === 'breaker' ? 3.8 : r.config.kind === 'boss' ? 10 : 8.5;
        if (!redBedIntact || (playerAlive && distToPlayer <= aggroRange)) {
          targetX = playerPos.x;
          targetZ = playerPos.z;
          chasingPlayer = true;
        } else {
          targetX = RED_BED_TARGET.x;
          targetZ = RED_BED_TARGET.z;
        }
      } else if (playerAlive && distToPlayer <= 6.2) {
        targetX = playerPos.x;
        targetZ = playerPos.z;
        chasingPlayer = true;
      }

      this.tempDir.set(targetX - r.position.x, 0, targetZ - r.position.z);
      const flatDist = this.tempDir.length();
      if (flatDist > 0.05) {
        this.tempDir.divideScalar(flatDist);
      }

      // Gentle crowd separation so raiders never stack into one blob
      let sepX = 0;
      let sepZ = 0;
      for (const other of aliveSnapshot) {
        if (!other.alive || other.id === r.id) continue;
        const dx = r.position.x - other.position.x;
        const dz = r.position.z - other.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < 1.35) {
          const push = (1.16 - Math.sqrt(dSq)) * 2.2;
          sepX += dx * push;
          sepZ += dz * push;
        }
      }

      const desiredVx = this.tempDir.x * r.config.speed + sepX;
      const desiredVz = this.tempDir.z * r.config.speed + sepZ;
      const accel = r.hurtTimer > 0.14 ? 2.5 : 8.5;
      r.velocity.x += (desiredVx - r.velocity.x) * Math.min(1, dt * accel);
      r.velocity.z += (desiredVz - r.velocity.z) * Math.min(1, dt * accel);
      r.velocity.y -= 22 * dt;

      // Stay on bridge if crossing void unless knocked back
      const onBridgeZone = r.position.z > -15 && r.position.z < 13;
      const prevX = r.position.x;
      const prevZ = r.position.z;

      const moveRes = resolvePlayerMovement(
        r.position,
        r.velocity,
        dt,
        0.34,
        1.8,
        world,
        onBridgeZone && r.hurtTimer <= 0,
        r.isGrounded,
        false,
        false
      );
      r.isGrounded = moveRes.isGrounded;

      // Void kill!
      if (r.position.y < 5.0) {
        this.handleRaiderKilled(r, true, callbacks);
        continue;
      }

      // If blocked horizontally, try breaking wall or hopping over 1-block step
      const movedDist = Math.hypot(r.position.x - prevX, r.position.z - prevZ);
      if (flatDist > 1.2 && movedDist < dt * 0.7 && r.hurtTimer <= 0) {
        const breaking = this.tryBreakBlockingVoxel(r, targetX, targetZ, world, dt);
        if (!breaking && r.isGrounded && r.jumpCooldown <= 0) {
          r.velocity.y = 7.8;
          r.isGrounded = false;
          r.jumpCooldown = 0.65;
        }
      } else {
        r.breakTimer = 0;
      }

      // Bed destruction if adjacent to Red Bed
      if (redBedIntact && distToBed <= 2.35 && !chasingPlayer) {
        r.bedBreakTimer += dt * r.config.blockBreakSpeed;
        r.swingTimer = 0.24;
        if (r.bedBreakTimer >= 1.9) {
          r.bedBreakTimer = 0;
          this.setEvent('Sua cama foi destruída! Última vida!', 3600);
          callbacks.onDestroyRedBed();
        }
      } else {
        r.bedBreakTimer = 0;
      }

      // Melee attack against player
      if (playerAlive && distToPlayer <= (r.config.kind === 'boss' ? 3.2 : 2.65) && r.attackTimer <= 0) {
        r.attackTimer = r.config.attackCooldown;
        r.swingTimer = 0.26;
        this.tempVec.subVectors(playerPos, r.position);
        this.tempVec.y = 0;
        if (this.tempVec.lengthSq() > 0.0001) this.tempVec.normalize();
        else this.tempVec.set(0, 0, 1);
        callbacks.onDamagePlayer(r.config.damage, this.tempVec.clone());
      }

      // Visual sync & animation
      r.mesh.position.copy(r.position);
      const targetYaw = Math.atan2(targetX - r.position.x, targetZ - r.position.z);
      let yawDiff = (targetYaw - r.mesh.rotation.y + Math.PI) % (Math.PI * 2);
      if (yawDiff < 0) yawDiff += Math.PI * 2;
      yawDiff -= Math.PI;
      r.mesh.rotation.y += yawDiff * Math.min(1, dt * 10);

      const isMoving = Math.hypot(r.velocity.x, r.velocity.z) > 0.35;
      r.mesh.updateAnimation(time + r.id * 0.7, isMoving, 8.5, {
        hurtProgress: r.hurtTimer > 0 ? 1 - r.hurtTimer / 0.36 : 0,
        swingProgress: r.swingTimer > 0 ? 1 - r.swingTimer / 0.26 : 0,
      });
    }

    this.state.enemiesRemaining = this.spawnQueue.length + this.raiders.length;

    // Wave cleared!
    if (this.spawnQueue.length === 0 && this.raiders.length === 0 && !this.waveStartBonusGiven) {
      this.waveStartBonusGiven = true;
      const cleared = this.state.wave;
      const bonusScore = cleared * 150;
      const bonusIron = 10 + cleared * 2;
      const bonusGold = 3 + Math.floor(cleared / 2);
      const bonusDiamond = cleared % 2 === 0 ? 1 : 0;
      const bonusEmerald = cleared % 3 === 0 ? 1 : 0;

      this.state.score += bonusScore;
      this.state.phase = 'intermission';
      this.state.timerRemainingMs = INTERMISSION_MS;
      callbacks.onHealPlayer(8);
      callbacks.onAwardResources({
        iron: bonusIron,
        gold: bonusGold,
        diamond: bonusDiamond,
        emerald: bonusEmerald,
      });
      this.setEvent(`Onda ${cleared} limpa! +${bonusScore} pts · +8 Vida`, 3400);
      sounds.playVictory();
      this.tempPos.set(0, 11, 21);
      callbacks.onSyncUI();
    }
  }
}
