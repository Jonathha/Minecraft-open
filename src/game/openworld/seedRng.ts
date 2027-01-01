/**
 * Deterministic Seed & Multi-Octave Noise Engine
 *
 * Implements Java-compatible String.hashCode(), a 48-bit Linear Congruential
 * Generator matching java.util.Random (using BigInt so 48-bit overflow stays exact),
 * SplitMix64 coordinate mixing for order-independent chunk RNG, and smooth
 * 2D/3D gradient noise with seeded permutation tables.
 */

export type Region = 'home' | 'frost' | 'geode';

export interface OpenWorldConfig {
  region?: Region;
  id: string;
  name: string;
  seedInput: string;
  seed: bigint;
  mode: 'survival' | 'creative';
  worldType: 'normal' | 'mountains' | 'islands';
  generationVersion?: 1 | 2 | 3;
  renderDistance: number;
  createdAt: number;
  lastPlayedAt: number;
}

const LCG_MULT = 0x5deece66dn;
const LCG_ADD = 0xbn;
const LCG_MASK = (1n << 48n) - 1n;
const MASK_64 = (1n << 64n) - 1n;

/** Matches Java's String.hashCode() (signed 32-bit int). */
export function javaStringHashCode(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Converts any user seed input (numeric string, negative number, text, or empty)
 * to a deterministic 64-bit BigInt seed, matching Minecraft Java's exact behavior.
 */
export function parseSeedInput(input: string): { seed: bigint; normalizedInput: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    const hi = BigInt(Math.floor(Math.random() * 0xffffffff));
    const lo = BigInt(Math.floor(Math.random() * 0xffffffff));
    const raw = (hi << 32n) | lo;
    const signed = BigInt.asIntN(64, raw);
    return { seed: signed, normalizedInput: signed.toString() };
  }
  if (/^-?\d+$/.test(trimmed)) {
    try {
      const parsed = BigInt.asIntN(64, BigInt(trimmed));
      return { seed: parsed, normalizedInput: parsed.toString() };
    } catch {
      // Fallback to hashCode if absurdly long
    }
  }
  const hashed = BigInt(javaStringHashCode(trimmed));
  return { seed: hashed, normalizedInput: trimmed };
}

/** SplitMix64 hash for order-independent coordinate & feature seeding. */
export function splitMix64(x: bigint): bigint {
  let z = (x + 0x9e3779b97f4a7c15n) & MASK_64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
  return (z ^ (z >> 31n)) & MASK_64;
}

/** Deterministic 64-bit chunk seed independent of chunk load order. */
export function chunkSeed(worldSeed: bigint, cx: number, cz: number, salt = 0): bigint {
  const bx = BigInt(cx | 0);
  const bz = BigInt(cz | 0);
  const bs = BigInt(salt | 0);
  const mixed = (worldSeed ^ (bx * 341873128712n) ^ (bz * 132897987541n) ^ (bs * 747796405n)) & MASK_64;
  return splitMix64(mixed);
}

/** Faithful java.util.Random 48-bit LCG. */
export class JavaRandom {
  private state: bigint;

  constructor(seed: bigint) {
    this.state = (seed ^ LCG_MULT) & LCG_MASK;
  }

  public next(bits: number): number {
    this.state = (this.state * LCG_MULT + LCG_ADD) & LCG_MASK;
    return Number(this.state >> BigInt(48 - bits));
  }

  public nextInt(bound?: number): number {
    if (bound === undefined) {
      return this.next(32) | 0;
    }
    if (bound <= 0) return 0;
    if ((bound & -bound) === bound) {
      return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    }
    let bits: number;
    let val: number;
    do {
      bits = this.next(31);
      val = bits % bound;
    } while (bits - val + (bound - 1) < 0);
    return val;
  }

  public nextFloat(): number {
    return this.next(24) / (1 << 24);
  }

  public nextDouble(): number {
    const hi = BigInt(this.next(26)) << 27n;
    const lo = BigInt(this.next(27));
    return Number(hi + lo) / 9007199254740992;
  }

  public nextBoolean(): boolean {
    return this.next(1) !== 0;
  }
}

