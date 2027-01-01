/**
 * Pure Zero-Three Chunk Generator & Typed-Array Mesh Builder Orchestrator
 *
 * Shared single source of truth between chunkWorker.ts (off-thread streaming)
 * and chunkEngine.ts (0-latency main-thread edits).
 */

import { OWBlock, OW_BLOCK_META, isOpaqueOW } from './blocks';
import { BiomeDef, WorldSampler } from './biomes';
import { isTileBiomeTinted } from './openWorldTileMap';
import {
  CHUNK_HEIGHT,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  ChunkMeshBuffers,
  GeneratedChunkPayload,
  MeshAcc,
  SPRUCE_LIN_B,
  SPRUCE_LIN_G,
  SPRUCE_LIN_R,
  SRGB_TO_LINEAR,
  localIdx,
  waterSurfaceHeight,
  type LayerBuffers,
} from './chunk/chunkBuffers';
import { fillTerrainColumns, populateRegion } from './chunk/chunkTerrainGen';
import { populateVegetation } from './chunk/chunkVegetationGen';
import { FACE_DIRS, pushCubeFace } from './chunk/chunkFaceEmitter';
import { emitCrossFlora, emitWaterBlock } from './chunk/chunkWaterMesh';

export {
  CHUNK_SIZE,
  CHUNK_HEIGHT,
  CHUNK_VOLUME,
  SRGB_TO_LINEAR,
  waterSurfaceHeight,
  localIdx,
  type LayerBuffers,
  type ChunkMeshBuffers,
  type GeneratedChunkPayload,
};

export function generateChunkPayload(
  sampler: WorldSampler,
  cx: number,
  cz: number,
  chunkDeltas?: Array<[number, number]>
): GeneratedChunkPayload {
  const blocks = new Uint8Array(CHUNK_VOLUME);
  const waterLevel = new Uint8Array(CHUNK_VOLUME);
  const grassTint = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3);
  const foliageTint = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 3);
  const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
  const biomes: BiomeDef[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

  fillTerrainColumns(sampler, cx, cz, blocks, grassTint, foliageTint, heights, biomes);
  if (sampler.region !== 'geode') populateVegetation(sampler, cx, cz, blocks, heights, biomes);
  populateRegion(sampler, cx, cz, blocks, heights);

  if (chunkDeltas && chunkDeltas.length > 0) {
    for (let i = 0; i < chunkDeltas.length; i++) {
      const [packedIdx, packedVal] = chunkDeltas[i];
      if (packedIdx >= 0 && packedIdx < CHUNK_VOLUME) {
        blocks[packedIdx] = packedVal & 0xff;
        waterLevel[packedIdx] = (packedVal >> 8) & 0xff;
      }
    }
  }

  return { blocks, waterLevel, grassTint, foliageTint };
}

export function buildChunkMeshBuffers(
  blocks: Uint8Array,
  _waterLevel: Uint8Array,
  grassTint: Uint8Array,
  foliageTint: Uint8Array,
  sampleBlock: (lx: number, y: number, lz: number) => OWBlock,
  sampleWaterLevel: (lx: number, y: number, lz: number) => number
): ChunkMeshBuffers {
  const op = new MeshAcc(4096);
  const cu = new MeshAcc(1024);
  const wa = new MeshAcc(512);
  const isOcc = (lx: number, y: number, lz: number) => isOpaqueOW(sampleBlock(lx, y, lz));

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const block = blocks[localIdx(lx, y, lz)] as OWBlock;
        if (block === OWBlock.AIR) continue;
        const meta = OW_BLOCK_META[block];
        if (!meta) continue;

        const ti = (lz * CHUNK_SIZE + lx) * 3;
        const gR = SRGB_TO_LINEAR[grassTint[ti]], gG = SRGB_TO_LINEAR[grassTint[ti + 1]], gB = SRGB_TO_LINEAR[grassTint[ti + 2]];
        const fR = SRGB_TO_LINEAR[foliageTint[ti]], fG = SRGB_TO_LINEAR[foliageTint[ti + 1]], fB = SRGB_TO_LINEAR[foliageTint[ti + 2]];

        if (meta.cross) { emitCrossFlora(cu, lx, y, lz, block, gR, gG, gB); continue; }
        if (meta.liquid) { emitWaterBlock(wa, lx, y, lz, sampleBlock, sampleWaterLevel); continue; }

        const acc = meta.leaves || meta.transparent ? cu : op;
        for (let f = 0; f < 6; f++) {
          const [dx, dy, dz] = FACE_DIRS[f];
          const nb = sampleBlock(lx + dx, y + dy, lz + dz);
          if (isOpaqueOW(nb)) continue;
          if (block === OWBlock.GLASS && nb === OWBlock.GLASS) continue;
          if (block === OWBlock.ICE && nb === OWBlock.ICE) continue;

          const tint = isTileBiomeTinted(block, f);
          let cr = 1, cg = 1, cb = 1;
          if (tint === 'grass') { cr = gR; cg = gG; cb = gB; }
          else if (tint === 'foliage') { cr = fR; cg = fG; cb = fB; }
          else if (tint === 'spruce') { cr = SPRUCE_LIN_R; cg = SPRUCE_LIN_G; cb = SPRUCE_LIN_B; }
          if (meta.emissive) { cr = 1.15; cg = 1.08; cb = 0.92; }

          pushCubeFace(acc, lx, y, lz, f, block, cr, cg, cb, isOcc);
        }
      }
    }
  }

  return { opaque: op.finish(), cutout: cu.finish(), water: wa.finish() };
}
