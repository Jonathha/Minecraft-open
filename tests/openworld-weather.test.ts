import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { WorldSampler } from '../src/game/openworld/biomes';
import { OWBlock } from '../src/game/openworld/blocks';
import { hash2D } from '../src/game/openworld/seedRng';
import { AtmosphereRig } from '../src/game/openworld/manager/owAtmosphere';
import { buildLightningGeometry, classifyColumnWeather } from '../src/game/openworld/manager/owWeatherVisuals';
import type { OpenWorldChunks } from '../src/game/openworld/chunkEngine';

function findStormClock(seed: bigint): number {
  const s = Number(seed & 65535n);
  for (let p = 0; p < 500; p++) {
    if (hash2D(p, 17, s) < 0.08) return (p + 0.5) / 6;
  }
  throw new Error('Could not locate a storm period');
}

function findClearClock(seed: bigint): number {
  const s = Number(seed & 65535n);
  for (let p = 0; p < 500; p++) {
    if (hash2D(p, 17, s) > 0.75) return (p + 0.5) / 6;
  }
  throw new Error('Could not locate a clear period');
}

function mockWorld(seed: bigint, region: 'home' | 'frost' | 'geode' = 'home'): OpenWorldChunks {
  const sampler = new WorldSampler(seed, 'normal', 3, region);
  return {
    sampler,
    chunks: new Map(),
    getBlock: (_x: number, y: number, _z: number) => (y <= 20 ? OWBlock.STONE : OWBlock.AIR),
    getWaterLevel: () => 0,
  } as unknown as OpenWorldChunks;
}

test('classifyColumnWeather matches biome temperature and region rules', () => {
  const sampler = new WorldSampler(12345n, 'normal', 3, 'home');
  assert.equal(classifyColumnWeather(sampler, 0, 0, 22, 'frost'), 'snow');
  assert.equal(classifyColumnWeather(sampler, 0, 0, 22, 'geode'), 'none');

  let foundRain = false;
  let foundSnow = false;
  let foundNone = false;
  for (let x = -1200; x <= 1200; x += 40) {
    for (let z = -1200; z <= 1200; z += 40) {
      const c = sampler.sampleClimate(x, z);
      const kind = classifyColumnWeather(sampler, x, z, c.height, 'home');
      if (c.biome.id === 'desert' || c.biome.id === 'savanna') {
        assert.equal(kind, 'none');
        foundNone = true;
      } else if (c.biome.id === 'snowy_plains' || c.biome.id === 'snowy_peaks') {
        assert.equal(kind, 'snow');
        foundSnow = true;
      } else if (c.biome.id === 'plains' || c.biome.id === 'forest' || c.biome.id === 'jungle') {
        if (c.temperature >= -0.3) {
          assert.equal(kind, 'rain');
          foundRain = true;
        }
      }
    }
  }
  assert.ok(foundRain && foundSnow && foundNone, 'expected rain, snow, and dry biome classifications');
});

test('buildLightningGeometry creates branching core + glow crossed ribbons', () => {
  const geo = buildLightningGeometry(12, 20.5, -8, 72, 99123);
  const pos = geo.getAttribute('position');
  const glow = geo.getAttribute('aGlow');
  assert.ok(pos.count > 12 * 12, 'should include side branches beyond the 12 main segments');
  assert.equal(pos.count, glow.count);
  let hasCore = false;
  let hasHalo = false;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < glow.count; i++) {
    const g = glow.getX(i);
    if (g > 0.9) hasCore = true;
    if (g < 0.1) hasHalo = true;
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  assert.ok(hasCore && hasHalo, 'expected both inner white core and outer glow halo');
  assert.ok(minY <= 20.6 && maxY >= 71.5, 'bolt should span from ground to cloud ceiling');
  geo.dispose();
});

