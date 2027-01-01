import * as THREE from 'three';
import { BlockType } from '../../types/game';
import { VoxelWorld } from './voxelWorld';
import { buildLobbyLights } from './lobbyLights';

const B = BlockType;
const CHERRY_LOG = 18 as BlockType;
const CHERRY_LEAVES = 19 as BlockType;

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
 * Compact circular floating island (radius 30 instead of 54) inspired by classic
 * symmetrical BedWars hubs: stone-brick plaza, cardinal promenades, crisp rim parapet,
 * and a single-block-thick underside shell to stay light on mobile and PC.
 */
function buildIslandBase(world: VoxelWorld) {
  const radius = 30;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const d = Math.hypot(x, z);
      if (d > radius + 0.25) continue;

      let surface: BlockType = B.GRASS;

      // Subtle checkerboard stone-grass blend near outer rim & clean courtyard circles
      if (d >= 27.2) {
        surface = B.STONE_BRICKS;
      } else if (d >= 26.0) {
        surface = B.COBBLESTONE;
      } else if (d <= 2.3) {
        surface = B.GOLD_BLOCK;
      } else if (d <= 4.3) {
        surface = (Math.abs(x) === Math.abs(z) || x === 0 || z === 0) ? B.STONE_BRICKS : B.WHITE_WOOL;
      } else if (d <= 6.2) {
        surface = B.STONE_BRICKS;
      } else if (d <= 7.2) {
        surface = B.WOOD;
      } else if (Math.abs(x) <= 3 && z >= -18 && z <= 25) {
        // Grand North-South avenue leading from spawn (0, 8) straight to the 1v1 BedWars portal
        const ax = Math.abs(x);
        if (ax === 3) surface = B.STONE_BRICKS;
        else if (ax === 2) surface = B.COBBLESTONE;
        else if (ax === 0 && (z % 4 === 0) && z >= -10 && z <= 20) surface = B.GLOWSTONE;
        else surface = (Math.abs(z) % 3 === 0 && ax === 1) ? B.STONE : B.WOOD;
      } else if (Math.abs(z) <= 2 && Math.abs(x) <= 25) {
        // Symmetrical East-West promenade
        const az = Math.abs(z);
        if (az === 2) surface = B.STONE_BRICKS;
        else if (az === 0 && Math.abs(x) % 5 === 0 && Math.abs(x) >= 10 && Math.abs(x) <= 20) surface = B.GLOWSTONE;
        else surface = B.WOOD;
      } else if (Math.abs(Math.abs(x) - Math.abs(z)) <= 1 && d >= 7.5 && d <= 21) {
        // Clean diagonal stone accents tying the 4 quadrants to the central compass
        surface = (Math.abs(x) === Math.abs(z)) ? B.STONE : B.COBBLESTONE;
      }

      put(world, x, 0, z, surface);

      // Single stepped underside layer per column (minimal geometry, solid silhouette)
      const shellY = d < 9 ? -5 : d < 18 ? -3 : d < 25 ? -2 : -1;
      const shellType = d < 9 ? B.OBSIDIAN : d < 22 ? B.STONE : B.DIRT;
      put(world, x, shellY, z, shellType);
    }
  }

  // Low perimeter parapet with periodic pillars & warm lanterns so players can't easily fall off
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const rx = Math.round(Math.cos(angle) * 29);
    const rz = Math.round(Math.sin(angle) * 29);
    if (world.getBlock(rx, 0, rz) === B.AIR) continue;
    put(world, rx, 1, rz, i % 4 === 0 ? B.STONE_BRICKS : B.COBBLESTONE);
    if (i % 8 === 0) {
      put(world, rx, 2, rz, B.STONE_BRICKS);
      put(world, rx, 3, rz, B.GLOWSTONE);
      put(world, rx, 4, rz, B.WOOD);
    }
  }
}

/**
 * Recessed central plaza detailing and welcoming spawn emblem at (0, 0, 8).
 */
