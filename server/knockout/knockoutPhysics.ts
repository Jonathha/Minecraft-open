import { KNOCKOUT_CONFIG, clampPower } from '../../src/shared/knockoutConfig';
import {
  getKnockoutArenaDef,
  isObstacleActiveAtHalfSize,
  type KnockoutArenaId,
  type KnockoutObstacle,
} from '../../src/shared/knockoutArenas';

export interface SimFighterBody {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingAngle: number;
  alive: boolean;
  falling: boolean;
  lastHitBy: string | null;
  lastHitAt: number;
  eliminations: number;
  placement: number | null;
  aimAngle: number;
  aimPower: number;
}

export interface PhysicsStepEvents {
  collisions: Array<{ a: string; b: string; x: number; z: number; intensity: number }>;
  eliminations: Array<{ victimId: string; killerId: string | null }>;
}

export function powerToLaunchSpeed(power: number): number {
  const clamped = clampPower(power);
  const norm =
    (clamped - KNOCKOUT_CONFIG.MIN_POWER) /
    (KNOCKOUT_CONFIG.MAX_POWER - KNOCKOUT_CONFIG.MIN_POWER);
  return (
    KNOCKOUT_CONFIG.MIN_LAUNCH_SPEED +
    norm * (KNOCKOUT_CONFIG.MAX_LAUNCH_SPEED - KNOCKOUT_CONFIG.MIN_LAUNCH_SPEED)
  );
}

export function applySimultaneousLaunches(fighters: SimFighterBody[]): void {
  for (const f of fighters) {
    if (!f.alive || f.falling) continue;
    const speed = powerToLaunchSpeed(f.aimPower);
    f.vx = Math.sin(f.aimAngle) * speed;
    f.vz = Math.cos(f.aimAngle) * speed;
    f.vy = 0;
    f.facingAngle = f.aimAngle;
  }
}

function resolveFighterObstacleCollision(
  f: SimFighterBody,
  obs: KnockoutObstacle,
  fighterRadius: number
): { hit: boolean; x: number; z: number; intensity: number } {
  const minX = obs.x - obs.halfW;
  const maxX = obs.x + obs.halfW;
  const minZ = obs.z - obs.halfD;
  const maxZ = obs.z + obs.halfD;

  const closestX = Math.max(minX, Math.min(maxX, f.x));
  const closestZ = Math.max(minZ, Math.min(maxZ, f.z));
  let dx = f.x - closestX;
  let dz = f.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= fighterRadius * fighterRadius) {
    return { hit: false, x: 0, z: 0, intensity: 0 };
  }

  let nx = 0;
  let nz = 0;
  let push = 0;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
    push = fighterRadius - dist;
  } else {
    // Fighter center somehow ended up inside AABB: eject along shallowest axis
    const penLeft = Math.abs(f.x - minX);
    const penRight = Math.abs(maxX - f.x);
    const penFront = Math.abs(f.z - minZ);
    const penBack = Math.abs(maxZ - f.z);
    const minPen = Math.min(penLeft, penRight, penFront, penBack);
    if (minPen === penLeft) { nx = -1; push = penLeft + fighterRadius; }
    else if (minPen === penRight) { nx = 1; push = penRight + fighterRadius; }
    else if (minPen === penFront) { nz = -1; push = penFront + fighterRadius; }
    else { nz = 1; push = penBack + fighterRadius; }
  }

  f.x += nx * (push + 0.01);
  f.z += nz * (push + 0.01);

  const velAlongNormal = f.vx * nx + f.vz * nz;
  if (velAlongNormal < 0) {
    const bounce = -(1 + obs.restitution) * velAlongNormal;
    f.vx += bounce * nx;
    f.vz += bounce * nz;
    return {
      hit: true,
      x: closestX,
      z: closestZ,
      intensity: Math.min(1, Math.abs(velAlongNormal) / KNOCKOUT_CONFIG.MAX_LAUNCH_SPEED),
    };
  }

  return { hit: false, x: 0, z: 0, intensity: 0 };
}

