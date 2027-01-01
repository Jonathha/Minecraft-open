/**
 * Minecraft 1.18+-inspired Multi-Noise Biome System
 *
 * Samples 5 independent climate parameters (continentalness, erosion,
 * peaksValleys, temperature, humidity) plus weirdness to shape terrain
 * elevation and assign biomes organically without jarring hot-next-to-frozen seams.
 */

import { OWBlock } from './blocks';
import { OpenWorldConfig, SeededNoise } from './seedRng';

export type BiomeId =
  | 'ocean'
  | 'beach'
  | 'plains'
  | 'forest'
  | 'birch_forest'
  | 'cherry_grove'
  | 'savanna'
  | 'desert'
  | 'jungle'
  | 'taiga'
  | 'snowy_plains'
  | 'snowy_peaks'
  | 'mountains';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  surfaceBlock: OWBlock;
  subBlock: OWBlock;
  grassColor: [number, number, number];
  foliageColor: [number, number, number];
  treeDensity: number;
  treeType: 'oak' | 'birch' | 'spruce' | 'jungle' | 'cherry' | 'cactus' | 'none';
  flowerChance: number;
  tallGrassChance: number;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  ocean: {
    id: 'ocean',
    name: 'Oceano',
    surfaceBlock: OWBlock.SAND,
    subBlock: OWBlock.GRAVEL,
    grassColor: [110, 178, 86],
    foliageColor: [92, 162, 68],
    treeDensity: 0,
    treeType: 'none',
    flowerChance: 0,
    tallGrassChance: 0,
  },
  beach: {
    id: 'beach',
    name: 'Praia',
    surfaceBlock: OWBlock.SAND,
    subBlock: OWBlock.SAND,
    grassColor: [148, 192, 92],
    foliageColor: [120, 174, 72],
    treeDensity: 0,
    treeType: 'none',
    flowerChance: 0,
    tallGrassChance: 0.02,
  },
  plains: {
    id: 'plains',
    name: 'Planície',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [134, 192, 86],
    foliageColor: [112, 176, 66],
    treeDensity: 0.008,
    treeType: 'oak',
    flowerChance: 0.035,
    tallGrassChance: 0.14,
  },
  forest: {
    id: 'forest',
    name: 'Floresta',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [104, 178, 76],
    foliageColor: [84, 158, 56],
    treeDensity: 0.045,
    treeType: 'oak',
    flowerChance: 0.028,
    tallGrassChance: 0.11,
  },
  birch_forest: {
    id: 'birch_forest',
    name: 'Floresta de Bétulas',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [136, 190, 96],
    foliageColor: [128, 180, 78],
    treeDensity: 0.04,
    treeType: 'birch',
    flowerChance: 0.032,
    tallGrassChance: 0.12,
  },
  cherry_grove: {
    id: 'cherry_grove',
    name: 'Bosque de Cerejeiras',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [158, 210, 108],
    foliageColor: [242, 168, 202],
    treeDensity: 0.038,
    treeType: 'cherry',
    flowerChance: 0.055,
    tallGrassChance: 0.12,
  },
  savanna: {
    id: 'savanna',
    name: 'Savana',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [188, 182, 86],
    foliageColor: [168, 168, 70],
    treeDensity: 0.012,
    treeType: 'oak',
    flowerChance: 0.01,
    tallGrassChance: 0.18,
  },
  desert: {
    id: 'desert',
    name: 'Deserto',
    surfaceBlock: OWBlock.SAND,
    subBlock: OWBlock.SANDSTONE,
    grassColor: [194, 182, 96],
    foliageColor: [176, 168, 78],
    treeDensity: 0.008,
    treeType: 'cactus',
    flowerChance: 0,
    tallGrassChance: 0,
  },
  jungle: {
    id: 'jungle',
    name: 'Selva',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [90, 198, 66],
    foliageColor: [72, 182, 52],
    treeDensity: 0.06,
    treeType: 'jungle',
    flowerChance: 0.03,
    tallGrassChance: 0.18,
  },
  taiga: {
    id: 'taiga',
    name: 'Taiga',
    surfaceBlock: OWBlock.GRASS,
    subBlock: OWBlock.DIRT,
    grassColor: [112, 166, 104],
    foliageColor: [84, 134, 88],
    treeDensity: 0.042,
    treeType: 'spruce',
    flowerChance: 0.012,
    tallGrassChance: 0.09,
  },
  snowy_plains: {
    id: 'snowy_plains',
    name: 'Planície Nevada',
    surfaceBlock: OWBlock.SNOW,
    subBlock: OWBlock.DIRT,
    grassColor: [130, 166, 134],
    foliageColor: [104, 144, 118],
    treeDensity: 0.012,
    treeType: 'spruce',
    flowerChance: 0,
    tallGrassChance: 0,
  },
  snowy_peaks: {
    id: 'snowy_peaks',
    name: 'Picos Nevados',
    surfaceBlock: OWBlock.SNOW,
    subBlock: OWBlock.STONE,
    grassColor: [138, 168, 144],
    foliageColor: [112, 144, 124],
    treeDensity: 0.004,
    treeType: 'spruce',
    flowerChance: 0,
    tallGrassChance: 0,
  },
  mountains: {
    id: 'mountains',
    name: 'Montanhas',
    surfaceBlock: OWBlock.STONE,
    subBlock: OWBlock.STONE,
    grassColor: [122, 174, 96],
    foliageColor: [98, 152, 74],
    treeDensity: 0.01,
    treeType: 'spruce',
    flowerChance: 0.008,
    tallGrassChance: 0.04,
  },
};