function buildSpawnPlaza(world: VoxelWorld) {
  // Subtle compass glow inlays around spawn center (0, 0, 0)
  for (const [gx, gz] of [[0, -5], [0, 5], [-5, 0], [5, 0]] as const) {
    put(world, gx, 0, gz, B.GLOWSTONE);
  }

  // Spawn pad emblem at (0, 0, 8) — completely flat for smooth spawn landing
  fillDisc(world, 0, 8, 2, 0, B.WHITE_WOOL);
  put(world, 0, 0, 8, B.GOLD_BLOCK);
  for (const [ox, oz] of [[-2, 0], [2, 0], [0, -2], [0, 2]] as const) {
    put(world, ox, 0, 8 + oz, B.STONE_BRICKS);
  }

  // Low flanking garden hedges lining the North avenue toward the 1v1 shrine
  for (const side of [-1, 1]) {
    for (let z = 3; z <= 5; z++) {
      put(world, side * 4, 1, z, B.LEAVES);
    }
    put(world, side * 4, 1, 2, B.STONE_BRICKS);
    put(world, side * 4, 2, 2, B.WOOD);
    put(world, side * 4, 3, 2, B.GLOWSTONE);
    put(world, side * 4, 4, 2, B.WOOD);
  }
}

/**
 * Classic medieval BedWars hub lamppost: stone base, wooden post, glowstone lantern, cap.
 */
function buildLampPost(world: VoxelWorld, x: number, z: number) {
  put(world, x, 1, z, B.STONE_BRICKS);
  put(world, x, 2, z, B.WOOD);
  put(world, x, 3, z, B.WOOD);
  put(world, x, 4, z, B.GLOWSTONE);
  put(world, x, 5, z, B.STONE_BRICKS);
}

/**
 * Grand 3D arched sanctuary for the main 1v1 BedWars NPC at (0, 1.5, -7).
 * Replaces the flat black obsidian slab with real depth, pillars, stepped roof, and warm lighting.
 */
function buildMainPortalShrine(world: VoxelWorld) {
  // Grounded raised dais for NPC (0, 1.5, -7) — top surface at y = 1.5
  for (let x = -4; x <= 4; x++) {
    for (let z = -10; z <= -5; z++) {
      if (Math.abs(x) === 4 && (z === -5 || z === -10)) continue;
      put(world, x, 1, z, B.STONE_BRICKS);
    }
  }
  for (let x = -2; x <= 2; x++) {
    for (let z = -8; z <= -6; z++) {
      put(world, x, 1, z, B.WOOD);
    }
  }
  put(world, 0, 1, -7, B.GOLD_BLOCK);
  // Wide front approach step flush with y = 0 avenue
  for (let x = -2; x <= 2; x++) {
    put(world, x, 0, -4, B.STONE_BRICKS);
  }

  // Side accent plinths with BedWars Red vs Blue wool banners flanking the NPC
  for (const [side, wool] of [[-1, B.RED_WOOL], [1, B.BLUE_WOOL]] as const) {
    put(world, side * 4, 1, -6, B.STONE_BRICKS);
    put(world, side * 4, 2, -6, B.WOOD);
    put(world, side * 4, 3, -6, B.GLOWSTONE);
    put(world, side * 4, 4, -6, B.STONE_BRICKS);

    // Subtle Red/Blue banner pillar on outer flanks
    for (let y = 1; y <= 6; y++) put(world, side * 5, y, -11, B.STONE_BRICKS);
    put(world, side * 5, 3, -10, wool);
    put(world, side * 5, 4, -10, wool);
    put(world, side * 5, 5, -10, wool);
    put(world, side * 5, 7, -11, B.WOOD);
  }

  // Grand 3D arched portal frame centered at z = -12..-14
  for (let y = 1; y <= 9; y++) {
    const colType = y === 1 || y === 5 || y === 9 ? B.STONE_BRICKS : B.WOOD;
    // Outer double-thick pillars for architectural depth
    put(world, -4, y, -11, colType);
    put(world, 4, y, -11, colType);
    put(world, -4, y, -13, B.STONE_BRICKS);
    put(world, 4, y, -13, B.STONE_BRICKS);
    // Inner obsidian rim framing the glowing blue/red BedWars core
    if (y <= 8) {
      put(world, -3, y, -12, B.OBSIDIAN);
      put(world, 3, y, -12, B.OBSIDIAN);
    }
  }

  // Concealed warm lighting inside portal columns
  put(world, -4, 4, -12, B.GLOWSTONE);
  put(world, 4, 4, -12, B.GLOWSTONE);
  put(world, -4, 7, -12, B.GLOWSTONE);
  put(world, 4, 7, -12, B.GLOWSTONE);

  // Recessed BedWars portal backdrop (blue & red team clash motif, zero flat slab look)
  for (let x = -2; x <= 2; x++) {
    for (let y = 1; y <= 7; y++) {
      let core: BlockType = B.BLUE_WOOL;
      if (x < 0) core = B.RED_WOOL;
      else if (x === 0) core = y === 4 ? B.GOLD_BLOCK : B.WHITE_WOOL;
      put(world, x, y, -13, core);
    }
  }
  // Obsidian inner threshold & crown
  for (let x = -3; x <= 3; x++) {
    put(world, x, 8, -12, B.OBSIDIAN);
  }
  // Stepped medieval arch roof with gold keystone
  for (let x = -5; x <= 5; x++) {
    const ax = Math.abs(x);
    put(world, x, 9, -11, ax === 0 ? B.GOLD_BLOCK : B.STONE_BRICKS);
    put(world, x, 9, -13, ax === 0 ? B.GOLD_BLOCK : B.STONE_BRICKS);
    if (ax <= 4) {
      put(world, x, 10, -12, ax === 0 ? B.GOLD_BLOCK : B.WOOD);
    }
    if (ax <= 2) {
      put(world, x, 11, -12, B.BRICKS);
    }
  }
  put(world, 0, 12, -12, B.GOLD_BLOCK);
  put(world, 0, 13, -12, B.GLOWSTONE);
}

