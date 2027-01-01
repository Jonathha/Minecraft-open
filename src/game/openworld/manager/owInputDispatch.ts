/**
 * Input Context Sync & World Mode/Time/Spawn Helpers for OpenWorldManager
 */

import { applyKeyDown, applyKeyUp, applyMouseMove, type OWInputContext } from './owInput';
import type { PlayerMotionState } from './owPlayerState';
import type { OWKeys } from './owTypes';

export interface ManagerInputHost {
  keys: OWKeys;
  isCreative: boolean;
  p: PlayerMotionState;
  lastSpaceTap: number;
  lastWTap: number;
  selectedSlot: number;
  mouseSensitivity: number;
  onSyncUI?: () => void;
}

function makeCtx(host: ManagerInputHost): OWInputContext {
  return {
    keys: host.keys,
    isCreative: host.isCreative,
    isFlying: host.p.isFlying,
    isSprinting: host.p.isSprinting,
    lastSpaceTap: host.lastSpaceTap,
    lastWTap: host.lastWTap,
    selectedSlot: host.selectedSlot,
    velocityY: host.p.velocity.y,
    yaw: host.p.yaw,
    pitch: host.p.pitch,
    mouseSensitivity: host.mouseSensitivity,
    onSyncUI: host.onSyncUI,
  };
}

function pullCtx(host: ManagerInputHost, c: OWInputContext) {
  host.p.isFlying = c.isFlying;
  host.p.isSprinting = c.isSprinting;
  host.lastSpaceTap = c.lastSpaceTap;
  host.lastWTap = c.lastWTap;
  host.selectedSlot = c.selectedSlot;
  host.p.velocity.y = c.velocityY;
  host.p.yaw = c.yaw;
  host.p.pitch = c.pitch;
}

export function dispatchKeyDown(host: ManagerInputHost, e: KeyboardEvent) {
  const c = makeCtx(host);
  applyKeyDown(c, e);
  pullCtx(host, c);
}

export function dispatchKeyUp(host: ManagerInputHost, e: KeyboardEvent) {
  const c = makeCtx(host);
  applyKeyUp(c, e);
  pullCtx(host, c);
}

export function dispatchMouseMove(host: ManagerInputHost, dx: number, dy: number) {
  const c = makeCtx(host);
  applyMouseMove(c, dx, dy);
  pullCtx(host, c);
}
