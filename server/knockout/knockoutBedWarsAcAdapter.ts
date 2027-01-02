import { KNOCKOUT_CONFIG } from '../../src/shared/knockoutConfig';
import { computeForcedFallPos, resetAirSim } from '../anticheat/airGravitySimulator';
import { FakeLagDetector } from '../anticheat/fakeLagDetector';
import { FlyDetector } from '../anticheat/flyDetector';
import { TeleportDetector } from '../anticheat/tpDetector';
import type { CheckCategory, CheckResult, ServerPlayerData, Vector3D } from '../anticheat/types';

/**
 * Sky-high virtual Y layer where the BedWars 'classic' static map has 0 blocks
 * (verified across x: -22..22, z: 22..43, y: 95..115).
 * Top surface of integer voxel layer 100 is exactly 100.5.
 */
const VIRTUAL_TERRACE_BLOCK_Y = 100;
const VIRTUAL_TERRACE_TOP_Y = VIRTUAL_TERRACE_BLOCK_Y + 0.5;
const TERRACE_TO_AC_Y_OFFSET = VIRTUAL_TERRACE_TOP_Y - KNOCKOUT_CONFIG.SPECTATOR_DECK_Y;

const MIN_BLOCK_X = Math.floor(KNOCKOUT_CONFIG.TERRACE_MIN_X);
const MAX_BLOCK_X = Math.ceil(KNOCKOUT_CONFIG.TERRACE_MAX_X);
const MIN_BLOCK_Z = Math.floor(KNOCKOUT_CONFIG.TERRACE_MIN_Z);
const MAX_BLOCK_Z = Math.ceil(KNOCKOUT_CONFIG.TERRACE_MAX_Z);

/**
 * Tuned Knockout violation weights for each BedWars detector category.
 * Keeps real sustained hacks kicking quickly at VL 8 without 1-packet instant kicks
 * during anti-cheat panel tests or brief network jitter.
 */
export function getTunedKnockoutWeight(category: CheckCategory, rule: string): number {
  if (rule === 'Timer / High Packet Frequency') return 0;
  switch (category) {
    case 'FLY':
      return 2.0;
    case 'SPEED':
      return 1.6;
    case 'TELEPORT':
      return 2.2;
    case 'FAKE_LAG':
      return 1.8;
    default:
      return 1.6;
  }
}

export function toAcSpace(pos: { x: number; y: number; z: number }): Vector3D {
  return {
    x: pos.x,
    y: pos.y + TERRACE_TO_AC_Y_OFFSET,
    z: pos.z,
  };
}

export function fromAcSpace(pos: Vector3D): { x: number; y: number; z: number } {
  const maxY = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + KNOCKOUT_CONFIG.TERRACE_MAX_JUMP_HEIGHT;
  return {
    x: Math.max(KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X, Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X, pos.x)),
    y: Math.max(KNOCKOUT_CONFIG.SPECTATOR_DECK_Y, Math.min(maxY, pos.y - TERRACE_TO_AC_Y_OFFSET)),
    z: Math.max(KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z, Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z, pos.z)),
  };
}

/**
 * Returns a compact local slice (max 7x7 = 49 blocks) representing the solid square
 * terrace floor at virtual layer Y = 100 (top surface = 100.5) around (x, z).
 * Reused directly by BedWars groundCheck / flyDetector / airGravitySimulator.
 */
export function getLocalTerraceBlocks(x: number, z: number): Array<{ x: number; y: number; z: number }> {
  const cx = Math.round(x);
  const cz = Math.round(z);
  const startX = Math.max(MIN_BLOCK_X, cx - 3);
  const endX = Math.min(MAX_BLOCK_X, cx + 3);
  const startZ = Math.max(MIN_BLOCK_Z, cz - 3);
  const endZ = Math.min(MAX_BLOCK_Z, cz + 3);
  const blocks: Array<{ x: number; y: number; z: number }> = [];
  for (let bx = startX; bx <= endX; bx++) {
    for (let bz = startZ; bz <= endZ; bz++) {
      blocks.push({ x: bx, y: VIRTUAL_TERRACE_BLOCK_Y, z: bz });
    }
  }
  return blocks;
}

export function createBedWarsTerracePlayerData(
  playerId: string,
  pos: { x: number; y: number; z: number },
  now: number
): ServerPlayerData {
  const acPos = toAcSpace(pos);
  const data: ServerPlayerData = {
    id: playerId,
    lastPos: { ...acPos },
    lastPosTime: now,
    lastRot: 0,
    violationLevel: 0,
    violations: [],
    posHistory: [{ pos: { ...acPos }, timestamp: now }],
    airTicks: 0,
    lastGroundY: acPos.y,
    lastLegitGroundedPos: { ...acPos },
    packetTimestamps: [],
    suspendedDuration: 0,
    lastAttackTime: 0,
    attackCountWindow: 0,
    lastAttackResetTime: now,
    lastPlaceTime: 0,
    placeCountWindow: 0,
    lastPlaceResetTime: now,
    blockInventory: new Map(),
    resources: { iron: 0, gold: 0, diamond: 0, emerald: 0 },
    matchStartTime: now,
    lastResourceSyncTime: now,
    recentPlacedBlocks: [],
    speedViolationScore: 0,
    speedSamples: [],
    speedAbusePoints: 0,
    sneakViolationScore: 0,
    sneakSamples: [],
    hoverTicks: 0,
    hoverBuffer: 0,
    fallBoostBuffer: 0,
    highJumpBuffer: 0,
    setbackStreak: 0,
    lastDY: 0,
    isFirstPacket: false,
  };
  resetAirSim(data, acPos.y);
  return data;
}

