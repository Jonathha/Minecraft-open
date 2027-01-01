/**
 * IndexedDB Client-Side World Persistence (Eaglercraft-style)
 *
 * Saves world metadata, seed string, mode, player coordinates, hotbar,
 * time of day, and only modified block deltas so saves stay tiny and instant.
 */

import type { OWSlotItem } from './blocks';
import type { OpenWorldConfig } from './seedRng';

export interface SavedOpenWorld {
  id: string;
  name: string;
  seedInput: string;
  seedString: string; // serialized BigInt
  mode: 'survival' | 'creative';
  worldType: OpenWorldConfig['worldType'];
  renderDistance: number;
  createdAt: number;
  lastPlayedAt: number;
  playerPos: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  health: number;
  timeOfDay: number; // 0..1
  hotbar: (OWSlotItem | null)[];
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
