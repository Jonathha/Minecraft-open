import * as THREE from 'three';
import {
  getKnockoutArenaDef,
  isObstacleActiveAtHalfSize,
  type KnockoutArenaId,
  type KnockoutObstacle,
} from '../../shared/knockoutArenas';
import { KNOCKOUT_CONFIG, getTerraceSeatPosition } from '../../shared/knockoutConfig';
import { configurePrimaryShadowLight } from '../world/skyAtmosphere';
import {
  createBannerTexture,
  createDarkWalnutTextures,
  createIceArenaTextures,
  createLavaArenaTextures,
  createMoltenLavaTexture,
  createQuartzArenaTextures,
  createRockTextures,
  createTerraceWoodTextures,
  createTravertineMasonryTextures,
} from './knockoutProceduralTextures';

export interface KnockoutArenaVisuals {
  arenaId: KnockoutArenaId;
  root: THREE.Group;
  setArenaRadius: (currentHalfSize: number, nextHalfSize: number, time: number, showWarning: boolean) => void;
  updateEnvironment: (time: number, dt: number) => void;
  getSpectatorStandPosition: (seatIndex: number) => { pos: THREE.Vector3; lookYaw: number };
  dispose: () => void;
}

function createBiomeSkyDome(
  topHex: number,
  midHex: number,
  horizonHex: number,
  sunGlowHex: number,
  sunDir: THREE.Vector3
): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(topHex) },
      uMid: { value: new THREE.Color(midHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uSunGlow: { value: new THREE.Color(sunGlowHex) },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.35, 1.0);
        float upperT = smoothstep(0.02, 0.72, max(h, 0.0));
        float lowerT = smoothstep(-0.22, 0.16, h);
        vec3 sky = mix(uHorizon, uMid, lowerT);
        sky = mix(sky, uZenith, upperT);
        float horizonGlow = pow(1.0 - abs(clamp(dir.y, -0.4, 1.0)), 6.0) * 0.14;
        sky += uSunGlow * horizonGlow;
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunGlow * (pow(sunDot, 10.0) * 0.28 + pow(sunDot, 96.0) * 0.34);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(185, 28, 18), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.userData.isSkyDome = true;
  return mesh;
}

function createSquareRingFrame(halfThickness: number, colorHex: number, opacity: number, y: number): {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  setHalfSize: (hs: number) => void;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const barGeo = new THREE.BoxGeometry(1, 0.12, 1);
  const north = new THREE.Mesh(barGeo, mat);
  const south = new THREE.Mesh(barGeo, mat);
  const west = new THREE.Mesh(barGeo, mat);
  const east = new THREE.Mesh(barGeo, mat);
  group.add(north, south, west, east);

  const setHalfSize = (hs: number) => {
    const full = hs * 2 + halfThickness * 2;
    north.scale.set(full, 1, halfThickness * 2);
    north.position.set(0, y, -hs);
    south.scale.set(full, 1, halfThickness * 2);
    south.position.set(0, y, hs);
    west.scale.set(halfThickness * 2, 1, hs * 2);
    west.position.set(-hs, y, 0);
    east.scale.set(halfThickness * 2, 1, hs * 2);
    east.position.set(hs, y, 0);
  };
  return { group, mat, setHalfSize };
}

