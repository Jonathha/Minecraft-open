/**
 * Open World Manager Shared Types & Constants
 */

import { OWSlotItem } from '../blocks';
import { OpenWorldConfig } from '../seedRng';
import { SavedOpenWorld } from '../worldStorage';

export interface OpenWorldSnapshot {
  active: boolean;
  worldId: string;
  region?: OpenWorldConfig['region'];
  worldName: string;
  seedInput: string;
  seedNumeric: string;
  mode: 'survival' | 'creative';
  worldType: OpenWorldConfig['worldType'];
  renderDistance: number;
  x: number;
  y: number;
  z: number;
  chunkX: number;
  chunkZ: number;
  facing: string;
  biomeName: string;
  biomeId: string;
  climate: {
    c: number;
    e: number;
    pv: number;
    w: number;
    t: number;
    h: number;
  };
  room?: string;
  chest?: (OWSlotItem | null)[];
  equipment?: (OWSlotItem | null)[];
  stations?: number[];
  hunger?: number;
  experience?: number;
  health: number;
  maxHealth: number;
  flying: boolean;
  inWater: boolean;
  underwater: boolean;
  sprinting: boolean;
  fps: number;
  loadedChunks: number;
  timeOfDay: number;
  dayNumber: number;
  hotbar: (OWSlotItem | null)[];
  backpack?: (OWSlotItem | null)[];
  selectedSlot: number;
  miningActive: boolean;
  hurtFlash: boolean;
  savedToastAt: number;
  targetBlockName: string;
}

export interface StartOpenWorldOptions {
  room?: string;
  saved?: SavedOpenWorld;
  name?: string;
  seedInput?: string;
  mode?: 'survival' | 'creative';
  worldType?: OpenWorldConfig['worldType'];
  renderDistance?: number;
}

export interface OWKeys {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sneak: boolean;
  sprint: boolean;
}

export function createEmptyKeys(): OWKeys {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    sneak: false,
    sprint: false,
  };
}
