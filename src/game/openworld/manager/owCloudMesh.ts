/** Periodic, original voxel cloud pattern; no texture fetches or per-frame meshes. */
import * as THREE from 'three';

const GRID = 28;
const CELL = 8;
export const OW_CLOUD_SPAN = GRID * CELL;
export const OW_CLOUD_HEIGHT = 73;
const DEPTH = 3;

function wrap(i: number, span: number) { return ((i % span) + span) % span; }
function hash(x: number, z: number, seed: number) {
  let h = Math.imul(x + seed, 374761393) ^ Math.imul(z + seed * 3, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

// Periodic value noise: adjacent tiles meet without a visible straight seam.
function noise(x: number, z: number, scale: number, seed: number) {
  const tile = GRID / scale;
  const u = x / scale, v = z / scale;
  const ix = Math.floor(u), iz = Math.floor(v);
  const fx = u - ix, fz = v - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const sample = (a: number, b: number) => hash(wrap(a, tile), wrap(b, tile), seed);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(sample(ix, iz), sample(ix + 1, iz), sx),
    THREE.MathUtils.lerp(sample(ix, iz + 1), sample(ix + 1, iz + 1), sx), sz
  );
}

const occupied = new Uint8Array(GRID * GRID);
for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
  // Two scales give broad connected silhouettes with pixel-shaped detail.
  occupied[z * GRID + x] = noise(x, z, 4, 131) * 0.64 + noise(x, z, 7, 752) * 0.36 > 0.50 ? 1 : 0;
}
const cloudAt = (x: number, z: number) => occupied[wrap(z, GRID) * GRID + wrap(x, GRID)] !== 0;

type Point = [number, number, number];
function buildCloudGeometry(flat: boolean) {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  function quad(a: Point, b: Point, c: Point, d: Point, shade: number) {
    const base = vertices.length / 3;
    for (const point of [a, b, c, d]) {
      vertices.push(...point);
      colors.push(shade, shade, shade);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // Greedy rectangles for top/bottom: each solid region needs far fewer quads
  // than a stack of independent boxes, while retaining its exact square edge.
  const visited = new Uint8Array(occupied.length);
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) {
    const available = (a: number, b: number) => cloudAt(a, b) && !visited[b * GRID + a];
    if (!available(x, z)) continue;
    let w = 1, d = 1;
    while (x + w < GRID && available(x + w, z)) w++;
    outer: while (z + d < GRID) {
      for (let i = 0; i < w; i++) if (!available(x + i, z + d)) break outer;
      d++;
    }
    for (let j = 0; j < d; j++) visited.fill(1, (z + j) * GRID + x, (z + j) * GRID + x + w);
    const x0 = x * CELL, x1 = (x + w) * CELL, z0 = z * CELL, z1 = (z + d) * CELL;
    if (flat) quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], 0.94);
    else {
      quad([x0, DEPTH, z1], [x1, DEPTH, z1], [x1, DEPTH, z0], [x0, DEPTH, z0], 1);
      quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], 0.75);
    }
  }
  if (!flat) {
    // Merge runs of exposed side faces. Shared sides, including the tile seam,
    // are never emitted; no overlapping transparent volumes or Z-fighting.
    for (let x = 0; x < GRID; x++) for (const dx of [-1, 1]) {
      for (let z = 0; z < GRID;) {
        if (!cloudAt(x, z) || cloudAt(x + dx, z)) { z++; continue; }
        const start = z++;
        while (z < GRID && cloudAt(x, z) && !cloudAt(x + dx, z)) z++;
        const a = (x + (dx === 1 ? 1 : 0)) * CELL, b = start * CELL, c = z * CELL;
        if (dx === 1) quad([a,0,b], [a,DEPTH,b], [a,DEPTH,c], [a,0,c], 0.88);
        else quad([a,0,c], [a,DEPTH,c], [a,DEPTH,b], [a,0,b], 0.82);
      }
    }
    for (let z = 0; z < GRID; z++) for (const dz of [-1, 1]) {
      for (let x = 0; x < GRID;) {
        if (!cloudAt(x, z) || cloudAt(x, z + dz)) { x++; continue; }
        const start = x++;
        while (x < GRID && cloudAt(x, z) && !cloudAt(x, z + dz)) x++;
        const a = (z + (dz === 1 ? 1 : 0)) * CELL, b = start * CELL, c = x * CELL;
        if (dz === 1) quad([c,0,a], [c,DEPTH,a], [b,DEPTH,a], [b,0,a], 0.87);
        else quad([b,0,a], [b,DEPTH,a], [c,DEPTH,a], [c,0,a], 0.83);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function buildCloudTiles() {
  const group = new THREE.Group();
  const fancyGeometry = buildCloudGeometry(false);
  const flatGeometry = buildCloudGeometry(true);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
    const mesh = new THREE.Mesh(fancyGeometry, material);
    mesh.position.set(x * OW_CLOUD_SPAN, 0, z * OW_CLOUD_SPAN);
    group.add(mesh);
  }
  return { group, fancyGeometry, flatGeometry, material };
}
