import { WebSocket } from 'ws';
import { ServerPlayerData, CheckResult, Vector3D } from './types';
import {
  buildPlacedBlockSet,
  getRoomBlocksMapId,
  isPointInsideSolidVoxel,
  isServerRayBlockedByVoxels,
  isSolidBlockOnServer,
} from './serverWorldBlocks';
import { getServerBlockTopY } from './groundCheck';
import { getBedCellsForTeam, MapId } from '../../src/shared/arenaMaps';

const EYE_HEIGHT_STAND = 1.62;
const EYE_HEIGHT_SNEAK = 1.48;
const MAX_BREAK_REACH = 5.65;
const BLOCK_FACES: Array<[number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function getAuthoritativeEyeHeight(player: ServerPlayerData): number {
  return player.lastSneaking ? EYE_HEIGHT_SNEAK : EYE_HEIGHT_STAND;
}

function getAuthoritativeEyePos(player: ServerPlayerData): { x: number; y: number; z: number } {
  return {
    x: player.lastPos.x,
    y: player.lastPos.y + getAuthoritativeEyeHeight(player),
    z: player.lastPos.z,
  };
}

function rayIntersectAABB(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  minX: number, maxX: number,
  minY: number, maxY: number,
  minZ: number, maxZ: number
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(dx) > 1e-8) {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  } else if (ox < minX || ox > maxX) {
    return null;
  }

  if (Math.abs(dy) > 1e-8) {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  } else if (oy < minY || oy > maxY) {
    return null;
  }

  if (Math.abs(dz) > 1e-8) {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  } else if (oz < minZ || oz > maxZ) {
    return null;
  }

  if (tmax < Math.max(0, tmin) || tmin < 0) return null;
  return tmin;
}

/**
 * Exact first-hit 3D DDA voxel raycast matching VoxelWorld.raycast on the client.
 * Returns the first solid block hit from the authoritative eye position along (yaw, pitch).
 */
function serverRaycastFirstSolid(
  eye: { x: number; y: number; z: number },
  yaw: number,
  pitch: number,
  roomBlocks?: Array<{ x: number; y: number; z: number }>,
  mapId?: MapId,
  maxDist = MAX_BREAK_REACH
): { x: number; y: number; z: number } | null {
  const resolvedMapId = getRoomBlocksMapId(roomBlocks, mapId);
  const placedSet = buildPlacedBlockSet(roomBlocks);
  if (isPointInsideSolidVoxel(eye.x, eye.y, eye.z, roomBlocks, resolvedMapId, placedSet)) {
    return null;
  }

  const cosPitch = Math.cos(pitch);
  const dx = -Math.sin(yaw) * cosPitch;
  const dy = Math.sin(pitch);
  const dz = -Math.cos(yaw) * cosPitch;

  const sx = eye.x + 0.5;
  const sy = eye.y + 0.5;
  const sz = eye.z + 0.5;

  let ix = Math.floor(sx);
  let iy = Math.floor(sy);
  let iz = Math.floor(sz);

  const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
  const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
  const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = dx > 0 ? (ix + 1 - sx) * tDeltaX : (dx < 0 ? (sx - ix) * tDeltaX : Infinity);
  let tMaxY = dy > 0 ? (iy + 1 - sy) * tDeltaY : (dy < 0 ? (sy - iy) * tDeltaY : Infinity);
  let tMaxZ = dz > 0 ? (iz + 1 - sz) * tDeltaZ : (dz < 0 ? (sz - iz) * tDeltaZ : Infinity);

  let t = 0;
  for (let iter = 0; iter < 64 && t <= maxDist; iter++) {
    if (isSolidBlockOnServer(ix, iy, iz, roomBlocks, resolvedMapId)) {
      const topY = getServerBlockTopY(ix, iy, iz, roomBlocks);
      const hitT = rayIntersectAABB(
        eye.x, eye.y, eye.z,
        dx, dy, dz,
        ix - 0.5, ix + 0.5,
        iy - 0.5, topY,
        iz - 0.5, iz + 0.5
      );
      if (hitT !== null && hitT <= maxDist) {
        return { x: ix, y: iy, z: iz };
      }
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        t = tMaxX;
        ix += stepX;
        tMaxX += tDeltaX;
      } else {
        t = tMaxZ;
        iz += stepZ;
        tMaxZ += tDeltaZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        t = tMaxY;
        iy += stepY;
        tMaxY += tDeltaY;
      } else {
        t = tMaxZ;
        iz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }
  }
  return null;
}

