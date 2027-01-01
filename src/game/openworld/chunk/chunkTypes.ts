/**
 * Shared Chunk Engine Data Structures & Key Helper
 */

import * as THREE from 'three';
import { OWBlock } from '../blocks';
import { ChunkMeshBuffers } from './chunkBuffers';

export interface ChunkData {
  cx: number;
  cz: number;
  key: string;
  blocks: Uint8Array;
  waterLevel: Uint8Array;
  grassTint: Uint8Array;
  foliageTint: Uint8Array;
  group: THREE.Group;
  opaqueMesh: THREE.Mesh | null;
  cutoutMesh: THREE.Mesh | null;
  waterMesh: THREE.Mesh | null;
  dirty: boolean;
}

export interface OWBlockHit {
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  px: number;
  py: number;
  pz: number;
  type: OWBlock;
  distance: number;
}

export interface WorkerChunkReady {
  type: 'chunkReady';
  cx: number;
  cz: number;
  blocks: Uint8Array;
  waterLevel: Uint8Array;
  grassTint: Uint8Array;
  foliageTint: Uint8Array;
  mesh: ChunkMeshBuffers;
  meshNeighborKeys: string[];
  editRevision: number;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}
