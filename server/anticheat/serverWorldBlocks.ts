import {
  MapId,
  getMapSpec,
  hasBedsOnMap,
  isSolidBaseBlockOnMap,
} from '../../src/shared/arenaMaps';

// Barreira padrão do mapa clássico (mantida para compatibilidade; prefira getArenaBarriers(mapId)).
export const ARENA_BARRIER_Z = 33;

const roomBlocksMapRegistry = new WeakMap<object, MapId>();
const roomBedStateRegistry = new WeakMap<object, { redBed: boolean; blueBed: boolean }>();

export function registerRoomBlocksMapId(blocks: object | undefined, mapId?: MapId): void {
  if (blocks && mapId) {
    roomBlocksMapRegistry.set(blocks, mapId);
  }
}

export function getRoomBlocksMapId(blocks?: object, explicitMapId?: MapId): MapId {
  if (explicitMapId) return explicitMapId;
  if (blocks) {
    const found = roomBlocksMapRegistry.get(blocks);
    if (found) return found;
  }
  return 'classic';
}

export function registerRoomBedState(
  blocks: object | undefined,
  redBed: boolean,
  blueBed: boolean
): void {
  if (blocks) {
    roomBedStateRegistry.set(blocks, { redBed, blueBed });
  }
}

export function getRoomBedState(blocks?: object): { redBed: boolean; blueBed: boolean } {
  if (blocks) {
    const found = roomBedStateRegistry.get(blocks);
    if (found) return found;
  }
  return { redBed: true, blueBed: true };
}

export function isStaticBaseBlockOnServer(
  rx: number,
  ry: number,
  rz: number,
  mapId: MapId,
  bedState?: { redBed: boolean; blueBed: boolean }
): boolean {
  if (!isSolidBaseBlockOnMap(mapId, rx, ry, rz)) {
    return false;
  }
  if (bedState && hasBedsOnMap(mapId)) {
    const spec = getMapSpec(mapId);
    if (!bedState.redBed && spec.redBedCells.some(c => c.x === rx && c.y === ry && c.z === rz)) {
      return false;
    }
    if (!bedState.blueBed && spec.blueBedCells.some(c => c.x === rx && c.y === ry && c.z === rz)) {
      return false;
    }
  }
  return true;
}

export function isActiveBedCell(
  bx: number,
  by: number,
  bz: number,
  roomBlocks?: Array<{ x: number; y: number; z: number }>,
  explicitMapId?: MapId
): boolean {
  const mapId = getRoomBlocksMapId(roomBlocks, explicitMapId);
  if (!hasBedsOnMap(mapId)) return false;
  const spec = getMapSpec(mapId);
  const bedState = getRoomBedState(roomBlocks);
  if (bedState.redBed && spec.redBedCells.some(c => c.x === bx && c.y === by && c.z === bz)) {
    return true;
  }
  if (bedState.blueBed && spec.blueBedCells.some(c => c.x === bx && c.y === by && c.z === bz)) {
    return true;
  }
  return false;
}

export function getArenaBarriers(mapId?: MapId): { barrierZ: number; barrierX: number | null } {
  const spec = getMapSpec(mapId);
  return { barrierZ: spec.barrierZ, barrierX: spec.barrierX };
}

export type BlockCoord = { x: number; y: number; z: number };
export type RecentPlacedBlock = { x: number; y: number; z: number; timestamp: number };

const DEFAULT_HITBOX_RADIUS = 0.28;
const DEFAULT_CLIP_MARGIN = 0.05;
const DEFAULT_MIN_Y_OFFSET = 0.08;
const DEFAULT_MAX_Y_OFFSET = 1.62;
const TOWER_FOOT_GRACE_MS = 300;

export function buildPlacedBlockSet(roomBlocks?: BlockCoord[]): Set<string> | null {
  if (!roomBlocks || roomBlocks.length === 0) return null;
  const set = new Set<string>();
  for (let i = 0; i < roomBlocks.length; i++) {
    const b = roomBlocks[i];
    set.add(`${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.z)}`);
  }
  return set;
}

function getVoxelTopY(
  bx: number,
  by: number,
  bz: number,
  mapId: MapId,
  bedState: { redBed: boolean; blueBed: boolean }
): number {
  if (hasBedsOnMap(mapId)) {
    const spec = getMapSpec(mapId);
    if (
      (bedState.redBed && spec.redBedCells.some(c => c.x === bx && c.y === by && c.z === bz)) ||
      (bedState.blueBed && spec.blueBedCells.some(c => c.x === bx && c.y === by && c.z === bz))
    ) {
      return by + 0.0625;
    }
  }
  return by + 0.5;
}