/**
 * Generates sample points on a single front-facing exposed block face (center + 4 inset corners)
 * positioned strictly inside the adjacent empty voxel so corner peeking (e.g. while sneaking)
 * is accurately recognized without ever seeing through walls.
 */
function getExposedFaceSamplePoints(
  bx: number,
  by: number,
  bz: number,
  fx: number,
  fy: number,
  fz: number,
  topOffset = 0.5
): Array<{ x: number; y: number; z: number }> {
  const offset = 0.36;
  const faceX = fx !== 0 ? bx + fx * 0.52 : bx;
  const faceY = fy > 0 ? by + topOffset + 0.02 : (fy < 0 ? by - 0.52 : (topOffset < 0.5 ? by - 0.2 : by));
  const faceZ = fz !== 0 ? bz + fz * 0.52 : bz;

  const pts: Array<{ x: number; y: number; z: number }> = [{ x: faceX, y: faceY, z: faceZ }];
  if (fx !== 0) {
    const yHalf = topOffset < 0.5 ? 0.16 : offset;
    for (const oy of [-yHalf, yHalf]) {
      for (const oz of [-offset, offset]) {
        pts.push({ x: faceX, y: faceY + oy, z: bz + oz });
      }
    }
  } else if (fy !== 0) {
    for (const ox of [-offset, offset]) {
      for (const oz of [-offset, offset]) {
        pts.push({ x: bx + ox, y: faceY, z: bz + oz });
      }
    }
  } else {
    const yHalf = topOffset < 0.5 ? 0.16 : offset;
    for (const ox of [-offset, offset]) {
      for (const oy of [-yHalf, yHalf]) {
        pts.push({ x: bx + ox, y: faceY + oy, z: faceZ });
      }
    }
  }
  return pts;
}

function isFaceOrientedTowardEye(
  eye: { x: number; y: number; z: number },
  bx: number,
  by: number,
  bz: number,
  fx: number,
  fy: number,
  fz: number,
  topOffset = 0.5
): boolean {
  const faceCenterX = bx + fx * 0.5;
  const faceCenterY = fy > 0 ? by + topOffset : by + fy * 0.5;
  const faceCenterZ = bz + fz * 0.5;
  return (eye.x - faceCenterX) * fx + (eye.y - faceCenterY) * fy + (eye.z - faceCenterZ) * fz > 0;
}

function hasClearFrontFacingLineOfSight(
  eye: { x: number; y: number; z: number },
  bx: number,
  by: number,
  bz: number,
  faces: Array<[number, number, number]>,
  roomBlocks?: Array<{ x: number; y: number; z: number }>,
  mapId?: MapId,
  topOffset = 0.5
): boolean {
  for (const [fx, fy, fz] of faces) {
    if (!isFaceOrientedTowardEye(eye, bx, by, bz, fx, fy, fz, topOffset)) continue;
    if (isSolidBlockOnServer(bx + fx, by + fy, bz + fz, roomBlocks, mapId)) continue;
    const samples = getExposedFaceSamplePoints(bx, by, bz, fx, fy, fz, topOffset);
    for (const pt of samples) {
      if (!isServerRayBlockedByVoxels(eye, pt, roomBlocks, mapId)) {
        return true;
      }
    }
  }
  return false;
}

