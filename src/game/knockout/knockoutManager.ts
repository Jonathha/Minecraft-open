import * as THREE from 'three';
import type { KnockoutArenaId } from '../../shared/knockoutArenas';
import {
  KNOCKOUT_CONFIG,
  clampPower,
  getTerraceSeatPosition,
  isInsideTerraceWalkBounds,
  normalizeAngle,
} from '../../shared/knockoutConfig';
import type {
  KnockoutAcFlagPayload,
  KnockoutClientState,
  KnockoutFighterSnapshot,
  KnockoutRoomSnapshot,
  KnockoutViewPerspective,
} from '../../types/knockout';
import { sounds } from '../audio/soundManager';
import { computePlayerVelocity } from '../player/playerMovementMath';
import { buildKnockoutArena, type KnockoutArenaVisuals } from './knockoutArenaBuilder';
import { KnockoutVisualsManager } from './knockoutVisuals';

export interface KnockoutNetworkSender {
  joinKnockout: (name: string) => void;
  leaveKnockout: () => void;
  sendKnockoutAimUpdate: (angle: number, power: number) => void;
  sendKnockoutLockAim: (angle: number, power: number) => void;
  sendKnockoutTerraceMove: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    moving: boolean,
    sneaking?: boolean
  ) => void;
  sendRawKnockoutPacket: (type: string, payload: Record<string, unknown>) => void;
  sendKnockoutRematch: () => void;
  sendKnockoutSetArena: (arenaId: KnockoutArenaId) => void;
}

export class KnockoutManager {
  public active = false;
  public snapshot: KnockoutRoomSnapshot | null = null;
  public localAngle = 0;
  public localPower: number = KNOCKOUT_CONFIG.DEFAULT_POWER;
  public localLocked = false;
  public viewPerspective: KnockoutViewPerspective = 'third';
  public cameraMode: 'deck' | 'follow' = 'deck';
  public followTargetId: string | null = null;
  public acAlert: KnockoutAcFlagPayload | null = null;
  public acAlertUntil = 0;
  public acHistory: KnockoutAcFlagPayload[] = [];
  public localArenaRoam = false;
  public localFlyEnabled = false;
  public localAntiKbEnabled = false;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private arena: KnockoutArenaVisuals | null = null;
  private currentArenaId: KnockoutArenaId = 'sunlit';
  private visuals: KnockoutVisualsManager | null = null;
  private lastAimSendAt = 0;
  private lastTerraceSendAt = 0;
  private lastKnownRound = 0;
  private needsFighterSnap = false;
  private lookPitch = 0.22;
  private localFlying = false;
  private localAnchorPos: THREE.Vector3 | null = null;

  // BedWars-parity terrace player state (square elevated terrace)
  private terracePos = new THREE.Vector3(0, KNOCKOUT_CONFIG.SPECTATOR_DECK_Y, getTerraceSeatPosition(0).z);
  private terraceVel = new THREE.Vector3();
  private terraceYaw = Math.PI;
  private terracePitch = 0.28;
  private terraceEyeOffset: number = KNOCKOUT_CONFIG.SPECTATOR_EYE_OFFSET;
  private terraceInitialized = false;
  private terraceMoving = false;
  private terraceSneaking = false;
  private terraceGrounded = true;
  private mobileMoveX = 0;
  private mobileMoveY = 0;
  private mobileSneak = false;
  private keyLeft = false;
  private keyRight = false;
  private keyUp = false;
  private keyDown = false;
  private keyJump = false;
  private keySneak = false;
  private keyFlyL = false;

