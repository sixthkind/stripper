import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { ContourPiece, ContourPlan } from './contour';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';

/** A flat piece (outline with cut-outs) extruded by `t`, standing at z0..z0 + t. */
export function buildPieceGeometry(outer: [number, number][], holes: [number, number][][], t: number, z0: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const uv: THREE.UVGenerator = {
    // Faces: grain runs across the piece. Cut edges: plies run through the thickness.
    generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => new THREE.Vector2(v[i * 3 + 1] / 120, v[i * 3] / 400)),
    generateSideWallUV: (_g, v, a, b, c, d) => [a, b, c, d].map((i) => new THREE.Vector2(v[i * 3 + 2] / t, (v[i * 3] + v[i * 3 + 1]) / 200)),
  };
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 4, UVGenerator: uv });
  geo.translate(0, 0, z0);
  geo.computeVertexNormals();
  return geo;
}

function PieceMesh({ piece, t, materials, onHover }: { piece: ContourPiece; t: number; materials: THREE.Material[]; onHover?: (k: number | null) => void }) {
  const geo = useMemo(() => buildPieceGeometry(piece.outer, piece.holes, t, piece.layer * t), [piece, t]);
  useEffect(() => () => geo.dispose(), [geo]);
  const hoverProps = onHover
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(piece.key);
        },
        onPointerOut: () => onHover(null),
      }
    : {};
  return <mesh geometry={geo} material={materials} castShadow receiveShadow {...hoverProps} />;
}

function WoodGroup({ pieces, wood, t, hover, onHover }: { pieces: ContourPiece[]; wood: WoodType; t: number; hover?: number | null; onHover?: (k: number | null) => void }) {
  const mats = useWoodMaterials(wood, pliesFor(t));
  return (
    <>
      {pieces.map((p) => (
        <PieceMesh key={p.key} piece={p} t={t} materials={hover === p.key ? mats.hover : mats.normal} onHover={onHover} />
      ))}
    </>
  );
}

interface Props {
  plan: Pick<ContourPlan, 'pieces' | 'thickness'>;
  woods: [WoodType, WoodType];
  alternate: boolean;
  backplate: Backplate;
  plate: PlateBox | null;
  hover?: number | null;
  onHover?: (key: number | null) => void;
}

/** The layer stack in piece coordinates (z = 0 at the back), plus optional backplate. */
export function ContourArtwork3D({ plan, woods, alternate, backplate, plate, hover, onHover }: Props) {
  const t = plan.thickness;
  const a = plan.pieces.filter((p) => !alternate || p.layer % 2 === 0);
  const b = alternate ? plan.pieces.filter((p) => p.layer % 2 === 1) : [];
  return (
    <group>
      <WoodGroup pieces={a} wood={woods[0]} t={t} hover={hover} onHover={onHover} />
      <WoodGroup pieces={b} wood={woods[1]} t={t} hover={hover} onHover={onHover} />
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / pliesFor(t)} />}
    </group>
  );
}
