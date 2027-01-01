/**
 * Web Worker Lifecycle Bridge for Off-Thread Chunk Generation & Meshing
 */

import { WorldSampler } from '../biomes';
import { WorkerChunkReady, chunkKey } from './chunkTypes';

export class ChunkWorkerBridge {
  private worker: Worker | null = null;
  public ready = false;
  public editRevision = 0;
  public readonly inFlight = new Set<string>();
  public readonly completedQueue: WorkerChunkReady[] = [];

  public init(sampler: WorldSampler) {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('../chunkWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent<WorkerChunkReady>) => {
        const msg = ev.data;
        if (msg?.type === 'chunkReady') {
          this.inFlight.delete(chunkKey(msg.cx, msg.cz));
          this.completedQueue.push(msg);
        }
      };
      this.worker.onerror = () => {
        this.terminate();
      };
      this.worker.postMessage({
        type: 'init',
        seedString: sampler.seed.toString(),
        worldType: sampler.worldType,
        generationVersion: sampler.generationVersion,
        region: sampler.region,
      });
      this.ready = true;
    } catch {
      this.terminate();
    }
  }

  public postGenerate(cx: number, cz: number, deltas?: Array<[number, number]>) {
    if (!this.worker || !this.ready) return;
    this.inFlight.add(chunkKey(cx, cz));
    this.worker.postMessage({ type: 'generate', cx, cz, deltas, editRevision: this.editRevision });
  }

  public postSetBlock(
    cx: number,
    cz: number,
    lx: number,
    y: number,
    lz: number,
    block: number,
    waterLevel: number
  ) {
    if (!this.worker || !this.ready) return;
    this.editRevision++;
    this.worker.postMessage({ type: 'setBlock', cx, cz, lx, y, lz, block, waterLevel });
  }

  public postUnload(cx: number, cz: number) {
    if (!this.worker || !this.ready) return;
    this.worker.postMessage({ type: 'unload', cx, cz });
  }

  public terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.inFlight.clear();
    this.completedQueue.length = 0;
  }
}
