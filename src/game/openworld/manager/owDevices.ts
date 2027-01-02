import type { Vector3 } from 'three';
import { OWBlock as B, OW_BLOCK_META } from '../blocks';
import type { OpenWorldChunks } from '../chunkEngine';
import { openWorldAudio } from '../openWorldAudio';
import type { OpenWorldPhysics } from '../openWorldPhysics';
import type { BreakParticleSystem } from './owParticles';

type Cell = [number, number, number];
const directions: Cell[] = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const outputs = new Set([B.LAMP, B.LAMP_ON, B.GATE, B.GATE_OPEN]);

export class WorldDevices {
  private crops = new Map<string, number>();
  private devices = new Map<string, Cell>();
  private pulses = new Map<string, number>();
  private burnCooldown = 0;
  private charges = new Map<string, number>();
  public cropAges() { return Array.from(this.crops.entries()); }
  public restoreCrops(ages: [string,number][]) {
    for (const [key,age] of ages) if (this.crops.has(key)) this.crops.set(key,age);
  }
  private tick = 0;
  track(key: string, block: B) {
    if (block === B.SEED) this.crops.set(key, 0);
    else this.crops.delete(key);
    if (outputs.has(block)) this.devices.set(key, key.split(',').map(Number) as Cell);
    else this.devices.delete(key);
    if (block === B.BUTTON_ON) this.pulses.set(key, 1.5);
    else this.pulses.delete(key);
    if (block !== B.TNT) this.charges.delete(key);
  }
  ignite(x: number, y: number, z: number) {
    const key = [x,y,z].join(',');
    if (this.charges.has(key)) return;
    this.charges.set(key, 3);
    openWorldAudio.playHit('stone', {x,y,z});
  }
  private powered(world: OpenWorldChunks, start: Cell, player: Vector3) {
    const queue = [start], seen = new Set<string>();
    for (let i = 0; i < queue.length && i < 128; i++) {
      const [x,y,z] = queue[i];
      for (const [dx,dy,dz] of directions) {
        const cell: Cell = [x+dx,y+dy,z+dz];
        const block = world.getBlock(...cell);
        if (block === B.SWITCH_ON || block === B.BUTTON_ON) return true;
        if (block === B.PRESSURE && Math.abs(player.x-cell[0]) <= .5 && Math.abs(player.z-cell[2]) <= .5 &&
            Math.abs(player.y-cell[1]-.5) < .1) return true;
        if (block !== B.WIRE) continue;
        const key = cell.join(',');
        if (!seen.has(key)) { seen.add(key); queue.push(cell); }
      }
    }
    return false;
  }
  update(world: OpenWorldChunks, dt: number, player: Vector3, physics: OpenWorldPhysics, particles: BreakParticleSystem, damage: (amount: number) => void, sneaking = false) {
    this.tick += dt;
    if (this.tick < .25) return;
    const step = this.tick;
    this.tick = 0;
    for (const [key, elapsed] of this.crops) {
      const [x,y,z] = key.split(',').map(Number);
      if (!world.isChunkLoadedAtWorld(x,z)) continue;
      const watered = directions.some(([dx,,dz]) => world.isLiquid(x+dx,y-1,z+dz));
      const age = elapsed + step * (watered ? 2 : 1);
      if (age >= 60) world.setBlock(x,y,z,B.WHEAT,true,0,false);
      else this.crops.set(key, age);
    }
    this.burnCooldown -= step;
    if (!sneaking && this.burnCooldown <= 0 && world.getBlockAtWorld(player.x, player.y - .08, player.z) === B.MAGMA) {
      this.burnCooldown = 1;
      damage(3);
    }
    for (const [key, time] of this.pulses) {
      const [x,y,z] = key.split(',').map(Number);
      if (!world.isChunkLoadedAtWorld(x,z)) continue;
      if (time <= step) world.setBlock(x,y,z,B.BUTTON,true,0,false);
      else this.pulses.set(key, time-step);
    }
    for (const cell of this.devices.values()) {
      const [x,y,z] = cell;
      if (!world.isChunkLoadedAtWorld(x,z)) continue;
      const current = world.getBlock(x,y,z);
      const on = this.powered(world, cell, player);
      const gate = current === B.GATE || current === B.GATE_OPEN;
      if (gate && !on && Math.abs(player.x-x)<.8 && Math.abs(player.z-z)<.8 && player.y<y+.5 && player.y>y-2.25) continue;
      const next = gate ? (on ? B.GATE_OPEN : B.GATE) : (on ? B.LAMP_ON : B.LAMP);
      if (current !== next) {
        world.setBlock(x,y,z,next,true,0,false);
        if (gate) physics.notifyBlockChanged(world,x,y,z,!on);
      }
    }
    for (const [key, remaining] of this.charges) {
      const [x,y,z] = key.split(',').map(Number);
      if (!world.isChunkLoadedAtWorld(x,z)) continue;
      if (remaining > step) {
        this.charges.set(key, remaining-step);
        particles.spawn(x,y+.6,z,B.GLOWSTONE,3,world.atlas);
        continue;
      }
      this.charges.delete(key);
      if (world.getBlock(x,y,z) !== B.TNT) continue;
      openWorldAudio.playBreak('stone',{x,y,z});
      particles.spawn(x,y,z,B.TNT,36,world.atlas);
      for (let dx=-2; dx<=2; dx++) for (let dy=-2; dy<=2; dy++) for (let dz=-2; dz<=2; dz++) {
        if (dx*dx+dy*dy+dz*dz>6) continue;
        const bx=x+dx, by=y+dy, bz=z+dz;
        const b=world.getBlock(bx,by,bz);
        if (b===B.AIR || b===B.WATER || b===B.OBSIDIAN || OW_BLOCK_META[b]?.unbreakable) continue;
        if (b===B.TNT && (dx || dy || dz)) { this.ignite(bx,by,bz); continue; }
        if (world.setBlock(bx,by,bz,B.AIR,true,0,false)) physics.notifyBlockChanged(world,bx,by,bz,false);
      }
      const d = Math.hypot(player.x-x, player.y-y, player.z-z);
      if (d < 5) damage(Math.ceil((5-d)*3));
    }
  }
}
