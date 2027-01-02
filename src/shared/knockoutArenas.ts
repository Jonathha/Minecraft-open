export type KnockoutArenaId = 'sunlit' | 'lava' | 'ice';

export interface KnockoutObstacle {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  restitution: number;
  kind: 'pillar' | 'wall' | 'crystal' | 'magma_rock' | 'altar';
}

export interface KnockoutArenaDefinition {
  id: KnockoutArenaId;
  name: string;
  shortName: string;
  frictionMultiplier: number;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  fogHex: number;
  fogDensity: number;
  sunColorHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  rimHex: number;
  trimHex: number;
  obstacles: KnockoutObstacle[];
}

export const KNOCKOUT_ARENA_ORDER: KnockoutArenaId[] = ['sunlit', 'lava', 'ice'];

export const KNOCKOUT_ARENAS: Record<KnockoutArenaId, KnockoutArenaDefinition> = {
  sunlit: {
    id: 'sunlit',
    name: 'Pátio Solar',
    shortName: 'Solar',
    frictionMultiplier: 1.0,
    skyTopHex: 0x0f4fa8,
    skyMidHex: 0x3b8ee0,
    skyHorizonHex: 0xdbeeff,
    fogHex: 0xbae0fc,
    fogDensity: 0.0026,
    sunColorHex: 0xfff3d4,
    hemiSkyHex: 0xd9f0ff,
    hemiGroundHex: 0x7c6f52,
    rimHex: 0xffd59e,
    trimHex: 0xd97706,
    obstacles: [],
  },
  lava: {
    id: 'lava',
    name: 'Cratera de Lava',
    shortName: 'Lava',
    frictionMultiplier: 0.94,
    skyTopHex: 0x220c18,
    skyMidHex: 0x6f261e,
    skyHorizonHex: 0xeb7834,
    fogHex: 0x9b3a1f,
    fogDensity: 0.0038,
    sunColorHex: 0xffc07a,
    hemiSkyHex: 0xff9b61,
    hemiGroundHex: 0x61190d,
    rimHex: 0xff6b1a,
    trimHex: 0xff5a1f,
    obstacles: [
      { id: 'lav_center', x: 0, z: 0, halfW: 1.4, halfD: 1.4, height: 3.8, restitution: 1.24, kind: 'altar' },
      { id: 'lav_r1', x: -6.8, z: -5.4, halfW: 1.25, halfD: 1.0, height: 2.3, restitution: 1.16, kind: 'magma_rock' },
      { id: 'lav_r2', x: 6.8, z: 5.4, halfW: 1.25, halfD: 1.0, height: 2.3, restitution: 1.16, kind: 'magma_rock' },
      { id: 'lav_r3', x: -6.8, z: 5.4, halfW: 1.0, halfD: 1.25, height: 2.1, restitution: 1.16, kind: 'magma_rock' },
      { id: 'lav_r4', x: 6.8, z: -5.4, halfW: 1.0, halfD: 1.25, height: 2.1, restitution: 1.16, kind: 'magma_rock' },
    ],
  },
  ice: {
    id: 'ice',
    name: 'Pico Glacial',
    shortName: 'Gelo',
    frictionMultiplier: 0.62,
    skyTopHex: 0x0b3a70,
    skyMidHex: 0x3b8ac9,
    skyHorizonHex: 0xd9f2ff,
    fogHex: 0xcbeeff,
    fogDensity: 0.0029,
    sunColorHex: 0xf4fbff,
    hemiSkyHex: 0xe6f7ff,
    hemiGroundHex: 0x5c8ab5,
    rimHex: 0x99e0ff,
    trimHex: 0x0ea5e9,
    obstacles: [],
  },
};

export function getKnockoutArenaDef(id: KnockoutArenaId | string | undefined): KnockoutArenaDefinition {
  if (id === 'lava') return KNOCKOUT_ARENAS.lava;
  if (id === 'ice') return KNOCKOUT_ARENAS.ice;
  return KNOCKOUT_ARENAS.sunlit;
}

export function isObstacleActiveAtHalfSize(obs: KnockoutObstacle, halfSize: number): boolean {
  return (
    Math.abs(obs.x) + obs.halfW <= halfSize - 0.15 &&
    Math.abs(obs.z) + obs.halfD <= halfSize - 0.15
  );
}

export function pickNextArenaId(current: KnockoutArenaId): KnockoutArenaId {
  const idx = KNOCKOUT_ARENA_ORDER.indexOf(current);
  return KNOCKOUT_ARENA_ORDER[(idx + 1) % KNOCKOUT_ARENA_ORDER.length];
}
