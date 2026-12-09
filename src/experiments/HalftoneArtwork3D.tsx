import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HalftonePlan } from './halftone';
import type { Backplate } from '../core/types';
import type { PlateBox } from '../core/backplate';
import type { WoodType } from '../core/wood';
import { BackplateMesh } from '../ui/Artwork3D';
import { pliesFor, useWoodMaterials } from '../ui/GridArtwork3D';
import { buildPieceGeometry } from './ContourArtwork3D';
import { circlePts } from './pieceTemplate';

/**
 * Panel geometry: a slab with every hole cut through, and (for blind holes) a solid slab behind
 * the holes' deepest point. Holes all get the same top slab; plugs fill each blind hole up to
 * its depth.
 */
export function halftoneSlabs(plan: HalftonePlan): { holed: THREE.ExtrudeGeometry; solid: THREE.ExtrudeGeometry | null; plugs: { x: number; y: number; r: number; z0: number; z1: number }[] } {
  const t = plan.thickness;
  const deepest = Math.max(0, ...plan.holes.map((h) => Math.min(t, h.depth)));
  const rect: [number, number][] = [
    [0, 0],
    [plan.width, 0],
    [plan.width, plan.height],
    [0, plan.height],
  ];
  const holes = plan.holes.map((h) => circlePts(h.x, h.y, h.d / 2, 16).reverse());
  const z0 = t - deepest;
  const holed = buildPieceGeometry(rect, holes, deepest || t, deepest ? z0 : 0);
  const solid = deepest && z0 > 1e-6 ? buildPieceGeometry(rect, [], z0, 0) : null;
  const plugs = plan.holes.filter((h) => h.depth < deepest - 1e-6).map((h) => ({ x: h.x, y: h.y, r: h.d / 2, z0, z1: t - h.depth }));
  return { holed, solid, plugs };
}

export function HalftoneArtwork3D({ plan, wood, backplate, plate }: { plan: HalftonePlan; wood: WoodType; backplate: Backplate; plate: PlateBox | null }) {
  const mats = useWoodMaterials(wood, pliesFor(plan.thickness));
  const geo = useMemo(() => halftoneSlabs(plan), [plan]);
  useEffect(
    () => () => {
      geo.holed.dispose();
      geo.solid?.dispose();
    },
    [geo],
  );
  const cyl = useMemo(() => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 16);
    c.rotateX(Math.PI / 2);
    return c;
  }, []);
  useEffect(() => () => cyl.dispose(), [cyl]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    geo.plugs.forEach((p, i) =>
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, (p.z0 + p.z1) / 2), new THREE.Quaternion(), new THREE.Vector3(p.r, p.r, p.z1 - p.z0))),
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [geo]);
  return (
    <group>
      <mesh geometry={geo.holed} material={mats.normal} castShadow receiveShadow />
      {geo.solid && <mesh geometry={geo.solid} material={mats.normal} castShadow receiveShadow />}
      {geo.plugs.length > 0 && <instancedMesh key={geo.plugs.length} ref={ref} args={[cyl, mats.normal[0], geo.plugs.length]} receiveShadow />}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={plan.thickness / pliesFor(plan.thickness)} />}
    </group>
  );
}