test('AtmosphereRig + LocalWeather transition smoothly, thicken fog, dim sun, and hide underwater', () => {
  const group = new THREE.Group();
  const scene = new THREE.Scene();
  const rig = new AtmosphereRig(group, scene);
  const world = mockWorld(4242n, 'home');
  const stormClock = findStormClock(4242n);
  const clearClock = findClearClock(4242n);
  const pos = new THREE.Vector3(0, 22, 0);

  // Establish clear weather baseline
  rig.update(scene, pos, 0.25, false, 5);
  rig.updateWeather(world, pos, 0.05, clearClock, 0.2, false, false);
  const fog = scene.fog as THREE.FogExp2;
  const clearFogDensity = fog.density;
  const solar = group.children.find(o => o instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
  const clearLight = solar.intensity;

  // Step 1 frame into a storm — transition must be gradual, not an instant full snap
  rig.update(scene, pos, 0.25, false, 5);
  rig.updateWeather(world, pos, 0.05, stormClock, 0.2, false, false);
  const firstFrameFog = fog.density;
  assert.ok(firstFrameFog > clearFogDensity, 'fog should begin thickening');
  assert.ok(firstFrameFog < clearFogDensity * 1.25, 'fog transition should ramp smoothly instead of snapping');

  // Step forward ~5 seconds to reach full storm
  for (let i = 0; i < 100; i++) {
    rig.update(scene, pos, 0.25, false, 5);
    rig.updateWeather(world, pos, 0.05, stormClock, 0.2, false, false);
  }
  assert.ok(fog.density > clearFogDensity * 1.35, 'storm fog should pull in significantly');
  assert.ok(solar.intensity < clearLight * 0.7 || solar.intensity > clearLight, 'storm dims sunlight (or spikes during lightning flash)');

  // Verify sun opacity dropped behind overcast clouds
  const planes = group.children.filter(o => o instanceof THREE.Mesh && (o as THREE.Mesh).geometry instanceof THREE.PlaneGeometry) as THREE.Mesh[];
  const sunMat = planes[0].material as THREE.MeshBasicMaterial;
  assert.ok(sunMat.opacity < 0.2, 'sun should be occluded behind overcast storm deck');

  // Verify underwater hides precipitation meshes immediately
  rig.update(scene, pos, 0.25, true, 5);
  rig.updateWeather(world, pos, 0.05, stormClock, 0.2, true, false);
  const weatherShaders = group.children.filter(o => o instanceof THREE.Mesh && (o as THREE.Mesh).material instanceof THREE.ShaderMaterial && o.renderOrder >= 4);
  assert.ok(weatherShaders.length >= 2);
  assert.ok(weatherShaders.every(m => !m.visible), 'precipitation meshes must hide underwater');

  rig.dispose();
});

test('openWorldAudio supports layered rain, roof muffling, snow wind, and stereo thunder', async () => {
  const { openWorldAudio } = await import('../src/game/openworld/openWorldAudio');
  const { sounds } = await import('../src/game/audio/soundManager');
  const filters: { type: string; freq: number[] }[] = [];
  const started: { stopCalled: boolean }[] = [];
  const param = (arr?: number[]) => ({
    value: 0,
    setTargetAtTime(v: number) { arr?.push(v); this.value = v; },
    setValueAtTime(v: number) { arr?.push(v); this.value = v; },
    linearRampToValueAtTime(v: number) { arr?.push(v); this.value = v; },
    exponentialRampToValueAtTime(v: number) { arr?.push(v); this.value = v; },
  });
  const node = () => ({ connect() { return this; }, disconnect() {} });
  class FakeCtx {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    destination = node();
    createBuffer(_ch: number, len: number) {
      const data = new Float32Array(len);
      return { getChannelData: () => data };
    }
    createGain() { return { ...node(), gain: param() }; }
    createBiquadFilter() {
      const f = { type: 'lowpass', freq: [] as number[] };
      filters.push(f);
      return { ...node(), set type(v: string) { f.type = v; }, get type() { return f.type; }, frequency: param(f.freq), Q: param() };
    }
    createDynamicsCompressor() { return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }; }
    createStereoPanner() { return { ...node(), pan: param() }; }
    createBufferSource() {
      const rec = { stopCalled: false };
      return {
        ...node(), buffer: null, loop: false, playbackRate: param(), onended: () => {},
        start() { started.push(rec); },
        stop() { rec.stopCalled = true; this.onended(); },
      };
    }
  }
  const root = globalThis as unknown as { window?: unknown };
  const prevWindow = root.window;
  root.window = { AudioContext: FakeCtx };
  try {
    openWorldAudio.preload();
    openWorldAudio.setVolume(1);
    openWorldAudio.weather(true, false, false, 0, 1, 0);
    assert.equal(started.length, 2, 'rain uses layered hiss + body voices');
    openWorldAudio.weather(true, true, false, 0, 1, 0);
    const coveredFreqs = filters.map(f => f.freq[f.freq.length - 1]).filter(Boolean);
    assert.ok(coveredFreqs.some(freq => freq <= 1000), 'covered rain muffles frequency low');
    openWorldAudio.thunder(25, -0.5, false);
    assert.equal(started.length, 4, 'thunder layers crack + deep rolling rumble');
    openWorldAudio.weather(false, false, false, 0.8, 0, 0);
    assert.equal(started.length, 5, 'snowfall spawns soft winter wind voice');
    openWorldAudio.stop();
    assert.ok(started.every(v => v.stopCalled), 'stop() terminates all ambient weather voices');
    if (!sounds.isEnabled()) sounds.toggleMute();
  } finally {
    openWorldAudio.stop();
    root.window = prevWindow;
  }
});