export function isPointInsideSolidVoxel(
  x: number,
  y: number,
  z: number,
  roomBlocks?: BlockCoord[],
  mapId?: MapId,
  placedSet?: Set<string> | null
): boolean {
  const rx = Math.floor(x + 0.5);
  const ry = Math.floor(y + 0.5);
  const rz = Math.floor(z + 0.5);
  const resolvedMapId = getRoomBlocksMapId(roomBlocks, mapId);
  const bedState = getRoomBedState(roomBlocks);

  if (isStaticBaseBlockOnServer(rx, ry, rz, resolvedMapId, bedState)) {
    const topY = getVoxelTopY(rx, ry, rz, resolvedMapId, bedState);
    if (y >= ry - 0.5 && y <= topY) return true;
  }

  if (placedSet) {
    if (placedSet.has(`${rx},${ry},${rz}`)) return true;
  } else if (roomBlocks && roomBlocks.length > 0) {
    for (let i = 0; i < roomBlocks.length; i++) {
      const b = roomBlocks[i];
      if (Math.round(b.x) === rx && Math.round(b.y) === ry && Math.round(b.z) === rz) {
        return true;
      }
    }
  }

  return false;
}

export function isSolidBlockOnServer(
  x: number,
  y: number,
  z: number,
  roomBlocks?: BlockCoord[],
  mapId?: MapId
): boolean {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  const resolvedMapId = getRoomBlocksMapId(roomBlocks, mapId);

  if (isStaticBaseBlockOnServer(rx, ry, rz, resolvedMapId, getRoomBedState(roomBlocks))) {
    return true;
  }

  // Check match placed blocks (authoritative server blocks)
  if (roomBlocks && roomBlocks.length > 0) {
    for (let i = 0; i < roomBlocks.length; i++) {
      const b = roomBlocks[i];
      if (
        (Math.round(b.x) === rx && Math.round(b.y) === ry && Math.round(b.z) === rz) ||
        (Math.abs(b.x - x) < 0.45 && Math.abs(b.y - y) < 0.45 && Math.abs(b.z - z) < 0.45)
      ) {
        return true;
      }
    }
  }

  return false;
}

export interface SolidOverlapOptions {
  radius?: number;
  clipMargin?: number;
  minYOffset?: number;
  maxYOffset?: number;
  recentPlacedBlocks?: RecentPlacedBlock[];
  now?: number;
  mapId?: MapId;
  placedSet?: Set<string> | null;
}

export function doesPlayerOverlapSolid(
  pos: { x: number; y: number; z: number },
  roomBlocks?: BlockCoord[],
  options?: SolidOverlapOptions
): boolean {
  const baseRadius = options?.radius ?? DEFAULT_HITBOX_RADIUS;
  const clipMargin = options?.clipMargin ?? DEFAULT_CLIP_MARGIN;
  const effectiveR = Math.max(0.05, baseRadius - clipMargin);
  const pMinY = pos.y + (options?.minYOffset ?? DEFAULT_MIN_Y_OFFSET);
  const pMaxY = pos.y + (options?.maxYOffset ?? DEFAULT_MAX_Y_OFFSET);

  const minX = Math.floor(pos.x - effectiveR + 0.5);
  const maxX = Math.floor(pos.x + effectiveR + 0.4999);
  const minZ = Math.floor(pos.z - effectiveR + 0.5);
  const maxZ = Math.floor(pos.z + effectiveR + 0.4999);
  const minY = Math.floor(pMinY + 0.5);
  const maxY = Math.floor(pMaxY + 0.4999);

  const staticMapId = getRoomBlocksMapId(roomBlocks, options?.mapId);
  const bedState = getRoomBedState(roomBlocks);
  const placedSet = options?.placedSet !== undefined ? options.placedSet : buildPlacedBlockSet(roomBlocks);
  const recent = options?.recentPlacedBlocks;
  const now = options?.now ?? Date.now();

  const isTowerFootGrace = (bx: number, by: number, bz: number): boolean => {
    if (!recent || recent.length === 0) return false;
    // Grace applies strictly to a freshly placed block beneath feet/knees (never horizontal walls at trunk/head)
    if (by + 0.5 > pos.y + 0.55) return false;
    for (let i = 0; i < recent.length; i++) {
      const b = recent[i];
      if (b.x === bx && b.y === by && b.z === bz && now - b.timestamp <= TOWER_FOOT_GRACE_MS) {
        return true;
      }
    }
    return false;
  };

  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let y = minY; y <= maxY; y++) {
        const isStatic = isStaticBaseBlockOnServer(x, y, z, staticMapId, bedState);
        const isPlaced = !isStatic && Boolean(placedSet?.has(`${x},${y},${z}`)) && !isTowerFootGrace(x, y, z);
        if (!isStatic && !isPlaced) continue;

        const blockTop = isStatic ? getVoxelTopY(x, y, z, staticMapId, bedState) : y + 0.5;
        const blockBottom = y - 0.5;
        const overlapX = (pos.x + effectiveR) > (x - 0.5) && (pos.x - effectiveR) < (x + 0.5);
        const overlapZ = (pos.z + effectiveR) > (z - 0.5) && (pos.z - effectiveR) < (z + 0.5);
        const overlapY = blockTop > pMinY && blockBottom < pMaxY;

        if (overlapX && overlapZ && overlapY) {
          return true;
        }
      }
    }
  }

  return false;
}