/**
 * Symmetrical arched side shrine for Test Arena (right) and Flat Stone 1v1 (left).
 * NPCs stand flush at y = 1.5 on top of their y = 1 pedestal block.
 */
function buildSideShrine(
  world: VoxelWorld,
  cx: number,
  cz: number,
  side: -1 | 1,
  centerBlock: BlockType,
  accentBlock: BlockType,
  roofBlock: BlockType
) {
  // Raised y = 1 pedestal directly under the NPC at (cx, 1.5, cz)
  fillBox(world, cx - 2, 1, cz - 2, cx + 2, 1, cz + 2, B.STONE_BRICKS);
  put(world, cx - 2, 1, cz - 2, B.COBBLESTONE);
  put(world, cx + 2, 1, cz - 2, B.COBBLESTONE);
  put(world, cx - 2, 1, cz + 2, B.COBBLESTONE);
  put(world, cx + 2, 1, cz + 2, B.COBBLESTONE);
  put(world, cx, 1, cz, centerBlock);

  // Subtle side walkway connecting back toward central avenue
  for (let i = 1; i <= 3; i++) {
    put(world, cx - side * (2 + i), 0, cz, B.WOOD);
  }

  // Open 3D gazebo-arch positioned behind the NPC (shifted outward & north so spawn sightline stays clean)
  const backX = cx + side * 3;
  const backZ = cz - 3;

  // Four corner timber + stone-brick pillars
  const pillars: [number, number][] = [
    [backX - side, backZ + 3],
    [backX + side, backZ + 3],
    [backX - side, backZ - 1],
    [backX + side, backZ - 1],
  ];
  for (const [px, pz] of pillars) {
    put(world, px, 1, pz, B.STONE_BRICKS);
    for (let y = 2; y <= 5; y++) put(world, px, y, pz, B.WOOD);
    put(world, px, 6, pz, B.STONE_BRICKS);
  }

  // Recessed themed backdrop wall (small, framed, not a giant flat box)
  for (let y = 1; y <= 5; y++) {
    for (let dz = 0; dz <= 2; dz++) {
      const z = backZ + dz;
      const isTrim = y === 1 || y === 5;
      put(world, backX + side, y, z, isTrim ? B.STONE_BRICKS : (dz === 1 && y === 3 ? B.GLOWSTONE : accentBlock));
    }
  }

  // Stepped overhanging roof cap
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 3; oz++) {
      put(world, backX + side * ox, 6, backZ + oz, roofBlock);
    }
  }
  for (let oz = 0; oz <= 2; oz++) {
    put(world, backX, 7, backZ + oz, B.STONE_BRICKS);
  }
  put(world, backX, 8, backZ + 1, accentBlock);

  // Warm flanking lantern post on the outer corner so spawn sightlines stay completely open
  const lampX = cx + side * 2;
  const lampZ = cz + 2;
  put(world, lampX, 1, lampZ, B.STONE_BRICKS);
  put(world, lampX, 2, lampZ, B.WOOD);
  put(world, lampX, 3, lampZ, B.GLOWSTONE);
  put(world, lampX, 4, lampZ, B.STONE_BRICKS);
}