test('precipitation geometry stays strictly inside voxel columns, flush on top surfaces, and skips unloaded void', () => {
  const group = new THREE.Group();
  const scene = new THREE.Scene();
  const rig = new AtmosphereRig(group, scene);
  const sampler = new WorldSampler(4242n, 'normal', 3, 'home');
  const stormClock = findStormClock(4242n);
  const pos = new THREE.Vector3(0, 22, 0);

  // Column at (2, 0) has a tall roof at y=28; column at (-2, 0) is unloaded (AIR all the way down);
  // column at (0, 2) is shoreline water at y=20 next to stone.
  const world = {
    sampler,
    chunks: new Map(),
    getBlock: (x: number, y: number, z: number) => {
      if (x === -2 && z === 0) return OWBlock.AIR;
      if (x === 2 && z === 0 && y <= 28) return OWBlock.STONE;
      if (x === 0 && z === 2 && y <= 20) return y === 20 ? OWBlock.WATER : OWBlock.STONE;
      return y <= 20 ? OWBlock.STONE : OWBlock.AIR;
    },
    getWaterLevel: () => 0,
  } as unknown as OpenWorldChunks;

  rig.update(scene, pos, 0.25, false, 5);
  rig.updateWeather(world, pos, 0.05, stormClock, 0.2, false, false);

  const weatherMeshes = group.children.filter(
    o => o instanceof THREE.Mesh && (o as THREE.Mesh).material instanceof THREE.ShaderMaterial && (o.renderOrder === 4 || o.renderOrder === 5)
  ) as THREE.Mesh[];

  let checkedVerts = 0;
  for (const mesh of weatherMeshes) {
    const attrPos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const attrBot = mesh.geometry.getAttribute('aBottomY') as THREE.BufferAttribute;
    const drawCount = mesh.geometry.drawRange.count;
    for (let i = 0; i < drawCount; i++) {
      const vx = attrPos.getX(i);
      const vy = attrPos.getY(i);
      const vz = attrPos.getZ(i);
      const bot = attrBot.getX(i);
      const cx = Math.floor(vx + 0.5);
      const cz = Math.floor(vz + 0.5);
      // Never emit inside unloaded void column (-2, 0)
      assert.ok(!(cx === -2 && cz === 0), 'unloaded void column must emit no precipitation');
      // Never dip below ground/roof surface
      assert.ok(vy >= bot - 1e-5, 'vertex must never drop below surface bottomY');
      // Tall roof column (2, 0) must start flush at top of block y=28 (28.5)
      if (cx === 2 && cz === 0) {
        assert.ok(Math.abs(bot - 28.5) < 1e-4, 'roof column bottomY must sit flush on roof top (28.5)');
      }
      // Every vertex stays comfortably inside its own ±0.5 voxel cell
      assert.ok(Math.abs(vx - cx) <= 0.4 && Math.abs(vz - cz) <= 0.4, 'quad must stay inside its voxel column');
      checkedVerts++;
    }
    const mat = mesh.material as THREE.ShaderMaterial;
    assert.ok(!mat.vertexShader.includes('float lean ='), 'rain shader must not lean sideways through walls');
    assert.ok(mat.fragmentShader.includes('if (vWorldPos.y < vBottomY) discard;'), 'fragment shader must clip flush at surface');
  }
  assert.ok(checkedVerts > 0, 'expected active precipitation vertices to inspect');
  rig.dispose();
});

