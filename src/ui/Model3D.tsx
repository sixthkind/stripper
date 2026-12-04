import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Assembly, AssembledStrip } from '../core/assembly';
import { buildStripGeometry, GROUP, makeGrainTexture, makePlyTexture, type StripFace } from './stripGeometry';
import { mixHex, paintAt } from '../core/paint';
import type { Paint } from '../core/types';

interface Props {
  assembly: Assembly;
  plies: number;
  paint: Paint;
  hoverStrip: number | null;
  onHover: (i: number | null) => void;
}

/** Natural face-veneer tones, varied per strip so the stack reads as separate pieces. */
const TONES = ['#d8b986', '#cfae7a', '#dcc090', '#d3b37f'];
const ROUGHNESS: Record<Paint['finish'], number> = { matte: 0.92, satin: 0.55, gloss: 0.22 };

type V3 = [number, number, number];
const linCache = new Map<string, V3>();
/** #rrggbb → linear RGB for vertex colours (cached). */
function lin(hex: string): V3 {
  let v = linCache.get(hex);
  if (!v) {
    const c = new THREE.Color(hex);
    v = [c.r, c.g, c.b];
    linCache.set(hex, v);
  }
  return v;
}

/** The six shared materials; colour comes from vertex colours. */
interface MaterialSet {
  ply: THREE.MeshStandardMaterial;
  grain: THREE.MeshStandardMaterial;
  paint: THREE.MeshStandardMaterial;
}

function makeMaterials(plyTex: THREE.Texture, grain: THREE.Texture, finish: Paint['finish'], hover: boolean): MaterialSet {
  const emissive = hover ? '#7a5200' : '#000000';
  return {
    ply: new THREE.MeshStandardMaterial({ map: plyTex, roughness: 0.85, vertexColors: true, emissive }),
    grain: new THREE.MeshStandardMaterial({ map: grain, roughness: 0.75, vertexColors: true, emissive }),
    paint: new THREE.MeshStandardMaterial({ roughness: ROUGHNESS[finish], metalness: 0, vertexColors: true, emissive }),
  };
}

/** Which faces the current paint scheme covers. */
function paintedFaces(p: Paint): Record<StripFace, boolean> {
  const on = p.mode !== 'natural';
  const all = on && p.target === 'all';
  return {
    front: on && (p.target === 'front' || all),
    back: all,
    cap: all,
    side: on && (p.target === 'sides' || all),
  };
}

function StripMesh({
  strip,
  ys,
  count,
  paint,
  mats,
  onHover,
}: {
  strip: AssembledStrip;
  ys: number[];
  count: number;
  paint: Paint;
  mats: MaterialSet;
  onHover: (i: number | null) => void;
}) {
  const painted = useMemo(() => paintedFaces(paint), [paint]);
  const geo = useMemo(() => {
    const L = ys[ys.length - 1] || 1;
    const tone = lin(TONES[strip.index % TONES.length]);
    const colorAt = (face: StripFace, y: number): V3 => {
      if (painted[face]) {
        const hex = paintAt(paint, strip.index, count, y / L);
        if (hex) {
          // A stain tints the wood rather than hiding it; lift it so the grain stays visible.
          return lin(paint.stain ? mixHex(hex, '#ffffff', 0.2) : hex);
        }
      }
      return face === 'side' ? tone : [1, 1, 1];
    };
    return buildStripGeometry(strip, ys, colorAt);
  }, [strip, ys, count, paint, painted]);
  useEffect(() => () => geo.dispose(), [geo]);

  const material = useMemo(() => {
    const coat = (face: StripFace, wood: THREE.Material) => (painted[face] && !paint.stain ? mats.paint : wood);
    const m: THREE.Material[] = [];
    m[GROUP.front] = coat('front', mats.ply);
    m[GROUP.backCaps] = coat('back', mats.ply);
    m[GROUP.sides] = coat('side', mats.grain);
    return m;
  }, [painted, paint.stain, mats]);

  return (
    <mesh
      geometry={geo}
      material={material}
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

export function Model3D({ assembly, plies, paint, hoverStrip, onHover }: Props) {
  const [azimuth, setAzimuth] = useState(115);
  const [elevation, setElevation] = useState(30);
  const [wall, setWall] = useState(true);
  const [fitNonce, setFitNonce] = useState(0);

  const plyTex = useMemo(() => makePlyTexture(plies), [plies]);
  const grain = useMemo(() => makeGrainTexture(), []);
  const mats = useMemo(() => makeMaterials(plyTex, grain, paint.finish, false), [plyTex, grain, paint.finish]);
  const hoverMats = useMemo(() => makeMaterials(plyTex, grain, paint.finish, true), [plyTex, grain, paint.finish]);
  useEffect(
    () => () => {
      for (const set of [mats, hoverMats]) Object.values(set).forEach((m) => m.dispose());
    },
    [mats, hoverMats],
  );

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
              count={assembly.strips.length}
              paint={paint}
              mats={hoverStrip === s.index ? hoverMats : mats}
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
