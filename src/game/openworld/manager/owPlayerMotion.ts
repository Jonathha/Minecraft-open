/**
 * Player Movement, Water Current Push, Buoyancy & Collision Sweep Orchestrator
 */

import * as THREE from 'three';
import { isLiquidOW, OWBlock } from '../blocks';
import { OpenWorldChunks } from '../chunkEngine';
import { openWorldAudio } from '../openWorldAudio';
import { checkAABBOverlap, depenetratePlayer } from './owCollision';
import { sweepPlayerX, sweepPlayerZ } from './owHorizontalSweep';
import { sweepPlayerY } from './owVerticalSweep';
import { stepFootstepsAndCamera, stepPlayerVitals } from './owPlayerVitals';
import { createDefaultPlayerState, type PlayerMotionState } from './owPlayerState';
import { OWKeys } from './owTypes';

export { createDefaultPlayerState, type PlayerMotionState };

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();

export function stepPlayerPhysics(
  state: PlayerMotionState,
  keys: OWKeys,
  mobileMove: { x: number; y: number },
  mobileSneak: boolean,
  chunks: OpenWorldChunks,
  camera: THREE.PerspectiveCamera,
  isSurvival: boolean,
  dt: number,
  onDamage: (dmg: number) => void,
  onRescue: () => void,
  held?: string
) {
  const r = 0.28, h = 1.72;
  state.isSneaking = keys.sneak || mobileSneak;
  const feet = chunks.getBlockAtWorld(state.position.x, state.position.y + 0.2, state.position.z);
  const body = chunks.getBlockAtWorld(state.position.x, state.position.y + 0.9, state.position.z);
  const head = chunks.getBlockAtWorld(state.position.x, state.position.y + state.eyeOffset, state.position.z);
  state.inWater = isLiquidOW(feet) || isLiquidOW(body) || isLiquidOW(head);
  state.underwater = isLiquidOW(head);
  if (state.inWater && !state.wasInWater) openWorldAudio.playSplash();
  state.wasInWater = state.inWater;

  let moveZ = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
  let moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (mobileMove.x !== 0 || mobileMove.y !== 0) { moveX = mobileMove.x; moveZ = -mobileMove.y; }

  const moving = moveX * moveX + moveZ * moveZ > 0.001;
  state.isMoving = moving;
  if (!moving) state.isSprinting = false;

  _forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  _right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  _wish.set(0, 0, 0).addScaledVector(_forward, moveZ).addScaledVector(_right, moveX);
  // Keep proportional joystick deflection; only clamp diagonal/full input.
  if (_wish.lengthSq() > 1) _wish.normalize();
  else if (!moving) _wish.set(0, 0, 0);

  const sprinting = state.isSprinting && !state.isSneaking && !state.inWater && moveZ > 0;
  const pos = state.position;
  const riding = !state.isFlying && !state.isSneaking;
  const boating = riding && held === 'ow_boat' && (state.inWater || isLiquidOW(chunks.getBlockAtWorld(pos.x, pos.y - .15, pos.z)));
  const cart = riding && held === 'ow_cart' && state.isGrounded && chunks.getBlockAtWorld(pos.x, pos.y - .1, pos.z) === OWBlock.RAIL;
  if (cart) {
    const x = Math.round(pos.x), y = Math.round(pos.y - .1), z = Math.round(pos.z);
    const alongX = Math.abs(_wish.x) > .05 && chunks.getBlock(x + Math.sign(_wish.x), y, z) === OWBlock.RAIL;
    const alongZ = Math.abs(_wish.z) > .05 && chunks.getBlock(x, y, z + Math.sign(_wish.z)) === OWBlock.RAIL;
    if (alongX && (!alongZ || Math.abs(_wish.x) > Math.abs(_wish.z))) {
      _wish.set(Math.sign(_wish.x), 0, z - pos.z);
      state.velocity.z = (z - pos.z) * 12;
    } else if (alongZ) {
      _wish.set(x - pos.x, 0, Math.sign(_wish.z));
      state.velocity.x = (x - pos.x) * 12;
    } else {
      _wish.set(0, 0, 0);
      state.velocity.x = state.velocity.z = 0;
    }
  }
  const baseSpeed = state.isFlying ? 11.2 : cart ? 12 : boating ? 8 : state.inWater ? 3.4 : state.isSneaking ? 1.9 : sprinting ? 6.2 : 4.6;
  const alpha = 1 - Math.exp(-dt * (state.isGrounded || state.isFlying || state.inWater ? 15 : 4.5));
  state.velocity.x += (_wish.x * baseSpeed - state.velocity.x) * alpha;
  state.velocity.z += (_wish.z * baseSpeed - state.velocity.z) * alpha;

  if (state.inWater && !state.isFlying) {
    const flow = chunks.getWaterFlowVector(Math.floor(state.position.x + 0.5), Math.floor(state.position.y + 0.9), Math.floor(state.position.z + 0.5));
    if (flow.strength > 0.01) {
      state.velocity.x += flow.x * 12.0 * flow.strength * dt;
      state.velocity.z += flow.z * 12.0 * flow.strength * dt;
    }
  }
  if (isSurvival) stepPlayerVitals(state, chunks, dt, onDamage);

  let airVelocityAfterSweep: number | undefined;
  if (state.isFlying) {
    const vy = keys.jump ? 9.0 : state.isSneaking ? -9.0 : 0;
    state.velocity.y += (vy - state.velocity.y) * (1 - Math.exp(-dt * 12));
  } else if (boating && !keys.jump) {
    const surface = Math.round(pos.y + (isLiquidOW(feet) ? .2 : -.15)) + .5;
    state.velocity.y = state.underwater || isLiquidOW(body) ? 4 : Math.min(4, (surface - pos.y - .08) * 10);
  } else if (state.inWater) {
    state.velocity.y -= 7.2 * dt;
    if (keys.jump) {
      const px = state.position.x + _wish.x * 0.55, pz = state.position.z + _wish.z * 0.55;
      const bank = moving && checkAABBOverlap(chunks, px, state.position.y + 0.1, pz, r, 0.8) && !checkAABBOverlap(chunks, px, state.position.y + 1.15, pz, r, 1.0);
      state.velocity.y = bank ? 6.2 : 4.1;
    } else if (state.isSneaking) state.velocity.y = -3.4;
    state.velocity.y = Math.max(-5.2, Math.min(6.4, state.velocity.y));
  } else {
    // Integrate gravity using average vertical velocity for this frame.
    // This keeps the normal 1.25-block jump consistent at 20–120Hz.
    if (keys.jump && state.isGrounded) { state.velocity.y = 8.4; state.isGrounded = false; }
    airVelocityAfterSweep = Math.max(-36, state.velocity.y - 28.0 * dt);
    state.velocity.y = (state.velocity.y + airVelocityAfterSweep) * 0.5;
  }

  const prevX = state.position.x, prevZ = state.position.z;
  const guardEdge = state.isSneaking && state.isGrounded && !state.isFlying && !state.inWater;
  sweepPlayerX(chunks, state.position, state.velocity, dt, r, h, guardEdge);
  sweepPlayerZ(chunks, state.position, state.velocity, dt, r, h, guardEdge);
  const sweepYVelocity = state.velocity.y;
  const vRes = sweepPlayerY(chunks, state.position, state.velocity, dt, r, h, state.wasGrounded, state.inWater, state.isFlying, isSurvival, state.highestAirY);
  if (airVelocityAfterSweep !== undefined && !vRes.grounded && state.velocity.y === sweepYVelocity) {
    state.velocity.y = airVelocityAfterSweep;
  }
  state.isGrounded = vRes.grounded;
  if (vRes.fallDamage > 0) onDamage(vRes.fallDamage);
  depenetratePlayer(chunks, state.position, r, h);

  if (state.isGrounded || state.inWater || state.isFlying || boating) state.highestAirY = state.position.y;
  else state.highestAirY = Math.max(state.highestAirY, state.position.y);
  state.wasGrounded = state.isGrounded;
  if (state.position.y < -12) onRescue();
  stepFootstepsAndCamera(state, chunks, camera, moving && !cart && !boating, sprinting, Math.hypot(state.position.x - prevX, state.position.z - prevZ), dt);
  return boating ? 'boat' : cart ? 'cart' : undefined;
}