export function didSweepCrossSolidWall(
  fromPos: { x: number; y: number; z: number },
  toPos: { x: number; y: number; z: number },
  roomBlocks?: BlockCoord[],
  recentPlacedBlocks?: RecentPlacedBlock[],
  now = Date.now(),
  mapId?: MapId,
  placedSet?: Set<string> | null
): boolean {
  const dx = toPos.x - fromPos.x;
  const dy = toPos.y - fromPos.y;
  const dz = toPos.z - fromPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return false;

  const resolvedPlacedSet = placedSet !== undefined ? placedSet : buildPlacedBlockSet(roomBlocks);
  const sweepSegment = (
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number }
  ): boolean => {
    const sdx = b.x - a.x;
    const sdy = b.y - a.y;
    const sdz = b.z - a.z;
    const sDist = Math.hypot(sdx, sdy, sdz);
    if (sDist < 0.02) return false;
    const steps = Math.min(200, Math.max(1, Math.ceil(sDist / 0.12)));
    const sample = { x: 0, y: 0, z: 0 };
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      sample.x = a.x + sdx * t;
      sample.y = a.y + sdy * t;
      sample.z = a.z + sdz * t;
      if (
        doesPlayerOverlapSolid(sample, roomBlocks, {
          minYOffset: DEFAULT_MIN_Y_OFFSET,
          recentPlacedBlocks,
          now,
          mapId,
          placedSet: resolvedPlacedSet,
        })
      ) {
        return true;
      }
    }
    return false;
  };

  const horizDist = Math.hypot(dx, dz);
  // For an ascending jump onto a 1-block ledge, test the real rise-then-move arc so delayed packets
  // don't falsely graze the lower ledge corner while still blocking 2-block walls and ceilings.
  if (dy > 0.15 && dy <= 1.35 && horizDist <= 1.25) {
    const apex = { x: fromPos.x, y: toPos.y, z: fromPos.z };
    return sweepSegment(fromPos, apex) || sweepSegment(apex, toPos);
  }

  return sweepSegment(fromPos, toPos);
}

export function findNearestSafeClearPos(
  anchor: { x: number; y: number; z: number },
  fromPos: { x: number; y: number; z: number },
  roomBlocks?: BlockCoord[],
  mapId?: MapId,
  recentPlacedBlocks?: RecentPlacedBlock[],
  now = Date.now()
): { x: number; y: number; z: number } {
  const placedSet = buildPlacedBlockSet(roomBlocks);
  const isClear = (p: { x: number; y: number; z: number }) =>
    !doesPlayerOverlapSolid(p, roomBlocks, { mapId, placedSet, recentPlacedBlocks, now });

  if (isClear(anchor)) return { ...anchor };

  // Try stepping back from anchor toward the entry direction first
  const dx = anchor.x - fromPos.x;
  const dz = anchor.z - fromPos.z;
  const hLen = Math.hypot(dx, dz);
  if (hLen > 0.01) {
    const nx = dx / hLen;
    const nz = dz / hLen;
    for (const d of [0.35, 0.7, 1.05, 1.4]) {
      const candidate = { x: anchor.x + nx * d, y: anchor.y, z: anchor.z + nz * d };
      if (isClear(candidate)) return candidate;
    }
  }

  // Fallback radial ring on the same elevation, then slight lift
  const offsets: Array<[number, number, number]> = [
    [0.5, 0, 0], [-0.5, 0, 0], [0, 0, 0.5], [0, 0, -0.5],
    [1.0, 0, 0], [-1.0, 0, 0], [0, 0, 1.0], [0, 0, -1.0],
    [0, 1.0, 0], [0, 2.0, 0],
  ];
  for (const [ox, oy, oz] of offsets) {
    const candidate = { x: anchor.x + ox, y: anchor.y + oy, z: anchor.z + oz };
    if (isClear(candidate)) return candidate;
  }

  return { ...anchor };
}