function isAimingAtTargetBox3D(
  player: ServerPlayerData,
  targetX: number,
  targetY: number,
  targetZ: number,
  minDistThreshold: number,
  maxAngleDeg = 46
): boolean {
  const eye = getAuthoritativeEyePos(player);
  const eyeX = eye.x;
  const eyeY = eye.y;
  const eyeZ = eye.z;

  const dX = targetX - eyeX;
  const dZ = targetZ - eyeZ;
  const horizDist = Math.hypot(dX, dZ);
  if (horizDist <= minDistThreshold && Math.abs(targetY - eyeY) <= 1.6) return true;

  const yaw = player.lastRot || 0;
  if (player.lastPitch === undefined) {
    if (horizDist <= minDistThreshold) return true;
    const lookX = -Math.sin(yaw);
    const lookZ = -Math.cos(yaw);
    const dot2D = lookX * (dX / horizDist) + lookZ * (dZ / horizDist);
    return dot2D >= Math.cos((maxAngleDeg * Math.PI) / 180);
  }

  const pitch = player.lastPitch;
  const cosPitch = Math.cos(pitch);
  const lx = -Math.sin(yaw) * cosPitch;
  const ly = Math.sin(pitch);
  const lz = -Math.cos(yaw) * cosPitch;

  // Test center + 6 face centers of the target block so corner aiming never false-positives
  const samplePoints: Array<[number, number, number]> = [
    [targetX, targetY, targetZ],
    [targetX + 0.45, targetY, targetZ],
    [targetX - 0.45, targetY, targetZ],
    [targetX, targetY + 0.45, targetZ],
    [targetX, targetY - 0.45, targetZ],
    [targetX, targetY, targetZ + 0.45],
    [targetX, targetY, targetZ - 0.45],
  ];

  let bestDot = -1;
  for (const [sx, sy, sz] of samplePoints) {
    const vx = sx - eyeX;
    const vy = sy - eyeY;
    const vz = sz - eyeZ;
    const vLen = Math.hypot(vx, vy, vz);
    if (vLen < 0.01) return true;
    const dot3 = (lx * vx + ly * vy + lz * vz) / vLen;
    if (dot3 > bestDot) bestDot = dot3;
  }

  return bestDot >= Math.cos((maxAngleDeg * Math.PI) / 180);
}

function distEyeToBlockAABB(
  eye: { x: number; y: number; z: number },
  bx: number,
  by: number,
  bz: number,
  topOffset = 0.5
): number {
  const cx = Math.max(bx - 0.5, Math.min(eye.x, bx + 0.5));
  const cy = Math.max(by - 0.5, Math.min(eye.y, by + topOffset));
  const cz = Math.max(bz - 0.5, Math.min(eye.z, bz + 0.5));
  return Math.hypot(cx - eye.x, cy - eye.y, cz - eye.z);
}

export function validateBedBreak(
  ws: WebSocket & { id?: string; team?: 'red' | 'blue' },
  player: ServerPlayerData,
  targetTeam: 'red' | 'blue',
  match: { redBed: boolean; blueBed: boolean; blocks?: Array<{ x: number; y: number; z: number }>; mapId?: MapId }
): CheckResult {
  if (targetTeam !== 'red' && targetTeam !== 'blue') return { allowed: false };
  if (ws.team && ws.team === targetTeam) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Friendly Bed Destruction / Self Bed Break',
        weight: 3.0,
        details: `Attempted to break own team bed (${targetTeam})`,
        timestamp: Date.now(),
      },
    };
  }

  const bedIntact = targetTeam === 'red' ? match.redBed : match.blueBed;
  if (!bedIntact) {
    return { allowed: false };
  }

  const sign = targetTeam === 'red' ? 1 : -1;
  const mapId = getRoomBlocksMapId(match.blocks, match.mapId);
  const halves = getBedCellsForTeam(mapId, targetTeam);
  const eye = getAuthoritativeEyePos(player);

  let closerHalf = halves[0];
  let minEyeDist = Infinity;
  for (const half of halves) {
    const d = distEyeToBlockAABB(eye, half.x, half.y, half.z, 0.0625);
    if (d < minEyeDist) {
      minEyeDist = d;
      closerHalf = half;
    }
  }

  if (minEyeDist > MAX_BREAK_REACH) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Bed Break Reach / Far Distance',
        weight: 5.0,
        details: `Attempted to break bed from ${minEyeDist.toFixed(2)}m away (max: ${MAX_BREAK_REACH}m)`,
        timestamp: Date.now(),
      },
    };
  }

  const aimingAtEitherHalf = halves.some((half) =>
    isAimingAtTargetBox3D(player, half.x, half.y - 0.2, half.z, 0.75, 48)
  );
  if (!aimingAtEitherHalf) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Bed Break Angle / No-Look',
        weight: 2.5,
        details: `Tentativa de quebrar a cama em (${closerHalf.x}, ${closerHalf.y}, ${closerHalf.z}) sem olhar na direção dela.`,
        timestamp: Date.now(),
      },
    };
  }

  const directHit = player.lastPitch !== undefined
    ? serverRaycastFirstSolid(eye, player.lastRot || 0, player.lastPitch, match.blocks, mapId, MAX_BREAK_REACH)
    : null;
  const directHitBed = directHit !== null && halves.some(
    (half) => directHit.x === half.x && directHit.y === half.y && directHit.z === half.z
  );

  // A cama só pode ser quebrada se o raio direto do olho atingir uma das metades OU se uma face frontal exposta tiver linha de visão livre
  const bedHalvesFaces: Array<{ half: { x: number; y: number; z: number }; faces: Array<[number, number, number]> }> = [
    {
      half: halves[0],
      faces: [[0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -sign]],
    },
    {
      half: halves[1],
      faces: [[0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, sign]],
    },
  ];

  const hasVisibleExposedFace = directHitBed || bedHalvesFaces.some((entry) =>
    hasClearFrontFacingLineOfSight(eye, entry.half.x, entry.half.y, entry.half.z, entry.faces, match.blocks, mapId, 0.0625)
  );

  if (!hasVisibleExposedFace) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Bed Break Occluded / Through Wall',
        weight: 2.0,
        details: 'Tentativa de quebrar cama sem face exposta ou bloqueada por blocos.',
        timestamp: Date.now(),
      },
    };
  }

  return { allowed: true };
}

