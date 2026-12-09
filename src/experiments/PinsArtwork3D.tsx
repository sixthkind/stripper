import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PinsPlan } from './pins';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';

/** Instance matrices: a unit box scaled to each pin, standing on the board (z from t). */
export function pinMatrices(plan: Pick<PinsPlan, 'pins' | 'pinWidth' | 'thickness'>): THREE.Matrix4[] {
  const w = plan.pinWidth;
  return plan.pins.map((p) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, plan.thickness + p.length / 2), new THREE.Quaternion(), new THREE.Vector3(w, w, p.length)));
}

function Pins({ plan, wood }: { plan: PinsPlan; wood: WoodType }) {
  const mats = useWoodMaterials(wood, pliesFor(plan.thickness) * Math.max(1, Math.round(plan.pinWidth / plan.thickness)));
  // Box faces: ±x show the laminations' face veneer, ±y and the ends show ply edges.
  const materials = useMemo(() => [mats.normal[0], mats.normal[0], mats.normal[1], mats.normal[1], mats.normal[1], mats.normal[1]], [mats]);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    pinMatrices(plan).forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [plan]);
  return <instancedMesh key={plan.pins.length} ref={ref} args={[geo, materials, plan.pins.length]} castShadow receiveShadow />;
}

function Board({ plan, wood }: { plan: PinsPlan; wood: WoodType }) {
  const mats = useWoodMaterials(wood, pliesFor(plan.thickness));
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(plan.width, plan.height, plan.thickness);
    g.translate(plan.width / 2, plan.height / 2, plan.thickness / 2);
    return g;
  }, [plan.width, plan.height, plan.thickness]);
  useEffect(() => () => geo.dispose(), [geo]);
  const materials = useMemo(() => [mats.normal[1], mats.normal[1], mats.normal[1], mats.normal[1], mats.normal[0], mats.normal[0]], [mats]);
  return <mesh geometry={geo} material={materials} castShadow receiveShadow />;
}

/** Pins on their backboard, plus optional backplate. */
export function PinsArtwork3D({ plan, wood, boardWood, backplate, plate }: { plan: PinsPlan; wood: WoodType; boardWood: WoodType; backplate: Backplate; plate: PlateBox | null }) {
  return (
    <group>
      <Board plan={plan} wood={boardWood} />
      {plan.pins.length > 0 && <Pins plan={plan} wood={wood} />}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={plan.thickness / pliesFor(plan.thickness)} />}
    </group>
  );
}
