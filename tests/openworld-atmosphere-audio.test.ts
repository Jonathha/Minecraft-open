import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AtmosphereRig } from '../src/game/openworld/manager/owAtmosphere';
import { buildCloudTiles, OW_CLOUD_HEIGHT, OW_CLOUD_SPAN } from '../src/game/openworld/manager/owCloudMesh';
import { measureSample, spatialMix } from '../src/game/openworld/openWorldAudioMix';

function sample(values: number[], sampleRate = 1000) {
  const samples = Float32Array.from(values);
  return { numberOfChannels: 1, length: samples.length, sampleRate, duration: samples.length / sampleRate, getChannelData: () => samples };
}

test('clouds reuse one bounded voxel mesh, with cheaper flat geometry', () => {
  const c = buildCloudTiles();
  assert.equal(c.group.children.length, 9);
  assert.ok(c.group.children.every(obj => (obj as THREE.Mesh).geometry === c.fancyGeometry));
  // Nine tile draws with at most 4050 triangles total, and fast mode
  // is below one thousand triangles (terrain dominates the GPU budget).
  assert.ok(c.fancyGeometry.index!.count / 3 <= 450);
  assert.ok(c.flatGeometry.index!.count / 3 <= 100);
  const flat = c.flatGeometry.getAttribute('position');
  let area = 0;
  for (let i = 0; i < flat.count; i += 4) {
    area += (flat.getX(i + 1) - flat.getX(i)) * (flat.getZ(i + 2) - flat.getZ(i));
  }
  const coverage = area / (OW_CLOUD_SPAN * OW_CLOUD_SPAN);
  assert.ok(coverage >= 0.25 && coverage <= 0.4, 'clear sky between irregular clusters');
  assert.ok(c.flatGeometry.index!.count < c.fancyGeometry.index!.count / 3);
  for (const geo of [c.fancyGeometry, c.flatGeometry]) {
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(pos.getX(i) >= 0 && pos.getX(i) <= OW_CLOUD_SPAN);
      assert.ok(pos.getZ(i) >= 0 && pos.getZ(i) <= OW_CLOUD_SPAN);
    }
    const idx = geo.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i));
      const b = new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i + 1));
      const d = new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i + 2));
      assert.ok(b.sub(a).cross(d.sub(a)).lengthSq() > 0, 'no degenerate face');
    }
  }
});