export function validateBlockBreak(
  player: ServerPlayerData,
  pos: Vector3D,
  roomBlocks?: Array<{ x: number; y: number; z: number }>
): CheckResult {
  const now = Date.now();
  if (!player.lastBreakResetTime || now - player.lastBreakResetTime > 1000) {
    player.lastBreakResetTime = now;
    player.breakCountWindow = 0;
  }
  player.breakCountWindow = (player.breakCountWindow || 0) + 1;

  // Intervalo mínimo físico entre quebras (bloco mais rápido é lã com tesoura = 150ms; 95ms absorve jitter sem permitir Nuker/FastBreak)
  const breakDeltaMs = player.lastBreakTime ? now - player.lastBreakTime : 9999;
  if (breakDeltaMs < 95 || player.breakCountWindow > 8) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Nuker / FastBreak Burst',
        weight: 3.0,
        details: `Quebra rápida anômala (${player.breakCountWindow} blocos/s, intervalo=${breakDeltaMs}ms)`,
        timestamp: now,
      },
    };
  }

  const rx = Math.round(pos.x);
  const ry = Math.round(pos.y);
  const rz = Math.round(pos.z);

  const eye = getAuthoritativeEyePos(player);
  const dist = distEyeToBlockAABB(eye, rx, ry, rz, 0.5);

  if (dist > MAX_BREAK_REACH) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Block Break Reach / Far Mining',
        weight: 3.5,
        details: `Attempted to break block at (${rx}, ${ry}, ${rz}) from ${dist.toFixed(2)}m away`,
        timestamp: now,
      },
    };
  }

  // Só blocos colocados por jogadores (os do servidor) podem ser quebrados
  if (!roomBlocks) return { allowed: false };
  const idx = roomBlocks.findIndex(
    b => Math.round(b.x) === rx && Math.round(b.y) === ry && Math.round(b.z) === rz
  );
  if (idx === -1) return { allowed: false };

  if (!isAimingAtTargetBox3D(player, rx, ry, rz, 0.8, 46)) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Block Break Angle / No-Look',
        weight: 2.0,
        details: `Tentativa de quebrar bloco em (${rx}, ${ry}, ${rz}) sem olhar para ele.`,
        timestamp: now,
      },
    };
  }

  const mapId = getRoomBlocksMapId(roomBlocks);
  const directHit = player.lastPitch !== undefined
    ? serverRaycastFirstSolid(eye, player.lastRot || 0, player.lastPitch, roomBlocks, mapId, MAX_BREAK_REACH)
    : null;
  const directHitTarget = directHit !== null && directHit.x === rx && directHit.y === ry && directHit.z === rz;

  const hasVisibleExposedFace = directHitTarget || hasClearFrontFacingLineOfSight(
    eye, rx, ry, rz, BLOCK_FACES, roomBlocks, mapId, 0.5
  );

  if (!hasVisibleExposedFace) {
    return {
      allowed: false,
      violation: {
        category: 'PLACEMENT',
        rule: 'Block Break Occluded / Through Wall',
        weight: 1.5,
        details: `Tentativa de quebrar bloco obstruído em (${rx}, ${ry}, ${rz}).`,
        timestamp: now,
      },
    };
  }

  player.lastBreakTime = now;
  roomBlocks.splice(idx, 1);
  return { allowed: true };
}
