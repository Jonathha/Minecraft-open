/**
 * Sky Dome, Sun/Moon, Starfield & Cloud Mesh Builders for Open World Atmosphere
 */

import * as THREE from 'three';

export interface AtmosphereParts {
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
  sunMesh: THREE.Mesh;
  moonMesh: THREE.Mesh;
  starPoints: THREE.Points;
  starMat: THREE.PointsMaterial;
  cloudGroup: THREE.Group;
  cloudOffsets: Array<{ x: number; z: number; y: number }>;
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
}

export function buildAtmosphereParts(
  worldGroup: THREE.Group,
  dayZenith: THREE.Color,
  dayHorizon: THREE.Color
): AtmosphereParts {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: dayZenith.clone() },
      uHorizon: { value: dayHorizon.clone() },
    },
    vertexShader: `varying float vY; void main() { vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uZenith; uniform vec3 uHorizon; varying float vY; void main() { float t = smoothstep(-0.08, 0.72, clamp(vY, -0.2, 1.0)); gl_FragColor = vec4(mix(uHorizon, uZenith, t), 1.0); }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(210, 20, 14), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  worldGroup.add(skyDome);

  const sunMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0, side: THREE.DoubleSide, fog: false })
  );
  const moonMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 13),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, fog: false })
  );
  worldGroup.add(sunMesh, moonMesh);

  const starPos = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) {
    const theta = ((i * 73.13) % 360) * (Math.PI / 180);
    const phi = Math.acos(0.08 + ((i * 0.6180339) % 0.92));
    starPos[i * 3] = 175 * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = 175 * Math.cos(phi);
    starPos[i * 3 + 2] = 175 * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  worldGroup.add(starPoints);

  const cloudGroup = new THREE.Group();
  const cloudOffsets: Array<{ x: number; z: number; y: number }> = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.74, fog: true });
  const cloudGeo = new THREE.BoxGeometry(16, 1.5, 11);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(cloudGeo, cloudMat);
    const ox = ((i * 47) % 240) - 120, oz = ((i * 83) % 240) - 120, oy = 57 + (i % 3) * 0.5;
    m.position.set(ox, oy, oz);
    m.scale.set(0.85 + (i % 4) * 0.45, 1, 0.75 + ((i + 2) % 3) * 0.5);
    cloudOffsets.push({ x: ox, z: oz, y: oy });
    cloudGroup.add(m);
  }
  worldGroup.add(cloudGroup);

  const hemiLight = new THREE.HemisphereLight(0xd9edff, 0x6b7060, 0.56);
  const dirLight = new THREE.DirectionalLight(0xfff5de, 0.62);
  dirLight.position.set(40, 80, 25);
  worldGroup.add(hemiLight, dirLight);

  return { skyMat, skyDome, sunMesh, moonMesh, starPoints, starMat, cloudGroup, cloudOffsets, hemiLight, dirLight };
}
