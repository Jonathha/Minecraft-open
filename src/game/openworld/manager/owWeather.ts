import * as THREE from 'three';
import { OWBlock } from '../blocks';
import { OpenWorldChunks, WORLD_HEIGHT, chunkKey } from '../chunkEngine';
import { openWorldAudio } from '../openWorldAudio';
import { hash2D } from '../seedRng';
import type { AtmosphereParts } from './owAtmosphereBuilders';

const storm = new THREE.Color(0x697882);
const cells = 17;

export class LocalWeather {
  private drops = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    transparent: true, opacity: .52, depthWrite: false,
  }));
  private positions = new THREE.BufferAttribute(new Float32Array(cells * cells * 6), 3);
  private roofs = new Int16Array(cells * cells);
  private lights = Array.from({ length: 3 }, () => new THREE.PointLight(0xffc878, 0, 8, 1.5));
  private carryingLight = false;
  private refresh = 0;
  private elapsed = 0;
  private originX = 0;
  private originZ = 0;
  private wet = false;
  private lastThunder = -1;
  constructor(group: THREE.Group) {
    this.drops.geometry.setAttribute('position', this.positions.setUsage(THREE.DynamicDrawUsage));
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    group.add(this.drops, ...this.lights);
  }
  dispose() {
    this.drops.geometry.dispose();
    this.drops.material.dispose();
    this.drops.removeFromParent();
    for (const light of this.lights) { light.removeFromParent(); light.dispose(); }
  }
  private nearbyLights(world: OpenWorldChunks, player: THREE.Vector3) {
    const nearest: { d: number; x: number; y: number; z: number }[] = [];
    if (this.carryingLight) nearest.push({ d: -1, x: player.x, y: player.y + 1, z: player.z });
    const cx = Math.floor(player.x / 16), cz = Math.floor(player.z / 16);
    for (let x = cx-1; x <= cx+1; x++) for (let z = cz-1; z <= cz+1; z++) {
      const blocks = world.chunks.get(chunkKey(x, z))?.blocks;
      if (!blocks) continue;
      for (const source of [OWBlock.GLOWSTONE, OWBlock.TORCH, OWBlock.LAMP_ON, OWBlock.SWITCH_ON]) {
        for (let i = blocks.indexOf(source); i >= 0; i = blocks.indexOf(source, i+1)) {
          const wx = x*16 + (i & 15), wz = z*16 + ((i >> 4) & 15), y = i >> 8;
          const d = (wx-player.x)**2 + (y-player.y)**2 + (wz-player.z)**2;
          if (d > 256 || (nearest.length === 3 && nearest[2].d <= d)) continue;
          nearest.push({ d, x: wx, y, z: wz });
          nearest.sort((a,b) => a.d-b.d);
          if (nearest.length > 3) nearest.pop();
        }
      }
    }
    this.lights.forEach((light, i) => {
      const cell = nearest[i];
      light.intensity = cell ? 13 : 0;
      if (cell) light.position.set(cell.x, cell.y, cell.z);
    });
  }
  update(world: OpenWorldChunks, p: AtmosphereParts, pos: THREE.Vector3, dt: number, clock: number, temperature: number, submerged: boolean, torch = false) {
    this.elapsed += dt;
    const period = Math.floor(clock * 6);
    const chance = hash2D(period, 17, Number(world.sampler.seed & 65535n));
    const wet = !submerged && chance < .32 && temperature < .65;
    if ((this.refresh -= dt) <= 0 || wet !== this.wet || torch !== this.carryingLight) {
      this.carryingLight = torch;
      this.refresh = .25;
      this.wet = wet;
      this.nearbyLights(world, pos);
      if (!wet) openWorldAudio.weather(false, false, false);
      if (wet) {
        this.originX = Math.round(pos.x) - 8;
        this.originZ = Math.round(pos.z) - 8;
        for (let i = 0; i < this.roofs.length; i++) {
          const x = this.originX + i % cells, z = this.originZ + Math.floor(i / cells);
          let y = WORLD_HEIGHT - 1;
          while (y > 0 && world.getBlock(x,y,z) === OWBlock.AIR) y--;
          this.roofs[i] = y;
        }
        const cycle = Math.floor(this.elapsed / 13);
        const thunder = chance < .1 && this.elapsed % 13 < .3 && cycle !== this.lastThunder;
        if (thunder) this.lastThunder = cycle;
        openWorldAudio.weather(temperature >= -.27, this.roofs[Math.floor(this.roofs.length / 2)] > pos.y + 1, thunder);
      }
    }
    if (torch) this.lights[0].position.set(pos.x, pos.y + 1, pos.z);
    this.drops.visible = wet;
    if (!wet) return;
    const snow = temperature < -.27;
    const flash = !snow && chance < .1 && this.elapsed % 13 < .11;
    p.dirLight.intensity *= flash ? 1.8 : .45;
    p.hemiLight.intensity *= flash ? 1.4 : .85;
    p.clouds.material.color.lerp(storm,.58);
    p.skyMat.uniforms.uZenith.value.lerp(storm,.48);
    p.starMat.opacity *= .15;
    this.drops.material.color.setHex(snow ? 0xffffff : 0xafd5ff);
    let count = 0;
    for (let i = 0; i < this.roofs.length; i++) {
      const y = pos.y + 9 - ((i * 7.137 + this.elapsed * (snow ? 2 : 15)) % 13);
      if (y < this.roofs[i] + .6) continue;
      const x = this.originX + i % cells + (snow ? .25 * Math.sin(i + this.elapsed) : 0);
      const z = this.originZ + Math.floor(i / cells);
      this.positions.setXYZ(count++, x, y, z);
      this.positions.setXYZ(count++, x + .04, y + (snow ? .065 : .65), z);
    }
    this.drops.geometry.setDrawRange(0, count);
    this.positions.needsUpdate = true;
  }
}
