import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Assembly } from '../core/assembly';
import type { Backplate, Paint } from '../core/types';
import type { PlateBox } from '../core/backplate';
import { Artwork3D } from './Artwork3D';

interface Props {
  assembly: Assembly;
  plies: number;
  paint: Paint;
  backplate: Backplate;
  /** Backplate extents, or null when there is no backplate. */
  plate: PlateBox | null;
  hoverStrip: number | null;
  onHover: (i: number | null) => void;
}
function FitCamera({ size, fitKey }: { size: number; fitKey: string }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const dist = (size / (2 * Math.tan((cam.fov * Math.PI) / 360))) * 1.25;
    cam.position.set(dist * 0.45, dist * 0.2, dist * 0.9);
    cam.near = Math.max(0.1, dist / 200);
    cam.far = dist * 20;
    cam.updateProjectionMatrix();
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (c) {
      c.target.set(0, 0, 0);
      c.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, controls]);
  return null;
}

export function Model3D({ assembly, plies, paint, backplate, plate, hoverStrip, onHover }: Props) {
  const [azimuth, setAzimuth] = useState(115);
  const [elevation, setElevation] = useState(30);
  const [wall, setWall] = useState(true);
  const [wallColor, setWallColor] = useState('#f2efe9');
  const [fitNonce, setFitNonce] = useState(0);

  const { min, max } = assembly.bounds;
  const center: [number, number, number] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const size = plate
    ? Math.max(plate.x1 - plate.x0, plate.y1 - plate.y0, 1)
    : Math.max(max[0] - min[0], max[1] - min[1], 1);
  const wallZ = (plate ? plate.z0 : min[2]) - 0.5;
  const depth = max[2] - min[2];
  // Refit only when the overall footprint changes noticeably, not on every slider tick.
  const fitKey = `${Math.round(size / 50)}-${fitNonce}`;

  const az = (azimuth * Math.PI) / 180;
  const el = (elevation * Math.PI) / 180;
  const R = size * 1.5;
  const lightPos: [number, number, number] = [
    Math.cos(az) * Math.cos(el) * R,
    Math.sin(az) * Math.cos(el) * R,
    Math.sin(el) * R,
  ];

  return (
    <div className="viewport3d">
      <Canvas shadows camera={{ fov: 35, position: [0, 0, size * 2] }} gl={{ antialias: true }}>
        <color attach="background" args={['#1d1f24']} />
        <hemisphereLight args={['#fff8ec', '#40362a', 0.55]} />
        <directionalLight
          position={lightPos}
          intensity={2.2}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-size}
          shadow-camera-right={size}
          shadow-camera-top={size}
          shadow-camera-bottom={-size}
          shadow-camera-near={1}
          shadow-camera-far={R * 3}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-lightPos[0], -lightPos[1] * 0.3, lightPos[2]]} intensity={0.25} />
        <group position={[-center[0], -center[1], -center[2]]}>
          <Artwork3D
            assembly={assembly}
            plies={plies}
            paint={paint}
            backplate={backplate}
            plate={plate}
            hoverStrip={hoverStrip}
            onHover={onHover}
          />
          {wall && (
            <mesh position={[center[0], center[1], wallZ]} receiveShadow>
              <planeGeometry args={[size * 4, size * 4]} />
              <meshStandardMaterial color={wallColor} roughness={0.95} />
            </mesh>
          )}
        </group>
        <OrbitControls makeDefault enableDamping />
        <FitCamera size={size} fitKey={fitKey} />
      </Canvas>
      <div className="hud">
        <label>
          Light direction
          <input type="range" min={0} max={360} value={azimuth} onChange={(e) => setAzimuth(+e.target.value)} />
        </label>
        <label>
          Light height
          <input type="range" min={5} max={85} value={elevation} onChange={(e) => setElevation(+e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={wall} onChange={(e) => setWall(e.target.checked)} /> Wall
          <input
            type="color"
            value={wallColor}
            onChange={(e) => setWallColor(e.target.value)}
            title="Wall colour"
            aria-label="Wall colour"
          />
        </label>
        <button onClick={() => setFitNonce((n) => n + 1)}>Reset view</button>
        <span className="muted">Relief depth {depth.toFixed(0)} mm</span>
      </div>
    </div>
  );
}
