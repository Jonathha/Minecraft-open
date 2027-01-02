import * as THREE from 'three';
import { BlockType } from '../../types/game';
import { VoxelWorld } from './voxelWorld';
import { buildLobbyLights } from './lobbyLights';

const B = BlockType;
const CHERRY_LOG = 18 as BlockType;
const CHERRY_LEAVES = 19 as BlockType;

export const LOBBY_SPAWN_POS = new THREE.Vector3(0, 0.51, 14);
export const LOBBY_SPAWN_YAW = 0; // -Z (North): faces straight toward the 3 NPCs and main portal

function put(world: VoxelWorld, x: number, y: number, z: number, type: BlockType) {
  world.setBlock(Math.round(x), Math.round(y), Math.round(z), type);
}

function putIfAir(world: VoxelWorld, x: number, y: number, z: number, type: BlockType) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  if (world.getBlock(rx, ry, rz) === B.AIR) {
    world.setBlock(rx, ry, rz, type);
  }
}

function fillBox(
  world: VoxelWorld,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  type: BlockType
) {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        put(world, x, y, z, type);
      }
    }
  }
}

function fillDisc(world: VoxelWorld, cx: number, cz: number, radius: number, y: number, type: BlockType) {
  const r2 = radius * radius;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      if (x * x + z * z <= r2) {
        put(world, cx + x, y, cz + z, type);
      }
    }
  }
}

/**
 * Checks whether (x, z) lies on one of the two subtle angled paths from the
 * central courtyard toward the side NPC pedestals at (-10, -6) and (10, -6).
 */
function distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + t * abx), pz - (az + t * abz));
}

/**
 * Spacious circular floating sky-hub island (radius 34) with a calm, uncluttered
 * central plaza, clean leading lines to all three NPCs, and lush open meadows
 * around the outer perimeter.
 */
function buildIslandBase(world: VoxelWorld) {
  const radius = 34;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const d = Math.hypot(x, z);
      if (d > radius + 0.25) continue;

      let surface: BlockType = B.GRASS;

      // Clean stone rim framing the floating island edge
      if (d >= 31.8) {
        surface = B.STONE_BRICKS;
      } else if (d >= 30.8) {
        surface = B.COBBLESTONE;
      } else {
        // Grand central plaza centered midway between spawn (0, 14) and main NPC (0, -10)
        const dPlaza = Math.hypot(x, z - 3);
        // Diagonal walkways from central plaza to left (-10, -6) and right (10, -6) NPC pedestals
        const dLeftPath = distanceToSegment(x, z, -3, 3, -10, -5);
        const dRightPath = distanceToSegment(x, z, 3, 3, 10, -5);
        // Wide East-West horizon promenade
        const onEWPromenade = Math.abs(z - 4) <= 2 && Math.abs(x) <= 28;
        // Grand unobstructed North-South avenue from south overlook (z=24) to main portal (z=-19)
        const onNSAvenue = Math.abs(x) <= 3 && z >= -20 && z <= 25;

        if (dPlaza <= 7.2) {
          if (dPlaza <= 1.6) surface = B.WHITE_WOOL;
          else if (dPlaza <= 5.8) surface = (Math.abs(x) === Math.abs(z - 3) || x === 0 || z === 3) ? B.STONE_BRICKS : B.WHITE_WOOL;
          else surface = B.STONE_BRICKS;
        } else if (onNSAvenue) {
          const ax = Math.abs(x);
          if (ax === 3) surface = B.STONE_BRICKS;
          else if (ax === 0 && z >= -4 && z <= 10 && z % 5 === 0) surface = B.GLOWSTONE;
          else surface = B.WOOD;
        } else if (dLeftPath <= 2.1 || dRightPath <= 2.1) {
          const dp = Math.min(dLeftPath, dRightPath);
          surface = dp > 1.25 ? B.STONE_BRICKS : B.WOOD;
        } else if (onEWPromenade) {
          const az = Math.abs(z - 4);
          if (az === 2) surface = B.STONE_BRICKS;
          else if (az === 0 && Math.abs(x) % 8 === 0 && Math.abs(x) >= 16) surface = B.GLOWSTONE;
          else surface = B.WOOD;
        } else if (Math.hypot(x, z + 10) <= 6.2) {
          // Clean paved sanctuary floor beneath and around the main 1v1 dais
          surface = B.STONE_BRICKS;
        } else if (Math.hypot(x + 10, z + 6) <= 4.6 || Math.hypot(x - 10, z + 6) <= 4.6) {
          // Clean apron framing side NPC pedestals
          surface = B.STONE_BRICKS;
        }
      }

      put(world, x, 0, z, surface);

      // Clean sculpted single-layer underside shell for a grounded floating-island silhouette
      const shellY = d < 10 ? -6 : d < 20 ? -4 : d < 28 ? -2 : -1;
      const shellType = d < 10 ? B.OBSIDIAN : d < 24 ? B.STONE : B.DIRT;
      put(world, x, shellY, z, shellType);
    }
  }

  // Calm low perimeter rim with 8 widely spaced lantern piers (leaving open sky horizons)
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const rx = Math.round(Math.cos(angle) * 33);
    const rz = Math.round(Math.sin(angle) * 33);
    if (world.getBlock(rx, 0, rz) === B.AIR) continue;
    // Skip direct cardinal sightlines so horizon views stay open
    const isCardinalGap = i % 16 === 0 || i % 16 === 1 || i % 16 === 15;
    if (!isCardinalGap) {
      put(world, rx, 1, rz, B.COBBLESTONE);
    }
    if (i % 8 === 4) {
      put(world, rx, 1, rz, B.STONE_BRICKS);
      put(world, rx, 2, rz, B.WOOD);
      put(world, rx, 3, rz, B.GLOWSTONE);
      put(world, rx, 4, rz, B.STONE_BRICKS);
    }
  }
}

