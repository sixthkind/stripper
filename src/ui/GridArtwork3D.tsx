import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { GridPlan, GridRib } from '../core/grid';
import type { Backplate, Paint } from '../core/types';
import { mixHex, variesAlongStrip } from '../core/paint';
import { ribPaintAt, ribPaintedSurfaces } from '../core/gridPaint';
import type { PlateBox } from '../core/backplate';
import { WOODS, type WoodType } from '../core/wood';
import { makeGrainTexture, makePlyTexture } from './stripGeometry';
import { BackplateMesh } from './Artwork3D';

interface Props {
  plan: GridPlan;
  woodRows: WoodType;
  woodCols: WoodType;
  paint: Paint;
  backplate: Backplate;
  plate: PlateBox | null;
  hoverRib?: number | null;
  onHover?: (key: number | null) => void;
}

/** Plies in a sheet of this thickness (odd, about 1.4 mm each), for the edge texture. */
export function pliesFor(t: number): number {
  const n = Math.max(3, Math.round(t / 1.4));
  return n % 2 ? n : n + 1;
}

/** Extrude a rib outline (shape x = s, shape y = z) through the thickness (shape z = 0..t). */
export function extrudeOutline(outline: [number, number][], t: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(outline.map(([s, z]) => new THREE.Vector2(s, z)));
  const uv: THREE.UVGenerator = {
    // Broad faces: grain runs along the rib.
    generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => new THREE.Vector2(v[i * 3 + 1] / 120, v[i * 3] / 400)),
    // Cut edges: plies run across the thickness.
    generateSideWallUV: (_g, v, a, b, c, d) =>
      [a, b, c, d].map((i) => new THREE.Vector2(v[i * 3 + 2] / t, (v[i * 3] + v[i * 3 + 1]) / 200)),
  };
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, UVGenerator: uv });
}

/**
 * Place an extruded outline on the piece: s runs along unit direction `dir` from `start`, z
 * out from the wall, and the thickness is centred on the rib line. The basis (dir, z, -n)
 * keeps the determinant at +1 so faces stay outward.
 */
export function placeRib(geo: THREE.BufferGeometry, start: [number, number], dir: [number, number], t: number): THREE.BufferGeometry {
  const n: [number, number] = [-dir[1], dir[0]];
  const m = new THREE.Matrix4();
  m.makeBasis(new THREE.Vector3(dir[0], dir[1], 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-n[0], -n[1], 0));
  m.setPosition(start[0] + (n[0] * t) / 2, start[1] + (n[1] * t) / 2, 0);
  geo.applyMatrix4(m);
  geo.computeVertexNormals();
  return geo;
}

/** A grid rib, placed from its origin along its direction (axis-aligned, or turned 45°). */
export function buildRibGeometry(rib: GridRib, t: number): THREE.BufferGeometry {
  return placeRib(extrudeOutline(rib.outline, t), rib.origin, rib.dir, t);
}

const ROUGHNESS: Record<Paint['finish'], number> = { matte: 0.92, satin: 0.55, gloss: 0.22 };

/** Opaque paint: colour comes from the vertex colours. */
function usePaintMaterials(finish: Paint['finish']) {
  const mats = useMemo(() => {
    const make = (hover: boolean) =>
      new THREE.MeshStandardMaterial({ roughness: ROUGHNESS[finish], metalness: 0, vertexColors: true, emissive: hover ? '#7a5200' : '#000000' });
    return { normal: make(false), hover: make(true) };
  }, [finish]);
  useEffect(
    () => () => {
      mats.normal.dispose();
      mats.hover.dispose();
    },
    [mats],
  );
  return mats;
}