export function stepKnockoutPhysics(
  fighters: SimFighterBody[],
  arenaHalfSize: number,
  dt: number,
  now: number,
  arenaId: KnockoutArenaId = 'sunlit'
): PhysicsStepEvents {
  const events: PhysicsStepEvents = {
    collisions: [],
    eliminations: [],
  };

  const arenaDef = getKnockoutArenaDef(arenaId);
  const friction = KNOCKOUT_CONFIG.GROUND_FRICTION * arenaDef.frictionMultiplier;
  const activeObstacles = arenaDef.obstacles.filter((o) =>
    isObstacleActiveAtHalfSize(o, arenaHalfSize)
  );

  const fighterRadius = KNOCKOUT_CONFIG.FIGHTER_RADIUS;
  const minDist = fighterRadius * 2;
  const minDistSq = minDist * minDist;
  const fallHalf = arenaHalfSize + fighterRadius * 0.42;

  // 1. Integrate motion, ground friction, obstacle bounce & SQUARE edge fall check
  for (const f of fighters) {
    if (!f.alive) continue;

    f.x += f.vx * dt;
    f.z += f.vz * dt;

    if (!f.falling) {
      const damping = Math.exp(-friction * dt);
      f.vx *= damping;
      f.vz *= damping;

      const speedSq = f.vx * f.vx + f.vz * f.vz;
      if (speedSq < KNOCKOUT_CONFIG.STOP_SPEED_SQ) {
        f.vx = 0;
        f.vz = 0;
      }

      // Solid obstacle collisions inside the active square arena
      for (const obs of activeObstacles) {
        const res = resolveFighterObstacleCollision(f, obs, fighterRadius);
        if (res.hit && res.intensity > 0.08) {
          events.collisions.push({
            a: f.id,
            b: obs.id,
            x: res.x,
            z: res.z,
            intensity: res.intensity * 0.85,
          });
        }
      }

      // SQUARE arena boundary fall check
      if (Math.abs(f.x) > fallHalf || Math.abs(f.z) > fallHalf) {
        f.falling = true;
        f.vy = -1.2;
      }
    } else {
      f.vy -= KNOCKOUT_CONFIG.GRAVITY * dt;
      f.y += f.vy * dt;
      const airDamp = Math.exp(-0.35 * dt);
      f.vx *= airDamp;
      f.vz *= airDamp;

      if (f.y <= KNOCKOUT_CONFIG.VOID_Y) {
        f.alive = false;
        f.falling = false;
        f.vx = 0;
        f.vy = 0;
        f.vz = 0;
        const killerId =
          f.lastHitBy && now - f.lastHitAt <= KNOCKOUT_CONFIG.LAST_HIT_ATTRIBUTION_MS
            ? f.lastHitBy
            : null;
        events.eliminations.push({ victimId: f.id, killerId });
      }
    }
  }

  // 2. Elastic fighter-to-fighter collisions
  for (let i = 0; i < fighters.length; i++) {
    const a = fighters[i];
    if (!a.alive || a.falling) continue;
    for (let j = i + 1; j < fighters.length; j++) {
      const b = fighters[j];
      if (!b.alive || b.falling) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistSq) continue;

      const dist = Math.sqrt(distSq);
      const nx = dist > 0.0001 ? dx / dist : Math.cos(i + j);
      const nz = dist > 0.0001 ? dz / dist : Math.sin(i + j);

      const overlap = (minDist - dist) * 0.5 + 0.01;
      a.x -= nx * overlap;
      a.z -= nz * overlap;
      b.x += nx * overlap;
      b.z += nz * overlap;

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const velAlongNormal = rvx * nx + rvz * nz;

      if (velAlongNormal < 0) {
        const restitution = KNOCKOUT_CONFIG.COLLISION_RESTITUTION;
        const impulse = (-(1 + restitution) * velAlongNormal) * 0.5;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        b.vx += impulse * nx;
        b.vz += impulse * nz;

        a.lastHitBy = b.id;
        a.lastHitAt = now;
        b.lastHitBy = a.id;
        b.lastHitAt = now;

        events.collisions.push({
          a: a.id,
          b: b.id,
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          intensity: Math.min(1, Math.abs(velAlongNormal) / KNOCKOUT_CONFIG.MAX_LAUNCH_SPEED),
        });
      }
    }
  }

  return events;
}

