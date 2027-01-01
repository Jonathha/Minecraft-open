/**
 * Block Target Outline & Mining Crack Overlay Meshes
 */

import * as THREE from 'three';
import { loadCrackTextures } from '../../graphics/destroyStages';

export class SelectionOverlays {
  private scene: THREE.Scene;
  private highlightMesh: THREE.LineSegments | null = null;
  private crackMesh: THREE.Mesh | null = null;
  private crackMaterials: THREE.MeshBasicMaterial[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public mount() {
    this.dispose();
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
    const hlMat = new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.72 });
    this.highlightMesh = new THREE.LineSegments(hlGeo, hlMat);
    this.highlightMesh.visible = false;
    this.scene.add(this.highlightMesh);

    const crackTextures = loadCrackTextures();
    this.crackMaterials = crackTextures.map(
      (tex) =>
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
    );
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.008, 1.008, 1.008), this.crackMaterials[0]);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);
  }

  public setHighlight(bx: number, by: number, bz: number, visible: boolean) {
    if (!this.highlightMesh) return;
    this.highlightMesh.visible = visible;
    if (visible) this.highlightMesh.position.set(bx, by, bz);
  }

  public showCrack(bx: number, by: number, bz: number, progress: number) {
    if (!this.crackMesh) return;
    const mat = this.crackMaterials[Math.min(9, Math.floor(progress * 10))];
    if (!mat) return;
    this.crackMesh.visible = true;
    this.crackMesh.position.set(bx, by, bz);
    this.crackMesh.material = mat;
  }

  public hideCrack() {
    if (this.crackMesh) this.crackMesh.visible = false;
  }

  public dispose() {
    if (this.highlightMesh) {
      this.scene.remove(this.highlightMesh);
      this.highlightMesh.geometry.dispose();
      (this.highlightMesh.material as THREE.Material).dispose();
      this.highlightMesh = null;
    }
    if (this.crackMesh) {
      this.scene.remove(this.crackMesh);
      this.crackMesh.geometry.dispose();
      this.crackMesh = null;
    }
    for (const m of this.crackMaterials) {
      m.map?.dispose();
      m.dispose();
    }
    this.crackMaterials = [];
  }
}
