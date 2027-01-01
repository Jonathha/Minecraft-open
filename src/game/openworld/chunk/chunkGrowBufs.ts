/**
 * Fast Growable Typed-Array Buffer Accumulators for Chunk Meshing
 */

import type { LayerBuffers } from './chunkBuffers';

/** Fast growable float accumulator (avoids JS boxed array reallocation spikes). */
export class FloatBuf {
  public data: Float32Array;
  public len = 0;
  constructor(initial = 4096) {
    this.data = new Float32Array(initial);
  }
  ensure(extra: number) {
    const need = this.len + extra;
    if (need <= this.data.length) return;
    let next = this.data.length * 2;
    while (next < need) next *= 2;
    const grown = new Float32Array(next);
    grown.set(this.data.subarray(0, this.len));
    this.data = grown;
  }
  push2(a: number, b: number) {
    this.ensure(2);
    this.data[this.len++] = a;
    this.data[this.len++] = b;
  }
  push3(a: number, b: number, c: number) {
    this.ensure(3);
    this.data[this.len++] = a;
    this.data[this.len++] = b;
    this.data[this.len++] = c;
  }
  trim(): Float32Array {
    return this.data.slice(0, this.len);
  }
}

/** Fast growable uint32 index accumulator. */
export class UintBuf {
  public data: Uint32Array;
  public len = 0;
  constructor(initial = 4096) {
    this.data = new Uint32Array(initial);
  }
  ensure(extra: number) {
    const need = this.len + extra;
    if (need <= this.data.length) return;
    let next = this.data.length * 2;
    while (next < need) next *= 2;
    const grown = new Uint32Array(next);
    grown.set(this.data.subarray(0, this.len));
    this.data = grown;
  }
  push6(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.ensure(6);
    this.data[this.len++] = a;
    this.data[this.len++] = b;
    this.data[this.len++] = c;
    this.data[this.len++] = d;
    this.data[this.len++] = e;
    this.data[this.len++] = f;
  }
  trim(): Uint32Array {
    return this.data.slice(0, this.len);
  }
}

export class MeshAcc {
  pos: FloatBuf;
  norm: FloatBuf;
  uv: FloatBuf;
  col: FloatBuf;
  idx: UintBuf;
  constructor(estVerts: number) {
    this.pos = new FloatBuf(estVerts * 3);
    this.norm = new FloatBuf(estVerts * 3);
    this.uv = new FloatBuf(estVerts * 2);
    this.col = new FloatBuf(estVerts * 3);
    this.idx = new UintBuf(estVerts * 2);
  }
  finish(): LayerBuffers {
    return {
      pos: this.pos.trim(),
      norm: this.norm.trim(),
      uv: this.uv.trim(),
      col: this.col.trim(),
      idx: this.idx.trim(),
    };
  }
}
