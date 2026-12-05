import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { LatticePlan, LatticeRib as TriRib } from './lattice';
import type { Backplate, TriSet } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { extrudeOutline, placeRib, pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';

interface Props {
  plan: Pick<LatticePlan, 'ribs' | 'thickness'>;
  woods: Record<TriSet, WoodType>;
  backplate: Backplate;
  plate: PlateBox | null;
  hoverRib?: number | null;
  onHover?: (key: number | null) => void;
}

export function buildTriRibGeometry(rib: TriRib, t: number): THREE.BufferGeometry {
  return placeRib(extrudeOutline(rib.outline, t), rib.start, rib.dir, t);
}

function TriRibMesh({ rib, t, materials, onHover }: { rib: TriRib; t: number; materials: THREE.Material[]; onHover?: (k: number | null) => void }) {
  const geo = useMemo(() => buildTriRibGeometry(rib, t), [rib, t]);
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

/** The tri-grid or hex lattice in piece coordinates (z = 0 at the back), plus optional backplate. */
export function TriArtwork3D({ plan, woods, backplate, plate, hoverRib, onHover }: Props) {
  const t = plan.thickness;
  const plies = pliesFor(t);
  const mats: Record<TriSet, ReturnType<typeof useWoodMaterials>> = {
    a: useWoodMaterials(woods.a, plies),
    b: useWoodMaterials(woods.b, plies),
    c: useWoodMaterials(woods.c, plies),
  };
  return (
    <group>
      {plan.ribs.map((rib) => {
        const set = mats[rib.set];
        return <TriRibMesh key={rib.key} rib={rib} t={t} materials={hoverRib === rib.key ? set.hover : set.normal} onHover={onHover} />;
      })}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / plies} />}
    </group>
  );
}
