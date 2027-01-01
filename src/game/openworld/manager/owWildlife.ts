import * as THREE from 'three';
import { OWBlock as B, type OWSlotItem } from '../blocks';
import { OpenWorldChunks, WORLD_HEIGHT } from '../chunkEngine';
import { openWorldAudio } from '../openWorldAudio';

type Species = 'saltador' | 'brasa' | 'listrado' | 'mercador';
type Animal = {
  species: Species; pos: THREE.Vector3; heading: number; turn: number; hp: number;
  hurt: number; attack: number; fed: number; young: number; phase: number;
};
const LIMIT = 16;
const ray = new THREE.Ray();
const point = new THREE.Vector3();
const bounds = new THREE.Box3();

// Animated cuboids share one draw call across the whole population.
export class Wildlife {
  private animals: Animal[] = [];
  private parts = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), LIMIT * 16);
  private transform = new THREE.Object3D();
  private color = new THREE.Color();
  private merchant?: THREE.Vector3;
  private stallTimer = 0;
  private spawnTime = 0;
  private cooldown = 0;
  constructor(group: THREE.Group) {
    this.parts.frustumCulled = false;
    this.parts.count = 0;
    group.add(this.parts);
  }
  dispose() {
    this.parts.removeFromParent();
    this.parts.geometry.dispose();
    this.parts.material.dispose();
    this.parts.dispose();
  }
  private add(species: Species, pos: THREE.Vector3, young = 0) {
    this.animals.push({ species, pos, young, hp: species === 'brasa' ? 12 : 5,
      heading: Math.random() * Math.PI * 2, turn: 2, hurt: 0, attack: 0, fed: 0, phase: 0 });
  }
  private spawn(world: OpenWorldChunks, player: THREE.Vector3, dark: boolean) {
    for (let trial = 0; trial < 10; trial++) {
      const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 16;
      const x = Math.round(player.x + Math.cos(a) * r), z = Math.round(player.z + Math.sin(a) * r);
      if (!world.isChunkLoadedAtWorld(x, z)) continue;
      for (let y = Math.min(WORLD_HEIGHT - 3, Math.round(player.y) + 5); y >= Math.max(1, player.y - 8); y--) {
        const b = world.getBlock(x, y, z);
        if (!dark && b === B.WATER && world.getBlock(x, y - 1, z) === B.WATER) {
          this.add('listrado', new THREE.Vector3(x, y - 0.7, z));
          return;
        }
        if (!world.isSolid(x, y, z)) continue;
        if (world.isSolid(x, y + 1, z) || world.isSolid(x, y + 2, z) || world.isLiquid(x, y + 1, z)) break;
        if (dark && world.isLiquid(x, y + 2, z)) break;
        if (!dark && b !== B.GRASS && b !== B.SNOW_GRASS && b !== B.SAND) break;
        this.add(dark ? 'brasa' : 'saltador', new THREE.Vector3(x, y + 0.5, z));
        return;
      }
    }
  }
  target(origin: THREE.Vector3, dir: THREE.Vector3, distance: number) {
    ray.set(origin, dir);
    let nearest: Animal | undefined;
    let limit = Math.min(3.6, distance);
    for (const a of this.animals) {
      const r = a.young > 0 ? 0.27 : 0.43;
      bounds.min.copy(a.pos).addScalar(-r);
      bounds.min.y = a.pos.y;
      bounds.max.copy(a.pos).addScalar(r);
      bounds.max.y += a.species === 'listrado' ? 0 : r * 1.6;
      if (ray.intersectBox(bounds, point) && point.distanceTo(origin) < limit) {
        limit = point.distanceTo(origin);
        nearest = a;
      }
    }
    return nearest;
  }
  catchFish(origin: THREE.Vector3, dir: THREE.Vector3, maxDistance: number) {
    ray.set(origin,dir);
    const i = this.animals.findIndex(a => a.species === 'listrado' && origin.distanceTo(a.pos) <= maxDistance &&
      ray.distanceSqToPoint(a.pos) < 1.5);
    if (i < 0) return false;
    this.animals.splice(i,1);
    openWorldAudio.playSplash();
    return true;
  }
  feed(a: Animal, item: OWSlotItem | null) {
    if (a.species !== 'saltador' || a.young > 0 || a.fed > 0 || item?.id !== 'ow_apple') return false;
    a.fed = 30;
    const mate = this.animals.find(b => b !== a && b.fed > 0 && b.pos.distanceTo(a.pos) < 6);
    if (mate && this.animals.length < LIMIT - 4) {
      this.add('saltador', a.pos.clone(), 90);
      mate.fed = a.fed = 0;
    }
    openWorldAudio.playPlace('grass', a.pos);
    return true;
  }
  strike(a: Animal, item: OWSlotItem | null, creative: boolean) {
    if (this.cooldown > 0) return false;
    this.cooldown = 0.37;
    a.hurt = 0.32;
    if (item?.enchanted) a.hp -= 2;
    a.hp -= creative ? 20 : item?.tool === 'sword' ? 3 + (item.tier ?? 1) : item?.tool === 'axe' ? 3 : 1;
    openWorldAudio.playHit(a.species === 'brasa' ? 'stone' : 'wood', a.pos);
    if (a.hp <= 0) this.animals.splice(this.animals.indexOf(a), 1);
    return true;
  }
  update(dt: number, world: OpenWorldChunks, player: THREE.Vector3, dark: boolean, survival: boolean, damage: (amount: number) => void) {
    this.cooldown -= dt;
    if ((this.spawnTime -= dt) <= 0 && this.animals.length < (dark ? LIMIT : LIMIT - 4)) {
      this.spawnTime = 1.6;
      this.spawn(world, player, dark);
    }
    this.parts.count = 0;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i], p = a.pos;
      const d = player.distanceTo(p), hostile = a.species === 'brasa', fish = a.species === 'listrado';
      if (d > 42 || !world.isChunkLoadedAtWorld(p.x, p.z) || (hostile && !dark)) {
        this.animals.splice(i, 1);
        continue;
      }
      a.attack -= dt; a.hurt -= dt; a.fed -= dt; a.young -= dt;
      const chase = hostile && survival && d < 16;
      if (chase || a.hurt > 0) {
        a.heading = Math.atan2(player.x - p.x, player.z - p.z) + (a.hurt > 0 ? Math.PI : 0);
      } else if ((a.turn -= dt) <= 0) {
        a.turn = 1 + Math.random() * 4;
        a.heading += Math.random() * 3 - 1.5;
      }
      if (chase && d < 1.5 && a.attack <= 0) {
        const eye = point.copy(p); eye.y += 0.65;
        const direction = ray.direction.copy(player); direction.y += 0.65;
        direction.sub(eye).normalize();
        if (!world.raycast(eye, direction, d)) { damage(2); a.attack = 1.5; }
      }
      const step = dt * (a.hurt > 0 ? 3 : chase ? (d < 1 ? 0 : 2.2) : 0.85);
      const x = p.x + Math.sin(a.heading) * step, z = p.z + Math.cos(a.heading) * step;
      const bx = Math.round(x), bz = Math.round(z);
      if (fish) {
        if (world.isLiquid(bx, Math.round(p.y), bz)) p.set(x, p.y, z);
        else a.heading += Math.PI;
        if (!world.isLiquid(Math.round(p.x), Math.round(p.y), Math.round(p.z))) { this.animals.splice(i, 1); continue; }
      } else {
        let y = Math.floor(p.y);
        if (world.isSolid(bx, y + 1, bz) && !world.isSolid(Math.round(p.x), y + 2, Math.round(p.z))) y++;
        else if (!world.isSolid(bx, y, bz)) y--;
        if (!world.isSolid(bx, y, bz)) y--;
        if (world.isSolid(bx, y, bz) && !world.isSolid(bx, y + 1, bz) && !world.isLiquid(bx, y + 1, bz) && !world.isSolid(bx, y + 2, bz)) {
          p.set(x, y + 0.5, z);
        } else if (!world.isSolid(Math.round(p.x), Math.floor(p.y), Math.round(p.z))) {
          p.y -= dt * 5;
          if (p.y < 0) this.animals.splice(i, 1);
        } else a.heading += 1.7;
      }
      a.phase += step * 6;
      this.draw(a);
    }
    if ((this.stallTimer -= dt) <= 0) {
      this.stallTimer = 1;
      this.merchant = undefined;
      let nearest = 30;
      for (const chunk of world.chunks.values()) {
        if (Math.abs(chunk.cx * 16 + 8 - player.x) > 38 || Math.abs(chunk.cz * 16 + 8 - player.z) > 38) continue;
        const i = chunk.blocks.indexOf(B.MARKET);
        if (i < 0) continue;
        const stall = new THREE.Vector3(chunk.cx*16+(i&15),(i>>8)-.5,chunk.cz*16+((i>>4)&15)-1);
        if (stall.distanceTo(player) < nearest) { this.merchant = stall; nearest = stall.distanceTo(player); }
      }
    }
    if (this.merchant) {
      const pos = this.merchant;
      this.draw({ species:'mercador', pos, heading:Math.atan2(player.x-pos.x, player.z-pos.z),
        attack:0, turn:0, hp:1, hurt:0, fed:0, young:0, phase:0 });
    }
    this.parts.instanceMatrix.needsUpdate = true;
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
  }
  private draw(a: Animal) {
    const c = Math.cos(a.heading), s = Math.sin(a.heading), size = a.young > 0 ? 0.55 : 1;
    const stride = Math.sin(a.phase);
    const box = (x: number, y: number, z: number, w: number, h: number, l: number, color: number) => {
      const obj = this.transform;
      obj.position.set(a.pos.x + (x*c+z*s)*size, a.pos.y + y*size, a.pos.z + (z*c-x*s)*size);
      obj.rotation.y = a.heading;
      obj.scale.set(w*size, h*size, l*size);
      obj.updateMatrix();
      const i = this.parts.count++;
      this.parts.setMatrixAt(i, obj.matrix);
      this.parts.setColorAt(i, this.color.setHex(a.hurt > 0.12 ? 0xff6853 : color));
    };
    if (a.species === 'mercador') {
      box(0,.65,0,.64,1.16,.49,0x246a71);
      box(0,1.39,0,.57,.54,.52,0xc68c62);
      box(0,1.69,0,.92,.12,.85,0xce913e);
      box(0,1.8,0,.57,.18,.52,0x936528);
      box(0,.68,0,.65,.14,.51,0x55322b);
      for (const side of [-1,1]) {
        box(.13*side,1.42,.27,.07,.09,.04,0x281929);
        box(.39*side,.94,0,.16,.58,.24,0x32838a);
      }
      return;
    }
    if (a.species === 'listrado') {
      box(0,.2,0,.22,.29,.58,0x29b7be);
      box(0,.2,-.06,.23,.3,.1,0xffcc55);
      box(stride*.08,.2,-.38,.08,.36,.2,0xe89a32);
      for (const side of [-1,1]) box(.11*side,.25,.18,.04,.05,.05,0x131635);
      return;
    }
    const hostile = a.species === 'brasa', coat = hostile ? 0x393142 : 0xbe6b39;
    const bounce = Math.abs(stride)*.055;
    box(0,.42+bounce,0,.58,.46,.8,coat);
    box(0,.62+bounce,.34,.52,.44,.45,hostile ? 0x574457 : 0xe39656);
    box(0,.54+bounce,.59,.28,.15,.12,hostile ? 0x201926 : 0xffe5ba);
    box(0,.52,-.44,.24,.24,.23,a.fed > 0 ? 0xf56765 : hostile ? 0xff7639 : 0xffefd2);
    for (const side of [-1,1]) {
      box(side*.16,.92+bounce,.27,.12,hostile ? .21 : .38,.13,hostile ? 0xf69242 : 0x834927);
      box(side*.16,.7+bounce,.57,.09,.09,.04,hostile ? 0xffba41 : 0x171324);
      for (const end of [-1,1]) box(side*.19,.15,end*.26+stride*.09*side*end,.16,.3,.18,coat);
    }
  }
}