test('high-altitude sky splits rain into snow in the same column and clears above clouds', async () => {
  const { getColumnWeatherProfile } = await import('../src/game/openworld/manager/owWeatherVisuals');
  const { OW_CLOUD_HEIGHT } = await import('../src/game/openworld/manager/owCloudMesh');
  const sampler = new WorldSampler(4242n, 'normal', 3, 'home');

  // Verify altitude snowline ordering across biomes
  const sampleSnowLine = (biomeId: string) => {
    for (let x = -1600; x <= 1600; x += 40) {
      for (let z = -1600; z <= 1600; z += 40) {
        const c = sampler.sampleClimate(x, z);
        if (c.biome.id === biomeId && c.temperature >= -0.25) {
          return { x, z, profile: getColumnWeatherProfile(sampler, x, z, 20, 'home') };
        }
      }
    }
    return null;
  };
  const plains = sampleSnowLine('plains');
  const mountain = sampleSnowLine('mountains');
  const snowy = sampleSnowLine('snowy_plains');
  assert.ok(plains && plains.profile.precipitation === 'rain' && plains.profile.snowLineY >= 40 && plains.profile.snowLineY <= 60);
  assert.ok(mountain && mountain.profile.snowLineY < plains.profile.snowLineY, 'mountains snow lower than plains');
  if (snowy) assert.equal(snowy.profile.isPureSnow, true);

  // Stand high in a plains column during a storm: same column must contain BOTH rain below and snow above
  const group = new THREE.Group();
  const scene = new THREE.Scene();
  const rig = new AtmosphereRig(group, scene);
  const stormClock = findStormClock(4242n);
  const world = {
    sampler,
    chunks: new Map(),
    getBlock: (_x: number, y: number, _z: number) => (y <= 20 ? OWBlock.STONE : OWBlock.AIR),
    getWaterLevel: () => 0,
  } as unknown as OpenWorldChunks;

  const towerPos = new THREE.Vector3(plains!.x, 42, plains!.z);
  for (let i = 0; i < 90; i++) {
    rig.update(scene, towerPos, 0.25, false, 5);
    rig.updateWeather(world, towerPos, 0.05, stormClock, 0.2, false, false);
  }
  const rainMesh = group.children.find(o => o instanceof THREE.Mesh && o.renderOrder === 4) as THREE.Mesh;
  const snowMesh = group.children.find(o => o instanceof THREE.Mesh && o.renderOrder === 5) as THREE.Mesh;
  assert.ok(rainMesh.geometry.drawRange.count > 0, 'rain layer active below snowLineY');
  assert.ok(snowMesh.geometry.drawRange.count > 0, 'snow layer active above snowLineY in same plains sky');

  // Verify every snow vertex caps strictly at OW_CLOUD_HEIGHT and rain stops near snowLineY
  const sPos = snowMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < snowMesh.geometry.drawRange.count; i++) {
    assert.ok(sPos.getY(i) <= OW_CLOUD_HEIGHT + 1e-4, 'snow must never rise above cloud deck');
  }

  // Ascend above the cloud layer: sun and sky should clear back up above the storm deck
  const highPos = new THREE.Vector3(plains!.x, OW_CLOUD_HEIGHT + 6, plains!.z);
  for (let i = 0; i < 80; i++) {
    rig.update(scene, highPos, 0.25, false, 5);
    rig.updateWeather(world, highPos, 0.05, stormClock, 0.2, false, false);
  }
  const planes = group.children.filter(o => o instanceof THREE.Mesh && (o as THREE.Mesh).geometry instanceof THREE.PlaneGeometry) as THREE.Mesh[];
  const sunMat = planes[0].material as THREE.MeshBasicMaterial;
  assert.ok(sunMat.opacity > 0.85, 'sun should be clearly visible above the cloud deck');
  rig.dispose();
});


