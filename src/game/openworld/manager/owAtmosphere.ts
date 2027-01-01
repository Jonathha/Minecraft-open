/**
 * Open World Day/Night Sky, Sun, Moon, Stars, Clouds & Lighting Rig
 */

import * as THREE from 'three';
import { AtmosphereParts, buildAtmosphereParts } from './owAtmosphereBuilders';

const _skyDayZenith = new THREE.Color(0x3a7be8);
const _skyDayHorizon = new THREE.Color(0xa6d2f8);
const _skySunsetZenith = new THREE.Color(0x3b4884);
const _skySunsetHorizon = new THREE.Color(0xf49d64);
const _skyNightZenith = new THREE.Color(0x060b1c);
const _skyNightHorizon = new THREE.Color(0x13203d);
const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();

export class AtmosphereRig {
  private parts: AtmosphereParts;

  constructor(worldGroup: THREE.Group, scene: THREE.Scene) {
    this.parts = buildAtmosphereParts(worldGroup, _skyDayZenith, _skyDayHorizon);
    scene.fog = new THREE.FogExp2(0xa6d2f8, 0.0115);
    scene.background = new THREE.Color(0xa6d2f8);
  }

  public update(scene: THREE.Scene, pos: THREE.Vector3, timeOfDay: number, underwater: boolean, renderDistance: number) {
    const p = this.parts;
    const angle = timeOfDay * Math.PI * 2;
    const sunY = Math.sin(angle), sunX = Math.cos(angle);
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.18) / 0.55, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY) / 0.28, 0, 1) * (sunY > -0.25 ? 1 : 0);
    _tmpColorA.copy(_skyNightZenith).lerp(_skyDayZenith, dayFactor).lerp(_skySunsetZenith, sunsetFactor * 0.55);
    _tmpColorB.copy(_skyNightHorizon).lerp(_skyDayHorizon, dayFactor).lerp(_skySunsetHorizon, sunsetFactor * 0.72);
    if (underwater) { _tmpColorA.setHex(0x0b3a72); _tmpColorB.setHex(0x13539b); }

    p.skyMat.uniforms.uZenith.value.copy(_tmpColorA);
    p.skyMat.uniforms.uHorizon.value.copy(_tmpColorB);
    (scene.background as THREE.Color)?.copy(_tmpColorB);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_tmpColorB);
      scene.fog.density = underwater ? 0.088 : Math.max(0.0055, 0.0145 - (renderDistance - 3) * 0.0014);
    }
    const r = 165;
    p.skyDome.position.copy(pos);
    p.sunMesh.position.set(pos.x + sunX * r, pos.y + sunY * r, pos.z - r * 0.22);
    p.sunMesh.lookAt(pos);
    p.moonMesh.position.set(pos.x - sunX * r, pos.y - sunY * r, pos.z + r * 0.22);
    p.moonMesh.lookAt(pos);
    p.starPoints.position.copy(pos);
    p.starMat.opacity = underwater ? 0 : Math.max(0, (1 - dayFactor * 1.45) * 0.85);

    const drift = performance.now() * 0.0018, span = 240, half = 120;
    const kids = p.cloudGroup.children;
    for (let i = 0; i < kids.length && i < p.cloudOffsets.length; i++) {
      const off = p.cloudOffsets[i];
      const dx = ((((off.x + drift - pos.x + half) % span) + span) % span) - half;
      const dz = ((((off.z - pos.z + half) % span) + span) % span) - half;
      kids[i].position.set(pos.x + dx, off.y, pos.z + dz);
    }
    p.dirLight.position.set(pos.x + sunX * 60, pos.y + Math.max(18, Math.abs(sunY) * 80), pos.z - 22);
    p.dirLight.intensity = 0.14 + dayFactor * 0.52;
    p.hemiLight.intensity = 0.22 + dayFactor * 0.36;
  }
}
