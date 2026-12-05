import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { GridPlan, GridRib } from '../core/grid';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import { WOODS, type WoodType } from '../core/wood';
import { makeGrainTexture, makePlyTexture } from './stripGeometry';
import { BackplateMesh } from './Artwork3D';

interface Props {
  plan: GridPlan;
  woodRows: WoodType;
  woodCols: WoodType;
  backplate: Backplate;
  plate: PlateBox | null;
  hoverRib?: number | null;
  onHover?: (key: number | null) => void;
}

/** Plies in a sheet of this thickness (odd, about 1.4 mm each), for the edge texture. */
function pliesFor(t: number): number {
  const n = Math.max(3, Math.round(t / 1.4));
  return n % 2 ? n : n + 1;
}

/**
 * Extrude a rib outline (shape x = s, shape y = z) through the thickness (shape z), then
 * place it: rows run along x at height pos, columns along y at x = pos.
 */
export function buildRibGeometry(rib: GridRib, t: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(rib.outline.map(([s, z]) => new THREE.Vector2(s, z)));
  const uv: THREE.UVGenerator = {
    // Broad faces: grain runs along the rib.
    generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => new THREE.Vector2(v[i * 3 + 1] / 120, v[i * 3] / 400)),
    // Cut edges: plies run across the thickness.
    generateSideWallUV: (_g, v, a, b, c, d) =>
      [a, b, c, d].map((i) => new THREE.Vector2(v[i * 3 + 2] / t, (v[i * 3] + v[i * 3 + 1]) / 200)),
  };
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, UVGenerator: uv });
  const m = new THREE.Matrix4();
  if (rib.set === 'rows') {
    m.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
    m.setPosition(0, rib.pos + t / 2, 0);
  } else {
    m.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
    m.setPosition(rib.pos - t / 2, 0, 0);
  }
  geo.applyMatrix4(m);
  geo.computeVertexNormals();
  return geo;
}

function useWoodMaterials(wood: WoodType, plies: number) {
  const mats = useMemo(() => {
    const grain = makeGrainTexture(wood);
    const ply = makePlyTexture(plies, wood);
    const make = (hover: boolean) => {
      const emissive = hover ? '#7a5200' : '#000000';
      return [
        new THREE.MeshStandardMaterial({ map: grain, color: WOODS[wood].face[0], roughness: 0.7, emissive }),
        new THREE.MeshStandardMaterial({ map: ply, roughness: 0.85, emissive }),
      ];
    };
    return { normal: make(false), hover: make(true), textures: [grain, ply] };
  }, [wood, plies]);
  useEffect(
    () => () => {
      [...mats.normal, ...mats.hover].forEach((m) => m.dispose());
      mats.textures.forEach((x) => x.dispose());
    },
    [mats],
  );
  return mats;
}

function RibMesh({ rib, t, materials, onHover }: { rib: GridRib; t: number; materials: THREE.Material[]; onHover?: (k: number | null) => void }) {
  const geo = useMemo(() => buildRibGeometry(rib, t), [rib, t]);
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
export function GridArtwork3D({ plan, woodRows, woodCols, backplate, plate, hoverRib, onHover }: Props) {
  const t = plan.thickness;
  const plies = pliesFor(t);
  const rowMats = useWoodMaterials(woodRows, plies);
  const colMats = useWoodMaterials(woodCols, plies);
  return (
    <group>
      {[...plan.rows, ...plan.cols].map((rib) => {
        const set = rib.set === 'rows' ? rowMats : colMats;
        return <RibMesh key={rib.key} rib={rib} t={t} materials={hoverRib === rib.key ? set.hover : set.normal} onHover={onHover} />;
      })}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / plies} />}
    </group>
  );
}