/**
 * Compact framing watchtower placed behind the side shrines to build a classic hub skyline.
 */
function buildFramingTower(world: VoxelWorld, cx: number, cz: number) {
  fillBox(world, cx - 2, 1, cz - 2, cx + 2, 1, cz + 2, B.STONE_BRICKS);
  for (let y = 2; y <= 8; y++) {
    const isBand = y === 5 || y === 8;
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
      put(world, cx + dx, y, cz + dz, isBand ? B.STONE_BRICKS : B.WOOD);
    }
    for (let i = -1; i <= 1; i++) {
      const wallType = isBand ? B.STONE_BRICKS : (y === 4 && i === 0 ? B.GLOWSTONE : B.BRICKS);
      put(world, cx + i, y, cz - 2, wallType);
      put(world, cx + i, y, cz + 2, wallType);
      put(world, cx - 2, y, cz + i, wallType);
      put(world, cx + 2, y, cz + i, wallType);
    }
  }
  // Overhanging peaked roof
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3;
      if (edge) put(world, cx + dx, 9, cz + dz, B.WOOD);
    }
  }
  fillBox(world, cx - 2, 9, cz - 2, cx + 2, 9, cz + 2, B.BRICKS);
  fillBox(world, cx - 1, 10, cz - 1, cx + 1, 10, cz + 1, B.BRICKS);
  put(world, cx, 11, cz, B.STONE_BRICKS);
  put(world, cx, 12, cz, B.GLOWSTONE);
}

/**
 * Welcoming south gateway behind spawn so turning around looks finished and balanced.
 */
function buildSouthArch(world: VoxelWorld) {
  for (const side of [-1, 1]) {
    const x = side * 3;
    put(world, x, 1, 17, B.STONE_BRICKS);
    put(world, x, 2, 17, B.WOOD);
    put(world, x, 3, 17, B.WOOD);
    put(world, x, 4, 17, B.GLOWSTONE);
    put(world, x, 5, 17, B.STONE_BRICKS);
  }
  for (let x = -3; x <= 3; x++) {
    put(world, x, 5, 17, Math.abs(x) === 0 ? B.GOLD_BLOCK : B.WOOD);
    if (Math.abs(x) <= 2) put(world, x, 6, 17, B.STONE_BRICKS);
  }
}

/**
 * Stylized branching tree (cherry or oak) using existing block types only.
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
  // Subtle grassy mound base roots
  putIfAir(world, tx, 0, tz, B.DIRT);
  for (let y = 1; y <= height; y++) {
    put(world, tx, y, tz, logType);
  }
  // Short lateral branches for organic silhouette
  put(world, tx + 1, height - 1, tz, logType);
  put(world, tx - 1, height - 1, tz, logType);
  put(world, tx, height - 1, tz + 1, logType);
  put(world, tx, height - 1, tz - 1, logType);

  // Layered dome canopy
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy === 2 ? Math.max(1, canopyRadius - 2) : dy === 1 ? canopyRadius - 1 : canopyRadius;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) <= r + 0.3) {
          // Slight natural rounding at outer corners
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy <= 0) continue;
          putIfAir(world, tx + dx, height + dy, tz + dz, leafType);
        }
      }
    }
  }
}

/**
 * Subtle fallen cherry petal accents on grass quadrants (deterministic pattern, zero flicker).
 */
