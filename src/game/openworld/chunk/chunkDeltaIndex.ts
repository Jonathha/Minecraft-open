/**
 * Per-Chunk Delta Index (O(deltasInChunk) lookup instead of scanning 16,384 voxels)
 */

import { CHUNK_HEIGHT, CHUNK_SIZE, localIdx } from './chunkBuffers';
import { chunkKey } from './chunkTypes';

export class ChunkDeltaStore {
  /** Persistent player-modified blocks keyed by "wx,wy,wz" -> OWBlock id. */
  public readonly deltas = new Map<string, number>();
  private byChunk = new Map<string, Map<number, number>>();

  public record(x: number, y: number, z: number, block: number, waterLevel = 0) {
    this.deltas.set(`${x},${y},${z}`, block);
    this.index(x, y, z, block, waterLevel);
  }

  private index(x: number, y: number, z: number, block: number, waterLevel = 0) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    const ck = chunkKey(cx, cz);
    let m = this.byChunk.get(ck);
    if (!m) {
      m = new Map();
      this.byChunk.set(ck, m);
    }
    m.set(localIdx(lx, y, lz), (block & 0xff) | ((waterLevel & 0xff) << 8));
  }

  public load(entries: Array<[string, number]>) {
    this.deltas.clear();
    this.byChunk.clear();
    for (const [k, v] of entries) {
      this.deltas.set(k, v);
      const parts = k.split(',');
      if (parts.length !== 3) continue;
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const z = Number(parts[2]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && y >= 0 && y < CHUNK_HEIGHT) {
        this.index(x, y, z, v, 0);
      }
    }
  }

  public export(): Array<[string, number]> {
    return Array.from(this.deltas.entries());
  }

  public getForChunk(cx: number, cz: number): Array<[number, number]> | undefined {
    const m = this.byChunk.get(chunkKey(cx, cz));
    return m && m.size > 0 ? Array.from(m.entries()) : undefined;
  }
}