export function seedBedWarsTerracePlayer(
  data: ServerPlayerData,
  pos: { x: number; y: number; z: number },
  now: number
): void {
  const acPos = toAcSpace(pos);
  data.lastPos = { ...acPos };
  data.lastPosTime = now;
  data.lastGroundY = acPos.y;
  data.lastLegitGroundedPos = { ...acPos };
  data.airTicks = 0;
  data.hoverTicks = 0;
  data.hoverBuffer = 0;
  data.fallBoostBuffer = 0;
  data.highJumpBuffer = 0;
  data.speedViolationScore = 0;
  data.speedSamples = [];
  data.sneakViolationScore = 0;
  data.sneakSamples = [];
  data.sneakPrevState = false;
  data.sneakStartTime = undefined;
  data.sneakSawSlowdown = false;
  data.sneakPeakSpeed = 0;
  data.packetTimestamps = [];
  data.setbackStreak = 0;
  data.lastSetbackTime = undefined;
  data.pendingSetback = undefined;
  data.airStallSimulated = false;
  data.lastDY = 0;
  data.posHistory = [{ pos: { ...acPos }, timestamp: now }];
  TeleportDetector.clearHistory(data);
  resetAirSim(data, acPos.y);
}

/**
 * Mirrors BedWars periodic gravity simulation when a spectator stops sending
 * packets while airborne above the terrace floor (Anti-Air-Freeze / Packet Stall).
 */
export function tickBedWarsAirStall(
  data: ServerPlayerData,
  now: number
): { x: number; y: number; z: number } | null {
  if (!data.lastPos) return null;
  if (data.lastPos.y <= VIRTUAL_TERRACE_TOP_Y + 0.08) {
    return null;
  }
  const idleMs = now - data.lastPosTime;
  if (idleMs < 220) return null;

  const dt = Math.min(0.08, Math.max(0.02, (now - (data.lastGravityTickTime ?? data.lastPosTime)) / 1000));
  data.lastGravityTickTime = now;
  data.airStallSimulated = true;

  if (!data.airSim) {
    data.airSim = {
      isAirborne: true,
      airStartGroundY: VIRTUAL_TERRACE_TOP_Y,
      simY: data.lastPos.y,
      simVelY: -4.0,
      airCeilingY: data.lastPos.y,
      forcedFallActive: true,
    };
  }
  data.airSim.isAirborne = true;
  data.airSim.forcedFallActive = true;
  data.airSim.simVelY = Math.max(-32.0, Math.min(data.airSim.simVelY - 22.0 * dt, -4.0));
  const nextY = Math.max(VIRTUAL_TERRACE_TOP_Y, data.lastPos.y + data.airSim.simVelY * dt);
  data.lastPos.y = nextY;
  data.airSim.simY = nextY;
  data.airSim.airCeilingY = Math.min(data.airSim.airCeilingY, nextY);

  if (nextY <= VIRTUAL_TERRACE_TOP_Y + 0.005) {
    data.lastPos.y = VIRTUAL_TERRACE_TOP_Y;
    resetAirSim(data, VIRTUAL_TERRACE_TOP_Y);
    data.airTicks = 0;
  }

  return fromAcSpace(data.lastPos);
}

/**
 * Executes the exact BedWars movement anti-cheat pipeline on the Knockout terrace:
 * airStallSimulated -> pendingSetback/forcedFall -> FakeLagDetector -> FlyDetector (all 8 checkers) -> TeleportDetector
 */
