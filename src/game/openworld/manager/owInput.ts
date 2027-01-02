/**
 * Open World Keyboard & Mouse Input Handling
 */

import { OWKeys } from './owTypes';

export interface OWInputContext {
  keys: OWKeys;
  isCreative: boolean;
  isFlying: boolean;
  isSprinting: boolean;
  lastSpaceTap: number;
  lastWTap: number;
  selectedSlot: number;
  velocityY: number;
  yaw: number;
  pitch: number;
  mouseSensitivity: number;
  onSyncUI?: () => void;
}

export function applyKeyDown(ctx: OWInputContext, e: KeyboardEvent) {
  const code = e.code;
  const k = e.key.toLowerCase();
  if (code === 'KeyW' || code === 'ArrowUp') {
    if (!e.repeat) {
      const now = performance.now();
      if (ctx.keys.sprint || now - ctx.lastWTap < 280) ctx.isSprinting = true;
      ctx.lastWTap = now;
    } else if (ctx.keys.sprint) {
      ctx.isSprinting = true;
    }
    ctx.keys.forward = true;
  }
  if (code === 'KeyS' || code === 'ArrowDown') ctx.keys.backward = true;
  if (code === 'KeyA' || code === 'ArrowLeft') ctx.keys.left = true;
  if (code === 'KeyD' || code === 'ArrowRight') ctx.keys.right = true;
  if (code === 'ControlLeft' || code === 'ControlRight') {
    ctx.keys.sprint = true;
    ctx.isSprinting = true;
  }
  if (code === 'ShiftLeft' || code === 'ShiftRight') ctx.keys.sneak = true;
  if (code === 'Space') {
    if (!e.repeat && ctx.isCreative) {
      const now = performance.now();
      if (now - ctx.lastSpaceTap < 300) {
        ctx.isFlying = !ctx.isFlying;
        ctx.velocityY = 0;
        ctx.onSyncUI?.();
      }
      ctx.lastSpaceTap = now;
    }
    ctx.keys.jump = true;
  }
  if (code === 'KeyF' && !e.repeat && ctx.isCreative) {
    ctx.isFlying = !ctx.isFlying;
    ctx.velocityY = 0;
    ctx.onSyncUI?.();
  }
  if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(k)) {
    ctx.selectedSlot = parseInt(k, 10) - 1;
    ctx.onSyncUI?.();
  }
}

export function applyKeyUp(ctx: OWInputContext, e: KeyboardEvent) {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') { ctx.keys.forward = false; ctx.isSprinting = false; }
  if (code === 'KeyS' || code === 'ArrowDown') ctx.keys.backward = false;
  if (code === 'KeyA' || code === 'ArrowLeft') ctx.keys.left = false;
  if (code === 'KeyD' || code === 'ArrowRight') ctx.keys.right = false;
  if (code === 'ControlLeft' || code === 'ControlRight') ctx.keys.sprint = false;
  if (code === 'ShiftLeft' || code === 'ShiftRight') ctx.keys.sneak = false;
  if (code === 'Space') ctx.keys.jump = false;
}

export function applyMouseMove(ctx: OWInputContext, dx: number, dy: number) {
  const sens = 0.0024 * ctx.mouseSensitivity;
  ctx.yaw -= dx * sens;
  ctx.pitch = Math.max(-Math.PI / 2.04, Math.min(Math.PI / 2.04, ctx.pitch - dy * sens));
}