export function areAllActiveFightersSettled(fighters: SimFighterBody[]): boolean {
  for (const f of fighters) {
    if (!f.alive) continue;
    if (f.falling) return false;
    if (f.vx * f.vx + f.vz * f.vz > KNOCKOUT_CONFIG.STOP_SPEED_SQ) return false;
  }
  return true;
}

/**
 * Places active fighters symmetrically around the SQUARE arena perimeter while avoiding obstacle AABBs.
 */
export function placeFightersInSquare(
  fighters: SimFighterBody[],
  arenaHalfSize: number,
  arenaId: KnockoutArenaId = 'sunlit'
): void {
  const active = fighters.filter((f) => f.alive);
  const count = active.length;
  if (count === 0) return;

  const arenaDef = getKnockoutArenaDef(arenaId);
  const obsList = arenaDef.obstacles.filter((o) => isObstacleActiveAtHalfSize(o, arenaHalfSize));
  const spawnOffset = Math.max(3.0, arenaHalfSize * KNOCKOUT_CONFIG.SPAWN_RADIUS_FACTOR);
  const clearance = KNOCKOUT_CONFIG.FIGHTER_RADIUS + 0.45;

  const pushOutOfObstacles = (x: number, z: number): { x: number; z: number } => {
    let px = Math.max(-arenaHalfSize + 1.5, Math.min(arenaHalfSize - 1.5, x));
    let pz = Math.max(-arenaHalfSize + 1.5, Math.min(arenaHalfSize - 1.5, z));
    for (const obs of obsList) {
      if (
        px > obs.x - obs.halfW - clearance &&
        px < obs.x + obs.halfW + clearance &&
        pz > obs.z - obs.halfD - clearance &&
        pz < obs.z + obs.halfD + clearance
      ) {
        // Nudge toward center-line / away along nearest side
        const dl = Math.abs(px - (obs.x - obs.halfW - clearance));
        const dr = Math.abs(obs.x + obs.halfW + clearance - px);
        const df = Math.abs(pz - (obs.z - obs.halfD - clearance));
        const db = Math.abs(obs.z + obs.halfD + clearance - pz);
        const m = Math.min(dl, dr, df, db);
        if (m === dl) px = obs.x - obs.halfW - clearance;
        else if (m === dr) px = obs.x + obs.halfW + clearance;
        else if (m === df) pz = obs.z - obs.halfD - clearance;
        else pz = obs.z + obs.halfD + clearance;
      }
    }
    return {
      x: Math.max(-arenaHalfSize + 1.3, Math.min(arenaHalfSize - 1.3, px)),
      z: Math.max(-arenaHalfSize + 1.3, Math.min(arenaHalfSize - 1.3, pz)),
    };
  };

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2 + Math.PI * 0.25;
    const rawX = Math.sin(theta) * spawnOffset;
    const rawZ = Math.cos(theta) * spawnOffset;
    // Clamp gently to square ring rather than circle
    const maxAxis = Math.max(Math.abs(rawX), Math.abs(rawZ), 0.001);
    const sqX = (rawX / maxAxis) * spawnOffset;
    const sqZ = (rawZ / maxAxis) * spawnOffset;
    const safe = pushOutOfObstacles(sqX, sqZ);

    const f = active[i];
    f.x = safe.x;
    f.z = safe.z;
    f.y = KNOCKOUT_CONFIG.ARENA_Y;
    f.vx = 0;
    f.vy = 0;
    f.vz = 0;
    f.falling = false;
    f.facingAngle = Math.atan2(-f.x, -f.z);
    f.aimAngle = f.facingAngle;
    f.aimPower = KNOCKOUT_CONFIG.DEFAULT_POWER;
  }
}