export function buildKnockoutArena(
  scene: THREE.Scene,
  arenaId: KnockoutArenaId = 'sunlit'
): KnockoutArenaVisuals {
  const def = getKnockoutArenaDef(arenaId);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const banners: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const lanterns: Array<{ group: THREE.Group; phase: number }> = [];
  const floatingCores: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const clouds: Array<{ group: THREE.Group; speed: number; bobPhase: number; baseY: number }> = [];
  const waterfallDrops: Array<{ mesh: THREE.Mesh; startY: number; endY: number; speed: number }> = [];
  const obstacleMeshes: Array<{ obs: KnockoutObstacle; group: THREE.Group; targetY: number }> = [];
  const cornerPylons: Array<{ group: THREE.Group; signX: number; signZ: number }> = [];

  // Biome atmosphere & lighting
  scene.background = new THREE.Color(def.fogHex);
  scene.fog = new THREE.FogExp2(def.fogHex, def.fogDensity);

  const sunDir = arenaId === 'lava'
    ? new THREE.Vector3(-0.46, 0.48, -0.74).normalize()
    : new THREE.Vector3(0.56, 0.68, -0.47).normalize();

  const sky = createBiomeSkyDome(
    def.skyTopHex,
    def.skyMidHex,
    def.skyHorizonHex,
    def.sunColorHex,
    sunDir
  );
  scene.add(sky);

  const root = new THREE.Group();
  root.name = `knockout_arena_${arenaId}`;
  scene.add(root);

  // Visible warm Sun orb + soft outer halo
  const sunOrb = new THREE.Mesh(
    track(new THREE.SphereGeometry(arenaId === 'lava' ? 9.5 : 8.0, 22, 16)),
    track(new THREE.MeshBasicMaterial({ color: def.sunColorHex, fog: false }))
  );
  sunOrb.position.copy(sunDir).multiplyScalar(148);
  root.add(sunOrb);

  const sunHalo = new THREE.Mesh(
    track(new THREE.SphereGeometry(arenaId === 'lava' ? 16.0 : 13.5, 22, 16)),
    track(
      new THREE.MeshBasicMaterial({
        color: def.sunColorHex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        fog: false,
      })
    )
  );
  sunHalo.position.copy(sunOrb.position);
  root.add(sunHalo);

  // Balanced three-point PBR lighting calibrated per biome
  const hemi = new THREE.HemisphereLight(def.hemiSkyHex, def.hemiGroundHex, arenaId === 'lava' ? 0.78 : 0.76);
  hemi.position.set(0, 68, 0);
  hemi.userData.intensities = { balanced: 0.96, medium: 0.84, high: 0.76 };
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(def.sunColorHex, arenaId === 'lava' ? 1.52 : 1.65);
  sun.position.copy(sunDir).multiplyScalar(78);
  sun.userData.intensities = { balanced: 1.25, medium: 1.48, high: 1.65 };
  configurePrimaryShadowLight(sun, 48, 195);
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(def.rimHex, arenaId === 'lava' ? 0.58 : 0.44);
  rimLight.position.set(-42, 24, 52);
  rimLight.userData.intensities = { balanced: 0.3, medium: 0.38, high: 0.46 };
  scene.add(rimLight);

  // --- Full Procedural fBM PBR Texture Sets (map + bumpMap + roughnessMap) ---
  const trackSet = <T extends { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; emissiveMap?: THREE.CanvasTexture }>(set: T): T => {
    track(set.map);
    track(set.bumpMap);
    track(set.roughnessMap);
    if (set.emissiveMap) track(set.emissiveMap);
    return set;
  };

  const arenaTex = trackSet(
    arenaId === 'lava'
      ? createLavaArenaTextures()
      : arenaId === 'ice'
        ? createIceArenaTextures()
        : createQuartzArenaTextures()
  );
  const terraceTex = trackSet(createTerraceWoodTextures(6, 2.5));
  const walnutTex = trackSet(createDarkWalnutTextures(2, 1));
  const masonryTex = trackSet(
    createTravertineMasonryTextures(
      arenaId === 'lava' ? [82, 70, 68] : arenaId === 'ice' ? [206, 224, 240] : [226, 215, 194],
      arenaId === 'lava' ? 251 : arenaId === 'ice' ? 277 : 131,
      2.5,
      1
    )
  );
  const promenadeTex = trackSet(
    createTravertineMasonryTextures(
      arenaId === 'lava' ? [102, 74, 62] : arenaId === 'ice' ? [174, 210, 238] : [234, 225, 206],
      arenaId === 'lava' ? 317 : arenaId === 'ice' ? 359 : 197,
      2,
      3
    )
  );
  const rockTex = trackSet(
    createRockTextures(
      arenaId === 'lava' ? [68, 56, 58] : arenaId === 'ice' ? [168, 198, 224] : [126, 128, 122],
      arenaId === 'lava' ? 313 : arenaId === 'ice' ? 431 : 223,
      2,
      68,
      208
    )
  );
  const obsidianTex = trackSet(createRockTextures([42, 36, 48], 607, 1, 52, 168));
  const grassTex = trackSet(createRockTextures([86, 152, 58], 701, 2, 54, 218));
  const dirtTex = trackSet(createRockTextures([132, 94, 58], 743, 2, 52, 228));
  const leafTexA = trackSet(createRockTextures([54, 128, 48], 809, 1, 58, 215));
  const leafTexB = trackSet(createRockTextures([76, 164, 62], 827, 1, 52, 210));
  const snowTex = trackSet(createRockTextures([236, 246, 255], 881, 2, 26, 218));

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      map: rockTex.map,
      bumpMap: rockTex.bumpMap,
      bumpScale: 0.14,
      roughnessMap: rockTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    })
  );
  const masonryMat = track(
    new THREE.MeshStandardMaterial({
      map: masonryTex.map,
      bumpMap: masonryTex.bumpMap,
      bumpScale: 0.11,
      roughnessMap: masonryTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    })
  );
  const promenadeMat = track(
    new THREE.MeshStandardMaterial({
      map: promenadeTex.map,
      bumpMap: promenadeTex.bumpMap,
      bumpScale: 0.08,
      roughnessMap: promenadeTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.05,
    })
  );
  const darkSlateMat = track(
    new THREE.MeshStandardMaterial({
      map: obsidianTex.map,
      bumpMap: obsidianTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: obsidianTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.16,
    })
  );
  const ironMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2c333c, roughness: 0.48, metalness: 0.82 })
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9a043, roughness: 0.3, metalness: 0.78 })
  );
  const walnutMat = track(
    new THREE.MeshStandardMaterial({
      map: walnutTex.map,
      bumpMap: walnutTex.bumpMap,
      bumpScale: 0.09,
      roughnessMap: walnutTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    })
  );
  const grassMat = track(
    new THREE.MeshStandardMaterial({
      map: grassTex.map,
      bumpMap: grassTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: grassTex.roughnessMap,
      roughness: 1.0,
    })
  );
  const dirtMat = track(
    new THREE.MeshStandardMaterial({
      map: dirtTex.map,
      bumpMap: dirtTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: dirtTex.roughnessMap,
      roughness: 1.0,
    })
  );
  const leafMatA = track(
    new THREE.MeshStandardMaterial({
      map: leafTexA.map,
      bumpMap: leafTexA.bumpMap,
      bumpScale: 0.14,
      roughnessMap: leafTexA.roughnessMap,
      roughness: 1.0,
    })
  );
  const leafMatB = track(
    new THREE.MeshStandardMaterial({
      map: leafTexB.map,
      bumpMap: leafTexB.bumpMap,
      bumpScale: 0.14,
      roughnessMap: leafTexB.roughnessMap,
      roughness: 1.0,
    })
  );
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      map: snowTex.map,
      bumpMap: snowTex.bumpMap,
      bumpScale: 0.1,
      roughnessMap: snowTex.roughnessMap,
      roughness: 1.0,
    })
  );
  const iceBlockMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8be2ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.1,
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
    })
  );
  const magmaGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xff6b1a }));
  const lampMat = track(new THREE.MeshBasicMaterial({ color: 0xffea9a }));

  // --- Main SQUARE Playable Arena (33m x 33m shrinking to 15m x 15m) ---
  const initHalf = KNOCKOUT_CONFIG.INITIAL_RADIUS;
  const thickness = KNOCKOUT_CONFIG.ARENA_THICKNESS;

  const deckTopMat = track(
    new THREE.MeshStandardMaterial({
      map: arenaTex.map,
      bumpMap: arenaTex.bumpMap,
      bumpScale: arenaId === 'ice' ? 0.08 : 0.14,
      roughnessMap: arenaTex.roughnessMap,
      roughness: 1.0,
      emissive: arenaId === 'lava' ? new THREE.Color(0xff5a1f) : new THREE.Color(0x000000),
      emissiveMap: arenaTex.emissiveMap,
      emissiveIntensity: arenaId === 'lava' ? 1.25 : 0,
      metalness: arenaId === 'ice' ? 0.16 : 0.06,
    })
  );
  const deckSideMat = track(
    new THREE.MeshStandardMaterial({
      map: masonryTex.map,
      bumpMap: masonryTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: masonryTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.05,
    })
  );

  // Unit 2x2 box scaled by (halfSize, thickness, halfSize) -> exact width = 2 * halfSize
  const deckGeo = track(new THREE.BoxGeometry(2, thickness, 2));
  const deckMesh = new THREE.Mesh(deckGeo, [
    deckSideMat, deckSideMat,
    deckTopMat, stoneMat,
    deckSideMat, deckSideMat,
  ]);
  deckMesh.position.y = -thickness * 0.5;
  deckMesh.scale.set(initHalf, 1, initHalf);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  root.add(deckMesh);

  // Stepped underside bedrock supporting the floating arena
  const undersideGroup = new THREE.Group();
  const tier1 = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.94, 1.8, 1.94)),
    arenaId === 'sunlit' ? dirtMat : arenaId === 'ice' ? snowMat : darkSlateMat
  );
  tier1.position.y = -thickness - 0.9;
  const tier2 = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 3.2, 1.62)), stoneMat);
  tier2.position.y = -thickness - 3.4;
  const tier3 = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 4.8, 1.06)), arenaId === 'lava' ? darkSlateMat : stoneMat);
  tier3.position.y = -thickness - 7.4;
  undersideGroup.add(tier1, tier2, tier3);
  undersideGroup.scale.set(initHalf, 1, initHalf);
  root.add(undersideGroup);

  // Square trim frame + shrinking-zone warning frame
  const rimFrame = createSquareRingFrame(0.16, def.trimHex, 0.95, 0.06);
  rimFrame.setHalfSize(initHalf);
  root.add(rimFrame.group);
  track(rimFrame.mat);

  const warnFrame = createSquareRingFrame(0.18, 0xdc2626, 0.72, 0.09);
  warnFrame.group.visible = false;
  root.add(warnFrame.group);
  track(warnFrame.mat);

  // 4 floating ornate corner sky-pylons outside the playable arena rim (purely visual framing)
  for (const signX of [-1, 1]) {
    for (const signZ of [-1, 1]) {
      const pg = new THREE.Group();
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.7, 1.8)), masonryMat);
      const shaft = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 2.8, 1.15)), arenaId === 'lava' ? darkSlateMat : masonryMat);
      shaft.position.y = 1.75;
      const bowl = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.45, 1.5)), brassMat);
      bowl.position.y = 3.25;
      const flame = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.55, 0)),
        arenaId === 'lava' ? magmaGlowMat : arenaId === 'ice' ? iceBlockMat : lampMat
      );
      flame.position.y = 4.15;
      pg.add(base, shaft, bowl, flame);
      pg.position.set(signX * (initHalf + 1.5), -0.6, signZ * (initHalf + 1.5));
      root.add(pg);
      cornerPylons.push({ group: pg, signX, signZ });
      floatingCores.push({ mesh: flame, baseY: 4.15, phase: signX * 1.4 + signZ * 0.9 });
    }
  }

  // --- Authoritative Arena Obstacles (ONLY on Lava; Sunlit and Ice are 100% open!) ---
  for (const obs of def.obstacles) {
    const og = new THREE.Group();
    const w = obs.halfW * 2;
    const d = obs.halfD * 2;
    const h = obs.height;

    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.2, 0.42, d + 0.2)), darkSlateMat);
    plinth.position.y = 0.21;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    og.add(plinth);

    const mid = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.92, h * 0.56, d * 0.92)), darkSlateMat);
    mid.position.y = 0.42 + h * 0.28;
    mid.castShadow = true;
    mid.receiveShadow = true;
    og.add(mid);

    const magmaRing = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.98, 0.16, d * 0.98)), magmaGlowMat);
    magmaRing.position.y = 0.42 + h * 0.52;
    og.add(magmaRing);

    const top = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.72, h * 0.42, d * 0.72)), stoneMat);
    top.position.y = 0.42 + h * 0.72;
    top.castShadow = true;
    og.add(top);

    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.84, 0.22, d * 0.84)), magmaGlowMat);
    cap.position.y = h + 0.08;
    og.add(cap);

    if (obs.kind === 'altar') {
      const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.76, 0)), magmaGlowMat);
      core.position.y = h + 1.25;
      og.add(core);
      floatingCores.push({ mesh: core, baseY: h + 1.25, phase: 0.4 });
    }

    og.position.set(obs.x, 0, obs.z);
    root.add(og);
    obstacleMeshes.push({ obs, group: og, targetY: 0 });
  }

  // --- GRAND ELEVATED SQUARE WAITING TERRACE (38m x 16m, facing -Z arena) ---
  const tMinX = KNOCKOUT_CONFIG.TERRACE_MIN_X;
  const tMaxX = KNOCKOUT_CONFIG.TERRACE_MAX_X;
  const tMinZ = KNOCKOUT_CONFIG.TERRACE_MIN_Z;
  const tMaxZ = KNOCKOUT_CONFIG.TERRACE_MAX_Z;
  const tY = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y;
  const tW = tMaxX - tMinX; // 38m
  const tD = tMaxZ - tMinZ; // 16m
  const tCenterZ = (tMinZ + tMaxZ) * 0.5;

  const terraceFloorMat = track(
    new THREE.MeshStandardMaterial({
      map: terraceTex.map,
      bumpMap: terraceTex.bumpMap,
      bumpScale: 0.09,
      roughnessMap: terraceTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    })
  );
  const terraceSlab = new THREE.Mesh(
    track(new THREE.BoxGeometry(tW, 1.8, tD)),
    [masonryMat, masonryMat, terraceFloorMat, darkSlateMat, masonryMat, masonryMat]
  );
  terraceSlab.position.set(0, tY - 0.9, tCenterZ);
  terraceSlab.castShadow = true;
  terraceSlab.receiveShadow = true;
  root.add(terraceSlab);

  // Recessed travertine stone central promenade leading directly toward the arena rail
  const promW = 10.6;
  const promenade = new THREE.Mesh(track(new THREE.BoxGeometry(promW, 0.06, tD - 1.4)), promenadeMat);
  promenade.position.set(0, tY + 0.015, tCenterZ);
  promenade.receiveShadow = true;
  root.add(promenade);

  // Brass inlay runners framing the promenade
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.075, tD - 1.4)), brassMat);
    strip.position.set(sx * (promW * 0.5 + 0.08), tY + 0.02, tCenterZ);
    root.add(strip);
  }
  // Stone cornice fascia around the outer slab underside
  const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(tW + 0.8, 0.42, tD + 0.8)), masonryMat);
  fascia.position.set(0, tY - 1.82, tCenterZ);
  root.add(fascia);

  // Heavy masonry support piers reaching down into the world below
  const pierGeo = track(new THREE.BoxGeometry(2.6, 26, 2.6));
  const capGeo = track(new THREE.BoxGeometry(3.2, 0.65, 3.2));
  const pierXs = [-16.5, -5.5, 5.5, 16.5];
  const pierZs = [tMinZ + 1.5, tMaxZ - 1.5];
  for (const px of pierXs) {
    for (const pz of pierZs) {
      const pier = new THREE.Mesh(pierGeo, arenaId === 'lava' ? darkSlateMat : masonryMat);
      pier.position.set(px, tY - 14.8, pz);
      root.add(pier);
      const cap = new THREE.Mesh(capGeo, brassMat);
      cap.position.set(px, tY - 2.15, pz);
      root.add(cap);
    }
  }

  // Sleek low panoramic glass balustrade (0.90m high) so NOTHING blocks the view down onto the arena!
  const frontCurb = new THREE.Mesh(track(new THREE.BoxGeometry(tW, 0.22, 0.46)), masonryMat);
  frontCurb.position.set(0, tY + 0.11, tMinZ + 0.22);
  frontCurb.receiveShadow = true;
  root.add(frontCurb);

  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: arenaId === 'lava' ? 0xffdfc2 : 0xd6f2ff,
      transparent: true,
      opacity: 0.15,
      roughness: 0.06,
      metalness: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const frontGlass = new THREE.Mesh(track(new THREE.BoxGeometry(tW - 0.8, 0.66, 0.08)), glassMat);
  frontGlass.position.set(0, tY + 0.56, tMinZ + 0.22);
  root.add(frontGlass);

  const frontRail = new THREE.Mesh(track(new THREE.BoxGeometry(tW, 0.1, 0.16)), brassMat);
  frontRail.position.set(0, tY + 0.92, tMinZ + 0.22);
  root.add(frontRail);

  // Sleek chamfered brass stanchion posts along the glass railing
  for (let i = 0; i <= 10; i++) {
    const px = tMinX + 0.5 + (i / 10) * (tW - 1.0);
    if (i === 0 || i === 10) {
      // Corner carved viewing piers with glowing lanterns
      const pBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.5, 1.3)), darkSlateMat);
      pBase.position.set(px, tY + 0.25, tMinZ + 0.35);
      const pBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 2.2, 0.95)), masonryMat);
      pBody.position.set(px, tY + 1.6, tMinZ + 0.35);
      pBody.castShadow = true;
      const pCap = new THREE.Mesh(track(new THREE.BoxGeometry(1.22, 0.22, 1.22)), brassMat);
      pCap.position.set(px, tY + 2.8, tMinZ + 0.35);
      const cage = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.72, 0.68)), ironMat);
      cage.position.set(px, tY + 3.28, tMinZ + 0.35);
      const glow = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.52, 0.46)),
        arenaId === 'lava' ? magmaGlowMat : arenaId === 'ice' ? iceBlockMat : lampMat
      );
      glow.position.set(px, tY + 3.28, tMinZ + 0.35);
      root.add(pBase, pBody, pCap, cage, glow);
    } else {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.88, 0.11)), brassMat);
      post.position.set(px, tY + 0.48, tMinZ + 0.22);
      root.add(post);
    }
  }

  // Carved stone side & rear parapet walls with walnut/brass top coping
  const buildParapetWall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), masonryMat);
    wall.position.set(x, y + h * 0.5, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.2, 0.18, d + 0.2)), brassMat);
    cap.position.set(x, y + h + 0.09, z);
    root.add(wall, cap);
  };
  buildParapetWall(tMinX + 0.36, tY, tCenterZ, 0.72, 1.18, tD);
  buildParapetWall(tMaxX - 0.36, tY, tCenterZ, 0.72, 1.18, tD);
  buildParapetWall(0, tY, tMaxZ - 0.42, tW, 1.38, 0.84);

  // Grand arched back entrance doorway (anchors the terrace visually)
  const archGroup = new THREE.Group();
  archGroup.position.set(0, tY, tMaxZ - 0.82);
  const jambL = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 4.9, 1.1)), masonryMat);
  jambL.position.set(-2.3, 2.45, 0);
  const jambR = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 4.9, 1.1)), masonryMat);
  jambR.position.set(2.3, 2.45, 0);
  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 1.1, 1.35)), masonryMat);
  lintel.position.set(0, 5.1, 0);
  const archTrim = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 0.28, 1.55)), brassMat);
  archTrim.position.set(0, 5.75, 0);
  const doorSlab = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 4.4, 0.28)), walnutMat);
  doorSlab.position.set(0, 2.2, 0.22);
  const doorBand1 = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.16, 0.34)), ironMat);
  doorBand1.position.set(0, 1.1, 0.22);
  const doorBand2 = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.16, 0.34)), ironMat);
  doorBand2.position.set(0, 3.2, 0.22);
  const doorSeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 4.4, 0.34)), ironMat);
  doorSeam.position.set(0, 2.2, 0.22);
  archGroup.add(jambL, jambR, lintel, archTrim, doorSlab, doorBand1, doorBand2, doorSeam);
  root.add(archGroup);

  // Rear colonnade pergola with carved capitals, walnut rafters, woven banners & hanging lanterns
  const bannerHexes =
    arenaId === 'lava'
      ? ['#991b1b', '#c2410c', '#b45309', '#7f1d1d']
      : arenaId === 'ice'
        ? ['#0369a1', '#0284c7', '#1d4ed8', '#0e7490']
        : ['#b91c1c', '#1d4ed8', '#b45309', '#047857'];
  const bannerMats = bannerHexes.map((hex) => {
    const bt = track(createBannerTexture(hex));
    return track(new THREE.MeshStandardMaterial({ map: bt, roughness: 0.85, side: THREE.DoubleSide }));
  });
  const bannerGeo = track(new THREE.PlaneGeometry(1.25, 2.9));
  bannerGeo.translate(0, -1.45, 0);

  const rearColXs = [-17.2, -10.4, -5.2, 5.2, 10.4, 17.2];
  for (let i = 0; i < rearColXs.length; i++) {
    const px = rearColXs[i];
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.45, 1.25)), darkSlateMat);
    base.position.set(px, tY + 0.225, tMaxZ - 1.0);
    const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 5.3, 0.84)), masonryMat);
    col.position.set(px, tY + 3.1, tMaxZ - 1.0);
    col.castShadow = true;
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.35, 1.2)), brassMat);
    cap.position.set(px, tY + 5.85, tMaxZ - 1.0);
    root.add(base, col, cap);

    const banner = new THREE.Mesh(bannerGeo, bannerMats[i % bannerMats.length]);
    banner.position.set(px, tY + 5.35, tMaxZ - 1.6);
    root.add(banner);
    banners.push({ mesh: banner, phase: i * 1.15 });
  }

  // Timber pergola cross-beams + overhead shade rafters along rear walkway ONLY (open sky in front!)
  const mainBeam = new THREE.Mesh(track(new THREE.BoxGeometry(tW, 0.52, 0.92)), walnutMat);
  mainBeam.position.set(0, tY + 6.25, tMaxZ - 1.0);
  mainBeam.castShadow = true;
  const frontBeam = new THREE.Mesh(track(new THREE.BoxGeometry(tW - 1.2, 0.42, 0.58)), walnutMat);
  frontBeam.position.set(0, tY + 6.2, tMaxZ - 4.4);
  frontBeam.castShadow = true;
  root.add(mainBeam, frontBeam);

  for (let i = -9; i <= 9; i++) {
    const rafter = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.26, 4.4)), walnutMat);
    rafter.position.set(i * 1.9, tY + 6.56, tMaxZ - 2.65);
    rafter.castShadow = true;
    root.add(rafter);
  }

  // Hanging wrought-iron lanterns swinging softly under the pergola beam
  for (const lx of [-13.8, -7.8, 7.8, 13.8]) {
    const lg = new THREE.Group();
    lg.position.set(lx, tY + 6.0, tMaxZ - 4.4);
    const chain = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.95, 0.08)), ironMat);
    chain.position.y = -0.475;
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.56, 0.46)), ironMat);
    body.position.y = -1.1;
    const core = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32, 0.38, 0.32)),
      arenaId === 'lava' ? magmaGlowMat : arenaId === 'ice' ? iceBlockMat : lampMat
    );
    core.position.y = -1.1;
    lg.add(chain, body, core);
    root.add(lg);
    lanterns.push({ group: lg, phase: lx * 0.25 });
  }

  // Detailed slatted walnut benches with backrest, armrests & iron legs
  const buildBench = (x: number, z: number, rotY = 0) => {
    const bg = new THREE.Group();
    for (const sx of [-1.2, 1.2]) {
      const legF = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.48, 0.14)), ironMat);
      legF.position.set(sx, 0.24, -0.28);
      const legB = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.92, 0.14)), ironMat);
      legB.position.set(sx, 0.46, 0.28);
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.09, 0.68)), walnutMat);
      arm.position.set(sx, 0.68, 0);
      bg.add(legF, legB, arm);
    }
    for (let s = 0; s < 3; s++) {
      const plank = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 0.09, 0.18)), walnutMat);
      plank.position.set(0, 0.48, -0.24 + s * 0.22);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bg.add(plank);
    }
    for (let b = 0; b < 2; b++) {
      const back = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 0.18, 0.09)), walnutMat);
      back.position.set(0, 0.68 + b * 0.22, 0.34);
      back.castShadow = true;
      bg.add(back);
    }
    bg.position.set(x, tY, z);
    bg.rotation.y = rotY;
    root.add(bg);
  };
  buildBench(-13.8, tMaxZ - 2.9, 0);
  buildBench(-7.8, tMaxZ - 2.9, 0);
  buildBench(7.8, tMaxZ - 2.9, 0);
  buildBench(13.8, tMaxZ - 2.9, 0);

  // Decorative corner planters (textured soil + shrubs/flowers on sunlit, braziers on lava, pines on ice)
  const buildPlanter = (x: number, z: number) => {
    const pg = new THREE.Group();
    pg.position.set(x, tY, z);
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.85, 1.9)), masonryMat);
    box.position.y = 0.425;
    box.castShadow = true;
    box.receiveShadow = true;
    const rim = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.16, 2.15)), brassMat);
    rim.position.y = 0.85;
    pg.add(box, rim);

    if (arenaId === 'lava') {
      const coal = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.18, 1.5)), darkSlateMat);
      coal.position.y = 0.92;
      const fire = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.55, 0)), magmaGlowMat);
      fire.position.y = 1.45;
      pg.add(coal, fire);
      floatingCores.push({ mesh: fire, baseY: 1.45, phase: x * 0.2 + z * 0.1 });
    } else if (arenaId === 'ice') {
      const soil = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.16, 1.5)), snowMat);
      soil.position.y = 0.9;
      const trunk = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 1.1, 0.28)), walnutMat);
      trunk.position.y = 1.4;
      const cone1 = new THREE.Mesh(track(new THREE.ConeGeometry(0.95, 1.25, 5)), leafMatA);
      cone1.position.y = 2.05;
      const cone2 = new THREE.Mesh(track(new THREE.ConeGeometry(0.66, 0.95, 5)), snowMat);
      cone2.position.y = 2.75;
      pg.add(soil, trunk, cone1, cone2);
    } else {
      const soil = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.16, 1.5)), dirtMat);
      soil.position.y = 0.9;
      const bushA = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.85, 1.25)), leafMatA);
      bushA.position.y = 1.32;
      bushA.castShadow = true;
      const bushB = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.65, 0.86)), leafMatB);
      bushB.position.set(0.18, 1.92, -0.14);
      bushB.castShadow = true;
      pg.add(soil, bushA, bushB);
      // Warm blossom accents
      const flowerColors = [0xf59e0b, 0xef4444, 0xfef08a];
      for (let f = 0; f < 3; f++) {
        const fl = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.2, 0.2, 0.2)),
          track(new THREE.MeshStandardMaterial({ color: flowerColors[f], roughness: 0.7 }))
        );
        fl.position.set((f - 1) * 0.42, 1.65 + (f % 2) * 0.28, 0.48 - f * 0.22);
        pg.add(fl);
      }
    }
    root.add(pg);
  };
  buildPlanter(-16.8, tMinZ + 2.4);
  buildPlanter(16.8, tMinZ + 2.4);
  buildPlanter(-16.8, tMaxZ - 3.6);
  buildPlanter(16.8, tMaxZ - 3.6);

  // Small center podium/trophy pedestal flanking the doorway
  const pedestal = new THREE.Group();
  pedestal.position.set(0, tY, tMaxZ - 3.6);
  const pFoot = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.28, 1.4)), darkSlateMat);
  pFoot.position.y = 0.14;
  const pCol = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 1.05, 0.85)), masonryMat);
  pCol.position.y = 0.8;
  const trophy = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.42, 0)), brassMat);
  trophy.position.y = 1.92;
  pedestal.add(pFoot, pCol, trophy);
  root.add(pedestal);
  floatingCores.push({ mesh: trophy, baseY: 1.92, phase: 2.2 });

  // --- Biome-Specific Rich Surroundings (framed wide left/right/far back so view is never cluttered) ---
  let lavaSeaMat: THREE.MeshBasicMaterial | null = null;
  let particleSystem: THREE.Points | null = null;
  let particleVelocities: Float32Array | null = null;

  if (arenaId === 'lava') {
    const lavaSeaTex = track(createMoltenLavaTexture());
    lavaSeaMat = track(new THREE.MeshBasicMaterial({ map: lavaSeaTex }));
    const lavaSea = new THREE.Mesh(track(new THREE.PlaneGeometry(280, 280)), lavaSeaMat);
    lavaSea.rotation.x = -Math.PI / 2;
    lavaSea.position.y = -15.5;
    root.add(lavaSea);

    const peakSpots = [
      [-56, -16, -34, 15, 36],
      [56, -16, -32, 16, 42],
      [-64, -16, 10, 14, 30],
      [64, -16, 12, 15, 34],
      [-22, -16, -68, 18, 42],
      [24, -16, -70, 20, 48],
    ];
    for (const [px, py, pz, pr, ph] of peakSpots) {
      const peak = new THREE.Mesh(track(new THREE.ConeGeometry(pr, ph, 7)), darkSlateMat);
      peak.position.set(px, py + ph * 0.5, pz);
      root.add(peak);
      const lavaCap = new THREE.Mesh(track(new THREE.CylinderGeometry(pr * 0.22, pr * 0.34, 1.6, 7)), magmaGlowMat);
      lavaCap.position.set(px, py + ph * 0.92, pz);
      root.add(lavaCap);
    }

    const count = 140;
    const pos = new Float32Array(count * 3);
    particleVelocities = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 76;
      pos[i * 3 + 1] = -10 + Math.random() * 28;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 76;
      particleVelocities[i] = 1.6 + Math.random() * 2.5;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    particleSystem = new THREE.Points(
      pGeo,
      track(new THREE.PointsMaterial({ color: 0xffa040, size: 0.48, transparent: true, opacity: 0.85 }))
    );
    root.add(particleSystem);
  } else if (arenaId === 'ice') {
    const bergSpots = [
      [-52, -18, -30, 12, 34],
      [54, -18, -28, 13, 39],
      [-60, -18, 12, 11, 28],
      [60, -18, 10, 12, 30],
      [-20, -18, -64, 16, 42],
      [22, -18, -66, 17, 46],
    ];
    for (const [bx, by, bz, br, bh] of bergSpots) {
      const berg = new THREE.Mesh(track(new THREE.ConeGeometry(br, bh, 5)), snowMat);
      berg.position.set(bx, by + bh * 0.5, bz);
      root.add(berg);
      const baseIce = new THREE.Mesh(track(new THREE.CylinderGeometry(br * 0.68, br * 0.92, 7, 5)), iceBlockMat);
      baseIce.position.set(bx, by + 3.5, bz);
      root.add(baseIce);
    }

    const count = 200;
    const pos = new Float32Array(count * 3);
    particleVelocities = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 82;
      pos[i * 3 + 1] = -6 + Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 82;
      particleVelocities[i] = 1.8 + Math.random() * 2.0;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    particleSystem = new THREE.Points(
      pGeo,
      track(new THREE.PointsMaterial({ color: 0xffffff, size: 0.42, transparent: true, opacity: 0.88 }))
    );
    root.add(particleSystem);
  } else {
    // Distant textured sunlit floating garden islands (wide flanks & far rear — crystal-clear arena view!)
    const waterMat = track(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.12 })
    );
    const foamMat = track(new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.82 }));

    const buildIsland = (x: number, y: number, z: number, r: number, withWaterfall: boolean) => {
      const ig = new THREE.Group();
      ig.position.set(x, y, z);
      ig.add(new THREE.Mesh(track(new THREE.BoxGeometry(r * 2, 1.4, r * 2)), grassMat));
      const d = new THREE.Mesh(track(new THREE.BoxGeometry(r * 1.82, 2.8, r * 1.82)), dirtMat);
      d.position.y = -2.1;
      ig.add(d);
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(r * 1.24, 5.2, r * 1.24)), stoneMat);
      b.position.y = -6.0;
      ig.add(b);

      // Textured multi-tier oak trees
      const trunk = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 4.2, 1.1)), walnutMat);
      trunk.position.set(-r * 0.22, 2.7, r * 0.12);
      ig.add(trunk);
      const c1 = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 1.9, 4.4)), leafMatA);
      c1.position.set(-r * 0.22, 5.0, r * 0.12);
      const c2 = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 1.4, 2.8)), leafMatB);
      c2.position.set(-r * 0.22, 6.4, r * 0.12);
      ig.add(c1, c2);

      // Small stone shrine ruin accent
      const ruinCol = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 3.2, 0.9)), masonryMat);
      ruinCol.position.set(r * 0.35, 2.2, -r * 0.2);
      ig.add(ruinCol);

      if (withWaterfall) {
        const stream = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 24, 0.65)), waterMat);
        stream.position.set(r * 0.9, -11.4, 0);
        ig.add(stream);
        for (let k = 0; k < 4; k++) {
          const drop = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.6, 0.85)), foamMat);
          drop.position.set(r * 0.9, -k * 5.2, 0);
          ig.add(drop);
          waterfallDrops.push({ mesh: drop, startY: 0.2, endY: -22, speed: 7.8 + k * 0.5 });
        }
      }
      root.add(ig);
    };

    buildIsland(-48, 0.8, -18, 6.8, true);
    buildIsland(48, 2.2, -16, 6.4, true);
    buildIsland(-26, 2.8, -58, 7.6, false);
    buildIsland(28, 1.4, -60, 7.2, false);
  }

  // Higher, softer drifting clouds well clear of the camera corner
  if (arenaId !== 'lava') {
    const cloudMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        transparent: true,
        opacity: 0.84,
      })
    );
    const cloudCoords = [
      [-58, -22, -26, 1.6],
      [34, -24, -48, 1.7],
      [-62, 42, -38, 1.5],
      [58, 44, -50, 1.6],
      [0, 48, -76, 1.75],
    ];
    cloudCoords.forEach(([x, y, z, s], i) => {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(track(new THREE.BoxGeometry(10 * s, 1.8 * s, 5.8 * s)), cloudMat);
      const b2 = new THREE.Mesh(track(new THREE.BoxGeometry(6.2 * s, 2.2 * s, 4.4 * s)), cloudMat);
      b2.position.set(2.4 * s, 0.95 * s, 0.4 * s);
      cg.add(b1, b2);
      cg.position.set(x, y, z);
      root.add(cg);
      clouds.push({ group: cg, speed: 0.55 + (i % 3) * 0.22, bobPhase: i * 1.1, baseY: y });
    });
  }

  let visualHalf = initHalf;

  const setArenaRadius = (
    currentHalfSize: number,
    nextHalfSize: number,
    time: number,
    showWarning: boolean
  ) => {
    visualHalf += (currentHalfSize - visualHalf) * 0.14;
    deckMesh.scale.set(visualHalf, 1, visualHalf);
    undersideGroup.scale.set(visualHalf * 0.99, 1, visualHalf * 0.99);
    rimFrame.setHalfSize(visualHalf + 0.04);

    for (const p of cornerPylons) {
      p.group.position.x = p.signX * (visualHalf + 1.5);
      p.group.position.z = p.signZ * (visualHalf + 1.5);
    }

    const hasShrink = showWarning && nextHalfSize < currentHalfSize - 0.1;
    warnFrame.group.visible = hasShrink;
    if (hasShrink) {
      warnFrame.setHalfSize(nextHalfSize);
      warnFrame.mat.opacity = 0.55 + Math.sin(time * 5.0) * 0.22;
    }

    for (const entry of obstacleMeshes) {
      const active = isObstacleActiveAtHalfSize(entry.obs, currentHalfSize);
      entry.targetY = active ? 0 : -5.5;
      entry.group.position.y += (entry.targetY - entry.group.position.y) * 0.12;
      entry.group.visible = entry.group.position.y > -5.1;
    }
  };

  const updateEnvironment = (time: number, dt: number) => {
    for (const b of banners) {
      b.mesh.rotation.x = Math.sin(time * 2.0 + b.phase) * 0.065;
    }
    for (const l of lanterns) {
      l.group.rotation.z = Math.sin(time * 1.5 + l.phase) * 0.05;
    }
    for (const fc of floatingCores) {
      fc.mesh.position.y = fc.baseY + Math.sin(time * 2.4 + fc.phase) * 0.14;
      fc.mesh.rotation.y += dt * 0.95;
    }
    for (const c of clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 105) c.group.position.x = -105;
      c.group.position.y = c.baseY + Math.sin(time * 0.4 + c.bobPhase) * 0.35;
    }
    for (const d of waterfallDrops) {
      d.mesh.position.y -= d.speed * dt;
      if (d.mesh.position.y < d.endY) d.mesh.position.y = d.startY;
    }
    if (lavaSeaMat?.map) {
      lavaSeaMat.map.offset.x = (lavaSeaMat.map.offset.x + dt * 0.03) % 1;
      lavaSeaMat.map.offset.y = (lavaSeaMat.map.offset.y + dt * 0.015) % 1;
    }
    if (particleSystem && particleVelocities) {
      const attr = particleSystem.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < particleVelocities.length; i++) {
        if (arenaId === 'lava') {
          arr[i * 3 + 1] += particleVelocities[i] * dt;
          if (arr[i * 3 + 1] > 22) arr[i * 3 + 1] = -12;
        } else {
          arr[i * 3 + 1] -= particleVelocities[i] * dt;
          if (arr[i * 3 + 1] < -8) arr[i * 3 + 1] = 28;
        }
      }
      attr.needsUpdate = true;
    }
  };

  const getSpectatorStandPosition = (seatIndex: number) => {
    const p = getTerraceSeatPosition(seatIndex);
    return { pos: new THREE.Vector3(p.x, p.y, p.z), lookYaw: p.yaw };
  };

  const dispose = () => {
    scene.remove(root);
    scene.remove(sky);
    scene.remove(hemi);
    scene.remove(sun);
    scene.remove(rimLight);
    sky.geometry.dispose();
    (sky.material as THREE.Material).dispose();
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    arenaId,
    root,
    setArenaRadius,
    updateEnvironment,
    getSpectatorStandPosition,
    dispose,
  };
}
