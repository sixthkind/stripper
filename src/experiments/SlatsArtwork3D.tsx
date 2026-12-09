import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { SlatsPlan } from './slats';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';

/** Each slat as a unit box scaled to w × length × t, turned about its vertical pivot. */
export function slatMatrices(plan: SlatsPlan): THREE.Matrix4[] {
  const t = plan.thickness;
  return plan.slats.map((s) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(s.x, plan.height / 2, plan.railDepth / 2),
      // A turn of −θ about y brings the right edge (+x) forward (+z).
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-s.angle * Math.PI) / 180),
      new THREE.Vector3(plan.slatWidth, plan.slatLength, t),
    ),
  );
}

export function SlatsArtwork3D({
  plan,
  wood,
  backplate,
  plate,
  hover,
  onHover,
}: {
  plan: SlatsPlan;
  wood: WoodType;
  backplate: Backplate;
  plate: PlateBox | null;
  hover?: number | null;
  onHover?: (k: number | null) => void;
}) {
  const t = plan.thickness;
  const mats = useWoodMaterials(wood, pliesFor(t));
  const [face, ply] = mats.normal;
  // Box faces px, nx, py, ny, pz, nz: slats show veneer front and back, rails on top and bottom.
  const slatMats = useMemo(() => [ply, ply, ply, ply, face, face], [face, ply]);
  const railMats = useMemo(() => [ply, ply, face, face, ply, ply], [face, ply]);
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const rails = useMemo(() => {
    const g = new THREE.BoxGeometry(plan.width, t, plan.railDepth);
    g.translate(plan.width / 2, 0, plan.railDepth / 2);
    return g;
  }, [plan.width, plan.railDepth, t]);
  useEffect(() => () => box.dispose(), [box]);
  useEffect(() => () => rails.dispose(), [rails]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    slatMatrices(plan).forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [plan]);
  const hoverProps = onHover
    ? {
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.instanceId !== undefined) onHover(plan.slats[e.instanceId]?.key ?? null);
        },
        onPointerOut: () => onHover(null),
      }
    : {};
  return (
    <group>
      {plan.slats.length > 0 && <instancedMesh key={plan.slats.length} ref={ref} args={[box, slatMats, plan.slats.length]} castShadow receiveShadow {...hoverProps} />}
      {hover !== null && hover !== undefined && plan.slats[hover] && (
        <mesh geometry={box} material={mats.hover} matrixAutoUpdate={false} matrix={slatMatrices(plan)[hover]} />
      )}
      <mesh geometry={rails} material={railMats} position={[0, t / 2, 0]} castShadow receiveShadow />
      <mesh geometry={rails} material={railMats} position={[0, plan.height - t / 2, 0]} castShadow receiveShadow />
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={t / pliesFor(t)} />}
    </group>
  );
}