test('actual atmosphere mode, time, underwater, travel and disposal', () => {
  const group = new THREE.Group(), scene = new THREE.Scene();
  const rig = new AtmosphereRig(group, scene);
  const clouds = group.children.find(obj => obj instanceof THREE.Group) as THREE.Group;
  const tile = clouds.children[4] as THREE.Mesh;
  const geometry = tile.geometry;
  const color = (tile.material as THREE.MeshBasicMaterial).color;
  rig.update(scene, new THREE.Vector3(0, 20, 0), 0.25, false, 5);
  assert.equal(clouds.visible, true);
  assert.equal(clouds.position.y, OW_CLOUD_HEIGHT);
  const noon = color.getHex();
  const solar = group.children.find(obj => obj instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
  const skyLight = group.children.find(obj => obj instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
  assert.ok(solar.intensity > 1 && skyLight.intensity > 1, 'Lambert surfaces have brighter daylight');
  const daylightVector = solar.position.clone().sub(solar.target.position);
  rig.update(scene, new THREE.Vector3(0, 20, 0), 0.75, false, 5);
  assert.ok(color.getHex() < noon);
  assert.equal(solar.intensity, 0.14, 'existing night light preserved');
  assert.equal(skyLight.intensity, 0.22, 'existing night ambient preserved');
  rig.setCloudMode('fast');
  assert.notEqual(tile.geometry, geometry);
  rig.setCloudMode('off');
  rig.update(scene, new THREE.Vector3(), 0.25, false, 5);
  assert.equal(clouds.visible, false);
  rig.setCloudMode('fancy');
  assert.equal(tile.geometry, geometry);
  rig.update(scene, new THREE.Vector3(), 0.25, true, 5);
  assert.equal(clouds.visible, false);
  for (const x of [-2000.25, -OW_CLOUD_SPAN, 0, OW_CLOUD_SPAN + 0.2, 2000.25]) {
    rig.update(scene, new THREE.Vector3(x, 0, -x), 0.25, false, 5);
    assert.ok(x >= clouds.position.x - 0.01 && x <= clouds.position.x + OW_CLOUD_SPAN + 0.01);
    assert.ok(-x >= clouds.position.z && -x < clouds.position.z + OW_CLOUD_SPAN);
    assert.equal(clouds.visible, true);
    assert.ok(solar.position.clone().sub(solar.target.position).distanceTo(daylightVector) < 0.001, 'solar direction invariant under travel');
  }
  let disposed = false;
  geometry.addEventListener('dispose', () => disposed = true);
  rig.dispose();
  assert.equal(disposed, true);
});

test('clip measurement trims silence, evens material loudness and retains short transients', () => {
  const quiet = sample([...Array(100).fill(0), 0.1, ...Array(150).fill(0)]);
  const loud = sample([...Array(100).fill(0), 1, ...Array(150).fill(0)]);
  const q = measureSample(quiet), l = measureSample(loud);
  assert.ok(Math.abs(q.start - 0.094) < 0.0001);
  assert.ok(q.end > 0.101 && q.end < quiet.duration);
  assert.ok(q.gain > l.gain && q.gain <= 4.5 && l.gain <= 1);
  assert.deepEqual(measureSample(sample([0, 0, 0])), { start: 0, end: 0.003, gain: 1 });
});

test('sound panning follows yaw, while distance controls attenuation', () => {
  const listener = { x: 0, y: 10, z: 0 };
  const right = { x: 2, y: 10, z: 0 };
  const far = { x: 5, y: 10, z: 0 };
  assert.ok(spatialMix(listener, 0, right).pan > 0);
  assert.ok(spatialMix(listener, Math.PI, right).pan < 0);
  assert.ok(spatialMix(listener, 0, far).attenuation < spatialMix(listener, 0, right).attenuation);
  assert.equal(spatialMix(listener, 0, listener).pan, 0);
  assert.equal(spatialMix(listener, 0, listener).attenuation, 1);
});

test('actual audio controller bounds voice duration, varies samples and stops on world exit', async () => {
  // Fake WebAudio nodes let us exercise the real mixer/scheduling logic in Node.
  // This verifies scheduling, not audible output or browser codec support.
  const { openWorldAudio } = await import('../src/game/openworld/openWorldAudio');
  const { sounds } = await import('../src/game/audio/soundManager');
  const played: Array<{ id: number; duration: number; stopped: boolean }> = [];
  const data = sample([...Array(50).fill(0), ...Array(2000).fill(0.2)]);
  const parameter = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {} });
  class Context {
    state = 'running'; currentTime = 0; destination = node();
    createGain() { return { ...node(), gain: parameter() }; }
    createBiquadFilter() { return { ...node(), frequency: parameter(), type: '' }; }
    createDynamicsCompressor() { return { ...node(), threshold: parameter(), knee: parameter(), ratio: parameter(), attack: parameter(), release: parameter() }; }
    createStereoPanner() { return { ...node(), pan: parameter() }; }
    async decodeAudioData(bytes: ArrayBuffer) { return { ...data, id: new Uint8Array(bytes)[0] }; }
    createBufferSource() {
      return { ...node(), buffer: null as (typeof data & { id: number }) | null, playbackRate: parameter(), onended: () => {},
        event: null as typeof played[number] | null,
        start(_when: number, _offset: number, duration: number) {
          this.event = { id: this.buffer!.id, duration, stopped: false }; played.push(this.event);
        }, stop() { if (this.event) this.event.stopped = true; this.onended(); },
      };
    }
  }
  const root = globalThis as unknown as { window?: unknown; fetch: typeof fetch };
  const originalWindow = root.window, originalFetch = root.fetch;
  let nextId = 0;
  root.window = { AudioContext: Context };
  root.fetch = async () => new Response(Uint8Array.of(++nextId));
  try {
    openWorldAudio.preload();
    await new Promise(resolve => setTimeout(resolve, 0));
    openWorldAudio.setVolume(1);
    openWorldAudio.playStep('water');
    openWorldAudio.playStep('water');
    assert.equal(played.length, 2);
    assert.notEqual(played[0].id, played[1].id, 'water step does not repeat same sample');
    assert.ok(played.every(e => e.duration < 0.5), 'long water samples cut to short step');
    openWorldAudio.playBreak('stone', { x: 1, y: 0, z: 0 });
    assert.equal(played.length, 3);
    openWorldAudio.setVolume(0);
    openWorldAudio.playStep('wood');
    assert.equal(played.length, 3);
    openWorldAudio.setVolume(1);
    sounds.toggleMute();
    openWorldAudio.playDamage();
    assert.equal(played.length, 3);
    sounds.toggleMute();
    for (let i = 0; i < 15; i++) openWorldAudio.playHit('stone');
    assert.equal(played.length, 12, 'simultaneous voice limit');
    openWorldAudio.stop();
    assert.ok(played.every(e => e.stopped));
    openWorldAudio.playStep('wood');
    assert.equal(played.length, 13, 'voice capacity restored in new session');
  } finally {
    openWorldAudio.stop();
    root.window = originalWindow;
    root.fetch = originalFetch;
    if (!sounds.isEnabled()) sounds.toggleMute();
  }
});
