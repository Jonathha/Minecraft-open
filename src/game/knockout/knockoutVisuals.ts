import * as THREE from 'three';
import { createCharacterModel, type CharacterMesh } from '../graphics/characterModel';
import { KNOCKOUT_CONFIG } from '../../shared/knockoutConfig';
import type { KnockoutFighterSnapshot, KnockoutSpectatorSnapshot } from '../../types/knockout';

interface FighterVisualEntry {
  group: THREE.Group;
  model: CharacterMesh;
  baseRing: THREE.Mesh;
  lockHalo: THREE.Mesh;
  revealArrow: THREE.Group;
  revealShaft: THREE.Mesh;
  revealHead: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetYaw: number;
  color: number;
}

interface SpectatorVisualEntry {
  model: CharacterMesh;
  targetPos: THREE.Vector3;
  targetYaw: number;
}

interface BurstRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

function powerColor(power: number): number {
  if (power < 0.45) return 0x0284c7;
  if (power < 0.72) return 0xd97706;
  return 0xdc2626;
}

function enableActorShadows(obj: THREE.Object3D): void {
  obj.userData.isSceneActor = true;
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && !(child instanceof THREE.Sprite)) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function createArrowRig(color: number, opacity: number): { group: THREE.Group; shaft: THREE.Mesh; head: THREE.Mesh } {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shaftGeo = new THREE.PlaneGeometry(0.42, 1.0);
  shaftGeo.rotateX(-Math.PI / 2);
  shaftGeo.translate(0, 0, 0.5);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.position.y = 0.09;
  group.add(shaft);

  const headShape = new THREE.Shape();
  headShape.moveTo(0, 1.05);
  headShape.lineTo(0.58, 0);
  headShape.lineTo(-0.58, 0);
  headShape.closePath();
  const headGeo = new THREE.ShapeGeometry(headShape);
  headGeo.rotateX(-Math.PI / 2);
  headGeo.scale(1, 1, -1);
  const head = new THREE.Mesh(headGeo, mat);
  head.position.y = 0.095;
  group.add(head);

  return { group, shaft, head };
}

export class KnockoutVisualsManager {
  private scene: THREE.Scene;
  private fighters = new Map<string, FighterVisualEntry>();
  private spectators = new Map<string, SpectatorVisualEntry>();
  private bursts: BurstRing[] = [];
  private localAimRig: { group: THREE.Group; shaft: THREE.Mesh; head: THREE.Mesh };
  private localAimRing: THREE.Mesh;
  private serverGhostMarker: THREE.Group;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.localAimRig = createArrowRig(0xd97706, 0.96);
    this.localAimRig.group.visible = false;
    this.scene.add(this.localAimRig.group);

