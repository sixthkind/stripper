import { BufferGeometry, Matrix4, Mesh, Object3D, Vector3 } from 'three';
import type { DepthMap } from '../core/types';
import { renderDepth, type View } from '../core/patterns/model';

export const MODEL_ACCEPT = '.stl,.obj,.ply,.glb,.gltf';

/** Loaded meshes by file name, kept in memory only so the view can be changed (saves keep just the depth image). */
const meshes = new Map<string, Float32Array>();

export function hasMesh(name: string): boolean {
  return meshes.has(name);
}

/** Triangle soup (9 floats per triangle) of one geometry, transformed by `m`. */
function trianglesOf(g: BufferGeometry, m: Matrix4, out: number[]) {
  const pos = g.getAttribute('position');
  if (!pos) return;
  const idx = g.getIndex();
  const n = idx ? idx.count : pos.count;
  const v = new Vector3();
  for (let i = 0; i + 2 < n; i += 3) {
    for (let c = 0; c < 3; c++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i + c) : i + c).applyMatrix4(m);
      out.push(v.x, v.y, v.z);
    }
  }
}

function sceneTriangles(root: Object3D): Float32Array {
  root.updateMatrixWorld(true);
  const out: number[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) trianglesOf((o as Mesh).geometry, o.matrixWorld, out);
  });
  return Float32Array.from(out);
}

/** Parse an STL / OBJ / PLY / glTF (.glb, or a .gltf with embedded data) file into triangles. */
async function parseModel(file: File): Promise<Float32Array> {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  const buf = await file.arrayBuffer();
  switch (ext) {
    case 'stl': {
      const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
      return sceneTriangles(new Mesh(new STLLoader().parse(buf)));
    }
    case 'ply': {
      const { PLYLoader } = await import('three/examples/jsm/loaders/PLYLoader.js');
      return sceneTriangles(new Mesh(new PLYLoader().parse(buf)));
    }
    case 'obj': {
      const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
      return sceneTriangles(new OBJLoader().parse(new TextDecoder().decode(buf)));
    }
    case 'glb':
    case 'gltf': {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().parseAsync(buf, '');
      return sceneTriangles(gltf.scene);
    }
    default:
      throw new Error('Unsupported file: use STL, OBJ, PLY or glTF (.glb)');
  }
}

/** Load a model file and render it from `view`. The mesh is kept for re-rendering from other views. */
export async function loadModel(file: File, view: View): Promise<DepthMap> {
  const tris = await parseModel(file);
  if (tris.length < 9) throw new Error('No triangles found in the model');
  meshes.set(file.name, tris);
  return renderDepth(tris, view, file.name);
}

/** Re-render a loaded model from a new view, or null if it is no longer in memory (e.g. after a reload). */
export function rerenderModel(name: string, view: View): DepthMap | null {
  const tris = meshes.get(name);
  return tris ? renderDepth(tris, view, name) : null;
}

/** Depth image as a thumbnail data URL: near = light, background = dark blue-grey. */
export function depthThumb(dm: DepthMap): string {
  const c = document.createElement('canvas');
  c.width = dm.w;
  c.height = dm.h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(dm.w, dm.h);
  for (let i = 0; i < dm.w * dm.h; i++) {
    const g = Math.round(40 + dm.depth[i] * 215);
    img.data.set(dm.mask[i] ? [g, g, g, 255] : [30, 34, 44, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
