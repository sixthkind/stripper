import * as THREE from 'three';
import type { AssembledStrip } from '../core/assembly';
import { WOODS, type WoodType } from '../core/wood';

type V3 = [number, number, number];

/** Which surface of a strip a triangle belongs to. */
export type StripFace = 'front' | 'back' | 'cap' | 'side';

/** Material group indices on a strip geometry. */
export const GROUP = { front: 0, backCaps: 1, sides: 2 } as const;

/** Linear-RGB vertex colour for a face at height y; `side` is 0/1 for the two glue faces. */
export type FaceColorFn = (face: StripFace, y: number, side?: number) => V3;

const WHITE: V3 = [1, 1, 1];

/**
 * Build a strip as a BufferGeometry with three material groups (see GROUP):
 *  0 = front cut edge, 1 = back cut edge + end caps (both show the plywood laminations;
 *  u runs across the thickness), 2 = the two glue faces (face veneer).
 * Every vertex carries a colour from `colorAt`, used for paint and per-strip wood tones.
 */
export function buildStripGeometry(
  s: AssembledStrip,
  ys: number[],
  colorAt: FaceColorFn = () => WHITE,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const t = s.x1 - s.x0;
  const M = ys.length;

  const tri = (
    face: StripFace,
    a: V3, b: V3, c: V3,
    na: V3, nb: V3, nc: V3,
    ua: number[], ub: number[], uc: number[],
    want: V3,
    side?: number,
  ) => {
    // Ensure counter-clockwise winding as seen from outside.
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cx = ab[1] * ac[2] - ab[2] * ac[1];
    const cy = ab[2] * ac[0] - ab[0] * ac[2];
    const cz = ab[0] * ac[1] - ab[1] * ac[0];
    if (cx * want[0] + cy * want[1] + cz * want[2] < 0) {
      [b, c] = [c, b];
      [nb, nc] = [nc, nb];
      [ub, uc] = [uc, ub];
    }
    pos.push(...a, ...b, ...c);
    nor.push(...na, ...nb, ...nc);
    uv.push(...ua, ...ub, ...uc);
    col.push(...colorAt(face, a[1], side), ...colorAt(face, b[1], side), ...colorAt(face, c[1], side));
  };
  const quad = (face: StripFace, p: V3[], n: V3[], u: number[][], want: V3, side?: number) => {
    tri(face, p[0], p[1], p[2], n[0], n[1], n[2], u[0], u[1], u[2], want, side);
    tri(face, p[0], p[2], p[3], n[0], n[2], n[3], u[0], u[2], u[3], want, side);
  };

  const faceNormal = (yv: number[], z: number[], j: number, sign: number): V3 => {
    const a = Math.max(0, j - 1);
    const b = Math.min(M - 1, j + 1);
    const dz = z[b] - z[a];
    const dy = yv[b] - yv[a];
    const l = Math.hypot(dz, dy) || 1;
    return [0, (-dz / l) * sign, (dy / l) * sign];
  };

  const geo = new THREE.BufferGeometry();
  const ux = (x: number) => (x - s.x0) / t;

  const edgeFace = (face: StripFace, yv: number[], z: number[], sign: number) => {
    for (let j = 0; j < M - 1; j++) {
      const n0 = faceNormal(yv, z, j, sign);
      const n1 = faceNormal(yv, z, j + 1, sign);
      quad(
        face,
        [
          [s.x0, yv[j], z[j]],
          [s.x1, yv[j], z[j]],
          [s.x1, yv[j + 1], z[j + 1]],
          [s.x0, yv[j + 1], z[j + 1]],
        ],
        [n0, n0, n1, n1],
        [
          [ux(s.x0), yv[j] / 100],
          [ux(s.x1), yv[j] / 100],
          [ux(s.x1), yv[j + 1] / 100],
          [ux(s.x0), yv[j + 1] / 100],
        ],
        [0, 0, sign],
      );
    }
  };

  // --- group 0: front cut edge
  edgeFace('front', s.yFront, s.zFront, 1);
  const frontCount = pos.length / 3;

  // --- group 1: back cut edge + end caps
  edgeFace('back', s.yBack, s.zBack, -1);
  for (const [j, ny] of [
    [0, -1],
    [M - 1, 1],
  ] as const) {
    const n: V3 = [0, ny, 0];
    quad(
      'cap',
      [
        [s.x0, s.yBack[j], s.zBack[j]],
        [s.x1, s.yBack[j], s.zBack[j]],
        [s.x1, s.yFront[j], s.zFront[j]],
        [s.x0, s.yFront[j], s.zFront[j]],
      ],
      [n, n, n, n],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      n,
    );
  }
  const edgeCount = pos.length / 3;

  // --- group 2: glue faces (sheet faces after rotation)
  for (const [x, nx, side] of [
    [s.x0, -1, 0],
    [s.x1, 1, 1],
  ] as const) {
    const n: V3 = [nx, 0, 0];
    for (let j = 0; j < M - 1; j++) {
      quad(
        'side',
        [
          [x, s.yBack[j], s.zBack[j]],
          [x, s.yFront[j], s.zFront[j]],
          [x, s.yFront[j + 1], s.zFront[j + 1]],
          [x, s.yBack[j + 1], s.zBack[j + 1]],
        ],
        [n, n, n, n],
        [
          [s.zBack[j] / 120, s.yBack[j] / 400],
          [s.zFront[j] / 120, s.yFront[j] / 400],
          [s.zFront[j + 1] / 120, s.yFront[j + 1] / 400],
          [s.zBack[j + 1] / 120, s.yBack[j + 1] / 400],
        ],
        n,
        side,
      );
    }
  }
  const total = pos.length / 3;

  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.addGroup(0, frontCount, GROUP.front);
  geo.addGroup(frontCount, edgeCount - frontCount, GROUP.backCaps);
  geo.addGroup(edgeCount, total - edgeCount, GROUP.sides);
  geo.computeBoundingSphere();
  return geo;
}

/** Texture with alternating veneer plies, mapped across the strip thickness. */
export function makePlyTexture(plies: number, wood: WoodType = 'birch'): THREE.Texture {
  const [light, dark] = WOODS[wood].plies;
  const n = Math.max(1, Math.round(plies));
  const px = 16;
  const c = document.createElement('canvas');
  c.width = n * px;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? dark : light;
    ctx.fillRect(i * px, 0, px, 4);
    ctx.fillStyle = 'rgba(40,25,12,0.45)';
    ctx.fillRect(i * px, 0, 1, 4); // glue line
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Face-veneer grain running along the strip: white base with streaks, multiplied by the
 * wood's face tone (via vertex or material colour).
 */
export function makeGrainTexture(wood: WoodType = 'birch'): THREE.Texture {
  const [gr, gg, gb, strength] = WOODS[wood].grain;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256;
    ctx.strokeStyle = `rgba(${gr},${gg},${gb},${Math.min(0.5, (0.04 + rnd() * 0.08) * strength)})`;
    ctx.lineWidth = 0.5 + rnd() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) ctx.lineTo(x + Math.sin(y / 40 + i) * 3, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
