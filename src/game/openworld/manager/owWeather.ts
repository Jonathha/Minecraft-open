import * as THREE from 'three';
import { OWBlock, OW_BLOCK_META } from '../blocks';
import { OpenWorldChunks, WORLD_HEIGHT, chunkKey } from '../chunkEngine';
import { waterSurfaceHeight } from '../chunk/chunkBuffers';
import { openWorldAudio } from '../openWorldAudio';
import { hash2D } from '../seedRng';
import type { AtmosphereParts } from './owAtmosphereBuilders';
import { OW_CLOUD_HEIGHT } from './owCloudMesh';
import {
  buildLightningGeometry,
  createLightningMaterial,
  createPrecipitationMaterial,
  createWeatherTextures,
  getColumnWeatherProfile,
  type PrecipitationKind,
  type WeatherTextures,
} from './owWeatherVisuals';

const RADIUS = 10; // Fancy Minecraft Java Edition radius (±10 blocks)
const GRID = RADIUS * 2 + 1; // 21x21 = 441 columns
const COLUMN_COUNT = GRID * GRID;
const VERTS_PER_COLUMN = 12; // 2 perpendicular crossed quads = 4 triangles = 12 vertices
const MAX_RIPPLES = 48;
const MAX_SPLASHES = 64;
const MAX_WISPS = 36;

const _rainSkyZenith = new THREE.Color(0x526474);
const _rainSkyHorizon = new THREE.Color(0x7c8e9c);
const _thunderSkyZenith = new THREE.Color(0x232c36);
const _thunderSkyHorizon = new THREE.Color(0x3a4552);
const _snowSkyZenith = new THREE.Color(0x8fa6ba);
const _snowSkyHorizon = new THREE.Color(0xc4d4e2);
const _snowStormHorizon = new THREE.Color(0x9fb2c2);
const _cloudRain = new THREE.Color(0x62707c);
const _cloudThunder = new THREE.Color(0x343f4a);
const _cloudSnow = new THREE.Color(0xc7d5e0);
const _flashColor = new THREE.Color(0xcfe4ff);
const _rainTintDay = new THREE.Color(0xcde2ff);
const _rainTintNight = new THREE.Color(0x3c4f66);
const _snowTintDay = new THREE.Color(0xf8fcff);
const _snowTintNight = new THREE.Color(0x7c92ad);
const _tmpZenith = new THREE.Color();
const _tmpHorizon = new THREE.Color();
const _tmpCloud = new THREE.Color();

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _vec3 = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

interface RippleState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  maxScale: number;
}

interface SplashState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  groundY: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

interface WispState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  age: number;
  life: number;
  size: number;
}

interface ColumnBuffers {
  pos: Float32Array;
  uv: Float32Array;
  seed: Float32Array;
  bottom: Float32Array;
  split: Float32Array;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  count: number;
}