export function clampOutsideWallAlongSegment(
  safeFrom: { x: number; y: number; z: number },
  targetTo: { x: number; y: number; z: number },
  roomBlocks?: BlockCoord[],
  recentPlacedBlocks?: RecentPlacedBlock[],
  now = Date.now(),
  mapId?: MapId
): { x: number; y: number; z: number } {
  const placedSet = buildPlacedBlockSet(roomBlocks);
  const isClear = (p: { x: number; y: number; z: number }) =>
    !doesPlayerOverlapSolid(p, roomBlocks, { recentPlacedBlocks, now, mapId, placedSet });

  if (!isClear(safeFrom)) {
    return findNearestSafeClearPos(safeFrom, targetTo, roomBlocks, mapId, recentPlacedBlocks, now);
  }

  // Only preserve downward vertical motion (never boost upward height or accept an abnormal single-step drop)
  const rawDy = targetTo.y - safeFrom.y;
  let safeY = safeFrom.y;
  if (rawDy < 0 && rawDy >= -2.5) {
    const candidateYPos = { x: safeFrom.x, y: targetTo.y, z: safeFrom.z };
    if (
      isClear(candidateYPos) &&
      !didSweepCrossSolidWall(safeFrom, candidateYPos, roomBlocks, recentPlacedBlocks, now, mapId, placedSet)
    ) {
      safeY = targetTo.y;
    }
  }

  const slideAxis = (axis: 'x' | 'z', cur: { x: number; y: number; z: number }, destVal: number): number => {
    const startVal = cur[axis];
    if (Math.abs(destVal - startVal) < 0.005) return startVal;

    const testFull = { ...cur, [axis]: destVal };
    if (
      isClear(testFull) &&
      !didSweepCrossSolidWall(cur, testFull, roomBlocks, recentPlacedBlocks, now, mapId, placedSet)
    ) {
      return destVal;
    }

    let lo = 0;
    let hi = 1;
    let bestVal = startVal;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) * 0.5;
      const midVal = startVal + (destVal - startVal) * mid;
      const cand = { ...cur, [axis]: midVal };
      if (
        isClear(cand) &&
        !didSweepCrossSolidWall(cur, cand, roomBlocks, recentPlacedBlocks, now, mapId, placedSet)
      ) {
        bestVal = midVal;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return bestVal;
  };

  const cur = { x: safeFrom.x, y: safeY, z: safeFrom.z };
  cur.x = slideAxis('x', cur, targetTo.x);
  cur.z = slideAxis('z', cur, targetTo.z);

  return isClear(cur) ? cur : { ...safeFrom };
}

/**
 * Authoritative Server Line-Of-Sight raycast across world and placed voxels.
 * Returns true if the ray starts inside a solid voxel or if any solid voxel obstructs the line.
 */
export function isServerRayBlockedByVoxels(
  start: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  roomBlocks?: BlockCoord[],
  mapId?: MapId
): boolean {
  const resolvedMapId = getRoomBlocksMapId(roomBlocks, mapId);
  const placedSet = buildPlacedBlockSet(roomBlocks);

  // Attacker eye inside a solid block can never have legitimate line-of-sight
  if (isPointInsideSolidVoxel(start.x, start.y, start.z, roomBlocks, resolvedMapId, placedSet)) {
    return true;
  }

  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const dz = target.z - start.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.04) return false;

  const stepSize = 0.08;
  const maxT = Math.max(0.04, dist - 0.02);
  const invDist = 1 / dist;

  for (let t = 0.04; t <= maxT; t += stepSize) {
    const px = start.x + dx * invDist * t;
    const py = start.y + dy * invDist * t;
    const pz = start.z + dz * invDist * t;

    if (isPointInsideSolidVoxel(px, py, pz, roomBlocks, resolvedMapId, placedSet)) {
      return true;
    }
  }

  // Also check just before the target endpoint to catch thin grazing walls
  const endX = start.x + dx * invDist * maxT;
  const endY = start.y + dy * invDist * maxT;
  const endZ = start.z + dz * invDist * maxT;
  if (isPointInsideSolidVoxel(endX, endY, endZ, roomBlocks, resolvedMapId, placedSet)) {
    return true;
  }

  return false;
}