/**
 * Flush circular spawn medallion at (0, 0, 14) with zero vertical blocks nearby,
 * guaranteeing an unobstructed forward sightline down the avenue toward all 3 NPCs.
 */
function buildSpawnMedallion(world: VoxelWorld) {
  fillDisc(world, 0, 14, 3, 0, B.STONE_BRICKS);
  fillDisc(world, 0, 14, 2, 0, B.WHITE_WOOL);
  put(world, 0, 0, 14, B.GOLD_BLOCK);
  // Subtle forward-pointing compass markers aligned toward -Z (North)
  put(world, 0, 0, 11, B.GLOWSTONE);
  put(world, 0, 0, 17, B.STONE_BRICKS);
  put(world, -3, 0, 14, B.STONE_BRICKS);
  put(world, 3, 0, 14, B.STONE_BRICKS);
}

/**
 * Main North sanctuary for the 1v1 BedWars NPC at (0, 1.5, -10).
 * The raised dais sits comfortably ahead of spawn (24 blocks), and the grand
 * portal arch sits behind the NPC (z = -17..-19) with generous breathing space.
 */
function buildMainPortalShrine(world: VoxelWorld) {
  // Raised dais (top surface y = 1.5) centered at (0, 1, -10)
  for (let x = -4; x <= 4; x++) {
    for (let z = -12; z <= -8; z++) {
      if (Math.abs(x) === 4 && (z === -12 || z === -8)) continue;
      put(world, x, 1, z, B.STONE_BRICKS);
    }
  }
  for (let x = -2; x <= 2; x++) {
    for (let z = -11; z <= -9; z++) {
      put(world, x, 1, z, B.WOOD);
    }
  }
  put(world, 0, 1, -10, B.GOLD_BLOCK);

  // Subtle recessed glow strips flanking the front approach (completely flat)
  put(world, -3, 0, -7, B.GLOWSTONE);
  put(world, 3, 0, -7, B.GLOWSTONE);

  // Grand arched BedWars portal set well behind the NPC at z = -17..-19
  for (let y = 1; y <= 10; y++) {
    const colType = (y === 1 || y === 5 || y === 10) ? B.STONE_BRICKS : B.WOOD;
    put(world, -5, y, -17, colType);
    put(world, 5, y, -17, colType);
    put(world, -5, y, -19, B.STONE_BRICKS);
    put(world, 5, y, -19, B.STONE_BRICKS);
    if (y <= 9) {
      put(world, -4, y, -18, B.OBSIDIAN);
      put(world, 4, y, -18, B.OBSIDIAN);
    }
  }

  // Concealed warm lighting inside portal columns
  put(world, -5, 4, -18, B.GLOWSTONE);
  put(world, 5, 4, -18, B.GLOWSTONE);
  put(world, -5, 8, -18, B.GLOWSTONE);
  put(world, 5, 8, -18, B.GLOWSTONE);

  // Clean Red vs Blue team emblem recessed inside the portal arch
  for (let x = -3; x <= 3; x++) {
    for (let y = 1; y <= 8; y++) {
      let core: BlockType = B.BLUE_WOOL;
      if (x < 0) core = B.RED_WOOL;
      else if (x === 0) core = y === 5 ? B.GOLD_BLOCK : B.WHITE_WOOL;
      put(world, x, y, -19, core);
    }
  }

  // Obsidian inner crown & stepped medieval arch roof
  for (let x = -4; x <= 4; x++) {
    put(world, x, 9, -18, B.OBSIDIAN);
  }
  for (let x = -6; x <= 6; x++) {
    const ax = Math.abs(x);
    put(world, x, 10, -17, ax === 0 ? B.GOLD_BLOCK : B.STONE_BRICKS);
    put(world, x, 10, -19, ax === 0 ? B.GOLD_BLOCK : B.STONE_BRICKS);
    if (ax <= 5) put(world, x, 11, -18, ax === 0 ? B.GOLD_BLOCK : B.WOOD);
    if (ax <= 3) put(world, x, 12, -18, B.BRICKS);
  }
  put(world, 0, 13, -18, B.GOLD_BLOCK);
  put(world, 0, 14, -18, B.GLOWSTONE);

  // Flanking Red & Blue banner piers well outside the central corridor
  for (const [side, wool] of [[-1, B.RED_WOOL], [1, B.BLUE_WOOL]] as const) {
    const bx = side * 8;
    for (let y = 1; y <= 6; y++) put(world, bx, y, -16, B.STONE_BRICKS);
    put(world, bx, 3, -15, wool);
    put(world, bx, 4, -15, wool);
    put(world, bx, 5, -15, wool);
    put(world, bx, 7, -16, B.GLOWSTONE);
    put(world, bx, 8, -16, B.WOOD);
  }
}

