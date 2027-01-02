import { KNOCKOUT_CONFIG, clampPower, normalizeAngle } from '../../src/shared/knockoutConfig';
import { getKnockoutArenaDef, type KnockoutArenaId } from '../../src/shared/knockoutArenas';

export interface KnockoutBotFighterView {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  isBot: boolean;
}

const BOT_NAMES = [
  'Kairo',
  'Vega',
  'Draco',
  'Nexo',
  'Riva',
  'Zyon',
  'Koda',
  'Luma',
];

export function pickKnockoutBotName(usedNames: Set<string>): string {
  for (const name of BOT_NAMES) {
    const candidate = `${name} (Bot)`;
    if (!usedNames.has(candidate)) return candidate;
  }
  return `Bot ${usedNames.size + 1}`;
}

export function computeBotAimDecision(
  self: KnockoutBotFighterView,
  allFighters: KnockoutBotFighterView[],
  arenaHalfSize: number,
  arenaId: KnockoutArenaId = 'sunlit'
): { angle: number; power: number; lockDelayMs: number } {
  const candidates = allFighters.filter((f) => f.alive && f.id !== self.id);
  const lockDelayMs = 1100 + Math.floor(Math.random() * 3800);
  const arenaDef = getKnockoutArenaDef(arenaId);
  const friction = KNOCKOUT_CONFIG.GROUND_FRICTION * arenaDef.frictionMultiplier;

  if (candidates.length === 0) {
    return {
      angle: normalizeAngle(Math.atan2(-self.x, -self.z)),
      power: KNOCKOUT_CONFIG.MIN_POWER + 0.1,
      lockDelayMs,
    };
  }

  let bestTarget = candidates[0];
  let bestScore = -Infinity;

  for (const target of candidates) {
    const dist = Math.hypot(target.x - self.x, target.z - self.z);
    const edgeRatio = Math.max(Math.abs(target.x), Math.abs(target.z)) / Math.max(1, arenaHalfSize);
    const score = edgeRatio * 1.45 - dist * 0.14 + Math.random() * 0.65;
    if (score > bestScore) {
      bestScore = score;
      bestTarget = target;
    }
  }

  const dx = bestTarget.x - self.x;
  const dz = bestTarget.z - self.z;
  const dist = Math.hypot(dx, dz);

  let targetAngle = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.2;

  const projectedPower =
    0.34 + (dist / Math.max(4, arenaHalfSize * 1.5)) * 0.52 * arenaDef.frictionMultiplier + (Math.random() - 0.45) * 0.15;
  let power = clampPower(projectedPower);

  const launchSpeed =
    KNOCKOUT_CONFIG.MIN_LAUNCH_SPEED +
    ((power - KNOCKOUT_CONFIG.MIN_POWER) /
      (KNOCKOUT_CONFIG.MAX_POWER - KNOCKOUT_CONFIG.MIN_POWER)) *
      (KNOCKOUT_CONFIG.MAX_LAUNCH_SPEED - KNOCKOUT_CONFIG.MIN_LAUNCH_SPEED);
  const estTravel = launchSpeed / friction;
  const landX = self.x + Math.sin(targetAngle) * estTravel;
  const landZ = self.z + Math.cos(targetAngle) * estTravel;

  if (
    (Math.abs(landX) > arenaHalfSize * 1.06 || Math.abs(landZ) > arenaHalfSize * 1.06) &&
    dist > 3.5
  ) {
    power = clampPower(power * 0.72);
  }

  return {
    angle: normalizeAngle(targetAngle),
    power,
    lockDelayMs,
  };
}