  private camShake = 0;
  private lastTickTime = 0;
  private currentCamPos = new THREE.Vector3(0, 12, 34);
  private currentLookAt = new THREE.Vector3(0, 1, 0);
  public onSyncUI?: () => void;
  public onRequestShadowUpdate?: () => void;
  public onArenaRebuilt?: () => void;
  public getSender?: () => KnockoutNetworkSender | null;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
  }

  public start(playerName: string): void {
    this.stop(false);
    this.active = true;
    this.snapshot = null;
    this.localAngle = 0;
    this.localPower = KNOCKOUT_CONFIG.DEFAULT_POWER;
    this.localLocked = false;
    this.viewPerspective = 'third';
    this.cameraMode = 'deck';
    this.followTargetId = null;
    this.acAlert = null;
    this.acAlertUntil = 0;
    this.acHistory = [];
    this.localArenaRoam = false;
    this.localFlyEnabled = false;
    this.localFlying = false;
    this.localAntiKbEnabled = false;
    this.localAnchorPos = null;
    this.lastKnownRound = 0;
    this.camShake = 0;
    this.lookPitch = 0.22;
    this.terraceInitialized = false;
    this.terraceVel.set(0, 0, 0);
    this.terraceEyeOffset = KNOCKOUT_CONFIG.SPECTATOR_EYE_OFFSET;
    this.terraceGrounded = true;
    this.terraceMoving = false;
    this.terraceSneaking = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileSneak = false;

    this.currentArenaId = 'sunlit';
    this.arena = buildKnockoutArena(this.scene, this.currentArenaId);
    this.visuals = new KnockoutVisualsManager(this.scene);

    const startSeat = getTerraceSeatPosition(0);
    this.terracePos.set(startSeat.x, startSeat.y, startSeat.z);
    this.currentCamPos.set(0, KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 4.5, 36);
    this.currentLookAt.set(0, 1.0, 0);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    this.getSender?.()?.joinKnockout(playerName);
    this.onRequestShadowUpdate?.();
    this.onSyncUI?.();
  }

  public stop(notifyServer = true): void {
    if (notifyServer && this.active) {
      this.getSender?.()?.leaveKnockout();
    }
    this.active = false;
    this.keyLeft = false;
    this.keyRight = false;
    this.keyUp = false;
    this.keyDown = false;
    this.keyJump = false;
    this.keySneak = false;
    this.keyFlyL = false;
    this.localFlying = false;
    this.localAnchorPos = null;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileSneak = false;
    this.terraceVel.set(0, 0, 0);
    this.visuals?.clear();
    this.visuals = null;
    this.arena?.dispose();
    this.arena = null;
    this.snapshot = null;
    this.terraceInitialized = false;
  }

  public applySnapshot(snap: KnockoutRoomSnapshot): void {
    if (!this.active) return;

    const prevPhase = this.snapshot?.phase;
    const prevRole = this.snapshot?.selfRole;
    this.snapshot = snap;

    if (this.arena && snap.arenaId && this.currentArenaId !== snap.arenaId) {
      this.arena.dispose();
      this.currentArenaId = snap.arenaId;
      this.arena = buildKnockoutArena(this.scene, snap.arenaId);
      this.onArenaRebuilt?.();
      this.onRequestShadowUpdate?.();
    }

    if (snap.phase === 'aiming' && (prevPhase !== 'aiming' || snap.round !== this.lastKnownRound)) {
      this.lastKnownRound = snap.round;
      this.needsFighterSnap = true;
      this.localLocked = Boolean(snap.selfAim?.lockedIn);
      const self = this.getSelfFighter();
      if (this.localAntiKbEnabled && self) {
        this.localAnchorPos = new THREE.Vector3(self.x, self.y, self.z);
      }
      if (snap.selfAim) {
        this.localAngle = snap.selfAim.angle;
        this.localPower = snap.selfAim.power;
      } else if (self) {
        this.localAngle = self.facingAngle;
        this.localPower = KNOCKOUT_CONFIG.DEFAULT_POWER;
      }
      this.lookPitch = 0.22;
      if (prevPhase && prevPhase !== 'aiming') {
        sounds.playClick();
      }
    }

    if (snap.selfAim?.lockedIn) {
      this.localLocked = true;
    }

    if (snap.selfRole === 'spectator' && (!this.terraceInitialized || prevRole === 'fighter')) {
      const selfSpec = snap.spectators.find((s) => s.id === snap.selfId);
      const seatPos = selfSpec
        ? { x: selfSpec.x, y: selfSpec.y, z: selfSpec.z, yaw: selfSpec.yaw }
        : getTerraceSeatPosition(0);
      this.terracePos.set(seatPos.x, seatPos.y, seatPos.z);
      this.terraceVel.set(0, 0, 0);
      this.terraceYaw = seatPos.yaw;
      this.terracePitch = 0.28;
      this.terraceEyeOffset = KNOCKOUT_CONFIG.SPECTATOR_EYE_OFFSET;
      this.terraceGrounded = true;
      this.terraceSneaking = false;
      this.terraceInitialized = true;
      this.cameraMode = 'deck';
    }

    if (snap.selfRole === 'fighter' && prevRole === 'spectator') {
      this.terraceInitialized = false;
      this.localArenaRoam = false;
      this.localFlying = false;
      this.keyFlyL = false;
      const self = this.getSelfFighter();
      if (this.localAntiKbEnabled && self) {
        this.localAnchorPos = new THREE.Vector3(self.x, self.y, self.z);
      }
    }

    this.onSyncUI?.();
  }

  public applyImpact(x: number, z: number, intensity: number): void {
    if (!this.active) return;
    this.visuals?.spawnBurst(x, KNOCKOUT_CONFIG.ARENA_Y, z, 0xf59e0b, 3.0 + intensity * 3.0);
    if (!this.localAntiKbEnabled) {
      this.camShake = Math.min(0.45, Math.max(this.camShake, 0.14 + intensity * 0.24));
    }
    sounds.playHit();
  }

  public applyEliminated(x: number, z: number): void {
    if (!this.active) return;
    this.visuals?.spawnBurst(x, KNOCKOUT_CONFIG.ARENA_Y, z, 0xef4444, 5.2);
    this.camShake = Math.max(this.camShake, 0.32);
    sounds.playTeleport();
  }

  public applyLaunch(): void {
    if (!this.active) return;
    this.camShake = Math.max(this.camShake, 0.18);
    sounds.playClick();
  }

  public applyAcFlag(payload: KnockoutAcFlagPayload): void {
    if (!this.active) return;
    if (payload.rule !== 'KO_SETBACK_WAIT') {
      this.acAlert = payload;
      this.acAlertUntil = performance.now() + 4500;
      this.acHistory = [payload, ...this.acHistory].slice(0, 24);
    }
    if (
      !this.localArenaRoam &&
      (payload.setbackPos ||
        payload.rule === 'KO_TERRACE_BREACH' ||
        payload.rule === 'KO_TERRACE_OOB' ||
        payload.rule === 'KO_TERRACE_FLY' ||
        payload.rule === 'KO_TERRACE_TELEPORT' ||
        payload.rule === 'KO_SETBACK_WAIT' ||
        payload.rule === 'Float / Forward Mid-Air Fly' ||
        payload.rule === 'Air Speed / Glide Teleport' ||
        payload.rule === 'Y-Fly / Instant Vertical Ascend' ||
        payload.rule === 'Ghost Block Jump / Unverified Surface Jump' ||
        payload.rule === 'High Jump / Impossible Jump Ascent' ||
        payload.rule === 'Air Gravity Simulation / Forced Fall' ||
        payload.rule === 'Fall Boost / Mid-Air Fly Activation' ||
        payload.rule === 'Air Glide / Forward Air Boost' ||
        payload.rule === 'Repeated Fly Attempt / Continuous Setback' ||
        payload.rule === 'Air Freeze / Mid-Air Packet Stall' ||
        payload.rule === 'Sustained Speed Excess / Movement Speed Abuse' ||
        payload.rule === 'Sneak Speed Hack / Shift Speed Exceeded' ||
        payload.rule === 'Auto-TP / Illegal Teleportation' ||
        payload.rule === 'Fake Lag / Delayed Teleport' ||
        payload.rule === 'Fake Lag / Blink Teleport')
    ) {
      if (payload.setbackPos) {
        this.terracePos.set(payload.setbackPos.x, payload.setbackPos.y, payload.setbackPos.z);
        if (payload.forcedFall) {
          this.terraceVel.set(0, Math.min(this.terraceVel.y, -5.0), 0);
          this.terraceGrounded = false;
        } else {
          this.terraceVel.set(0, 0, 0);
          this.terraceGrounded = payload.setbackPos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 0.05;
        }
      } else {
        const selfSpec = this.snapshot?.spectators.find((s) => s.id === this.snapshot?.selfId);
        if (selfSpec) {
          this.terracePos.set(selfSpec.x, selfSpec.y, selfSpec.z);
          this.terraceVel.set(0, 0, 0);
          this.terraceGrounded = true;
        }
      }
    }
    this.onSyncUI?.();
  }

  public clearAcHistory(): void {
    this.acHistory = [];
    this.acAlert = null;
    this.acAlertUntil = 0;
    this.onSyncUI?.();
  }

  public setLocalArenaRoam(enabled: boolean): void {
    this.localArenaRoam = enabled;
    if (!enabled) {
      this.resetToTerrace();
      return;
    }
    this.onSyncUI?.();
  }

  public setLocalFlyEnabled(enabled: boolean): void {
    this.localFlyEnabled = enabled;
    if (!enabled) {
      this.keyFlyL = false;
      this.localFlying = false;
    }
    this.onSyncUI?.();
  }

  public setLocalAntiKbEnabled(enabled: boolean): void {
    this.localAntiKbEnabled = enabled;
    if (enabled) {
      const self = this.getSelfFighter();
      if (self && this.snapshot?.selfRole === 'fighter') {
        this.localAnchorPos = new THREE.Vector3(self.x, self.y, self.z);
      } else {
        this.localAnchorPos = this.terracePos.clone();
      }
      this.camShake = 0;
    } else {
      this.localAnchorPos = null;
      this.needsFighterSnap = true;
    }
    this.onSyncUI?.();
  }

  public resetToTerrace(): void {
    const selfSpec = this.snapshot?.spectators.find((s) => s.id === this.snapshot?.selfId);
    const seatPos = selfSpec
      ? { x: selfSpec.x, y: selfSpec.y, z: selfSpec.z, yaw: selfSpec.yaw }
      : getTerraceSeatPosition(0);
    this.terracePos.set(seatPos.x, seatPos.y, seatPos.z);
    this.terraceVel.set(0, 0, 0);
    this.terraceYaw = seatPos.yaw;
    this.terracePitch = 0.22;
    this.terraceGrounded = true;
    this.terraceSneaking = false;
    this.onSyncUI?.();
  }

  public sendCurrentTerracePosToServer(): void {
    if (!this.active) return;
    this.getSender?.()?.sendRawKnockoutPacket('knockout:terrace_move', {
      x: Number(this.terracePos.x.toFixed(2)),
      y: Number(this.terracePos.y.toFixed(2)),
      z: Number(this.terracePos.z.toFixed(2)),
      yaw: Number(this.terraceYaw.toFixed(3)),
      moving: this.terraceMoving,
      sneaking: this.terraceSneaking,
    });
  }

  public setArena(arenaId: KnockoutArenaId): void {
    if (!this.active) return;
    sounds.playClick();
    this.getSender?.()?.sendKnockoutSetArena(arenaId);
  }

  public getTerracePosition(): { x: number; y: number; z: number; yaw: number } {
    return {
      x: this.terracePos.x,
      y: this.terracePos.y,
      z: this.terracePos.z,
      yaw: this.terraceYaw,
    };
  }

  public sendRawAcTest(type: string, payload: Record<string, unknown>): void {
    if (!this.active) return;
    this.getSender?.()?.sendRawKnockoutPacket(type, payload);
  }

  public getSelfFighter(): KnockoutFighterSnapshot | undefined {
    if (!this.snapshot) return undefined;
    return this.snapshot.fighters.find((f) => f.isSelf);
  }

  public isWalkingTerrace(): boolean {
    if (!this.active || !this.snapshot) return false;
    return (
      (this.snapshot.selfRole === 'spectator' || !this.snapshot.selfAlive) &&
      this.cameraMode === 'deck' &&
      this.snapshot.phase !== 'ended'
    );
  }

  public canAimNow(): boolean {
    if (!this.active || !this.snapshot) return false;
    return (
      this.snapshot.phase === 'aiming' &&
      this.snapshot.selfRole === 'fighter' &&
      this.snapshot.selfAlive &&
      !this.localLocked
    );
  }

  public setPower(power: number): void {
    if (!this.canAimNow()) return;
    this.localPower = clampPower(power);
    this.throttledSendAim();
    this.onSyncUI?.();
  }

  public setAngle(angle: number): void {
    if (!this.canAimNow()) return;
    this.localAngle = normalizeAngle(angle);
    this.throttledSendAim();
    this.onSyncUI?.();
  }

  public toggleViewPerspective(): void {
    this.viewPerspective = this.viewPerspective === 'third' ? 'first' : 'third';
    sounds.playClick();
    this.onSyncUI?.();
  }

  public handleLookDrag(deltaX: number, deltaY: number): void {
    if (!this.active) return;
    const sens = 0.0055;
    if (this.isWalkingTerrace()) {
      this.terraceYaw = normalizeAngle(this.terraceYaw - deltaX * sens);
      this.terracePitch = Math.max(-0.55, Math.min(0.85, this.terracePitch + deltaY * sens));
      return;
    }

    if (this.canAimNow()) {
      this.localAngle = normalizeAngle(this.localAngle - deltaX * sens);
      this.lookPitch = Math.max(-0.22, Math.min(0.75, this.lookPitch + deltaY * sens));
      this.throttledSendAim();
      return;
    }

    this.lookPitch = Math.max(-0.22, Math.min(0.75, this.lookPitch + deltaY * sens));
    if (this.snapshot?.selfRole === 'spectator' && this.cameraMode === 'follow') {
      this.terraceYaw = normalizeAngle(this.terraceYaw - deltaX * sens);
    }
  }

  public setMobileMoveVector(x: number, y: number): void {
    this.mobileMoveX = Math.max(-1, Math.min(1, x));
    this.mobileMoveY = Math.max(-1, Math.min(1, y));
  }

  public setMobileSneak(sneaking: boolean): void {
    this.mobileSneak = sneaking;
  }

  public triggerTerraceJump(): void {
    if (!this.isWalkingTerrace() || !this.terraceGrounded) return;
    this.terraceVel.y = KNOCKOUT_CONFIG.TERRACE_JUMP_VELOCITY;
    this.terraceGrounded = false;
  }

  public setTerraceJumpHeld(held: boolean): void {
    this.keyJump = held;
    if (held) {
      this.triggerTerraceJump();
    }
  }

  public lockAim(): void {
    if (!this.canAimNow()) return;
    this.localLocked = true;
    sounds.playClick();
    this.getSender?.()?.sendKnockoutLockAim(this.localAngle, this.localPower);
    this.onSyncUI?.();
  }

  public requestRematch(): void {
    if (!this.active) return;
    sounds.playClick();
    this.getSender?.()?.sendKnockoutRematch();
  }

  public setCameraMode(mode: 'deck' | 'follow'): void {
    this.cameraMode = mode;
    if (mode === 'follow' && !this.followTargetId && this.snapshot) {
      const alive = this.snapshot.fighters.find((f) => f.alive);
      this.followTargetId = alive?.id ?? null;
    }
    this.onSyncUI?.();
  }

  public cycleFollowTarget(dir: 1 | -1): void {
    if (!this.snapshot) return;
    const alive = this.snapshot.fighters.filter((f) => f.alive);
    if (alive.length === 0) return;
    const idx = alive.findIndex((f) => f.id === this.followTargetId);
    const next = idx === -1 ? 0 : (idx + dir + alive.length) % alive.length;
    this.followTargetId = alive[next].id;
    this.cameraMode = 'follow';
    this.onSyncUI?.();
  }

  public handleKeyDown(e: KeyboardEvent): void {
    if (!this.active) return;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyLeft = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyRight = true;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.keyUp = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.keyDown = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.shiftKey) this.keySneak = true;
    if (e.code === 'KeyL' || e.key.toLowerCase() === 'l') {
      this.keyFlyL = true;
    }

    if ((e.code === 'KeyC' || e.code === 'KeyV') && !e.repeat) {
      this.toggleViewPerspective();
      return;
    }

    if (e.code === 'Space') {
      if (this.isWalkingTerrace()) {
        e.preventDefault();
        this.keyJump = true;
      } else if (!e.repeat && this.canAimNow()) {
        e.preventDefault();
        this.lockAim();
      }
      return;
    }

    if (e.code === 'Enter' && !e.repeat && this.canAimNow()) {
      e.preventDefault();
      this.lockAim();
    }
  }

  public handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyLeft = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyRight = false;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.keyUp = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.keyDown = false;
    if (e.code === 'KeyL' || e.key.toLowerCase() === 'l') this.keyFlyL = false;
    if (e.code === 'Space') this.keyJump = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.shiftKey) this.keySneak = false;
    }
  }

  public handleWheel(deltaY: number): void {
    if (!this.canAimNow()) return;
    const step = deltaY < 0 ? 0.05 : -0.05;
    this.setPower(this.localPower + step);
  }

  private throttledSendAim(): void {
    const now = performance.now();
    if (now - this.lastAimSendAt < 45) return;
    this.lastAimSendAt = now;
    this.getSender?.()?.sendKnockoutAimUpdate(this.localAngle, this.localPower);
  }

  private throttledSendTerrace(): void {
    const now = performance.now();
    if (now - this.lastTerraceSendAt < 65) return;
    this.lastTerraceSendAt = now;
    this.getSender?.()?.sendKnockoutTerraceMove(
      Number(this.terracePos.x.toFixed(2)),
      Number(this.terracePos.y.toFixed(2)),
      Number(this.terracePos.z.toFixed(2)),
      Number(this.terraceYaw.toFixed(3)),
      this.terraceMoving,
      this.terraceSneaking
    );
  }

  public getState(): KnockoutClientState {
    const insideServerBounds =
      isInsideTerraceWalkBounds(this.terracePos.x, this.terracePos.z) &&
      this.terracePos.y >= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y - 0.25 &&
      this.terracePos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + KNOCKOUT_CONFIG.TERRACE_MAX_JUMP_HEIGHT;
    const self = this.getSelfFighter();
    const isFighter = this.snapshot?.selfRole === 'fighter' && Boolean(self);
    const serverPos = isFighter && self
      ? { x: Number(self.x.toFixed(2)), y: Number(self.y.toFixed(2)), z: Number(self.z.toFixed(2)) }
      : null;
    const anchorPos = this.localAntiKbEnabled && this.localAnchorPos
      ? {
          x: Number(this.localAnchorPos.x.toFixed(2)),
          y: Number(this.localAnchorPos.y.toFixed(2)),
          z: Number(this.localAnchorPos.z.toFixed(2)),
        }
      : null;
    const driftMeters =
      anchorPos && serverPos
        ? Number(
            Math.hypot(
              serverPos.x - anchorPos.x,
              serverPos.y - anchorPos.y,
              serverPos.z - anchorPos.z
            ).toFixed(2)
          )
        : 0;
    return {
      active: this.active,
      snapshot: this.snapshot,
      localAngle: this.localAngle,
      localPower: this.localPower,
      localLocked: this.localLocked,
      viewPerspective: this.viewPerspective,
      cameraMode: this.cameraMode,
      followTargetId: this.followTargetId,
      acAlert: this.acAlert,
      acAlertUntil: this.acAlertUntil,
      acHistory: this.acHistory,
      terraceSneaking: this.terraceSneaking,
      localArenaRoam: this.localArenaRoam,
      localFlyEnabled: this.localFlyEnabled,
      localFlying: this.localFlying,
      localAntiKbEnabled: this.localAntiKbEnabled,
      antiKbStatus: {
        anchored: Boolean(this.localAntiKbEnabled && this.localAnchorPos),
        anchorPos,
        serverPos,
        driftMeters,
      },
      terraceCoords: {
        x: Number(this.terracePos.x.toFixed(2)),
        y: Number(this.terracePos.y.toFixed(2)),
        z: Number(this.terracePos.z.toFixed(2)),
        yaw: Number(this.terraceYaw.toFixed(2)),
        insideServerBounds,
      },
    };
  }

  /**
   * Exact BedWars PlayerController movement physics on the elevated walkable terrace!
   * Reuses computePlayerVelocity() directly (speed 6.2, Shift sneak 0.38x, jump 8.5, gravity 22, damping 15).
   */
  private stepTerraceMovement(dt: number): void {
    if (!this.isWalkingTerrace()) {
      this.terraceMoving = false;
      this.terraceSneaking = false;
      return;
    }

    const bedwarsYaw = this.terraceYaw + Math.PI;
    const sneakActive = this.keySneak || this.mobileSneak;
    const prevSneaking = this.terraceSneaking;

    const result = computePlayerVelocity({
      keys: {
        forward: this.keyUp,
        backward: this.keyDown,
        left: this.keyLeft,
        right: this.keyRight,
        jump: this.keyJump,
        sneak: sneakActive,
        flyKey: this.keyFlyL,
      },
      // Match PlayerController mobileMove convention (z negative = forward)
      mobileMove: { x: this.mobileMoveX, y: -this.mobileMoveY },
      yaw: bedwarsYaw,
      pitch: this.terracePitch,
      speed: KNOCKOUT_CONFIG.TERRACE_MAX_SPEED,
      isFlyEnabled: this.localFlyEnabled,
      isSpeedEnabled: false,
      speedMultiplier: 1,
      isHoldingLKey: this.keyFlyL,
      velocity: this.terraceVel,
      isGrounded: this.terraceGrounded,
      dt,
    });

    this.terraceMoving = result.isMoving;
    this.terraceSneaking = result.isSneaking;
    this.localFlying = result.isFlying;
    this.terraceGrounded = result.isFlying ? false : result.isGrounded;

    // Smooth BedWars crouch eye height interpolation (1.62 <-> 1.48)
    const targetEye = this.terraceSneaking && !result.isFlying
      ? KNOCKOUT_CONFIG.SPECTATOR_SNEAK_EYE_OFFSET
      : KNOCKOUT_CONFIG.SPECTATOR_EYE_OFFSET;
    this.terraceEyeOffset += (targetEye - this.terraceEyeOffset) * Math.min(1, dt * 16);

    // Integrate motion
    this.terracePos.x += this.terraceVel.x * dt;
    this.terracePos.z += this.terraceVel.z * dt;
    this.terracePos.y += this.terraceVel.y * dt;

    // Offline roam mode stays completely off-network; Fly [L] without roam sends real packets
    // so the server's BedWars anti-fly catches it and forces gravity fall live!
    if (this.localArenaRoam) {
      const arenaHalf = this.snapshot?.arenaRadius ?? KNOCKOUT_CONFIG.INITIAL_RADIUS;
      const onTerrace =
        this.terracePos.x >= KNOCKOUT_CONFIG.TERRACE_MIN_X &&
        this.terracePos.x <= KNOCKOUT_CONFIG.TERRACE_MAX_X &&
        this.terracePos.z >= KNOCKOUT_CONFIG.TERRACE_MIN_Z &&
        this.terracePos.z <= KNOCKOUT_CONFIG.TERRACE_MAX_Z &&
        this.terracePos.y >= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y - 1.1;
      const onArena =
        Math.abs(this.terracePos.x) <= arenaHalf + 0.3 &&
        Math.abs(this.terracePos.z) <= arenaHalf + 0.3 &&
        this.terracePos.y >= KNOCKOUT_CONFIG.ARENA_Y - 1.2;

      if (!this.localFlying && onTerrace && this.terracePos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y) {
        this.terracePos.y = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y;
        if (this.terraceVel.y < 0) this.terraceVel.y = 0;
        this.terraceGrounded = true;
      } else if (!this.localFlying && onArena && this.terracePos.y <= KNOCKOUT_CONFIG.ARENA_Y) {
        this.terracePos.y = KNOCKOUT_CONFIG.ARENA_Y;
        if (this.terraceVel.y < 0) this.terraceVel.y = 0;
        this.terraceGrounded = true;
      } else if (this.terracePos.y < -6) {
        this.terracePos.set(0, KNOCKOUT_CONFIG.ARENA_Y + 0.5, 0);
        this.terraceVel.set(0, 0, 0);
        this.terraceGrounded = false;
      } else if (!this.localFlying && !onTerrace && !onArena) {
        this.terraceGrounded = false;
      }

      if (this.terraceMoving || this.localFlying || prevSneaking !== this.terraceSneaking || !this.terraceGrounded) {
        this.onSyncUI?.();
      }
      return;
    }

    // Solid elevated square terrace floor collision
    if (this.terracePos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y) {
      this.terracePos.y = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y;
      if (this.terraceVel.y < 0) this.terraceVel.y = 0;
      this.terraceGrounded = true;
    }

    // Solid square railing (front/sides/back) AABB collision with clean wall sliding
    if (this.terracePos.x < KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X) {
      this.terracePos.x = KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X;
      if (this.terraceVel.x < 0) this.terraceVel.x = 0;
    } else if (this.terracePos.x > KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X) {
      this.terracePos.x = KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X;
      if (this.terraceVel.x > 0) this.terraceVel.x = 0;
    }
    if (this.terracePos.z < KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z) {
      this.terracePos.z = KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z;
      if (this.terraceVel.z < 0) this.terraceVel.z = 0;
    } else if (this.terracePos.z > KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z) {
      this.terracePos.z = KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z;
      if (this.terraceVel.z > 0) this.terraceVel.z = 0;
    }

    const horizMoving = Math.hypot(this.terraceVel.x, this.terraceVel.z) > 0.04;
    if (this.terraceMoving || horizMoving || !this.terraceGrounded || this.terraceSneaking || prevSneaking !== this.terraceSneaking) {
      this.throttledSendTerrace();
    }
  }

  public update(delta: number, time: number): void {
    if (!this.active || !this.arena || !this.visuals) return;
    const dt = Math.min(0.05, Math.max(0.001, delta));
    this.lastTickTime = time;

    this.arena.updateEnvironment(time, dt);

    if (this.isWalkingTerrace()) {
      this.stepTerraceMovement(dt);
    } else if (this.canAimNow()) {
      let changed = false;
      if (this.keyLeft) {
        this.localAngle = normalizeAngle(this.localAngle + dt * 2.0);
        changed = true;
      }
      if (this.keyRight) {
        this.localAngle = normalizeAngle(this.localAngle - dt * 2.0);
        changed = true;
      }
      if (this.keyUp) {
        this.localPower = clampPower(this.localPower + dt * 0.72);
        changed = true;
      }
      if (this.keyDown) {
        this.localPower = clampPower(this.localPower - dt * 0.72);
        changed = true;
      }
      if (changed) {
        this.throttledSendAim();
      }
    }

    const snap = this.snapshot;
    if (snap) {
      const showWarn = snap.phase === 'aiming' || snap.phase === 'round_end';
      this.arena.setArenaRadius(snap.arenaRadius, snap.nextArenaRadius, time, showWarn);

      const revealArrows = snap.phase === 'resolving' || snap.phase === 'round_end';
      const selfIsFighter = snap.selfRole === 'fighter' && snap.selfAlive;
      const hideSelfFighter = selfIsFighter && this.viewPerspective === 'first';
      const localAimForModel =
        snap.phase === 'aiming' && selfIsFighter ? this.localAngle : null;

      const forceSnap = this.needsFighterSnap;
      this.needsFighterSnap = false;
      this.visuals.syncFighters(
        snap.fighters,
        revealArrows,
        localAimForModel,
        hideSelfFighter,
        dt,
        time,
        forceSnap,
        { enabled: this.localAntiKbEnabled, anchor: this.localAnchorPos }
      );

      const self = this.getSelfFighter();
      const showSecretArrow = snap.phase === 'aiming' && selfIsFighter && Boolean(self?.alive);
      this.visuals.syncLocalSecretAim(
        showSecretArrow,
        self,
        this.localAngle,
        this.localPower,
        this.localLocked
      );

      const hideSelfSpectator = this.isWalkingTerrace() && this.viewPerspective === 'first';
      this.visuals.syncSpectatorAvatars(
        snap.spectators,
        snap.selfId,
        this.terraceInitialized
          ? {
              x: this.terracePos.x,
              y: this.terracePos.y,
              z: this.terracePos.z,
              yaw: this.terraceYaw,
              moving: this.terraceMoving,
              sneaking: this.terraceSneaking,
            }
          : null,
        hideSelfSpectator,
        dt,
        time
      );
    }

    this.visuals.updateBursts(dt);
    this.updateCamera(dt, time);
  }

  private updateCamera(dt: number, time: number): void {
    const damp = 1 - Math.exp(-dt * (this.viewPerspective === 'first' ? 20 : 9.0));
    const snap = this.snapshot;
    const targetCamPos = new THREE.Vector3(0, 16, 36);
    const lookAtPos = new THREE.Vector3(0, 1.0, 0);

    if (snap) {
      const isSpectator = snap.selfRole === 'spectator' || !snap.selfAlive;

      if (isSpectator && this.cameraMode === 'follow') {
        const target =
          snap.fighters.find((f) => f.id === this.followTargetId && f.alive) ||
          snap.fighters.find((f) => f.alive);
        if (target) {
          this.followTargetId = target.id;
          const livePos = this.visuals?.getFighterPosition(target.id);
          const tx = livePos ? livePos.x : target.x;
          const ty = livePos ? livePos.y : target.y;
          const tz = livePos ? livePos.z : target.z;
          const yaw = target.facingAngle;
          targetCamPos.set(tx - Math.sin(yaw) * 6.8, Math.max(2.2, ty + 3.4), tz - Math.cos(yaw) * 6.8);
          lookAtPos.set(tx + Math.sin(yaw) * 3.0, Math.max(0.4, ty + 1.2), tz + Math.cos(yaw) * 3.0);
        }
      } else if (isSpectator) {
        const fwdX = Math.sin(this.terraceYaw);
        const fwdZ = Math.cos(this.terraceYaw);
        const eyeY = this.terracePos.y + this.terraceEyeOffset;

        if (this.viewPerspective === 'first') {
          targetCamPos.set(this.terracePos.x, eyeY, this.terracePos.z);
          lookAtPos.set(
            this.terracePos.x + fwdX * 14,
            eyeY - Math.sin(this.terracePitch) * 14,
            this.terracePos.z + fwdZ * 14
          );
        } else {
          const distBack = 4.2;
          let cx = this.terracePos.x - fwdX * distBack;
          let cz = this.terracePos.z - fwdZ * distBack;
          if (!this.localArenaRoam && !this.localFlying && this.terracePos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 0.5) {
            cx = Math.max(KNOCKOUT_CONFIG.TERRACE_MIN_X + 0.55, Math.min(KNOCKOUT_CONFIG.TERRACE_MAX_X - 0.55, cx));
            cz = Math.min(KNOCKOUT_CONFIG.TERRACE_MAX_Z - 0.55, cz);
          }
          targetCamPos.set(cx, eyeY + 1.35, cz);
          lookAtPos.set(
            this.terracePos.x + fwdX * 12,
            eyeY - Math.sin(this.terracePitch) * 9,
            this.terracePos.z + fwdZ * 12
          );
        }
      } else {
        const self = this.getSelfFighter();
        if (self) {
          const livePos = this.visuals?.getFighterPosition(self.id);
          const fx = livePos ? livePos.x : self.x;
          const fy = livePos ? livePos.y : self.y;
          const fz = livePos ? livePos.z : self.z;

          const speed = Math.hypot(self.vx, self.vz);
          const isResolving = snap.phase === 'resolving' || snap.phase === 'round_end';
          const aimYaw = isResolving && speed > 1.2 ? Math.atan2(self.vx, self.vz) : this.localAngle;
          const fwdX = Math.sin(aimYaw);
          const fwdZ = Math.cos(aimYaw);
          const eyeY = fy + 1.62;

          if (this.viewPerspective === 'first') {
            targetCamPos.set(fx + fwdX * 0.12, eyeY, fz + fwdZ * 0.12);
            lookAtPos.set(
              fx + fwdX * 14,
              eyeY - Math.sin(this.lookPitch) * 6.5,
              fz + fwdZ * 14
            );
          } else {
            const backDist = isResolving ? 6.8 : 5.8 + this.localPower * 1.4;
            const camHeight = isResolving ? 4.4 : 3.3 + Math.max(0, this.lookPitch) * 3.8;
            targetCamPos.set(fx - fwdX * backDist, fy + camHeight, fz - fwdZ * backDist);
            lookAtPos.set(
              fx + fwdX * (4.8 + this.localPower * 2.5),
              fy + 0.85,
              fz + fwdZ * (4.8 + this.localPower * 2.5)
            );
          }
        }
      }
    } else {
      const a = time * 0.2;
      targetCamPos.set(Math.sin(a) * 34, 15, Math.cos(a) * 34);
      lookAtPos.set(0, 1.0, 0);
    }

    this.currentCamPos.lerp(targetCamPos, damp);
    this.currentLookAt.lerp(lookAtPos, damp);
    this.camera.position.copy(this.currentCamPos);

    if (this.camShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 1.4);
    }

    this.camera.lookAt(this.currentLookAt);
  }

  public getLastTickTime(): number {
    return this.lastTickTime;
  }
}