/**
 * Clean, open side shrine for Flat Arena (left: -10, -6) and Test Arena (right: 10, -6).
 * The pedestal sits in open space facing spawn; the slim decorative arch stands strictly
 * behind the NPC (z = -11..-13) so nothing crowds the spawn sightline.
 */
function buildSideShrine(
  world: VoxelWorld,
  cx: number,
  cz: number,
  centerBlock: BlockType,
  accentBlock: BlockType
) {
  // Chamfered 5x5 pedestal (top surface y = 1.5)
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      put(world, cx + dx, 1, cz + dz, B.STONE_BRICKS);
    }
  }
  put(world, cx, 1, cz, centerBlock);
  // Subtle recessed glow markers on front corners (flat on y = 0)
  put(world, cx - 2, 0, cz + 2, B.GLOWSTONE);
  put(world, cx + 2, 0, cz + 2, B.GLOWSTONE);

  // Airy twin-pillar archway placed strictly behind the NPC (cz - 5 .. cz - 6)
  const backZ = cz - 5;
  for (const dx of [-2, 2]) {
    put(world, cx + dx, 1, backZ, B.STONE_BRICKS);
    for (let y = 2; y <= 5; y++) put(world, cx + dx, y, backZ, B.WOOD);
    put(world, cx + dx, 6, backZ, B.STONE_BRICKS);
  }

  // Slim recessed themed crest panel behind the arch
  for (let y = 1; y <= 5; y++) {
    for (let dx = -1; dx <= 1; dx++) {
      const isFrame = y === 1 || y === 5;
      const isCenterGlow = dx === 0 && y === 3;
      put(world, cx + dx, y, backZ - 1, isFrame ? B.STONE_BRICKS : isCenterGlow ? B.GLOWSTONE : accentBlock);
    }
  }

  // Clean overhanging stepped cap
  for (let dx = -3; dx <= 3; dx++) {
    put(world, cx + dx, 6, backZ, B.WOOD);
    put(world, cx + dx, 6, backZ - 1, B.STONE_BRICKS);
  }
  for (let dx = -1; dx <= 1; dx++) {
    put(world, cx + dx, 7, backZ - 1, B.STONE_BRICKS);
  }
  put(world, cx, 8, backZ - 1, accentBlock);
}

/**
 * Slender distant corner lookout towers framing the outer north-west and north-east
 * skyline well away from the central courtyard and NPC sightlines.
 */
function buildFramingTower(world: VoxelWorld, cx: number, cz: number) {
  fillBox(world, cx - 2, 1, cz - 2, cx + 2, 1, cz + 2, B.STONE_BRICKS);
  for (let y = 2; y <= 10; y++) {
    const isBand = y === 6 || y === 10;
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
      put(world, cx + dx, y, cz + dz, isBand ? B.STONE_BRICKS : B.WOOD);
    }
    for (let i = -1; i <= 1; i++) {
      const wallType = isBand ? B.STONE_BRICKS : (y === 5 && i === 0 ? B.GLOWSTONE : B.BRICKS);
      put(world, cx + i, y, cz - 2, wallType);
      put(world, cx + i, y, cz + 2, wallType);
      put(world, cx - 2, y, cz + i, wallType);
      put(world, cx + 2, y, cz + i, wallType);
    }
  }
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      if (Math.abs(dx) === 3 || Math.abs(dz) === 3) {
        put(world, cx + dx, 11, cz + dz, B.WOOD);
      }
    }
  }
  fillBox(world, cx - 2, 11, cz - 2, cx + 2, 11, cz + 2, B.BRICKS);
  fillBox(world, cx - 1, 12, cz - 1, cx + 1, 12, cz + 1, B.BRICKS);
  put(world, cx, 13, cz, B.STONE_BRICKS);
  put(world, cx, 14, cz, B.GLOWSTONE);
}

