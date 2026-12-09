import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { LineRib, LinesPlan } from './lines';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { extrudeOutline, placeRib, pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';

interface Props {
  plan: Pick<LinesPlan, 'bySet' | 'thickness'>;
  woods: WoodType[];
  backplate: Backplate;
  plate: PlateBox | null;
  hoverRib?: number | null;
  onHover?: (key: number | null) => void;
}

export function buildLineRibGeometry(rib: LineRib, t: number): THREE.BufferGeometry {
  return placeRib(extrudeOutline(rib.outline, t), rib.start, rib.dir, t);
}

function RibMesh({ rib, t, materials, onHover }: { rib: LineRib; t: number; materials: THREE.Material[]; onHover?: (k: number | null) => void }) {
  const geo = useMemo(() => buildLineRibGeometry(rib, t), [rib, t]);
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

/** One set's ribs: one wood per set, so the materials hook runs once per set component. */
function SetGroup({ ribs, wood, t, hoverRib, onHover }: { ribs: LineRib[]; wood: WoodType; t: number; hoverRib?: number | null; onHover?: (k: number | null) => void }) {
  const mats = useWoodMaterials(wood, pliesFor(t));
  return (
    <>
      {ribs.map((rib) => (
        <RibMesh key={rib.key} rib={rib} t={t} materials={hoverRib === rib.key ? mats.hover : mats.normal} onHover={onHover} />
      ))}
    </>
  );
}

/** Any line-engine plan in piece coordinates (z = 0 at the back), plus optional backplate. */
export function LineArtwork3D({ plan, woods, backplate, plate, hoverRib, onHover }: Props) {
  const t = plan.thickness;
  return (
    <group>
      {plan.bySet.map((ribs, set) => (
        <SetGroup key={set} ribs={ribs} wood={woods[set] ?? woods[0] ?? 'birch'} t={t} hoverRib={hoverRib} onHover={onHover} />
      ))}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / pliesFor(t)} />}
    </group>
  );
}
