import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AssembledMesh } from './AssembledMesh';
import { depthTotal } from '../core/assembly';
import type { CutLayout } from '../core/cuts';
import type { SolvedDesign } from '../core/dimensions';
import type { DesignParams } from '../core/params';

type LooseControls = {
  target?: { set: (x: number, y: number, z: number) => void };
  update?: () => void;
} | null;

/** Frames the model on mount, on a big size change, or on an explicit reset. */
function CameraRig({ radius, resetKey }: { radius: number; resetKey: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as LooseControls;
  const prev = useRef({ radius: 0, resetKey: -1, aspect: 0 });

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const aspectChange =
      prev.current.aspect > 0 &&
      Math.abs(aspect - prev.current.aspect) / prev.current.aspect > 0.05;
    const radiusChange =
      Math.abs(radius - prev.current.radius) / Math.max(prev.current.radius, 1) > 0.3;
    const reset = resetKey !== prev.current.resetKey;
    prev.current = { radius, resetKey, aspect };
    if (!aspectChange && !radiusChange && !reset) return;

    // Fit the bounding sphere through whichever field of view is narrower.
    // 0.72 trims the empty space: a strip sculpture is a thin slab, so its
    // projected silhouette is smaller than its bounding sphere.
    const vFov = (45 * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const fit = radius / Math.sin(Math.min(vFov, hFov) / 2);
    const d = Math.max(60, fit * 0.72);

    camera.position.set(d * 0.72, d * 0.5, d * 0.95);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    if (controls?.target) {
      controls.target.set(0, 0, 0);
      controls.update?.();
    }
  }, [radius, resetKey, size.width, size.height, camera, controls]);

  return null;
}

interface Props {
  layout: CutLayout;
  solved: SolvedDesign;
  params: DesignParams;
  resetKey: number;
}

export function Scene3D({ layout, solved, params, resetKey }: Props) {
  const T = params.thickness;
  const gap = params.explode;
  const depth = depthTotal(layout.N, T, gap);
  const radius = 0.5 * Math.hypot(solved.finishedWidth, solved.finishedHeight, depth);

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false }}
      camera={{
        fov: 45,
        near: 1,
        far: Math.max(2000, radius * 40),
        position: [radius, radius, radius * 2],
      }}
    >
      <color attach="background" args={['#f3efe6']} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#ffffff', '#8a7355', 0.5]} />
      <directionalLight position={[radius * 0.8, radius * 1.4, radius * 1.2]} intensity={2.1} />
      <directionalLight
        position={[-radius, radius * 0.4, -radius]}
        intensity={0.55}
        color="#ffe6c0"
      />

      <CameraRig radius={radius} resetKey={resetKey} />

      <group position={[-layout.W / 2, -solved.finishedHeight / 2, -depth / 2]}>
        <AssembledMesh layout={layout} solved={solved} params={params} />
      </group>

      <gridHelper
        args={[Math.max(layout.W, depth) * 1.5, 24, '#c4b7a0', '#ded6c6']}
        position={[0, -solved.finishedHeight / 2 - 1, 0]}
      />

      <OrbitControls makeDefault enableDamping dampingFactor={0.09} />
    </Canvas>
  );
}
