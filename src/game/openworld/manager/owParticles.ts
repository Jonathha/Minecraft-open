/**
 * Block Break Particle System
 */

import * as THREE from 'three';
import { OWBlock } from '../blocks';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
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

export class BreakParticleSystem {
  public readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  public clear() {
    this.group.clear();
    this.particles = [];
  }

  public spawn(bx: number, by: number, bz: number, block: OWBlock, count = 12) {
    const mat = new THREE.MeshBasicMaterial({ color: COLOR_MAP[block] ?? 0x8f949a });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, mat);
      m.position.set(bx + (Math.random() - 0.5) * 0.7, by + (Math.random() - 0.5) * 0.7, bz + (Math.random() - 0.5) * 0.7);
      this.group.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 1.5 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 3.8,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  public update(dt: number) {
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
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.1, 1 - p.life / p.maxLife));
    }
  }
}