/** Vertex colours for one rib: the paint colour where it is painted, white elsewhere. */
export function paintColours(geo: THREE.BufferGeometry, rib: GridRib, counts: { rows: number; cols: number }, H: number, paint: Paint) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3).fill(1);
  if (paint.mode !== 'natural') {
    const cache = new Map<string, [number, number, number]>();
    const rgb = (hex: string) => {
      let v = cache.get(hex);
      if (!v) {
        // A stain tints the wood rather than hiding it; lift it so the grain stays visible.
        const c = new THREE.Color(paint.stain ? mixHex(hex, '#ffffff', 0.2) : hex);
        v = [c.r, c.g, c.b];
        cache.set(hex, v);
      }
      return v;
    };
    const varies = variesAlongStrip(paint);
    // The two broad faces are the extrusion caps, with normals along the rib's thickness.
    // Side 0 is the face on the +normal side of the rib line.
    const nx = -rib.dir[1];
    const ny = rib.dir[0];
    const normals = geo.attributes.normal;
    for (let i = 0; i < n; i++) {
      const dot = normals.getX(i) * nx + normals.getY(i) * ny;
      const side = Math.abs(dot) > 0.9 ? (dot > 0 ? 0 : 1) : undefined;
      const v = Math.min(1, Math.max(0, geo.attributes.position.getY(i) / Math.max(1, H)));
      const hex = varies ? ribPaintAt(paint, rib.set, rib.index, counts, v, side) : ribPaintAt(paint, rib.set, rib.index, counts, 0.5, side);
      if (hex) col.set(rgb(hex), i * 3);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

export function useWoodMaterials(wood: WoodType, plies: number, vertexColors = false) {
  const mats = useMemo(() => {
    const grain = makeGrainTexture(wood);
    const ply = makePlyTexture(plies, wood);
    const make = (hover: boolean) => {
      const emissive = hover ? '#7a5200' : '#000000';
      return [
        new THREE.MeshStandardMaterial({ map: grain, color: WOODS[wood].face[0], roughness: 0.7, emissive, vertexColors }),
        new THREE.MeshStandardMaterial({ map: ply, roughness: 0.85, emissive, vertexColors }),
      ];
    };
    return { normal: make(false), hover: make(true), textures: [grain, ply] };
  }, [wood, plies, vertexColors]);
  useEffect(
    () => () => {
      [...mats.normal, ...mats.hover].forEach((m) => m.dispose());
      mats.textures.forEach((x) => x.dispose());
    },
    [mats],
  );
  return mats;
}

function RibMesh({
  rib,
  t,
  materials,
  paint,
  counts,
  height,
  onHover,
}: {
  rib: GridRib;
  t: number;
  materials: THREE.Material[];
  paint: Paint;
  counts: { rows: number; cols: number };
  height: number;
  onHover?: (k: number | null) => void;
}) {
  const geo = useMemo(() => {
    const g = buildRibGeometry(rib, t);
    paintColours(g, rib, counts, height, paint);
    return g;
  }, [rib, t, paint, counts, height]);
  useEffect(() => () => geo.dispose(), [geo]);
  const hoverProps = onHover
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(rib.key);
        },
        onPointerOut: () => onHover(null),
      }
    : {};
  return <mesh geometry={geo} material={materials} castShadow receiveShadow {...hoverProps} />;
}

/** The egg-crate grid in grid coordinates (z = 0 at the back), plus optional backplate. */
export function GridArtwork3D({ plan, woodRows, woodCols, paint, backplate, plate, hoverRib, onHover }: Props) {
  const t = plan.thickness;
  const plies = pliesFor(t);
  const stain = paint.mode !== 'natural' && paint.stain;
  const rowMats = useWoodMaterials(woodRows, plies, stain);
  const colMats = useWoodMaterials(woodCols, plies, stain);
  const coat = usePaintMaterials(paint.finish);
  const counts = useMemo(() => ({ rows: plan.rows.length, cols: plan.cols.length }), [plan.rows.length, plan.cols.length]);
  const { faces, edges } = ribPaintedSurfaces(paint);
  return (
    <group>
      {[...plan.rows, ...plan.cols].map((rib) => {
        const set = rib.set === 'rows' ? rowMats : colMats;
        const h = hoverRib === rib.key;
        const wood = h ? set.hover : set.normal;
        const paintMat = h ? coat.hover : coat.normal;
        // Group 0 is the broad faces, group 1 the cut edges.
        const materials = [faces && !stain ? paintMat : wood[0], edges && !stain ? paintMat : wood[1]];
        return <RibMesh key={rib.key} rib={rib} t={t} materials={materials} paint={paint} counts={counts} height={plan.height} onHover={onHover} />;
      })}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / plies} />}
    </group>
  );
}
