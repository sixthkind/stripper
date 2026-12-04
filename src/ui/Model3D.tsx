import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Assembly, AssembledStrip } from '../core/assembly';
import { buildStripGeometry, makeGrainTexture, makePlyTexture } from './stripGeometry';

interface Props {
  assembly: Assembly;
  plies: number;
  hoverStrip: number | null;
  onHover: (i: number | null) => void;
}

const TONES = ['#d8b986', '#cfae7a', '#dcc090', '#d3b37f'];

function StripMesh({
  strip,
  ys,
  plyMat,
  hoverPlyMat,
  grain,
  hovered,
  onHover,
}: {
  strip: AssembledStrip;
  ys: number[];
  plyMat: THREE.Material;
  hoverPlyMat: THREE.Material;
  grain: THREE.Texture;
  hovered: boolean;
  onHover: (i: number | null) => void;
}) {
  const geo = useMemo(() => buildStripGeometry(strip, ys), [strip, ys]);
  useEffect(() => () => geo.dispose(), [geo]);
  const faceMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: TONES[strip.index % TONES.length],
        map: grain,
        roughness: 0.75,
      }),
    [strip.index, grain],
  );
  useEffect(() => () => faceMat.dispose(), [faceMat]);
  useEffect(() => {
    faceMat.emissive.set(hovered ? '#6a4a00' : '#000000');
  }, [hovered, faceMat]);
  const mats = useMemo(() => [hovered ? hoverPlyMat : plyMat, faceMat], [hovered, plyMat, hoverPlyMat, faceMat]);

  return (
    <mesh
      geometry={geo}
      material={mats}
      castShadow
      receiveShadow
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(strip.index);
      }}
      onPointerOut={() => onHover(null)}
    />
  );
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

export function Model3D({ assembly, plies, hoverStrip, onHover }: Props) {
  const [azimuth, setAzimuth] = useState(115);
  const [elevation, setElevation] = useState(30);
  const [wall, setWall] = useState(true);
  const [fitNonce, setFitNonce] = useState(0);

  const plyTex = useMemo(() => makePlyTexture(plies), [plies]);
  const grain = useMemo(() => makeGrainTexture(), []);
  const plyMat = useMemo(() => new THREE.MeshStandardMaterial({ map: plyTex, roughness: 0.85 }), [plyTex]);
  const hoverPlyMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: plyTex, roughness: 0.85, emissive: '#7a5200' }),
    [plyTex],
  );
  useEffect(() => () => {
    plyMat.dispose();
    hoverPlyMat.dispose();
  }, [plyMat, hoverPlyMat]);

  const { min, max } = assembly.bounds;
  const center: [number, number, number] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const size = Math.max(max[0] - min[0], max[1] - min[1], 1);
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
          {assembly.strips.map((s) => (
            <StripMesh
              key={s.index}
              strip={s}
              ys={assembly.ys}
              plyMat={plyMat}
              hoverPlyMat={hoverPlyMat}
              grain={grain}
              hovered={hoverStrip === s.index}
              onHover={onHover}
            />
          ))}
          {wall && (
            <mesh position={[center[0], center[1], min[2] - 0.5]} receiveShadow>
              <planeGeometry args={[size * 4, size * 4]} />
              <meshStandardMaterial color="#8d8a84" roughness={0.95} />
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
        </label>
        <button onClick={() => setFitNonce((n) => n + 1)}>Reset view</button>
        <span className="muted">Relief depth {depth.toFixed(0)} mm</span>
      </div>
    </div>
  );
}
