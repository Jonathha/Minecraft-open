/**
 * Block Break Particle System
 */

import * as THREE from 'three';
import { OWBlock } from '../blocks';
import type { OpenWorldChunks } from '../chunkEngine';
import type { OpenWorldAtlasBundle } from '../textureAtlas';
import { getFaceTile, getTileUV, isTileBiomeTinted } from '../openWorldTileMap';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  spin: number;
}

const COLOR_MAP: Partial<Record<OWBlock, number>> = {
  [OWBlock.GRASS]: 0x6ab84d,
  [OWBlock.DIRT]: 0x7c5438,
  [OWBlock.STONE]: 0x80858c,
  [OWBlock.COBBLESTONE]: 0x787d84,
  [OWBlock.SAND]: 0xd8c88c,
  [OWBlock.SNOW]: 0xf1f5f9,
  [OWBlock.SNOW_GRASS]: 0xe2e8f0,
  [OWBlock.OAK_LOG]: 0x6e5032,
  [OWBlock.OAK_PLANKS]: 0xa57a49,
  [OWBlock.OAK_LEAVES]: 0x4f9a38,
  [OWBlock.CHERRY_LEAVES]: 0xec9ec4,
  [OWBlock.CHERRY_LOG]: 0x4c2b38,
  [OWBlock.BRICKS]: 0x9b483a,
  [OWBlock.GLASS]: 0xcbe8f8,
  [OWBlock.GLOWSTONE]: 0xf4c55b,
  [OWBlock.OBSIDIAN]: 0x261a3a,
  [OWBlock.DIAMOND_ORE]: 0x56d8d4,
  [OWBlock.IRON_ORE]: 0xc8a992,
  [OWBlock.GOLD_ORE]: 0xf2cb4d,
  [OWBlock.COAL_ORE]: 0x2b2d30,
  [OWBlock.RED_WOOL]: 0xc23030,
  [OWBlock.BLUE_WOOL]: 0x2c56c8,
  [OWBlock.WHITE_WOOL]: 0xe2e8f0,
};

const MAX_PARTICLES = 160;

export class BreakParticleSystem {
  public readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private geo = new THREE.BoxGeometry(1, 1, 1);
  private fragmentCache = new Map<number, THREE.BufferGeometry>();
  private fallbackMaterials = new Map<OWBlock, THREE.MeshBasicMaterial>();
  private atlasMaterial: THREE.MeshBasicMaterial | null = null;

  public clear() {
    this.group.clear();
    this.particles = [];
    for (const geometry of this.fragmentCache.values()) geometry.dispose();
    this.fragmentCache.clear();
    for (const material of this.fallbackMaterials.values()) material.dispose();
    this.fallbackMaterials.clear();
    this.atlasMaterial?.dispose();
    this.atlasMaterial = null;
  }

  private texturedFragment(block: OWBlock, variant: number): THREE.BufferGeometry {
    const key = block * 4 + variant;
    let geometry = this.fragmentCache.get(key);
    if (geometry) return geometry;
    geometry = this.geo.clone();
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
    const tile = getTileUV(getFaceTile(block, 0));
    const spanU = (tile.u1 - tile.u0) * 0.25;
    const spanV = (tile.v1 - tile.v0) * 0.25;
    // Different subregions of the existing block texture, not a flat color.
    const u = tile.u0 + spanU * (variant % 2 ? 2 : 0);
    const v = tile.v0 + spanV * (variant >= 2 ? 2 : 0);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * spanU, v + uv.getY(i) * spanV);
    const tint = isTileBiomeTinted(block, 0);
    const color = new THREE.Color(tint ? COLOR_MAP[block] ?? 0x619961 : 0xffffff);
    const colors = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.fragmentCache.set(key, geometry);
    return geometry;
  }

  public spawn(bx: number, by: number, bz: number, block: OWBlock, count = 12, atlas?: OpenWorldAtlasBundle) {
    let material: THREE.MeshBasicMaterial;
    if (atlas) {
      this.atlasMaterial ??= new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.35 });
      material = this.atlasMaterial;
    } else {
      material = this.fallbackMaterials.get(block) ?? new THREE.MeshBasicMaterial({ color: COLOR_MAP[block] ?? 0x8f949a });
      this.fallbackMaterials.set(block, material);
    }
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        const oldest = this.particles.shift()!;
        this.group.remove(oldest.mesh);
      }
      const geometry = atlas ? this.texturedFragment(block, Math.floor(Math.random() * 4)) : this.geo;
      const m = new THREE.Mesh(geometry, material);
      const size = 0.085 + Math.random() * 0.11;
      m.scale.setScalar(size);
      m.position.set(bx + (Math.random() - 0.5) * 0.7, by + (Math.random() - 0.5) * 0.7, bz + (Math.random() - 0.5) * 0.7);
      m.rotation.set(Math.random(), Math.random(), Math.random());
      this.group.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 1.5 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 3.8,
        life: 0,
        size,
        spin: (Math.random() - 0.5) * 7,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  public update(dt: number, chunks?: OpenWorldChunks) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;
      const nextY = p.mesh.position.y + p.vy * dt;
      const radius = p.size * 0.5;
      const floorY = Math.floor(nextY - radius + 0.5);
      if (p.vy < 0 && chunks?.isSolid(Math.floor(p.mesh.position.x + 0.5), floorY, Math.floor(p.mesh.position.z + 0.5))
          && p.mesh.position.y >= floorY + 0.5 + radius - 0.001) {
        p.mesh.position.y = floorY + 0.5 + radius;
        p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.24 : 0;
        p.vx *= 0.65;
        p.vz *= 0.65;
      } else p.mesh.position.y = nextY;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt * 0.6;
      p.mesh.scale.setScalar(p.size * Math.max(0.1, 1 - p.life / p.maxLife));
    }
  }
}
