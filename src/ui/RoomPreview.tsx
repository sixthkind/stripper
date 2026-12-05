import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Assembly } from '../core/assembly';
import type { Backplate, Paint } from '../core/types';
import type { PlateBox } from '../core/backplate';
import { Artwork3D } from './Artwork3D';
import { RoomScene, ROOM_PRESETS, type RoomKind } from './RoomScene';
import { getArtworkPlacement } from './roomPlacement';
import { Segmented } from './fields';

interface Props {
  assembly: Assembly;
  plies: number;
  paint: Paint;
  backplate: Backplate;
  /** Backplate extents, or null when there is no backplate. */
  plate: PlateBox | null;
}

type RoomPreset = (typeof ROOM_PRESETS)[RoomKind];

const ROOM_OPTIONS: { value: RoomKind; label: string }[] = (['living', 'bedroom', 'kitchen'] as RoomKind[]).map(
  (kind) => ({ value: kind, label: ROOM_PRESETS[kind].label }),
);

const CAMERA_FOV = 42;
const CAMERA_NEAR = 1;
const CAMERA_FAR = 22000;

/** Apply a room preset's camera position and orbit target. Reruns on room and reset changes only. */
function CameraRig({ preset, resetKey }: { preset: RoomPreset; resetKey: number }) {
  const { camera, controls } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const target = new THREE.Vector3(...preset.target);
    cam.position.set(...preset.camera);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (orbit) {
      orbit.target.copy(target);
      orbit.update();
    }
  }, [camera, controls, preset, resetKey]);
  return null;
}

export function RoomPreview({ assembly, plies, paint, backplate, plate }: Props) {
  const [room, setRoom] = useState<RoomKind>('living');
  const [wallColor, setWallColor] = useState(ROOM_PRESETS.living.wallColor);
  const [resetKey, setResetKey] = useState(0);

  const changeRoom = (next: RoomKind) => {
    setRoom(next);
    setWallColor(ROOM_PRESETS[next].wallColor);
  };

  const preset = ROOM_PRESETS[room];
  const placement = useMemo(
    () => getArtworkPlacement(assembly, plate, preset.artCenterY),
    [assembly, plate, preset.artCenterY],
  );

  const width = Math.round(placement.width);
  const height = Math.round(placement.height);

  return (
    <section className="room-preview" aria-label="Room preview">
      <div className="room-toolbar" role="toolbar" aria-label="Room preview controls">
        <div className="room-switch" role="group" aria-label="Room">
          <Segmented<RoomKind> value={room} onChange={changeRoom} options={ROOM_OPTIONS} />
        </div>
        <button onClick={() => setResetKey((n) => n + 1)}>Reset view</button>
        <label className="room-wall-color" title="Wall colour">
          <span>Wall</span>
          <input
            type="color"
            value={wallColor}
            aria-label="Wall colour"
            onChange={(e) => setWallColor(e.target.value)}
          />
        </label>
        <span className="room-dims" aria-label={`Artwork size ${width} by ${height} millimetres`}>
          Artwork {width} × {height} mm
        </span>
      </div>
      <div className="room-canvas">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ fov: CAMERA_FOV, near: CAMERA_NEAR, far: CAMERA_FAR, position: preset.camera }}
          gl={{ antialias: true }}
        >
          <color attach="background" args={['#e7e5e0']} />
          <hemisphereLight args={['#fffaf0', '#b9b1a3', 0.75]} />
          <ambientLight intensity={0.3} />
          <directionalLight
            position={[2200, 3600, 2800]}
            intensity={2.2}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-left={-3000}
            shadow-camera-right={3000}
            shadow-camera-top={3000}
            shadow-camera-bottom={-3000}
            shadow-camera-near={1}
            shadow-camera-far={12000}
            shadow-bias={-0.0004}
          />
          <directionalLight position={[-1800, 2400, 1600]} intensity={0.35} />
          <RoomScene kind={room} wallColor={wallColor} />
          <group position={placement.position}>
            <Artwork3D
              assembly={assembly}
              plies={plies}
              paint={paint}
              backplate={backplate}
              plate={plate}
            />
          </group>
          <OrbitControls
            makeDefault
            enableDamping
            enablePan
            enableZoom
            minDistance={900}
            maxDistance={14000}
            maxPolarAngle={Math.PI / 2 - 0.02}
          />
          <CameraRig preset={preset} resetKey={resetKey} />
        </Canvas>
        <div className="room-hint">Drag to orbit · Scroll to zoom · Right-drag to pan</div>
      </div>
    </section>
  );
}
