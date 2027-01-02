/**
 * Open World Day/Night Sky, Sun, Moon, Stars, Clouds & Lighting Rig
 */

import { LocalWeather } from './owWeather';
import type { OpenWorldChunks } from '../chunkEngine';
import * as THREE from 'three';
import { AtmosphereParts, buildAtmosphereParts } from './owAtmosphereBuilders';
import { OW_CLOUD_HEIGHT, OW_CLOUD_SPAN } from './owCloudMesh';

export type CloudMode = 'off' | 'fast' | 'fancy';

const _skyDayZenith = new THREE.Color(0x3a7be8);
const _skyDayHorizon = new THREE.Color(0xa6d2f8);
const _skySunsetZenith = new THREE.Color(0x3b4884);
const _skySunsetHorizon = new THREE.Color(0xf49d64);
const _skyNightZenith = new THREE.Color(0x060b1c);
const _skyNightHorizon = new THREE.Color(0x13203d);
const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _cloudDay = new THREE.Color(0xffffff);
const _cloudNight = new THREE.Color(0x415275);
const _cloudSunset = new THREE.Color(0xffc8a5);

export class AtmosphereRig {
  private weather: LocalWeather;
  private parts: AtmosphereParts;
  private cloudMode: CloudMode = 'fancy';
  private startedAt = performance.now();
  private activeScene: THREE.Scene;

  constructor(worldGroup: THREE.Group, scene: THREE.Scene) {
    this.activeScene = scene;
    this.parts = buildAtmosphereParts(worldGroup, _skyDayZenith, _skyDayHorizon);
    this.weather = new LocalWeather(worldGroup);
    scene.fog = new THREE.FogExp2(0xa6d2f8, 0.0115);
    scene.background = new THREE.Color(0xa6d2f8);
  }

  public setCloudMode(mode: CloudMode) {
    if (mode === this.cloudMode) return;
    this.cloudMode = mode;
    const c = this.parts.clouds;
    if (mode !== 'off') {
      const geo = mode === 'fast' ? c.flatGeometry : c.fancyGeometry;
      for (const tile of c.group.children) (tile as THREE.Mesh).geometry = geo;
    }
    c.group.visible = mode !== 'off';
  }

  public updateWeather(world: OpenWorldChunks, pos: THREE.Vector3, dt: number, clock: number, temperature: number, submerged: boolean, torch = false) {
    this.weather.update(world, this.parts, pos, dt, clock, temperature, submerged, torch, this.activeScene);
  }

  public dispose() {
    this.weather.dispose();
    const p = this.parts;
    for (const object of [p.skyDome, p.sunMesh, p.moonMesh, p.starPoints]) {
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
    }
    p.clouds.fancyGeometry.dispose();
    p.clouds.flatGeometry.dispose();
    p.clouds.material.dispose();
  }

  public update(scene: THREE.Scene, pos: THREE.Vector3, timeOfDay: number, underwater: boolean, renderDistance: number) {
    this.activeScene = scene;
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
    p.sunMesh.visible = !underwater;
    p.moonMesh.visible = !underwater;
    if (p.sunMesh.material instanceof THREE.MeshBasicMaterial) p.sunMesh.material.opacity = 1;
    if (p.moonMesh.material instanceof THREE.MeshBasicMaterial) p.moonMesh.material.opacity = 1;
    p.starPoints.position.copy(pos);
    p.starMat.opacity = underwater ? 0 : Math.max(0, (1 - dayFactor * 1.45) * 0.85);

    const drift = (performance.now() - this.startedAt) * 0.0011;
    p.clouds.group.visible = !underwater && this.cloudMode !== 'off';
    // Wrap only the tile origin, not individual clouds. Periodic geometry
    // retains the exact pattern while the player walks or teleports.
    p.clouds.group.position.set(
      Math.floor((pos.x - drift) / OW_CLOUD_SPAN) * OW_CLOUD_SPAN + drift,
      OW_CLOUD_HEIGHT,
      Math.floor(pos.z / OW_CLOUD_SPAN) * OW_CLOUD_SPAN
    );
    p.clouds.material.color.copy(_cloudNight).lerp(_cloudDay, dayFactor).lerp(_cloudSunset, sunsetFactor * 0.45);
    p.dirLight.position.set(pos.x + sunX * 60, pos.y + Math.max(18, Math.abs(sunY) * 80), pos.z - 22);
    // Keep the solar direction relative to the player even far from spawn.
    p.dirLight.target.position.copy(pos);
    // Terrain already stores face shade and AO in vertex colors. Give the
    // Lambert surfaces daylight headroom without flattening their contrast.
    p.dirLight.intensity = 0.14 + dayFactor * 1.15;
    p.hemiLight.intensity = 0.22 + dayFactor * 0.85;
  }
}
