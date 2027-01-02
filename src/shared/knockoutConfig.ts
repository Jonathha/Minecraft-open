export const KNOCKOUT_CONFIG = {
  // Match & room sizing
  MAX_FIGHTERS: 6,
  MIN_HUMAN_PLAYERS_FOR_FAST_START: 2,
  START_COUNTDOWN_MS: 10000,
  FAST_START_COUNTDOWN_MS: 6000,

  // Turn timings
  AIM_DURATION_MS: 10000,
  REVEAL_HOLD_MS: 520,
  RESOLVING_MAX_MS: 4200,
  ROUND_END_MS: 2200,
  ENDED_AUTO_RESET_MS: 12000,

  // Square arena dimensions (Y = 0 is fighter ground plane; half-size = radius from center)
  ARENA_Y: 0,
  INITIAL_RADIUS: 16.5, // 33m x 33m square arena
  MIN_RADIUS: 7.5, // 15m x 15m sudden-death square
  RADIUS_SHRINK_PER_ROUND: 1.8,
  ARENA_THICKNESS: 3.0,
  SPAWN_RADIUS_FACTOR: 0.72,

  // Large elevated SQUARE waiting terrace facing the arena (-Z) from slightly farther back
  SPECTATOR_DECK_Y: 6.4,
  SPECTATOR_EYE_OFFSET: 1.62,
  SPECTATOR_SNEAK_EYE_OFFSET: 1.48,
  TERRACE_MIN_X: -19.0,
  TERRACE_MAX_X: 19.0,
  TERRACE_MIN_Z: 24.5,
  TERRACE_MAX_Z: 40.5,
  TERRACE_WALK_MIN_X: -18.1,
  TERRACE_WALK_MAX_X: 18.1,
  TERRACE_WALK_MIN_Z: 25.35,
  TERRACE_WALK_MAX_Z: 39.65,
  TERRACE_MAX_SPEED: 6.2,
  TERRACE_JUMP_VELOCITY: 8.5,
  TERRACE_GRAVITY: 22.0,
  TERRACE_MAX_JUMP_HEIGHT: 2.2,

  // Physics constants (server-authoritative, scaled for 33m square arena)
  SIM_HZ: 40,
  FIGHTER_RADIUS: 0.62,
  MIN_POWER: 0.15,
  MAX_POWER: 1.0,
  DEFAULT_POWER: 0.62,
  MAX_LAUNCH_SPEED: 26.5,
  MIN_LAUNCH_SPEED: 7.5,
  GROUND_FRICTION: 2.15,
  STOP_SPEED_SQ: 0.08,
  COLLISION_RESTITUTION: 1.22,
  GRAVITY: 26.0,
  VOID_Y: -14.0,
  LAST_HIT_ATTRIBUTION_MS: 4800,

  // Dedicated Anti-Cheat limits
  AC_MAX_AIM_UPDATES_PER_SEC: 24,
  AC_MIN_AIM_INTERVAL_MS: 30,
  AC_MIN_LOCK_INTERVAL_MS: 180,
  AC_MAX_TERRACE_UPDATES_PER_SEC: 24,
  AC_MIN_TERRACE_INTERVAL_MS: 30,
  AC_TERRACE_SPEED_TOLERANCE: 1.45,
  AC_MAX_VIOLATIONS_BEFORE_KICK: 8,
  AC_VIOLATION_DECAY_PER_SEC: 0.08,
  AC_MAX_JOIN_CHURN_PER_10S: 6,
  AC_MAX_NAME_LENGTH: 20,

  // Distinct high-contrast fighter colors across solar/lava/ice arenas
  FIGHTER_COLORS: [
    0xef4444, // Vermelho
    0x2563eb, // Azul
    0x10b981, // Esmeralda
    0xf59e0b, // Âmbar
    0x8b5cf6, // Roxo
    0x06b6d4, // Ciano
  ],
} as const;

export function getKnockoutRadiusForRound(round: number): number {
  const safeRound = Math.max(1, Math.floor(round));
  return Math.max(
    KNOCKOUT_CONFIG.MIN_RADIUS,
    KNOCKOUT_CONFIG.INITIAL_RADIUS - (safeRound - 1) * KNOCKOUT_CONFIG.RADIUS_SHRINK_PER_ROUND
  );
}

export function normalizeAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clampPower(power: number): number {
  if (!Number.isFinite(power)) return KNOCKOUT_CONFIG.DEFAULT_POWER;
  return Math.max(KNOCKOUT_CONFIG.MIN_POWER, Math.min(KNOCKOUT_CONFIG.MAX_POWER, power));
}

/**
 * Evenly spaced spawn positions on the elevated SQUARE waiting terrace overlooking the arena (-Z).
 */
export function getTerraceSeatPosition(seatIndex: number): { x: number; y: number; z: number; yaw: number } {
  const cols = 6;
  const idx = Math.max(0, Math.floor(seatIndex));
  const col = idx % cols;
  const row = Math.floor(idx / cols) % 3;
  const spacingX = 4.6;
  const x = (col - (cols - 1) / 2) * spacingX;
  const z = 27.6 + row * 3.4;
  return {
    x: Math.max(KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X + 1.0, Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X - 1.0, x)),
    y: KNOCKOUT_CONFIG.SPECTATOR_DECK_Y,
    z: Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z - 1.0, z),
    // Face directly forward toward the arena (-Z: yaw = Math.PI in Knockout's forward = (sin(yaw), cos(yaw)))
    yaw: Math.PI,
  };
}

export function isInsideTerraceWalkBounds(x: number, z: number, margin = 0): boolean {
  return (
    x >= KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X - margin &&
    x <= KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X + margin &&
    z >= KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z - margin &&
    z <= KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z + margin
  );
}
