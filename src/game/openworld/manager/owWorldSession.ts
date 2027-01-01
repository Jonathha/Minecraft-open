/**
 * Open World Spawn Reset & Start Scene Setup Helper
 */

import * as THREE from 'three';
import { OpenWorldChunks } from '../chunkEngine';
import { WorldSampler } from '../biomes';
import { AtmosphereRig } from './owAtmosphere';
import { depenetratePlayer, snapToGroundNear } from './owCollision';
import { SelectionOverlays } from './owOverlayMeshes';
import { BreakParticleSystem } from './owParticles';
import { OpenWorldPhysics } from '../openWorldPhysics';
import type { BootstrappedWorld } from './owBootstrap';
import type { PlayerMotionState } from './owPlayerState';

export function mountBootstrappedScene(
  b: BootstrappedWorld,
  p: PlayerMotionState,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  worldGroup: THREE.Group,
  physics: OpenWorldPhysics,
  particles: BreakParticleSystem,
  overlays: SelectionOverlays
): AtmosphereRig {
  p.position.set(b.spawnPos.x, b.spawnPos.y, b.spawnPos.z);
  p.yaw = b.yaw;
  p.pitch = b.pitch;
  p.velocity.set(0, 0, 0);
  p.isGrounded = false;
  p.isFlying = false;
  p.airSupply = 15;
  p.drownTimer = 0;
  p.cactusDamageCooldown = 0;
  p.highestAirY = p.position.y;
  physics.clear();
  physics.bindAtlas(b.atlas);
  worldGroup.clear();
  particles.clear();
  const atmosphere = new AtmosphereRig(worldGroup, scene);
  worldGroup.add(b.chunks.sceneGroup, physics.group, particles.group);
  scene.add(worldGroup);
  overlays.mount();
  b.chunks.ensureSpawnArea(p.position.x, p.position.z, 2);
  p.baseFov = camera.fov;
  camera.far = 260;
  camera.updateProjectionMatrix();
  if (snapToGroundNear(b.chunks, p.position, p.position.x, p.position.z, p.position.y)) p.isGrounded = true;
  depenetratePlayer(b.chunks, p.position);
  camera.position.set(p.position.x, p.position.y + p.eyeOffset, p.position.z);
  return atmosphere;
}

export function resetPlayerToSpawn(sampler: WorldSampler, chunks: OpenWorldChunks, p: PlayerMotionState) {
  const sp = sampler.findSpawnPoint();
  chunks.ensureSpawnArea(sp.x, sp.z, 1);
  p.position.set(sp.x, sp.y, sp.z);
  p.velocity.set(0, 0, 0);
  if (snapToGroundNear(chunks, p.position, sp.x, sp.z, sp.y)) p.isGrounded = true;
  depenetratePlayer(chunks, p.position);
  p.highestAirY = p.position.y;
}
