import { ServerPlayerData, Vector3D, CheckResult } from './types';
import { getSafeSetbackPos } from './setbackHelper';
import { buildRichViolation } from './violationDetailsHelper';

// Real client sneak speed in playerMovementMath.ts is 6.2 * 0.38 = 2.356 m/s.
// With dt*15 exponential decay, decelerating from 6.2 m/s takes ~250-320ms.
const SNEAK_INSTANT_LIMIT = 3.05;
const SNEAK_SUSTAINED_LIMIT = 2.85;
const SNEAK_ENTRY_GRACE_MS = 320;
const SNEAK_WINDOW_MS = 380;
const SNEAK_DECEL_CEILING = 6.8;
const RAPID_SNEAK_MAX_CYCLE_MS = 450;
const RAPID_SNEAK_DECAY_MS = 1200;
const RAPID_SNEAK_STRIKE_LIMIT = 3;

export function checkSneakSpeed(
  player: ServerPlayerData,
  newPos: Vector3D,
  prevPos: Vector3D,
  speed: number,
  dXZ: number,
  rawDelta: number,
  isSneaking: boolean,
  isKnockbackActive: boolean,
  isLagSpike: boolean,
  isBurstPacket: boolean,
  now: number,
  roomBlocks?: Array<{ x: number; y: number; z: number }>
): CheckResult | null {
  if (player.sneakViolationScore === undefined) {
    player.sneakViolationScore = 0;
  }
  if (!player.sneakSamples) {
    player.sneakSamples = [];
  }

  const wasSneaking = Boolean(player.sneakPrevState);
  player.sneakPrevState = isSneaking;

  if (!isSneaking) {
    if (wasSneaking) {
      const cycleMs = player.sneakStartTime !== undefined ? now - player.sneakStartTime : RAPID_SNEAK_MAX_CYCLE_MS;
      const peakSpeed = player.sneakPeakSpeed ?? 0;
      if (cycleMs < RAPID_SNEAK_MAX_CYCLE_MS && !player.sneakSawSlowdown && peakSpeed > 3.8) {
        player.rapidSneakAbuseCount = (player.rapidSneakAbuseCount ?? 0) + 1;
        player.lastRapidSneakAt = now;
      }
    } else if (player.lastRapidSneakAt !== undefined && now - player.lastRapidSneakAt > RAPID_SNEAK_DECAY_MS) {
      player.rapidSneakAbuseCount = 0;
      player.lastRapidSneakAt = undefined;
    }

    player.lastUnsneakTime = now;
    player.sneakStartTime = undefined;
    player.sneakSawSlowdown = false;
    player.sneakPeakSpeed = 0;
    player.sneakSamples = [];
    player.sneakViolationScore = Math.max(0, player.sneakViolationScore - 0.25);
    return null;
  }

  player.lastUnsneakTime = undefined;

  if (!wasSneaking || player.sneakStartTime === undefined) {
    player.sneakStartTime = now;
    player.sneakSawSlowdown = false;
    player.sneakPeakSpeed = 0;
    player.sneakSamples = [];
  }

  if (isKnockbackActive) {
    player.sneakSamples = [];
    return null;
  }

  const pingMargin = player.lastPing && player.lastPing > 120 ? Math.min(0.65, (player.lastPing - 120) * 0.004) : 0;
  const instantLimit = SNEAK_INSTANT_LIMIT + pingMargin;
  const sustainedLimit = SNEAK_SUSTAINED_LIMIT + Math.min(0.45, pingMargin * 0.6);

  if (!isLagSpike && !isBurstPacket) {
    const prevPeak = player.sneakPeakSpeed ?? 0;
    if (speed > prevPeak) {
      player.sneakPeakSpeed = speed;
    }
    const slowedToSneak = speed <= instantLimit;
    const legitDecel = prevPeak >= 4.0 && prevPeak - speed >= 1.0 && speed <= 4.0;
    if (slowedToSneak || legitDecel) {
      player.sneakSawSlowdown = true;
      player.rapidSneakAbuseCount = 0;
      player.lastRapidSneakAt = undefined;
    }
  }

  const effectiveGraceMs = (player.rapidSneakAbuseCount ?? 0) >= RAPID_SNEAK_STRIKE_LIMIT ? 0 : SNEAK_ENTRY_GRACE_MS;
  const elapsedMs = now - player.sneakStartTime;
  const exceedsDecelCeiling = !isLagSpike && !isBurstPacket && dXZ > 0.08 && speed > SNEAK_DECEL_CEILING + pingMargin;
  if (elapsedMs < effectiveGraceMs && !exceedsDecelCeiling) {
    return null;
  }

  const dt = Math.max(0.02, Math.min(rawDelta > 0 ? rawDelta : 0.05, 0.25));
  if (!isLagSpike) {
    player.sneakSamples.push({ dXZ, dt, timestamp: now });
  }
  player.sneakSamples = player.sneakSamples.filter(s => now - s.timestamp <= SNEAK_WINDOW_MS);

  const instantExceeded = !isLagSpike && !isBurstPacket && dXZ > 0.08 && speed > instantLimit;

  let windowDt = 0;
  let windowDXZ = 0;
  for (const s of player.sneakSamples) {
    windowDt += s.dt;
    windowDXZ += s.dXZ;
  }
  const windowSpeed = windowDt >= 0.22 ? windowDXZ / windowDt : 0;
  const sustainedExceeded = windowDt >= 0.22 && windowSpeed > sustainedLimit;

  if (instantExceeded || sustainedExceeded) {
    const measuredSpeed = Math.max(instantExceeded ? speed : 0, sustainedExceeded ? windowSpeed : 0);
    const activeLimit = sustainedExceeded && windowSpeed - sustainedLimit >= (instantExceeded ? speed - instantLimit : 0)
      ? sustainedLimit
      : instantLimit;
    const excess = Math.max(0.15, measuredSpeed - activeLimit);
    const gain = (player.lastPing && player.lastPing > 180)
      ? Math.min(1.0, 0.45 + excess * 0.45)
      : Math.min(1.4, 0.65 + excess * 0.65);

    player.sneakViolationScore += gain;

    if (player.sneakViolationScore >= 2.2) {
      player.sneakViolationScore = 1.2;
      player.speedAbusePoints = (player.speedAbusePoints || 0) + 1;

      return {
        allowed: false,
        setbackPos: getSafeSetbackPos(player, newPos, prevPos, false, roomBlocks),
        violation: buildRichViolation(
          player,
          'SPEED',
          'Sneak Speed Hack / Shift Speed Exceeded',
          4.5,
          `Velocidade excessiva no Sneak: ${measuredSpeed.toFixed(2)} m/s (Máximo permitido: ${activeLimit.toFixed(2)} m/s) [Score: ${player.sneakViolationScore.toFixed(1)}]`,
          newPos,
          now,
          roomBlocks,
          'server/anticheat/sneakSpeedChecker.ts',
          'ERR_SNEAK_SPEED',
          'Velocidade horizontal com shift/agachamento ativo acima do limite físico.'
        ),
      };
    }
  } else if (!isLagSpike) {
    player.sneakViolationScore = Math.max(0, player.sneakViolationScore - 0.35);
  }

  return null;
}