/**
 * Airy South Overlook Arch positioned well behind spawn (z = 25) so turning around
 * frames the open sky horizon without crowding the spawn pad.
 */
function buildSouthOverlook(world: VoxelWorld) {
  for (const side of [-1, 1]) {
    const x = side * 4;
    put(world, x, 1, 25, B.STONE_BRICKS);
    put(world, x, 2, 25, B.WOOD);
    put(world, x, 3, 25, B.WOOD);
    put(world, x, 4, 25, B.GLOWSTONE);
    put(world, x, 5, 25, B.STONE_BRICKS);
  }
  for (let x = -4; x <= 4; x++) {
    put(world, x, 5, 25, x === 0 ? B.GOLD_BLOCK : B.WOOD);
    if (Math.abs(x) <= 3) put(world, x, 6, 25, B.STONE_BRICKS);
  }
}

/**
 * Symmetrical East & West panoramic overlook platforms along the outer island edge.
 */
function buildSideOverlooks(world: VoxelWorld) {
  for (const side of [-1, 1]) {
    const ex = side * 29;
    const x0 = Math.min(ex - side, ex + side);
    const x1 = Math.max(ex - side, ex + side);
    fillBox(world, x0, 0, 2, x1, 0, 6, B.STONE_BRICKS);
    for (const z of [2, 6]) {
      put(world, ex + side, 1, z, B.STONE_BRICKS);
      put(world, ex + side, 2, z, B.WOOD);
      put(world, ex + side, 3, z, B.GLOWSTONE);
      put(world, ex + side, 4, z, B.STONE_BRICKS);
    }
  }
}

/**
 * Stylized branching tree (cherry or oak) placed strictly in outer quiet quadrants
 * to frame the horizon without obstructing any NPC or spawn sightline.
 */
function buildStylizedTree(
  world: VoxelWorld,
  tx: number,
  tz: number,
  logType: BlockType,
  leafType: BlockType,
  height = 5,
  canopyRadius = 3
) {
  putIfAir(world, tx, 0, tz, B.DIRT);
  for (let y = 1; y <= height; y++) {
    put(world, tx, y, tz, logType);
  }
  put(world, tx + 1, height - 1, tz, logType);
  put(world, tx - 1, height - 1, tz, logType);
  put(world, tx, height - 1, tz + 1, logType);
  put(world, tx, height - 1, tz - 1, logType);

  for (let dy = -1; dy <= 2; dy++) {
    const r = dy === 2 ? Math.max(1, canopyRadius - 2) : dy === 1 ? canopyRadius - 1 : canopyRadius;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) <= r + 0.3) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy <= 0) continue;
          putIfAir(world, tx + dx, height + dy, tz + dz, leafType);
        }
      }
    }
  }
}

export function buildLobbyWorld(scene: THREE.Scene, world: VoxelWorld) {
  buildLobbyLights(scene);
  buildIslandBase(world);
  buildSpawnMedallion(world);

  // Three well-separated mode sanctuaries forming a clear arc directly in front of spawn (0, 0.51, 14)
  buildMainPortalShrine(world);
  buildSideShrine(world, 10, -6, B.DIAMOND_BLOCK, B.EMERALD_BLOCK);
  buildSideShrine(world, -10, -6, B.IRON_BLOCK, B.STONE_BRICKS);

  // Distant outer-perimeter framing towers (far outside sightlines)
  buildFramingTower(world, -21, -18);
  buildFramingTower(world, 21, -18);

  // Airy south overlook behind spawn and symmetrical East/West horizon overlooks
  buildSouthOverlook(world);
  buildSideOverlooks(world);

  // Outer meadow cherry & oak trees keeping the entire central plaza wide open
  buildStylizedTree(world, -20, 12, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, 20, 12, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, -24, -4, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, 24, -4, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, -15, 22, B.WOOD, B.LEAVES, 5, 3);
  buildStylizedTree(world, 15, 22, B.WOOD, B.LEAVES, 5, 3);

  world.bakeLobbyInstancedMeshes();
}
