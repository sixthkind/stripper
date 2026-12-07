import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildEdgeSegments, buildStripTriangles, depthTotal } from '../core/assembly';
import type { CutLayout } from '../core/cuts';
import type { SolvedDesign } from '../core/dimensions';
import type { DesignParams } from '../core/params';

const LIGHT_WOOD = '#d9ae76';
const DARK_WOOD = '#b47f48';

interface Props {
  layout: CutLayout;
  solved: SolvedDesign;
  params: DesignParams;
}

export function AssembledMesh({ layout, solved, params }: Props) {
  const T = params.thickness;
  const gap = params.explode;

  const stripGeometries = useMemo(() => {
    const geoms: THREE.BufferGeometry[] = [];
    for (let i = 0; i < layout.N; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(buildStripTriangles(layout, i, T, gap), 3),
      );
      g.computeVertexNormals();
      geoms.push(g);
    }
    return geoms;
  }, [layout, layout.N, T, gap]);

  useEffect(() => () => stripGeometries.forEach((g) => g.dispose()), [stripGeometries]);

  const edgeGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(buildEdgeSegments(layout, T, gap), 3));
    return g;
  }, [layout, T, gap]);

  useEffect(() => () => edgeGeometry.dispose(), [edgeGeometry]);

  const boundsGeometry = useMemo(() => {
    const d = depthTotal(layout.N, T, gap);
    return new THREE.EdgesGeometry(
      new THREE.BoxGeometry(solved.finishedWidth, solved.finishedHeight, d),
    );
  }, [layout.N, T, gap, solved.finishedWidth, solved.finishedHeight]);

  useEffect(() => () => boundsGeometry.dispose(), [boundsGeometry]);

  return (
    <>
      {stripGeometries.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial
            color={params.alternateColors ? (i % 2 === 0 ? LIGHT_WOOD : DARK_WOOD) : LIGHT_WOOD}
            roughness={0.86}
            metalness={0}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {params.showEdges && (
        <lineSegments geometry={edgeGeometry} renderOrder={2}>
          <lineBasicMaterial color="#4a3018" transparent opacity={0.5} depthWrite={false} />
        </lineSegments>
      )}

      {params.showBounds && (
        <lineSegments geometry={boundsGeometry} renderOrder={3}>
          <lineBasicMaterial color="#2f6f9f" transparent opacity={0.65} depthWrite={false} />
        </lineSegments>
      )}
    </>
  );
}