export interface ClimateSample {
  continentalness: number; // -1..1
  erosion: number;         // -1..1
  peaksValleys: number;    // -1..1
  weirdness: number;       // -1..1
  temperature: number;     // -1..1
  humidity: number;        // -1..1
  height: number;          // integer surface Y in [4..56]
  biome: BiomeDef;
}

export const WORLD_HEIGHT = 64;
export const SEA_LEVEL = 20;

export class WorldSampler {
  public readonly seed: bigint;
  public readonly worldType: OpenWorldConfig['worldType'];
  private contNoise: SeededNoise;
  private erosionNoise: SeededNoise;
  private ridgeNoise: SeededNoise;
  private weirdNoise: SeededNoise;
  private tempNoise: SeededNoise;
  private humNoise: SeededNoise;
  private detailNoise: SeededNoise;
  public readonly caveCheeseNoise: SeededNoise;
  public readonly caveSpaghettiA: SeededNoise;
  public readonly caveSpaghettiB: SeededNoise;
  public readonly oreNoise: SeededNoise;

  constructor(seed: bigint, worldType: OpenWorldConfig['worldType'] = 'normal', public readonly generationVersion: 1 | 2 | 3 = 3,
    public readonly region: NonNullable<OpenWorldConfig['region']> = 'home') {
    this.seed = seed;
    this.worldType = worldType;
    this.contNoise = new SeededNoise(seed, 101);
    this.erosionNoise = new SeededNoise(seed, 202);
    this.ridgeNoise = new SeededNoise(seed, 303);
    this.weirdNoise = new SeededNoise(seed, 404);
    this.tempNoise = new SeededNoise(seed, 505);
    this.humNoise = new SeededNoise(seed, 606);
    this.detailNoise = new SeededNoise(seed, 707);
    this.caveCheeseNoise = new SeededNoise(seed, 808);
    this.caveSpaghettiA = new SeededNoise(seed, 909);
    this.caveSpaghettiB = new SeededNoise(seed, 1010);
    this.oreNoise = new SeededNoise(seed, 1111);
  }

  public sampleClimate(wx: number, wz: number): ClimateSample {
    const scale = 1 / 160;
    let c = this.contNoise.fbm2D(wx * scale * 0.72, wz * scale * 0.72, 4) * 1.65;
    let e = this.erosionNoise.fbm2D(wx * scale * 0.9, wz * scale * 0.9, 3) * 1.5;
    const w = this.weirdNoise.fbm2D(wx * scale * 1.05, wz * scale * 1.05, 3) * 1.55;
    const pvRaw = 1 - Math.abs(Math.abs(w) * 1.5 - 1);
    const pv = Math.max(-1, Math.min(1, (this.ridgeNoise.ridged2D(wx * 0.011, wz * 0.011, 4) - 0.45) * 2.1 + pvRaw * 0.25));
    const t = Math.max(-1, Math.min(1, this.tempNoise.fbm2D(wx * scale * 0.55, wz * scale * 0.55, 3) * 1.65));
    const h = Math.max(-1, Math.min(1, this.humNoise.fbm2D(wx * scale * 0.62, wz * scale * 0.62, 3) * 1.65));

    if (this.worldType === 'mountains') {
      c = Math.min(1, c + 0.35);
      e = Math.max(-1, e - 0.48);
    } else if (this.worldType === 'islands') {
      c = Math.max(-1, c - 0.34);
    }

    c = Math.max(-1, Math.min(1, c));
    e = Math.max(-1, Math.min(1, e));

    // Spline height shaping matching Minecraft 1.18+ logic
    let baseH = SEA_LEVEL;
    if (c < -0.22) {
      // Deep to shallow ocean floor
      const k = Math.max(0, Math.min(1, (c + 0.95) / 0.73));
      baseH = 7 + k * (SEA_LEVEL - 8);
    } else if (c < -0.05) {
      // Gentle coastal beach ramp
      const k = (c + 0.22) / 0.17;
      baseH = SEA_LEVEL - 1 + k * 2.5;
    } else {
      // Inland plains, hills, plateaus & dramatic mountains
      const inland = (c + 0.05) / 1.05;
      const mountainWeight = Math.max(0, 0.52 - e) / 1.52;
      const ridgeBoost = Math.pow(Math.max(0, pv + 0.22), 1.65) * (6 + mountainWeight * 24);
      const flatBase = 21.5 + inland * 6.5;
      baseH = flatBase + ridgeBoost;
      if (this.worldType === 'mountains') {
        baseH += Math.max(0, pv + 0.1) * 9;
      }
    }

    // Subtle rolling surface detail
    const detail = this.detailNoise.fbm2D(wx * 0.045, wz * 0.045, 2) * (e > 0.25 ? 2.1 : 4.2);
    const height = Math.max(5, Math.min(WORLD_HEIGHT - 8, Math.round(baseH + detail)));

    const biome = this.pickBiome(c, e, pv, w, t, h, height);
    return {
      continentalness: c,
      erosion: e,
      peaksValleys: pv,
      weirdness: w,
      temperature: t,
      humidity: h,
      height,
      biome,
    };
  }

