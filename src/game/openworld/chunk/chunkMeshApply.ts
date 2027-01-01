/**
 * Three.js BufferGeometry Upload & Disposal Helpers for Chunks
 */

import * as THREE from 'three';
import { OpenWorldAtlasBundle } from '../textureAtlas';
import { ChunkMeshBuffers, LayerBuffers } from './chunkBuffers';
import { ChunkData } from './chunkTypes';

function applyLayer(
  chunk: ChunkData,
  old: THREE.Mesh | null,
  buf: LayerBuffers,
  mat: THREE.Material
): THREE.Mesh | null {
  if (old) {
    chunk.group.remove(old);
    old.geometry.dispose();
  }
  if (buf.pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(buf.norm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(buf.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(buf.col, 3));
  geo.setIndex(new THREE.BufferAttribute(buf.idx, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  chunk.group.add(mesh);
  return mesh;
}

export function applyMeshBuffers(
  chunk: ChunkData,
  buffers: ChunkMeshBuffers,
  atlas: OpenWorldAtlasBundle
) {
  chunk.opaqueMesh = applyLayer(chunk, chunk.opaqueMesh, buffers.opaque, atlas.opaqueMaterial);
  chunk.cutoutMesh = applyLayer(chunk, chunk.cutoutMesh, buffers.cutout, atlas.cutoutMaterial);
  chunk.waterMesh = applyLayer(chunk, chunk.waterMesh, buffers.water, atlas.waterMaterial);
}

export function disposeChunkMeshes(chunk: ChunkData, sceneGroup: THREE.Group) {
  if (chunk.opaqueMesh) { chunk.group.remove(chunk.opaqueMesh); chunk.opaqueMesh.geometry.dispose(); }
  if (chunk.cutoutMesh) { chunk.group.remove(chunk.cutoutMesh); chunk.cutoutMesh.geometry.dispose(); }
  if (chunk.waterMesh) { chunk.group.remove(chunk.waterMesh); chunk.waterMesh.geometry.dispose(); }
  sceneGroup.remove(chunk.group);
}
