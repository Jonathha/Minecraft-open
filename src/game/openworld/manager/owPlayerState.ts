/**
 * Player Motion State Definition & Factory
 */

import * as THREE from 'three';

export interface PlayerMotionState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  isGrounded: boolean;
  isFlying: boolean;
  isSprinting: boolean;
  isSneaking: boolean;
  isMoving: boolean;
  inWater: boolean;
  underwater: boolean;
  airSupply: number;
  drownTimer: number;
  cactusDamageCooldown: number;
  highestAirY: number;
  wasGrounded: boolean;
  wasInWater: boolean;
  stepDist: number;
  eyeOffset: number;
  baseFov: number;
}

export function createDefaultPlayerState(): PlayerMotionState {
  return {
    position: new THREE.Vector3(0, 28, 0),
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: -0.1,
    isGrounded: false,
    isFlying: false,
    isSprinting: false,
    isSneaking: false,
    isMoving: false,
    inWater: false,
    underwater: false,
    airSupply: 15,
    drownTimer: 0,
    cactusDamageCooldown: 0,
    highestAirY: 0,
    wasGrounded: true,
    wasInWater: false,
    stepDist: 0,
    eyeOffset: 1.62,
    baseFov: 75,
  };
}