function makeColumnLayer(
  texture: THREE.Texture,
  mode: 'rain' | 'snow',
  order: number
): ColumnBuffers {
  const maxVerts = COLUMN_COUNT * VERTS_PER_COLUMN;
  const pos = new Float32Array(maxVerts * 3);
  const uv = new Float32Array(maxVerts * 2);
  const seed = new Float32Array(maxVerts);
  const bottom = new Float32Array(maxVerts);
  const split = new Float32Array(maxVerts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aBottomY', new THREE.BufferAttribute(bottom, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSplitY', new THREE.BufferAttribute(split, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = createPrecipitationMaterial(texture, mode, RADIUS);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  return { pos, uv, seed, bottom, split, geo, mat, mesh, count: 0 };
}

function isRainBlocker(block: OWBlock): boolean {
  if (block === OWBlock.AIR) return false;
  if (block === OWBlock.WATER) return true;
  return Boolean(OW_BLOCK_META[block]?.solid);
}

export class LocalWeather {
  private textures: WeatherTextures;
  private rainLayer: ColumnBuffers;
  private snowLayer: ColumnBuffers;

  private rippleGeo: THREE.PlaneGeometry;
  private rippleMat: THREE.MeshBasicMaterial;
  private ripplesMesh: THREE.InstancedMesh;
  private ripples: RippleState[] = Array.from({ length: MAX_RIPPLES }, () => ({
    active: false, x: 0, y: 0, z: 0, age: 0, life: 0.5, maxScale: 0.5,
  }));

  private splashGeo: THREE.PlaneGeometry;
  private splashMat: THREE.MeshBasicMaterial;
  private splashesMesh: THREE.InstancedMesh;
  private splashes: SplashState[] = Array.from({ length: MAX_SPLASHES }, () => ({
    active: false, x: 0, y: 0, z: 0, groundY: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.3, size: 0.1,
  }));

  private wispGeo: THREE.PlaneGeometry;
  private wispMat: THREE.MeshBasicMaterial;
  private wispsMesh: THREE.InstancedMesh;
  private wisps: WispState[] = Array.from({ length: MAX_WISPS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, phase: 0, age: 0, life: 2.2, size: 0.16,
  }));

  private lightningMat: THREE.ShaderMaterial;
  private lightningMesh: THREE.Mesh;
  private lightningAge = 99;
  private lightningLife = 0.44;
  private nextStrikeIn = 4.5;
  private strikeCount = 0;

  // Per-column cached metadata around (originX, originZ)
  private surfaceY = new Float32Array(COLUMN_COUNT);
  private surfaceKind = new Uint8Array(COLUMN_COUNT); // 0=none, 1=solid, 2=water
  private isOpenWater = new Uint8Array(COLUMN_COUNT); // 1 when all 8 horizontal neighbors are water
  private colKind: PrecipitationKind[] = new Array(COLUMN_COUNT).fill('none');
  private colSnowLine = new Float32Array(COLUMN_COUNT);
  private colSeed = new Float32Array(COLUMN_COUNT);
  private centerX = Number.NaN;
  private centerZ = Number.NaN;
  private originX = 0;
  private originZ = 0;
  private lastRegion: string = '';

  // Smooth weather state (0..1) matching Minecraft's rainLevel / thunderLevel ramps
  private rainLevel = 0;
  private thunderLevel = 0;
  private snowBlend = 0;
  private cloudClear = 0;
  private playerKind: PrecipitationKind = 'none';
  private centerSnowLineY = 50;
  private aboveClouds = false;
  private covered = false;
  private elapsed = 0;
  private refresh = 0;
  private spawnAccum = 0;

  // Preserved dynamic light rig for held torch / nearby emissive blocks
  private lights = Array.from({ length: 3 }, () => new THREE.PointLight(0xffc878, 0, 8, 1.5));
  private carryingLight = false;
  private torchActive = false;
  private torchPos = new THREE.Vector3();

  constructor(group: THREE.Group) {
    this.textures = createWeatherTextures();
    this.rainLayer = makeColumnLayer(this.textures.rain, 'rain', 4);
    this.snowLayer = makeColumnLayer(this.textures.snow, 'snow', 5);

    this.rippleGeo = new THREE.PlaneGeometry(1, 1);
    this.rippleGeo.rotateX(-Math.PI / 2);
    this.rippleMat = new THREE.MeshBasicMaterial({
      map: this.textures.ripple,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.ripplesMesh = new THREE.InstancedMesh(this.rippleGeo, this.rippleMat, MAX_RIPPLES);
    this.ripplesMesh.count = 0;
    this.ripplesMesh.frustumCulled = false;
    this.ripplesMesh.renderOrder = 3;

    this.splashGeo = new THREE.PlaneGeometry(1, 1);
    this.splashMat = new THREE.MeshBasicMaterial({
      map: this.textures.splash,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.85,
    });
    this.splashesMesh = new THREE.InstancedMesh(this.splashGeo, this.splashMat, MAX_SPLASHES);
    this.splashesMesh.count = 0;
    this.splashesMesh.frustumCulled = false;
    this.splashesMesh.renderOrder = 6;

    this.wispGeo = new THREE.PlaneGeometry(1, 1);
    this.wispMat = new THREE.MeshBasicMaterial({
      map: this.textures.splash,
      color: 0xf4f9ff,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.48,
    });
    this.wispsMesh = new THREE.InstancedMesh(this.wispGeo, this.wispMat, MAX_WISPS);
    this.wispsMesh.count = 0;
    this.wispsMesh.frustumCulled = false;
    this.wispsMesh.renderOrder = 5;

    this.lightningMat = createLightningMaterial();
    this.lightningMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.lightningMat);
    this.lightningMesh.frustumCulled = false;
    this.lightningMesh.renderOrder = 7;
    this.lightningMesh.visible = false;

    group.add(
      this.rainLayer.mesh,
      this.snowLayer.mesh,
      this.ripplesMesh,
      this.splashesMesh,
      this.wispsMesh,
      this.lightningMesh,
      ...this.lights
    );
  }

  public dispose() {
    for (const tex of [this.textures.rain, this.textures.snow, this.textures.ripple, this.textures.splash]) {
      tex.dispose();
    }
    for (const layer of [this.rainLayer, this.snowLayer]) {
      layer.geo.dispose();
      layer.mat.dispose();
      layer.mesh.removeFromParent();
    }
    for (const mesh of [this.ripplesMesh, this.splashesMesh, this.wispsMesh, this.lightningMesh]) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    this.rippleMat.dispose();
    this.splashMat.dispose();
    this.wispMat.dispose();
    this.lightningMat.dispose();
    for (const light of this.lights) {
      light.removeFromParent();
      light.dispose();
    }
  }

  private nearbyLights(world: OpenWorldChunks, player: THREE.Vector3) {
    const nearest: { d: number; x: number; y: number; z: number }[] = [];
    if (this.carryingLight) nearest.push({ d: -1, x: player.x, y: player.y + 1, z: player.z });
    const cx = Math.floor(player.x / 16);
    const cz = Math.floor(player.z / 16);
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        const blocks = world.chunks.get(chunkKey(x, z))?.blocks;
        if (!blocks) continue;
        for (const source of [OWBlock.GLOWSTONE, OWBlock.TORCH, OWBlock.LAMP_ON, OWBlock.SWITCH_ON]) {
          for (let i = blocks.indexOf(source); i >= 0; i = blocks.indexOf(source, i + 1)) {
            const wx = x * 16 + (i & 15);
            const wz = z * 16 + ((i >> 4) & 15);
            const y = i >> 8;
            const d = (wx - player.x) ** 2 + (y - player.y) ** 2 + (wz - player.z) ** 2;
            if (d > 256 || (nearest.length === 3 && nearest[2].d <= d)) continue;
            nearest.push({ d, x: wx, y, z: wz });
            nearest.sort((a, b) => a.d - b.d);
            if (nearest.length > 3) nearest.pop();
          }
        }
      }
    }
    this.lights.forEach((light, i) => {
      const cell = nearest[i];
      light.intensity = cell ? 13 : 0;
      if (cell) light.position.set(cell.x, cell.y, cell.z);
    });
    if (nearest[0]) {
      this.torchActive = true;
      this.torchPos.set(nearest[0].x, nearest[0].y, nearest[0].z);
    } else {
      this.torchActive = false;
    }
  }

  private pushColumn(
    layer: ColumnBuffers,
    wx: number,
    wz: number,
    bottomY: number,
    topY: number,
    halfWidth: number,
    tileSpanY: number,
    seedVal: number,
    surfaceBottomY: number,
    splitY: number
  ) {
    if (topY <= bottomY + 0.1) return;
    let vi = layer.count;
    const vBottom = bottomY / tileSpanY;
    const vTop = topY / tileSpanY;

    // Two perpendicular diagonal vertical quads centered at (wx, wz) matching MC's crossed column layout.
    const diag = halfWidth * Math.SQRT1_2;
    const quads = [
      [-diag, -diag, diag, diag],
      [-diag, diag, diag, -diag],
    ];
    for (let q = 0; q < 2; q++) {
      const [ox0, oz0, ox1, oz1] = quads[q];
      const x0 = wx + ox0, z0 = wz + oz0;
      const x1 = wx + ox1, z1 = wz + oz1;
      const p = layer.pos;
      const u = layer.uv;
      const s = layer.seed;
      const b = layer.bottom;
      const sp = layer.split;

      const write = (x: number, y: number, z: number, uu: number, vv: number) => {
        p[vi * 3] = x; p[vi * 3 + 1] = y; p[vi * 3 + 2] = z;
        u[vi * 2] = uu; u[vi * 2 + 1] = vv;
        s[vi] = seedVal;
        b[vi] = surfaceBottomY;
        sp[vi] = splitY;
        vi++;
      };

      // Triangle 1
      write(x0, bottomY, z0, 0, vBottom);
      write(x1, bottomY, z1, 1, vBottom);
      write(x1, topY, z1, 1, vTop);
      // Triangle 2
      write(x0, bottomY, z0, 0, vBottom);
      write(x1, topY, z1, 1, vTop);
      write(x0, topY, z0, 0, vTop);
    }
    layer.count = vi;
  }

  private rebuildColumns(world: OpenWorldChunks, pos: THREE.Vector3, region: 'home' | 'frost' | 'geode') {
    this.centerX = Math.floor(pos.x + 0.5);
    this.centerZ = Math.floor(pos.z + 0.5);
    this.originX = this.centerX - RADIUS;
    this.originZ = this.centerZ - RADIUS;
    this.lastRegion = region;

    this.rainLayer.count = 0;
    this.snowLayer.count = 0;
    const worldSeed = Number(world.sampler.seed & 65535n);
    const eyeY = pos.y + 1.5;

    for (let dz = 0; dz < GRID; dz++) {
      const wz = this.originZ + dz;
      const relZ = wz - this.centerZ;
      for (let dx = 0; dx < GRID; dx++) {
        const wx = this.originX + dx;
        const relX = wx - this.centerX;
        const idx = dz * GRID + dx;
        if (relX * relX + relZ * relZ > (RADIUS + 0.5) * (RADIUS + 0.5)) {
          this.colKind[idx] = 'none';
          this.surfaceKind[idx] = 0;
          this.colSnowLine[idx] = 9999;
          continue;
        }

        let topY = WORLD_HEIGHT - 1;
        let topBlock = OWBlock.AIR;
        while (topY > 0) {
          const b = world.getBlock(wx, topY, wz);
          if (isRainBlocker(b)) {
            topBlock = b;
            break;
          }
          topY--;
        }

        const isWater = topBlock === OWBlock.WATER;
        const hitY = isWater
          ? topY - 0.5 + waterSurfaceHeight(world.getWaterLevel(wx, topY, wz)) + 0.005
          : topY + 0.5;
        this.surfaceY[idx] = hitY;
        this.surfaceKind[idx] = topBlock === OWBlock.AIR ? 0 : isWater ? 2 : 1;
        let openWater = isWater;
        if (openWater) {
          outer: for (let oz = -1; oz <= 1; oz++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oz === 0) continue;
              if (world.getBlock(wx + ox, topY, wz + oz) !== OWBlock.WATER) {
                openWater = false;
                break outer;
              }
            }
          }
        }
        this.isOpenWater[idx] = openWater ? 1 : 0;

        // Skip unloaded/void columns so precipitation never drops into empty chunks.
        if (topBlock === OWBlock.AIR) {
          this.colKind[idx] = 'none';
          this.colSnowLine[idx] = 9999;
          continue;
        }

        const profile = getColumnWeatherProfile(world.sampler, wx, wz, topY, region);
        this.colKind[idx] = profile.precipitation;
        this.colSnowLine[idx] = profile.snowLineY;
        const seedVal = hash2D(wx, wz, worldSeed ^ 0x3a9b);
        this.colSeed[idx] = seedVal;

        if (profile.precipitation === 'none') continue;
        // Flush exactly at hitY; cap strictly at OW_CLOUD_HEIGHT (weather ends at cloud deck).
        const bottomY = hitY;
        const topCap = Math.min(OW_CLOUD_HEIGHT, Math.max(pos.y + 24, hitY + 14));
        if (topCap <= bottomY + 0.1) continue;

        const splitY = profile.snowLineY;
        if (profile.isPureSnow) {
          // Pure snow biome/altitude: snow falls straight to the ground surface.
          this.pushColumn(this.snowLayer, wx, wz, bottomY, topCap, 0.44, 8.5, seedVal, bottomY, -9999);
        } else {
          // Dual-zone column matching high-altitude MC sky: rain below snowLineY, snow above!
          const rainTop = Math.min(topCap, splitY + 1.6);
          if (rainTop > bottomY + 0.1) {
            this.pushColumn(this.rainLayer, wx, wz, bottomY, rainTop, 0.48, 7.5, seedVal, bottomY, splitY);
          }
          const snowBottom = Math.max(bottomY, splitY - 1.6);
          if (topCap > snowBottom + 0.1) {
            this.pushColumn(this.snowLayer, wx, wz, snowBottom, topCap, 0.44, 8.5, seedVal, bottomY, splitY);
          }
        }
      }
    }

    // Shelter check: player is sheltered if center column or majority of immediate 3x3 roof is above eyes.
    let roofHits = 0;
    let centerCovered = false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = (RADIUS + dz) * GRID + (RADIUS + dx);
        if (this.surfaceY[idx] > pos.y + 1.45) {
          roofHits++;
          if (dx === 0 && dz === 0) centerCovered = true;
        }
      }
    }
    this.covered = centerCovered || roofHits >= 5;
    const cIdx = RADIUS * GRID + RADIUS;
    const baseKind = this.colKind[cIdx];
    this.centerSnowLineY = this.colSnowLine[cIdx];
    this.aboveClouds = eyeY >= OW_CLOUD_HEIGHT + 0.5;
    if (baseKind === 'none' || this.aboveClouds) {
      this.playerKind = 'none';
    } else if (baseKind === 'snow' || eyeY >= this.centerSnowLineY) {
      this.playerKind = 'snow';
    } else {
      this.playerKind = 'rain';
    }

    for (const layer of [this.rainLayer, this.snowLayer]) {
      layer.geo.setDrawRange(0, layer.count);
      (layer.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (layer.geo.getAttribute('uv') as THREE.BufferAttribute).needsUpdate = true;
      (layer.geo.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true;
      (layer.geo.getAttribute('aBottomY') as THREE.BufferAttribute).needsUpdate = true;
      (layer.geo.getAttribute('aSplitY') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private spawnEffects(dt: number, pos: THREE.Vector3) {
    if (this.rainLevel < 0.12) return;
    this.spawnAccum += dt * (28 + this.rainLevel * 60 + this.thunderLevel * 40);
    const tries = Math.min(24, Math.floor(this.spawnAccum));
    this.spawnAccum -= tries;

    for (let t = 0; t < tries; t++) {
      const idx = Math.floor(Math.random() * COLUMN_COUNT);
      const kind = this.colKind[idx];
      if (kind === 'none') continue;
      const sKind = this.surfaceKind[idx];
      if (sKind === 0) continue;

      const colX = this.originX + (idx % GRID);
      const colZ = this.originZ + Math.floor(idx / GRID);
      const sy = this.surfaceY[idx];

      if (kind === 'rain' && sKind === 2) {
        const open = this.isOpenWater[idx] === 1;
        const spread = open ? 0.52 : 0.28;
        const wx = colX + (Math.random() - 0.5) * spread;
        const wz = colZ + (Math.random() - 0.5) * spread;
        if ((wx - pos.x) ** 2 + (wz - pos.z) ** 2 > 105) continue;
        const slot = this.ripples.find((r) => !r.active);
        if (slot) {
          slot.active = true;
          slot.x = wx;
          slot.y = sy + 0.025;
          slot.z = wz;
          slot.age = 0;
          slot.life = 0.48 + Math.random() * 0.25;
          // Shoreline ripples stay small enough (radius <= 0.21 + offset <= 0.14 < 0.5) never to clip into land.
          slot.maxScale = open
            ? 0.44 + Math.random() * 0.22 + this.thunderLevel * 0.08
            : 0.30 + Math.random() * 0.12;
        }
      } else if (kind === 'rain' && sKind === 1) {
        const wx = colX + (Math.random() - 0.5) * 0.72;
        const wz = colZ + (Math.random() - 0.5) * 0.72;
        if ((wx - pos.x) ** 2 + (wz - pos.z) ** 2 > 105) continue;
        const slot = this.splashes.find((s) => !s.active);
        if (slot) {
          slot.active = true;
          slot.x = wx;
          slot.y = sy + 0.045;
          slot.z = wz;
          slot.groundY = sy + 0.02;
          const angle = Math.random() * Math.PI * 2;
          const spd = 0.28 + Math.random() * 0.45;
          slot.vx = Math.cos(angle) * spd;
          slot.vy = 1.35 + Math.random() * 0.95;
          slot.vz = Math.sin(angle) * spd;
          slot.age = 0;
          slot.life = 0.2 + Math.random() * 0.14;
          slot.size = 0.075 + Math.random() * 0.045;
        }
      } else if (kind === 'snow' && Math.random() < 0.38) {
        const wx = colX + (Math.random() - 0.5) * 0.72;
        const wz = colZ + (Math.random() - 0.5) * 0.72;
        if ((wx - pos.x) ** 2 + (wz - pos.z) ** 2 > 105) continue;
        const slot = this.wisps.find((w) => !w.active);
        if (slot) {
          slot.active = true;
          slot.x = wx;
          slot.y = sy + 0.25 + Math.random() * 1.5;
          slot.z = wz;
          slot.vx = 0.6 + Math.random() * 0.55 + this.thunderLevel * 0.6;
          slot.vy = -0.15 + Math.random() * 0.2;
          slot.vz = 0.2 + (Math.random() - 0.5) * 0.45;
          slot.phase = Math.random() * Math.PI * 2;
          slot.age = 0;
          slot.life = 1.5 + Math.random() * 1.2;
          slot.size = 0.095 + Math.random() * 0.085;
        }
      }
    }
  }

  private isInsideBlocker(world: OpenWorldChunks, x: number, y: number, z: number): boolean {
    const bx = Math.floor(x + 0.5);
    const by = Math.floor(y + 0.5);
    const bz = Math.floor(z + 0.5);
    return isRainBlocker(world.getBlock(bx, by, bz));
  }

  private isUnderRoof(world: OpenWorldChunks, x: number, y: number, z: number): boolean {
    const bx = Math.floor(x + 0.5);
    const by = Math.floor(y + 0.5);
    const bz = Math.floor(z + 0.5);
    for (let ry = by + 1; ry < WORLD_HEIGHT; ry++) {
      if (isRainBlocker(world.getBlock(bx, ry, bz))) return true;
    }
    return false;
  }

  private stepInstances(dt: number, world: OpenWorldChunks, cameraPos?: THREE.Vector3) {
    // Water ripple rings (flat horizontal)
    let rCount = 0;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        continue;
      }
      const p = r.age / r.life;
      const sc = 0.08 + p * r.maxScale;
      _vec3.set(r.x, r.y, r.z);
      _quat.identity();
      _scale.set(sc, 1, sc);
      _mat4.compose(_vec3, _quat, _scale);
      this.ripplesMesh.setMatrixAt(rCount++, _mat4);
    }
    this.ripplesMesh.count = rCount;
    this.ripplesMesh.visible = rCount > 0;
    this.ripplesMesh.instanceMatrix.needsUpdate = true;

    // Face-aligned yaw billboard helper for splashes & snow wisps
    const camX = cameraPos?.x ?? this.centerX;
    const camZ = cameraPos?.z ?? this.centerZ;

    // Rain splash droplets (stop on groundY or any solid block/water)
    let sCount = 0;
    for (let i = 0; i < MAX_SPLASHES; i++) {
      const s = this.splashes[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      s.vy -= 14.0 * dt;
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      const nz = s.z + s.vz * dt;
      if ((s.vy < 0 && ny <= s.groundY) || this.isInsideBlocker(world, nx, ny, nz)) {
        s.active = false;
        continue;
      }
      s.x = nx; s.y = ny; s.z = nz;
      const fade = 1 - s.age / s.life;
      const sc = s.size * (0.45 + fade * 0.65);
      _vec3.set(s.x, s.y, s.z);
      _quat.setFromAxisAngle(_up, Math.atan2(camX - s.x, camZ - s.z));
      _scale.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _scale);
      this.splashesMesh.setMatrixAt(sCount++, _mat4);
    }
    this.splashesMesh.count = sCount;
    this.splashesMesh.visible = sCount > 0;
    this.splashesMesh.instanceMatrix.needsUpdate = true;

    // Blowing snow wisps (stop on solid blocks, water, or entering roofed interiors)
    let wCount = 0;
    for (let i = 0; i < MAX_WISPS; i++) {
      const w = this.wisps[i];
      if (!w.active) continue;
      w.age += dt;
      if (w.age >= w.life) {
        w.active = false;
        continue;
      }
      const nx = w.x + (w.vx + Math.sin(this.elapsed * 1.6 + w.phase) * 0.4) * dt;
      const ny = w.y + (w.vy + Math.cos(this.elapsed * 1.2 + w.phase) * 0.14) * dt;
      const nz = w.z + (w.vz + Math.cos(this.elapsed * 1.4 + w.phase) * 0.3) * dt;
      if (this.isInsideBlocker(world, nx, ny, nz) || this.isUnderRoof(world, nx, ny, nz)) {
        w.active = false;
        continue;
      }
      w.x = nx; w.y = ny; w.z = nz;
      const p = w.age / w.life;
      const env = Math.sin(p * Math.PI);
      const sc = w.size * Math.max(0.05, env);
      _vec3.set(w.x, w.y, w.z);
      _euler.set(0, Math.atan2(camX - w.x, camZ - w.z), w.phase + this.elapsed);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _scale);
      this.wispsMesh.setMatrixAt(wCount++, _mat4);
    }
    this.wispsMesh.count = wCount;
    this.wispsMesh.visible = wCount > 0;
    this.wispsMesh.instanceMatrix.needsUpdate = true;
  }

  private triggerLightning(world: OpenWorldChunks, pos: THREE.Vector3) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 16 + Math.random() * 34;
    const sx = Math.round(pos.x + Math.cos(angle) * dist);
    const sz = Math.round(pos.z + Math.sin(angle) * dist);

    let groundY = Math.max(1, Math.round(pos.y));
    let topY = OW_CLOUD_HEIGHT - 1;
    let found = WORLD_HEIGHT - 1;
    while (found > 0 && !isRainBlocker(world.getBlock(sx, found, sz))) found--;
    if (found > 0) groundY = found + 0.5;
    topY = Math.max(groundY + 26, OW_CLOUD_HEIGHT - 1);

    this.lightningMesh.geometry.dispose();
    this.lightningMesh.geometry = buildLightningGeometry(
      sx,
      groundY,
      sz,
      topY,
      (Number(world.sampler.seed & 0xffffn) + ++this.strikeCount * 7919) | 0
    );
    this.lightningMesh.visible = true;
    this.lightningAge = 0;
    this.lightningLife = 0.42;

    const pan = THREE.MathUtils.clamp(Math.cos(angle), -0.92, 0.92);
    openWorldAudio.thunder(dist, pan, this.covered);
  }

  private getFlashIntensity(): number {
    const t = this.lightningAge;
    if (t >= this.lightningLife) return 0;
    if (t < 0.065) return 1.0;
    if (t < 0.125) return 0.24;
    if (t < 0.21) return 0.88;
    return Math.max(0, 0.88 * Math.exp(-(t - 0.21) * 14));
  }

  public update(
    world: OpenWorldChunks,
    p: AtmosphereParts,
    pos: THREE.Vector3,
    dt: number,
    clock: number,
    _temperature: number,
    submerged: boolean,
    torch = false,
    scene?: THREE.Scene
  ) {
    this.elapsed += dt;
    const region = world.sampler.region;
    const period = Math.floor(clock * 6);
    const chance = hash2D(period, 17, Number(world.sampler.seed & 65535n));
    const isStormPeriod = chance < 0.34;
    const isThunderPeriod = chance < 0.11;

    // Smooth Minecraft-style rainLevel & thunderLevel transitions
    const rainTarget = isStormPeriod ? 1 : 0;
    const thunderTarget = isThunderPeriod ? 1 : 0;
    const rainRate = rainTarget > this.rainLevel ? 0.32 : 0.24;
    const thunderRate = thunderTarget > this.thunderLevel ? 0.26 : 0.2;
    this.rainLevel = THREE.MathUtils.clamp(this.rainLevel + Math.sign(rainTarget - this.rainLevel) * Math.min(Math.abs(rainTarget - this.rainLevel), dt * rainRate), 0, 1);
    this.thunderLevel = THREE.MathUtils.clamp(this.thunderLevel + Math.sign(thunderTarget - this.thunderLevel) * Math.min(Math.abs(thunderTarget - this.thunderLevel), dt * thunderRate), 0, 1);

    const eyeY = pos.y + 1.5;
    this.aboveClouds = eyeY >= OW_CLOUD_HEIGHT + 0.5;
    const movedCell =
      Math.floor(pos.x + 0.5) !== this.centerX ||
      Math.floor(pos.z + 0.5) !== this.centerZ;
    const needsRefresh = (this.refresh -= dt) <= 0 || movedCell || torch !== this.carryingLight || region !== this.lastRegion;

    if (needsRefresh) {
      this.carryingLight = torch;
      this.refresh = 0.25;
      this.nearbyLights(world, pos);
      if (this.rainLevel > 0.01) {
        this.rebuildColumns(world, pos, region);
      } else {
        const prof = getColumnWeatherProfile(world.sampler, Math.floor(pos.x), Math.floor(pos.z), Math.floor(pos.y), region);
        this.centerSnowLineY = prof.snowLineY;
        this.playerKind =
          prof.precipitation === 'none' || this.aboveClouds
            ? 'none'
            : prof.isPureSnow || eyeY >= prof.snowLineY
              ? 'snow'
              : 'rain';
        this.covered = false;
      }
      const audioActive = !submerged && !this.aboveClouds && this.rainLevel > 0.03 && this.playerKind !== 'none';
      if (audioActive) {
        // Smooth altitude audio blend across the sky's freezing layer [snowLineY-2.5 .. snowLineY+2.5]
        const altSnow = this.centerSnowLineY < -100
          ? 1
          : THREE.MathUtils.clamp((eyeY - (this.centerSnowLineY - 2.5)) / 5, 0, 1);
        const rainAmt = this.rainLevel * (1 - altSnow);
        const snowAmt = this.rainLevel * altSnow;
        openWorldAudio.weather(
          rainAmt > 0.04,
          this.covered,
          false,
          snowAmt,
          rainAmt,
          this.thunderLevel * (1 - altSnow * 0.65)
        );
      } else {
        openWorldAudio.weather(false, false, false, 0, 0, 0);
      }
    }
    if (torch) {
      this.lights[0].position.set(pos.x, pos.y + 1, pos.z);
      this.torchPos.set(pos.x, pos.y + 1, pos.z);
      this.torchActive = true;
    }

    // Advance lightning animation & schedule strikes only below clouds in rain zones
    this.lightningAge += dt;
    const canLightning = !submerged && !this.aboveClouds && this.playerKind === 'rain';
    const flash = !submerged && this.playerKind !== 'snow' && !this.aboveClouds ? this.getFlashIntensity() : 0;
    this.lightningMesh.visible = !submerged && !this.aboveClouds && this.playerKind !== 'snow' && flash > 0.02;
    this.lightningMat.uniforms.uOpacity.value = flash;

    if (canLightning && this.thunderLevel > 0.35) {
      this.nextStrikeIn -= dt;
      if (this.nextStrikeIn <= 0) {
        this.nextStrikeIn = 6.5 + Math.random() * 11.5;
        this.triggerLightning(world, pos);
      }
    }

    // Smooth altitude + biome snow blend (rain below freezing line -> frosty snow above!)
    const snowTarget = this.centerSnowLineY < -100
      ? 1
      : THREE.MathUtils.clamp((eyeY - (this.centerSnowLineY - 2.5)) / 5, 0, 1);
    this.snowBlend = THREE.MathUtils.damp(this.snowBlend, snowTarget, 2.5, dt);
    this.cloudClear = THREE.MathUtils.damp(this.cloudClear, this.aboveClouds ? 1 : 0, 2.8, dt);

    const active = !submerged && !this.aboveClouds && this.rainLevel > 0.01;
    this.rainLayer.mesh.visible = !submerged && this.rainLevel > 0.01 && this.rainLayer.count > 0;
    this.snowLayer.mesh.visible = !submerged && this.rainLevel > 0.01 && this.snowLayer.count > 0;

    if (this.rainLevel <= 0.005) {
      this.stepInstances(dt, world, pos);
      return;
    }

    // Spawn & advance splash droplets, water ripples, ground snow wisps, and high-sky air flakes
    if (!submerged && this.rainLevel > 0.01) {
      this.spawnEffects(dt, pos);
      // High-altitude drifting air wisps when the player is physically inside the sky snow layer
      if (active && eyeY >= this.centerSnowLineY - 1.5 && this.colKind[RADIUS * GRID + RADIUS] !== 'none' && Math.random() < dt * 16) {
        const slot = this.wisps.find((w) => !w.active);
        if (slot) {
          const ang = Math.random() * Math.PI * 2;
          const r = 1.8 + Math.random() * 6.5;
          const wx = pos.x + Math.cos(ang) * r;
          const wy = pos.y + (Math.random() - 0.3) * 3.8;
          const wz = pos.z + Math.sin(ang) * r;
          if (!this.isInsideBlocker(world, wx, wy, wz) && !this.isUnderRoof(world, wx, wy, wz) && wy < OW_CLOUD_HEIGHT) {
            slot.active = true;
            slot.x = wx;
            slot.y = wy;
            slot.z = wz;
            slot.vx = 0.55 + Math.random() * 0.65;
            slot.vy = -0.35 - Math.random() * 0.25;
            slot.vz = (Math.random() - 0.5) * 0.45;
            slot.phase = Math.random() * Math.PI * 2;
            slot.age = 0;
            slot.life = 1.4 + Math.random() * 1.1;
            slot.size = 0.085 + Math.random() * 0.06;
          }
        }
      }
    }
    this.stepInstances(dt, world, pos);

    // Atmosphere tinting: fades cleanly back to clear sky when ascending above the cloud deck!
    const weatherVis = 1 - this.cloudClear;
    const rAmt = this.rainLevel * weatherVis;
    const tAmt = this.thunderLevel * rAmt;
    const dayFactor = THREE.MathUtils.clamp((p.dirLight.intensity - 0.14) / 1.15, 0, 1);

    // Blend clear sky toward overcast rain / deep thunder / bright frosty winter mist
    _tmpZenith.copy(_rainSkyZenith).lerp(_thunderSkyZenith, tAmt * 0.85).lerp(_snowSkyZenith, this.snowBlend * (1 - tAmt * 0.45));
    _tmpHorizon.copy(_rainSkyHorizon).lerp(_thunderSkyHorizon, tAmt * 0.82).lerp(_snowSkyHorizon, this.snowBlend * (1 - tAmt * 0.45));
    if (this.snowBlend > 0.5 && tAmt > 0.2) _tmpHorizon.lerp(_snowStormHorizon, tAmt * 0.5);
    // Keep night storms genuinely dark rather than bright gray
    const nightScale = 0.22 + dayFactor * 0.78;
    _tmpZenith.multiplyScalar(nightScale);
    _tmpHorizon.multiplyScalar(nightScale);

    if (!submerged) {
      p.skyMat.uniforms.uZenith.value.lerp(_tmpZenith, rAmt * 0.82);
      p.skyMat.uniforms.uHorizon.value.lerp(_tmpHorizon, rAmt * 0.86);
      if (flash > 0.01) {
        p.skyMat.uniforms.uZenith.value.lerp(_flashColor, flash * 0.62);
        p.skyMat.uniforms.uHorizon.value.lerp(_flashColor, flash * 0.55);
      }
      if (scene) {
        if (scene.background instanceof THREE.Color) {
          scene.background.copy(p.skyMat.uniforms.uHorizon.value);
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(p.skyMat.uniforms.uHorizon.value);
          // Match Minecraft overcast fog pull-in: rain ~1.4x, snowstorm ~1.65x, thunder ~1.95x
          const fogMul = 1 + rAmt * (0.4 + this.snowBlend * 0.22) + tAmt * 0.52;
          scene.fog.density *= fogMul;
        }
      }
    }

    // Cloud deck remains overcast gray even when viewed from above during a storm
    const deckAmt = this.rainLevel;
    const deckThunder = this.thunderLevel * deckAmt;
    _tmpCloud.copy(_cloudRain).lerp(_cloudThunder, deckThunder * 0.78).lerp(_cloudSnow, this.snowBlend * 0.65);
    _tmpCloud.multiplyScalar(0.32 + dayFactor * 0.68);
    p.clouds.material.color.lerp(_tmpCloud, deckAmt * 0.85);
    if (flash > 0.01) p.clouds.material.color.lerp(_flashColor, flash * 0.7);

    // Occlude sun, moon, and stars below clouds; clear again above the cloud deck!
    const celestialVis = 1 - rAmt * 0.94;
    if (p.sunMesh.material instanceof THREE.MeshBasicMaterial) {
      p.sunMesh.material.opacity = celestialVis;
      p.sunMesh.visible = celestialVis > 0.04 && !submerged;
    }
    if (p.moonMesh.material instanceof THREE.MeshBasicMaterial) {
      p.moonMesh.material.opacity = celestialVis;
      p.moonMesh.visible = celestialVis > 0.04 && !submerged;
    }
    p.starMat.opacity *= Math.max(0, 1 - rAmt * 0.95);

    // Daylight attenuation (MC drops sunlight from 15 -> 12 in rain, 7 in thunder)
    const dirDim = 1 - rAmt * 0.48 - tAmt * 0.34;
    const hemiDim = 1 - rAmt * 0.14 - tAmt * 0.18;
    p.dirLight.intensity *= flash > 0.01 ? Math.max(dirDim, 1 + flash * 1.45) : dirDim;
    p.hemiLight.intensity *= flash > 0.01 ? Math.max(hemiDim, 1 + flash * 0.85) : hemiDim;

    // Update GPU shader uniforms (zero per-frame geometry uploads!)
    const windStrength = 0.07 + tAmt * 0.11 + Math.sin(this.elapsed * 0.45) * 0.025;
    const rainU = this.rainLayer.mat.uniforms;
    rainU.uTime.value = this.elapsed;
    rainU.uOpacity.value = Math.min(0.48, this.rainLevel * (0.34 + this.thunderLevel * this.rainLevel * 0.14));
    rainU.uSpeed.value = 1.65 + this.thunderLevel * this.rainLevel * 0.55;
    rainU.uWind.value.set(windStrength, windStrength * 0.38);
    rainU.uPlayerPos.value.copy(pos);
    rainU.uColor.value.copy(_rainTintNight).lerp(_rainTintDay, dayFactor);
    rainU.uFlash.value = flash;
    rainU.uTorchPos.value.copy(this.torchPos);
    rainU.uTorchIntensity.value = this.torchActive ? 1 : 0;

    const snowU = this.snowLayer.mat.uniforms;
    snowU.uTime.value = this.elapsed;
    snowU.uOpacity.value = Math.min(0.64, this.rainLevel * (0.5 + this.thunderLevel * this.rainLevel * 0.14));
    snowU.uSpeed.value = 0.15 + this.thunderLevel * this.rainLevel * 0.08;
    snowU.uWind.value.set(0.11 + this.thunderLevel * this.rainLevel * 0.18, 0.05 + this.thunderLevel * this.rainLevel * 0.09);
    snowU.uPlayerPos.value.copy(pos);
    snowU.uColor.value.copy(_snowTintNight).lerp(_snowTintDay, dayFactor);
    snowU.uFlash.value = flash * 0.35;
    snowU.uTorchPos.value.copy(this.torchPos);
    snowU.uTorchIntensity.value = this.torchActive ? 0.9 : 0;

    // Sync splash & ripple opacity with rainLevel and daylight
    this.rippleMat.opacity = (0.38 + dayFactor * 0.36) * rAmt;
    this.splashMat.opacity = (0.45 + dayFactor * 0.4) * rAmt;
    this.wispMat.opacity = (0.28 + dayFactor * 0.25) * rAmt;
  }
}