export function runBedWarsTerraceCheck(
  data: ServerPlayerData,
  pos: { x: number; y: number; z: number },
  yaw: number,
  sneaking: boolean,
  now: number
): CheckResult {
  const acPos = toAcSpace(pos);
  const localBlocks = getLocalTerraceBlocks(pos.x, pos.z);

  // 1. Air Freeze / Mid-Air Packet Stall (mirrors server/wsMovementHandler.ts:136-166)
  if (data.airStallSimulated) {
    const stalledAboveSim = acPos.y > data.lastPos.y + 0.45;
    data.airStallSimulated = false;
    data.lastGravityTickTime = undefined;
    if (stalledAboveSim) {
      const fallenPos = { ...data.lastPos };
      data.pendingSetback = { pos: fallenPos, until: now + 900 };
      data.lastPosTime = now;
      return {
        allowed: false,
        setbackPos: fallenPos,
        violation: {
          category: 'FLY',
          rule: 'Air Freeze / Mid-Air Packet Stall',
          weight: 4.5,
          details: `Tentou permanecer congelado no ar após pausa de pacotes (clienteY=${pos.y.toFixed(2)}, servidorY=${(fallenPos.y - TERRACE_TO_AC_Y_OFFSET).toFixed(2)})`,
          timestamp: now,
        },
      };
    }
  }

  // 2. Active pendingSetback & Forced-Fall gravity continuation (mirrors server/wsMovementHandler.ts:167-226)
  if (data.pendingSetback) {
    if (data.airSim?.forcedFallActive && acPos.y > data.pendingSetback.pos.y + 0.22) {
      const nextDrop = computeForcedFallPos(data, data.pendingSetback.pos, 0.065, localBlocks);
      data.pendingSetback = { pos: nextDrop, until: now + 900 };
      data.lastPos = { ...nextDrop };
      data.lastPosTime = now;
      return {
        allowed: false,
        setbackPos: nextDrop,
        violation: {
          category: 'FLY',
          rule: 'Air Gravity Simulation / Forced Fall',
          weight: 4.0,
          details: `Resistindo à queda forçada do anti-fly (y=${pos.y.toFixed(2)}, forcado=${(nextDrop.y - TERRACE_TO_AC_Y_OFFSET).toFixed(2)})`,
          timestamp: now,
        },
      };
    }

    const distToSetback = Math.hypot(
      acPos.x - data.pendingSetback.pos.x,
      acPos.y - data.pendingSetback.pos.y,
      acPos.z - data.pendingSetback.pos.z
    );
    const landedOnFloor = acPos.y <= VIRTUAL_TERRACE_TOP_Y + 0.05 && data.pendingSetback.pos.y <= VIRTUAL_TERRACE_TOP_Y + 0.15;
    if (distToSetback <= 0.75 || landedOnFloor) {
      data.pendingSetback = undefined;
      if (data.airSim?.forcedFallActive) {
        data.airSim.forcedFallActive = false;
        data.airSim.simY = acPos.y;
        data.airSim.simVelY = 0;
        data.airSim.airCeilingY = acPos.y + 0.08;
      }
      data.lastPos = { ...acPos };
      data.lastPosTime = now;
      data.lastRot = yaw;
      if (landedOnFloor) {
        data.airTicks = 0;
        data.hoverTicks = 0;
        data.lastDY = 0;
        resetAirSim(data, acPos.y);
      }
      data.speedSamples = [];
      data.posHistory = [{ pos: { ...acPos }, timestamp: now }];
      return { allowed: true };
    }

    data.lastPosTime = now;
    if (now >= data.pendingSetback.until) {
      const retryPos = { ...data.pendingSetback.pos };
      data.pendingSetback.until = now + 900;
      return {
        allowed: false,
        setbackPos: retryPos,
        violation: {
          category: 'FLY',
          rule: 'Repeated Fly Attempt / Continuous Setback',
          weight: 3.0,
          details: 'Cliente ignorou o setback autoritativo do servidor.',
          timestamp: now,
        },
      };
    }
    return { allowed: false, setbackPos: { ...data.pendingSetback.pos } };
  }

  const prevY = data.lastPos ? data.lastPos.y - TERRACE_TO_AC_Y_OFFSET : KNOCKOUT_CONFIG.SPECTATOR_DECK_Y;
  const dY = pos.y - prevY;
  const wasOnDeck = prevY <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 0.05;
  const serverGroundedNow = pos.y <= KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 0.02;
  const inferredJump = wasOnDeck && dY > 0.05 && dY <= 0.72;

  const fakeLagResult = FakeLagDetector.checkPacketRateAndBlink(data, acPos, now);
  if (!fakeLagResult.allowed && fakeLagResult.violation) {
    if (fakeLagResult.setbackPos) {
      data.pendingSetback = { pos: { ...fakeLagResult.setbackPos }, until: now + 900 };
    }
    return fakeLagResult;
  }

  const flyResult = FlyDetector.checkMovement(
    data,
    acPos,
    now,
    localBlocks,
    { sneak: sneaking, jump: inferredJump },
    serverGroundedNow
  );
  if (!flyResult.allowed && flyResult.violation) {
    data.setbackStreak = (data.setbackStreak || 0) + 1;
    data.lastSetbackTime = now;
    if (flyResult.setbackPos) {
      data.pendingSetback = { pos: { ...flyResult.setbackPos }, until: now + 900 };
      data.lastPos = { ...flyResult.setbackPos };
      data.lastPosTime = now;
    }
    return flyResult;
  }

  const tpResult = TeleportDetector.checkTeleport(data, acPos, now);
  if (!tpResult.allowed && tpResult.violation) {
    data.setbackStreak = (data.setbackStreak || 0) + 1;
    data.lastSetbackTime = now;
    if (tpResult.setbackPos) {
      data.pendingSetback = { pos: { ...tpResult.setbackPos }, until: now + 900 };
      data.lastPos = { ...tpResult.setbackPos };
      data.lastPosTime = now;
    }
    return tpResult;
  }

  data.lastPos = { ...acPos };
  data.lastPosTime = now;
  data.lastRot = yaw;
  data.lastSneaking = sneaking;
  return { allowed: true };
}
