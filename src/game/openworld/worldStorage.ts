/**
 * IndexedDB Client-Side World Persistence (Eaglercraft-style)
 *
 * Saves world metadata, seed string, mode, player coordinates, hotbar,
 * time of day, and only modified block deltas so saves stay tiny and instant.
 */

import type { OWBlock, OWSlotItem } from './blocks';
import type { OpenWorldConfig } from './seedRng';
import type { SurvivalStats } from './manager/owPlayerVitals';

export interface LostItems {
  x: number;
  y: number;
  z: number;
  items: OWSlotItem[];
}

export interface RegionState {
  chests?: Record<string,(OWSlotItem | null)[]>;
  crops?: [string,number][];
  playerPos?: { x: number; y: number; z: number };
  bed?: { x: number; y: number; z: number };
  lostItems?: LostItems[];
  deltas: Array<[string, number]>;
}

export interface SavedOpenWorld extends RegionState {
  region?: OpenWorldConfig['region'];
  regions?: Partial<Record<NonNullable<OpenWorldConfig['region']>, RegionState>>;
  equipment?: (OWSlotItem | null)[];
  stats?: SurvivalStats;
  lostItems?: LostItems[];
  id: string;
  name: string;
  seedInput: string;
  seedString: string; // serialized BigInt
  mode: 'survival' | 'creative';
  worldType: OpenWorldConfig['worldType'];
  generationVersion?: OpenWorldConfig['generationVersion'];
  renderDistance: number;
  createdAt: number;
  lastPlayedAt: number;
  playerPos: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  health: number;
  bed?: { x: number; y: number; z: number };
  dayNumber?: number;
  timeOfDay: number; // 0..1
  hotbar: (OWSlotItem | null)[];
  backpack?: (OWSlotItem | null)[];
  deltas: Array<[string, number]>;
}

const DB_NAME = 'minecraft_openworld_v1';
const DB_VERSION = 1;
const STORE_NAME = 'worlds';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listSavedWorlds(): Promise<SavedOpenWorld[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as SavedOpenWorld[]) || [];
        list.sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveWorldToDB(world: SavedOpenWorld): Promise<boolean> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(world);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function deleteWorldFromDB(id: string): Promise<boolean> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export function downloadWorld(world: SavedOpenWorld) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.download = world.name.replace(/[^\p{L}\p{N}_ -]/gu, '_') + '.ow.json';
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function importWorld(file: File): Promise<SavedOpenWorld> {
  const { OW_BLOCK_META, OW_TOOL_PRESETS, OW_CRAFT_RECIPES, createBlockSlot } = await import('./blocks');
  const invalid = new Error('Arquivo de mundo inválido ou incompatível.');
  const w: SavedOpenWorld = JSON.parse(await file.text());
  const point = (p: SavedOpenWorld['playerPos']) => p && [p.x,p.y,p.z].every(n => Number.isFinite(n) && Math.abs(n) < 1e8);
  if (!w || typeof w.name !== 'string' || typeof w.seedInput !== 'string' || typeof w.seedString !== 'string' ||
      !/^-?\d{1,20}$/.test(w.seedString) || !['normal','mountains','islands'].includes(w.worldType) ||
      !['survival','creative'].includes(w.mode) || ![1,2,3].includes(w.generationVersion ?? 1) || !['home','frost','geode'].includes(w.region ?? 'home') ||
      !point(w.playerPos) || (w.bed && !point(w.bed)) ||
      ![w.health,w.renderDistance,w.timeOfDay,w.yaw,w.pitch,w.createdAt,w.dayNumber ?? 1].every(Number.isFinite) ||
      w.health < 0 || w.health > 20 || w.renderDistance < 3 || w.renderDistance > 8 ||
      !Array.isArray(w.deltas) || !w.deltas.every(entry => Array.isArray(entry) && typeof entry[0] === 'string' &&
        /^-?\d{1,8},\d{1,2},-?\d{1,8}$/.test(entry[0]) && Number(entry[0].split(',')[1]) < 64 &&
        Number.isInteger(entry[1]) && entry[1] >= 0 && entry[1] < 2304 && OW_BLOCK_META[(entry[1] & 255) as OWBlock])) throw invalid;
  if (w.stats && ![w.stats.hunger,w.stats.saturation,w.stats.exhaustion,w.stats.experience,w.stats.recoveryTime].every(Number.isFinite)) throw invalid;
  const items = OW_TOOL_PRESETS.concat(OW_CRAFT_RECIPES.flatMap(r => typeof r.output === 'number' ? [] : [r.output]));
  const restore = (item: OWSlotItem): OWSlotItem => {
    if (!item || !Number.isInteger(item.count) || item.count < 1 || item.count > 64) throw invalid;
    if (item.kind === 'block' && item.blockId && Number.isInteger(item.blockId) && OW_BLOCK_META[item.blockId]) {
      return createBlockSlot(item.blockId, item.count);
    }
    const preset = items.find(t => t.id === item.id);
    if (!preset || (preset.kind === 'tool' && item.count !== 1)) throw invalid;
    const result = { ...preset, count: item.count, enchanted: !!preset.tool && item.enchanted === true };
    if (preset.durability && Number.isInteger(item.durability)) result.durability = Math.max(1, Math.min(preset.durability, item.durability!));
    return result;
  };
  const slots = (list: SavedOpenWorld['hotbar'], length: number) => {
    if (!Array.isArray(list) || list.length !== length) throw invalid;
    return list.map(item => item === null ? null : restore(item));
  };
  w.hotbar = slots(w.hotbar,9);
  if (w.backpack) w.backpack = slots(w.backpack,27);
  if (w.equipment) w.equipment = slots(w.equipment,5);
  for (const [name,region] of Object.entries(w.regions ?? {})) {
    if (!['home','frost','geode'].includes(name) || !Array.isArray(region.deltas) ||
        (region.playerPos && !point(region.playerPos)) || (region.bed && !point(region.bed)) ||
        !region.deltas.every(([key,b]) => typeof key === 'string' && /^-?\d{1,8},\d{1,2},-?\d{1,8}$/.test(key) &&
          Number.isInteger(b) && OW_BLOCK_META[(b & 255) as OWBlock])) throw invalid;
  }
  for (const state of [w,...Object.values(w.regions ?? {})]) {
    for (const [key, contents] of Object.entries(state.chests ?? {})) {
      if (!/^-?\d{1,8},\d{1,2},-?\d{1,8}$/.test(key)) throw invalid;
      state.chests![key] = slots(contents, 18);
    }
    if (state.crops && (!Array.isArray(state.crops) || !state.crops.every(([key,age]) =>
      typeof key === 'string' && Number.isFinite(age) && age >= 0 && age < 60))) throw invalid;
  }
  for (const bag of [w,...Object.values(w.regions ?? {})].flatMap(s => s.lostItems ?? [])) {
    if (!point(bag) || !Array.isArray(bag.items) || bag.items.length > 41) throw invalid;
    bag.items = bag.items.map(restore);
  }
  w.id = 'ow_' + Date.now() + '_' + crypto.getRandomValues(new Uint32Array(1))[0];
  w.name = w.name.slice(0,32);
  w.lastPlayedAt = Date.now();
  if (!await saveWorldToDB(w)) throw new Error('Falha ao salvar a cópia neste navegador.');
  return w;
}