/** Fast coordinate hash returning [0, 1). */
export function hash2D(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth Improved Perlin 2D & 3D noise with seeded permutation table. */
export class SeededNoise {
  private perm = new Uint8Array(512);
  private offsetX: number;
  private offsetY: number;
  private offsetZ: number;

  constructor(seed: bigint, salt = 0) {
    const rng = new JavaRandom(splitMix64((seed ^ BigInt(salt) * 0x9e3779b9n) & MASK_64));
    this.offsetX = rng.nextDouble() * 256;
    this.offsetY = rng.nextDouble() * 256;
    this.offsetZ = rng.nextDouble() * 256;

    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }

  private static grad2(hash: number, x: number, y: number): number {
    switch (hash & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }

  private static grad3(hash: number, x: number, y: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  public sample2D(x: number, z: number): number {
    const px = x + this.offsetX;
    const pz = z + this.offsetZ;
    const X = Math.floor(px) & 255;
    const Z = Math.floor(pz) & 255;
    const xf = px - Math.floor(px);
    const zf = pz - Math.floor(pz);
    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(zf);
    const p = this.perm;
    const aa = p[p[X] + Z];
    const ab = p[p[X] + Z + 1];
    const ba = p[p[X + 1] + Z];
    const bb = p[p[X + 1] + Z + 1];

    const x1 = SeededNoise.lerp(SeededNoise.grad2(aa, xf, zf), SeededNoise.grad2(ba, xf - 1, zf), u);
    const x2 = SeededNoise.lerp(SeededNoise.grad2(ab, xf, zf - 1), SeededNoise.grad2(bb, xf - 1, zf - 1), u);
    return SeededNoise.lerp(x1, x2, v);
  }

  public sample3D(x: number, y: number, z: number): number {
    const px = x + this.offsetX;
    const py = y + this.offsetY;
    const pz = z + this.offsetZ;
    const X = Math.floor(px) & 255;
    const Y = Math.floor(py) & 255;
    const Z = Math.floor(pz) & 255;
    const xf = px - Math.floor(px);
    const yf = py - Math.floor(py);
    const zf = pz - Math.floor(pz);
    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);
    const w = SeededNoise.fade(zf);
    const p = this.perm;

    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;

    const x1 = SeededNoise.lerp(
      SeededNoise.grad3(p[AA], xf, yf, zf),
      SeededNoise.grad3(p[BA], xf - 1, yf, zf),
      u
    );
    const x2 = SeededNoise.lerp(
      SeededNoise.grad3(p[AB], xf, yf - 1, zf),
      SeededNoise.grad3(p[BB], xf - 1, yf - 1, zf),
      u
    );
    const y1 = SeededNoise.lerp(x1, x2, v);

    const x3 = SeededNoise.lerp(
      SeededNoise.grad3(p[AA + 1], xf, yf, zf - 1),
      SeededNoise.grad3(p[BA + 1], xf - 1, yf, zf - 1),
      u
    );
    const x4 = SeededNoise.lerp(
      SeededNoise.grad3(p[AB + 1], xf, yf - 1, zf - 1),
      SeededNoise.grad3(p[BB + 1], xf - 1, yf - 1, zf - 1),
      u
    );
    const y2 = SeededNoise.lerp(x3, x4, v);
    return SeededNoise.lerp(y1, y2, w);
  }

  public fbm2D(x: number, z: number, octaves: number, lacunarity = 2.0, gain = 0.5): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.sample2D(x * freq, z * freq) * amp;
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return norm > 0 ? sum / norm : 0;
  }

  public ridged2D(x: number, z: number, octaves: number): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.sample2D(x * freq, z * freq));
      sum += n * n * amp;
      norm += amp;
      freq *= 2.05;
      amp *= 0.5;
    }
    return norm > 0 ? sum / norm : 0;
  }
}

export interface PresetSeed {
  id: string;
  label: string;
  seed: string;
  worldType: OpenWorldConfig['worldType'];
  description: string;
}

export const PRESET_SEEDS: PresetSeed[] = [
  {
    id: 'cherry_valley',
    label: 'Vale de Cerejeiras',
    seed: 'cherry',
    worldType: 'normal',
    description: 'Planícies suaves, colinas floridas e bosques de cerejeira.',
  },
  {
    id: 'alpine_peaks',
    label: 'Picos Nevados',
    seed: 'everest-2026',
    worldType: 'mountains',
    description: 'Cordilheiras dramáticas, cavernas profundas e lagos gelados.',
  },
  {
    id: 'archipelago',
    label: 'Arquipélago',
    seed: 'ocean-777',
    worldType: 'islands',
    description: 'Ilhas tropicais cercadas por praias de areia e oceano aberto.',
  },
  {
    id: 'classic_mc',
    label: 'Seed Clássica',
    seed: '-4530634556500121041',
    worldType: 'normal',
    description: 'Misto clássico de florestas, rios, desertos e montanhas.',
  },
];