function buildGardenDetails(world: VoxelWorld) {
  const petalSpots: [number, number][] = [
    [-11, 10], [-14, 15], [-18, 9], [-9, 16], [-19, 14],
    [11, 10], [14, 15], [18, 9], [9, 16], [19, 14],
    [-16, -9], [-19, -5], [16, -9], [19, -5],
    [-13, 6], [13, 6], [-21, 10], [21, 10],
  ];
  for (const [px, pz] of petalSpots) {
    if (world.getBlock(px, 0, pz) === B.GRASS && world.getBlock(px, 1, pz) === B.AIR) {
      put(world, px, 1, pz, CHERRY_LEAVES);
    }
  }

  // Low courtyard bushes flanking the garden paths
  const bushes: [number, number][] = [
    [-8, 6], [8, 6], [-8, 12], [8, 12],
    [-12, 3], [12, 3], [-12, -3], [12, -3],
    [-5, 16], [5, 16],
  ];
  for (const [bx, bz] of bushes) {
    putIfAir(world, bx, 1, bz, B.LEAVES);
  }
}

/**
 * Compact optional East parkour trail rising toward a small glowing reward platform.
 */
function buildCompactParkour(world: VoxelWorld) {
  const steps: [number, number, number, BlockType][] = [
    [18, 1, 8, B.STONE_BRICKS],
    [20, 2, 10, B.WOOD],
    [22, 3, 12, B.STONE_BRICKS],
    [23, 4, 15, B.GOLD_BLOCK],
    [21, 5, 17, B.WOOD],
    [18, 6, 18, B.DIAMOND_BLOCK],
  ];
  for (const [x, y, z, type] of steps) {
    put(world, x, y, z, type);
  }
  // Small glowing reward pad at end of trail
  put(world, 18, 5, 18, B.GLOWSTONE);
}

export function buildLobbyWorld(scene: THREE.Scene, world: VoxelWorld) {
  buildLobbyLights(scene);
  buildIslandBase(world);
  buildSpawnPlaza(world);

  // Three cohesive 3D arched shrines aligned to the lobby NPC positions in npcManager.ts
  buildMainPortalShrine(world);
  buildSideShrine(world, 9, -2, 1, B.DIAMOND_BLOCK, B.EMERALD_BLOCK, B.WOOD);
  buildSideShrine(world, -9, -2, -1, B.IRON_BLOCK, B.STONE_BRICKS, B.WOOD);

  // Symmetrical medieval framing towers behind the side shrines
  buildFramingTower(world, -14, -17);
  buildFramingTower(world, 14, -17);

  // Welcoming south archway behind spawn
  buildSouthArch(world);

  // Symmetrical avenue lamps
  for (const [lx, lz] of [
    [-4, -2], [4, -2],
    [-4, 12], [4, 12],
    [-16, 3], [16, 3],
    [-16, -3], [16, -3],
  ] as const) {
    buildLampPost(world, lx, lz);
  }

  // Stylized sakura & oak trees framing all 4 quadrants without blocking NPC sightlines
  buildStylizedTree(world, -14, 13, CHERRY_LOG, CHERRY_LEAVES, 5, 3);
  buildStylizedTree(world, 14, 13, CHERRY_LOG, CHERRY_LEAVES, 5, 3);
  buildStylizedTree(world, -20, -10, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, 20, -10, CHERRY_LOG, CHERRY_LEAVES, 6, 3);
  buildStylizedTree(world, -21, 5, B.WOOD, B.LEAVES, 5, 3);
  buildStylizedTree(world, 21, 5, B.WOOD, B.LEAVES, 5, 3);
  buildStylizedTree(world, -11, 21, B.WOOD, B.LEAVES, 4, 2);
  buildStylizedTree(world, 11, 21, B.WOOD, B.LEAVES, 4, 2);

  buildGardenDetails(world);
  buildCompactParkour(world);

  world.bakeLobbyInstancedMeshes();
}