  private pickBiome(
    c: number,
    e: number,
    pv: number,
    w: number,
    t: number,
    h: number,
    height: number
  ): BiomeDef {
    if (c < -0.18 && height <= SEA_LEVEL) return BIOMES.ocean;
    if (height <= SEA_LEVEL + 1 && c < 0.04) return BIOMES.beach;

    // High-altitude peaks
    if (height >= 40) {
      return t < 0.15 ? BIOMES.snowy_peaks : BIOMES.mountains;
    }
    if (e < -0.42 && pv > 0.25 && height >= 31) {
      return t < -0.18 ? BIOMES.snowy_peaks : BIOMES.mountains;
    }

    // Cold climate
    if (t < -0.35) {
      return h > 0.15 ? BIOMES.taiga : BIOMES.snowy_plains;
    }
    if (t < -0.08) {
      return h > 0.0 ? BIOMES.taiga : BIOMES.plains;
    }

    // Hot climate
    if (t > 0.34) {
      if (h < -0.14) return BIOMES.desert;
      if (h > 0.22) return BIOMES.jungle;
      return BIOMES.savanna;
    }

    // Temperate climate
    if (w > 0.36 && h > -0.1 && height >= 22) {
      return BIOMES.cherry_grove;
    }
    if (h > 0.22) {
      return w < -0.12 ? BIOMES.birch_forest : BIOMES.forest;
    }
    if (h > 0.02 && w > 0.08) {
      return BIOMES.birch_forest;
    }
    return BIOMES.plains;
  }

  /** Evaluates whether a solid underground rock block is carved out into a cave. */
  public isCave(wx: number, wy: number, wz: number, surfaceY: number): boolean {
    if (wy <= 1 || wy >= surfaceY - 1) return false;
    // Don't flood caves into ocean seabed right under shallow sea
    if (surfaceY < SEA_LEVEL - 1 && wy > surfaceY - 4) return false;

    const cheese = this.caveCheeseNoise.sample3D(wx * 0.048, wy * 0.068, wz * 0.048);
    // Broader chambers deep underground, fading back into the original roof.
    const depth = this.generationVersion >= 2 ? Math.min(1, Math.max(0, (surfaceY - wy - 5) / 10)) : 0;
    if (cheese > 0.56 - 0.14 * depth) return true;

    const sA = this.caveSpaghettiA.sample3D(wx * 0.065, wy * 0.08, wz * 0.065);
    const sB = this.caveSpaghettiB.sample3D(wx * 0.065, wy * 0.08, wz * 0.065);
    if (sA * sA + sB * sB < 0.0085 + 0.006 * depth && wy < surfaceY - 2) {
      return true;
    }
    return false;
  }

  /**
   * Finds a pleasant dry land spawn point near (0, 0) matching Minecraft's
   * SpawnFinder (never spawns the player underwater in the middle of an ocean).
   */
  public findSpawnPoint(): { x: number; y: number; z: number } {
    for (let r = 0; r <= 160; r += 8) {
      const steps = r === 0 ? 1 : 8;
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const wx = Math.round(Math.cos(angle) * r);
        const wz = Math.round(Math.sin(angle) * r);
        const s = this.sampleClimate(wx, wz);
        if (s.height >= SEA_LEVEL + 1 && s.biome.id !== 'ocean' && s.biome.id !== 'mountains') {
          return { x: wx, y: s.height + 1.05, z: wz };
        }
      }
    }
    const fallback = this.sampleClimate(0, 0);
    return { x: 0, y: Math.max(SEA_LEVEL + 2, fallback.height + 1.05), z: 0 };
  }
}