    const ringGeo = new THREE.RingGeometry(0.84, 1.02, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.localAimRing = new THREE.Mesh(ringGeo, ringMat);
    this.localAimRing.position.y = 0.075;
    this.localAimRing.visible = false;
    this.scene.add(this.localAimRing);

    // Subtle red wireframe ring + vertical marker showing real server position during local Anti-KB tests
    this.serverGhostMarker = new THREE.Group();
    const gRingGeo = new THREE.RingGeometry(0.58, 0.78, 28);
    gRingGeo.rotateX(-Math.PI / 2);
    const gMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const gRing = new THREE.Mesh(gRingGeo, gMat);
    gRing.position.y = 0.09;
    const gColGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.75, 12, 1, true);
    const gColMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    });
    const gCol = new THREE.Mesh(gColGeo, gColMat);
    gCol.position.y = 0.9;
    this.serverGhostMarker.add(gRing, gCol);
    this.serverGhostMarker.visible = false;
    this.scene.add(this.serverGhostMarker);
  }

  public syncFighters(
    list: KnockoutFighterSnapshot[],
    revealArrows: boolean,
    localAimAngle: number | null,
    hideSelfModel: boolean,
    dt: number,
    time: number,
    forceSnap = false,
    localAntiKb?: { enabled: boolean; anchor: THREE.Vector3 | null }
  ): void {
    const activeIds = new Set<string>();
    const damp = 1 - Math.exp(-Math.min(dt, 0.05) * 18);
    let showGhost = false;

    for (const f of list) {
      activeIds.add(f.id);
      let entry = this.fighters.get(f.id);
      if (!entry) {
        const group = new THREE.Group();
        const model = createCharacterModel(f.color, 0x1e293b, f.name);
        model.position.y = 0;
        enableActorShadows(model);
        group.add(model);

        const baseRingGeo = new THREE.RingGeometry(0.56, 0.78, 32);
        baseRingGeo.rotateX(-Math.PI / 2);
        const baseRingMat = new THREE.MeshBasicMaterial({
          color: f.color,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
        baseRing.position.y = 0.065;
        group.add(baseRing);

        // Lock-in confirmation ring (appears when locked during aiming, NEVER reveals direction!)
        const lockGeo = new THREE.RingGeometry(0.86, 0.99, 32);
        lockGeo.rotateX(-Math.PI / 2);
        const lockMat = new THREE.MeshBasicMaterial({
          color: 0x059669,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const lockHalo = new THREE.Mesh(lockGeo, lockMat);
        lockHalo.position.y = 0.07;
        lockHalo.visible = false;
        group.add(lockHalo);

        const arrow = createArrowRig(f.color, 0.9);
        arrow.group.visible = false;
        group.add(arrow.group);

        group.position.set(f.x, f.y, f.z);
        this.scene.add(group);

        entry = {
          group,
          model,
          baseRing,
          lockHalo,
          revealArrow: arrow.group,
          revealShaft: arrow.shaft,
          revealHead: arrow.head,
          targetPos: new THREE.Vector3(f.x, f.y, f.z),
          targetYaw: f.facingAngle,
          color: f.color,
        };
        this.fighters.set(f.id, entry);
      }

      const freezeLocal = Boolean(f.isSelf && localAntiKb?.enabled && localAntiKb.anchor);
      const visible = freezeLocal || f.alive || f.falling;
      entry.group.visible = visible;
      if (!visible) continue;

      entry.model.visible = !(f.isSelf && hideSelfModel);

      if (freezeLocal && localAntiKb?.anchor) {
        entry.group.position.copy(localAntiKb.anchor);
        entry.targetPos.copy(localAntiKb.anchor);
        const drift = Math.hypot(
          f.x - localAntiKb.anchor.x,
          f.y - localAntiKb.anchor.y,
          f.z - localAntiKb.anchor.z
        );
        if (drift > 0.35) {
          this.serverGhostMarker.position.set(f.x, f.y, f.z);
          this.serverGhostMarker.visible = true;
          showGhost = true;
        }
      } else {
        entry.targetPos.set(f.x, f.y, f.z);
        const distSq = entry.group.position.distanceToSquared(entry.targetPos);
        if (forceSnap || distSq > 25) {
          entry.group.position.copy(entry.targetPos);
        } else {
          entry.group.position.lerp(entry.targetPos, damp);
        }
      }

      const speed = freezeLocal ? 0 : Math.hypot(f.vx, f.vz);
      let desiredYaw = speed > 0.6 ? Math.atan2(f.vx, f.vz) : f.facingAngle;
      // Rotate ONLY local player's own model to match secret aim direction (never opponents!)
      if (f.isSelf && localAimAngle !== null && !revealArrows && !f.falling) {
        desiredYaw = localAimAngle;
      }

      let diff = ((desiredYaw - entry.targetYaw + Math.PI) % (Math.PI * 2));
      if (diff < 0) diff += Math.PI * 2;
      entry.targetYaw += (diff - Math.PI) * damp;
      entry.model.rotation.y = entry.targetYaw;

      entry.model.updateAnimation(time, speed > 0.5 && !f.falling, Math.max(6, speed * 0.9), {
        hurtProgress: !freezeLocal && f.falling ? 0.8 : 0,
      });

      entry.lockHalo.visible = f.lockedIn && !revealArrows && !f.falling;
      if (entry.lockHalo.visible) {
        const s = 1 + Math.sin(time * 4.0) * 0.04;
        entry.lockHalo.scale.set(s, 1, s);
      }

      // Reveal arrows simultaneously ONLY during resolving/round_end
      if (revealArrows && f.revealedAngle !== undefined && f.revealedPower !== undefined && !f.falling) {
        entry.revealArrow.visible = true;
        const len = 1.6 + f.revealedPower * 5.8;
        entry.revealShaft.scale.set(1, 1, len);
        entry.revealHead.position.z = len;
        entry.revealArrow.rotation.y = f.revealedAngle;
        const mat = entry.revealShaft.material as THREE.MeshBasicMaterial;
        mat.color.setHex(powerColor(f.revealedPower));
      } else {
        entry.revealArrow.visible = false;
      }
    }

    if (!showGhost) {
      this.serverGhostMarker.visible = false;
    }

    for (const [id, entry] of this.fighters.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.fighters.delete(id);
      }
    }
  }

  public syncLocalSecretAim(
    visible: boolean,
    selfFighter: KnockoutFighterSnapshot | undefined,
    angle: number,
    power: number,
    locked: boolean
  ): void {
    if (!visible || !selfFighter || !selfFighter.alive || selfFighter.falling) {
      this.localAimRig.group.visible = false;
      this.localAimRing.visible = false;
      return;
    }

    const len = 1.8 + power * 6.8;
    const colorHex = locked ? 0x059669 : powerColor(power);

    const livePos = this.getFighterPosition(selfFighter.id);
    const fx = livePos ? livePos.x : selfFighter.x;
    const fz = livePos ? livePos.z : selfFighter.z;

    this.localAimRig.group.visible = true;
    this.localAimRig.group.position.set(fx, KNOCKOUT_CONFIG.ARENA_Y + 0.025, fz);
    this.localAimRig.group.rotation.y = angle;
    this.localAimShaftScale(len, colorHex, locked ? 0.96 : 0.92);

    this.localAimRing.visible = true;
    this.localAimRing.position.set(fx, KNOCKOUT_CONFIG.ARENA_Y + 0.065, fz);
    (this.localAimRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
  }

  private localAimShaftScale(len: number, colorHex: number, opacity: number): void {
    this.localAimRig.shaft.scale.set(1.22, 1, len);
    this.localAimRig.head.position.z = len;
    const mat = this.localAimRig.shaft.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = opacity;
  }

  public syncSpectatorAvatars(
    specs: KnockoutSpectatorSnapshot[],
    selfId: string | undefined,
    localTerraceState: { x: number; y: number; z: number; yaw: number; moving: boolean; sneaking: boolean } | null,
    hideSelfModel: boolean,
    dt: number,
    time: number
  ): void {
    const activeIds = new Set<string>();
    const damp = 1 - Math.exp(-Math.min(dt, 0.05) * 14);

    for (const s of specs) {
      activeIds.add(s.id);
      let entry = this.spectators.get(s.id);
      if (!entry) {
        const model = createCharacterModel(s.id === selfId ? 0x0ea5e9 : 0x475569, 0x0f172a, s.name);
        enableActorShadows(model);
        model.position.set(s.x, s.y, s.z);
        model.rotation.y = s.yaw;
        this.scene.add(model);
        entry = {
          model,
          targetPos: new THREE.Vector3(s.x, s.y, s.z),
          targetYaw: s.yaw,
        };
        this.spectators.set(s.id, entry);
      }

      const isSelf = Boolean(selfId && s.id === selfId);
      entry.model.visible = !(isSelf && hideSelfModel);

      if (isSelf && localTerraceState) {
        entry.model.position.set(localTerraceState.x, localTerraceState.y, localTerraceState.z);
        entry.model.rotation.y = localTerraceState.yaw;
        entry.model.updateAnimation(time, localTerraceState.moving, localTerraceState.sneaking ? 2.4 : 6.2, {
          isSneaking: localTerraceState.sneaking,
        });
      } else {
        entry.targetPos.set(s.x, s.y, s.z);
        if (entry.model.position.distanceToSquared(entry.targetPos) > 16) {
          entry.model.position.copy(entry.targetPos);
        } else {
          entry.model.position.lerp(entry.targetPos, damp);
        }
        let diff = ((s.yaw - entry.targetYaw + Math.PI) % (Math.PI * 2));
        if (diff < 0) diff += Math.PI * 2;
        entry.targetYaw += (diff - Math.PI) * damp;
        entry.model.rotation.y = entry.targetYaw;
        const remoteSneak = Boolean(s.sneaking);
        entry.model.updateAnimation(time, s.moving, remoteSneak ? 2.4 : 6.2, {
          isSneaking: remoteSneak,
        });
      }
    }

    for (const [id, entry] of this.spectators.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.model);
        this.spectators.delete(id);
      }
    }
  }

  public getFighterPosition(id: string): THREE.Vector3 | null {
    const entry = this.fighters.get(id);
    if (!entry || !entry.group.visible) return null;
    return entry.group.position;
  }

  public spawnBurst(x: number, y: number, z: number, color: number, maxScale = 4.2): void {
    const geo = new THREE.RingGeometry(0.28, 0.58, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.14, z);
    this.scene.add(mesh);
    this.bursts.push({ mesh, age: 0, maxAge: 0.5, maxScale });
  }

  public updateBursts(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const t = b.age / b.maxAge;
      const s = 0.65 + t * b.maxScale;
      b.mesh.scale.set(s, 1, s);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }
  }

  public clear(): void {
    for (const entry of this.fighters.values()) {
      this.scene.remove(entry.group);
    }
    this.fighters.clear();
    for (const entry of this.spectators.values()) {
      this.scene.remove(entry.model);
    }
    this.spectators.clear();
    for (const b of this.bursts) {
      this.scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
    }
    this.bursts = [];
    this.scene.remove(this.localAimRig.group);
    this.scene.remove(this.localAimRing);
    this.scene.remove(this.serverGhostMarker);
  }
}
