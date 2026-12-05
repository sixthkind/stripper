/**
 * Procedural, real-scale room models (millimetres) for the artwork preview.
 *
 * The back wall sits at z = 0, the floor at y = 0 and the room opens toward
 * +z (the camera). Artwork is mounted by the caller at x ≈ 0, just in front of
 * the back wall. The centre of the back wall is deliberately kept clear; tall
 * furniture tops out well below each room's `artCenterY`.
 */

export type RoomKind = 'living' | 'bedroom' | 'kitchen';

export interface RoomPreset {
  label: string;
  camera: [number, number, number];
  target: [number, number, number];
  artCenterY: number;
  wallColor: string;
}

export const ROOM_PRESETS: Record<RoomKind, RoomPreset> = {
  living: {
    label: 'Living room',
    camera: [3900, 2300, 5200],
    target: [0, 1250, 350],
    artCenterY: 1750,
    wallColor: '#e9e2d6',
  },
  bedroom: {
    label: 'Bedroom',
    camera: [3700, 2350, 5000],
    target: [0, 1200, 300],
    artCenterY: 1650,
    wallColor: '#e6e1da',
  },
  kitchen: {
    label: 'Kitchen',
    camera: [3800, 2350, 5100],
    target: [0, 1350, 250],
    artCenterY: 1800,
    wallColor: '#ece7dd',
  },
};

type Vec3 = [number, number, number];

interface SurfaceProps {
  position?: Vec3;
  rotation?: Vec3;
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

function Box({
  position,
  rotation,
  size,
  color,
  roughness = 0.8,
  metalness = 0,
  emissive,
  emissiveIntensity = 0,
  castShadow = true,
  receiveShadow = true,
}: SurfaceProps & { size: Vec3 }) {
  return (
    <mesh position={position} rotation={rotation} castShadow={castShadow} receiveShadow={receiveShadow}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  );
}

function Cylinder({
  position,
  rotation,
  color,
  radius,
  radiusTop = radius,
  height,
  segments = 24,
  roughness = 0.7,
  metalness = 0,
  emissive,
  emissiveIntensity = 0,
  flatShading = false,
  castShadow = true,
  receiveShadow = true,
}: SurfaceProps & {
  radius: number;
  radiusTop?: number;
  height: number;
  segments?: number;
  flatShading?: boolean;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow={castShadow} receiveShadow={receiveShadow}>
      <cylinderGeometry args={[radiusTop, radius, height, segments]} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        flatShading={flatShading}
      />
    </mesh>
  );
}

function Sphere({
  position,
  color,
  radius,
  scale,
  segments = 16,
  roughness = 0.8,
  flatShading = false,
  castShadow = true,
  receiveShadow = true,
}: Omit<SurfaceProps, 'rotation' | 'metalness' | 'emissive' | 'emissiveIntensity'> & {
  radius: number;
  scale?: Vec3;
  segments?: number;
  flatShading?: boolean;
}) {
  return (
    <mesh position={position} scale={scale} castShadow={castShadow} receiveShadow={receiveShadow}>
      <sphereGeometry args={[radius, segments, Math.max(6, Math.round(segments / 2))]} />
      <meshStandardMaterial color={color} roughness={roughness} flatShading={flatShading} />
    </mesh>
  );
}

/** Back wall, floor, two return walls and baseboards. Shared by all rooms. */
function Shell({ wall, floor, trim }: { wall: string; floor: string; trim: string }) {
  return (
    <group>
      <Box
        position={[0, -20, 2600]}
        size={[5200, 40, 5200]}
        color={floor}
        roughness={0.78}
        castShadow={false}
      />
      <Box
        position={[0, 1400, -35]}
        size={[5000, 2800, 70]}
        color={wall}
        roughness={0.96}
        castShadow={false}
      />
      {/*
       * Side walls are single-sided planes with their normals pointing into the
       * room (+x on the left, -x on the right). Default THREE FrontSide culling
       * hides each wall when the camera moves behind its exterior side.
       */}
      <mesh position={[-2430, 1400, 1400]} rotation={[0, Math.PI / 2, 0]} receiveShadow castShadow={false}>
        <planeGeometry args={[2800, 2800]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
      <mesh position={[2430, 1400, 1400]} rotation={[0, -Math.PI / 2, 0]} receiveShadow castShadow={false}>
        <planeGeometry args={[2800, 2800]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
      <Box position={[0, 42.5, 9]} size={[5000, 85, 18]} color={trim} roughness={0.55} />
      <Box position={[-2421, 42.5, 1400]} size={[18, 85, 2800]} color={trim} roughness={0.55} />
      <Box position={[2421, 42.5, 1400]} size={[18, 85, 2800]} color={trim} roughness={0.55} />
    </group>
  );
}

function LivingRoom({ wallColor }: { wallColor: string }) {
  const floor = '#b98f63';
  const trim = '#f7f2e9';
  const sofa = '#63766e';
  const sofaSeat = '#7d9086';
  const cushionA = '#d7ae68';
  const cushionB = '#e8ddc8';
  const wood = '#6c4a32';
  const metal = '#3f4644';
  const rug = '#d7ccb9';
  const rugInner = '#c4b49b';
  const shade = '#efe0bd';
  const pot = '#b26f4e';
  const leaf = '#4e6c47';

  return (
    <>
      <Shell wall={wallColor} floor={floor} trim={trim} />

      {/* Rug in front of the sofa. */}
      <Box
        position={[0, 9, 1500]}
        size={[3200, 18, 2300]}
        color={rug}
        roughness={1}
        castShadow={false}
      />
      <Box
        position={[0, 21, 1500]}
        size={[2800, 8, 1900]}
        color={rugInner}
        roughness={1}
        castShadow={false}
      />

      {/* Sofa, centred below the artwork. The back clears the wall by ~50 mm. */}
      <group position={[0, 0, 520]}>
        <Cylinder position={[-950, 35, -330]} radius={24} height={70} color={metal} roughness={0.45} metalness={0.5} />
        <Cylinder position={[950, 35, -330]} radius={24} height={70} color={metal} roughness={0.45} metalness={0.5} />
        <Cylinder position={[-950, 35, 330]} radius={24} height={70} color={metal} roughness={0.45} metalness={0.5} />
        <Cylinder position={[950, 35, 330]} radius={24} height={70} color={metal} roughness={0.45} metalness={0.5} />
        <Box position={[0, 200, 0]} size={[2200, 260, 880]} color={sofa} roughness={0.95} />
        <Box position={[-1000, 380, 0]} size={[200, 520, 880]} color={sofa} roughness={0.95} />
        <Box position={[1000, 380, 0]} size={[200, 520, 880]} color={sofa} roughness={0.95} />
        <Box position={[0, 520, -350]} size={[2200, 700, 180]} color={sofa} roughness={0.95} />
        <Box position={[-610, 415, 80]} size={[580, 170, 600]} color={sofaSeat} roughness={1} />
        <Box position={[0, 415, 80]} size={[580, 170, 600]} color={sofaSeat} roughness={1} />
        <Box position={[610, 415, 80]} size={[580, 170, 600]} color={sofaSeat} roughness={1} />
        <Box position={[-610, 660, -160]} rotation={[0.08, 0, 0]} size={[580, 420, 160]} color={sofaSeat} roughness={1} />
        <Box position={[0, 660, -160]} rotation={[0.08, 0, 0]} size={[580, 420, 160]} color={sofaSeat} roughness={1} />
        <Box position={[610, 660, -160]} rotation={[0.08, 0, 0]} size={[580, 420, 160]} color={sofaSeat} roughness={1} />
        <Box position={[-760, 640, -30]} rotation={[0.06, 0.3, 0.12]} size={[380, 360, 150]} color={cushionA} roughness={1} />
        <Box position={[760, 640, -30]} rotation={[0.06, -0.3, -0.12]} size={[380, 360, 150]} color={cushionB} roughness={1} />
      </group>

      {/* Low coffee table on the rug. */}
      <group position={[0, 0, 1550]}>
        <Box position={[0, 400, 0]} size={[1300, 90, 700]} color={wood} roughness={0.55} />
        <Box position={[-560, 177.5, -280]} size={[60, 355, 60]} color={wood} roughness={0.6} />
        <Box position={[560, 177.5, -280]} size={[60, 355, 60]} color={wood} roughness={0.6} />
        <Box position={[-560, 177.5, 280]} size={[60, 355, 60]} color={wood} roughness={0.6} />
        <Box position={[560, 177.5, 280]} size={[60, 355, 60]} color={wood} roughness={0.6} />
        <Box position={[-210, 459, -70]} rotation={[0, 0.25, 0]} size={[300, 28, 210]} color="#a85a44" roughness={0.9} />
        <Box position={[-200, 485, -60]} rotation={[0, -0.12, 0]} size={[260, 24, 180]} color="#e6ddc9" roughness={0.9} />
        <Cylinder position={[250, 470, 50]} radius={60} radiusTop={100} height={50} color="#d8d0c2" roughness={0.6} />
        <Sphere position={[250, 510, 50]} radius={45} color="#d07a3f" roughness={0.7} />
      </group>

      {/* Floor lamp on the right. */}
      <group position={[1800, 0, 800]}>
        <Cylinder position={[0, 12, 0]} radius={180} height={24} color={metal} roughness={0.4} metalness={0.5} />
        <Cylinder position={[0, 749, 0]} radius={16} height={1450} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder
          position={[0, 1580, 0]}
          radius={250}
          radiusTop={170}
          height={300}
          color={shade}
          roughness={0.9}
          emissive="#ffd49a"
          emissiveIntensity={0.35}
        />
        <Sphere position={[0, 1745, 0]} radius={30} color={metal} roughness={0.4} />
      </group>

      {/* Potted plant on the left. */}
      <group position={[-1850, 0, 850]}>
        <Cylinder position={[0, 150, 0]} radius={130} radiusTop={170} height={300} color={pot} roughness={0.85} />
        <Cylinder position={[0, 312, 0]} radius={185} height={40} color={pot} roughness={0.85} />
        <Cylinder position={[0, 336, 0]} radius={160} height={8} color="#4a3b2e" roughness={1} />
        <Cylinder position={[0, 530, 0]} radius={18} height={390} color="#5a4631" roughness={1} />
        <Sphere position={[0, 760, 0]} radius={230} scale={[1.1, 0.9, 1]} color={leaf} flatShading segments={10} />
        <Sphere position={[190, 930, -70]} radius={175} scale={[1, 0.9, 1]} color="#5d7c4e" flatShading segments={10} />
        <Sphere position={[-190, 900, 80]} radius={165} scale={[1, 0.85, 1]} color={leaf} flatShading segments={10} />
        <Sphere position={[40, 1060, 30]} radius={140} scale={[1, 0.9, 1]} color="#5d7c4e" flatShading segments={10} />
      </group>
    </>
  );
}

function Bedroom({ wallColor }: { wallColor: string }) {
  const floor = '#ab8058';
  const trim = '#f6f1e8';
  const frame = '#6b513a';
  const headboard = '#8b7d6d';
  const mattress = '#f2ede3';
  const duvet = '#6f879c';
  const duvetFold = '#9fb3c2';
  const pillow = '#f5f0e6';
  const accent = '#c6a273';
  const metal = '#8b7757';
  const rug = '#d8d0c3';
  const rugInner = '#c9bfae';
  const shade = '#efe3c8';

  return (
    <>
      <Shell wall={wallColor} floor={floor} trim={trim} />

      {/* Rug under the foot of the bed. */}
      <Box
        position={[0, 8, 2000]}
        size={[3000, 16, 1800]}
        color={rug}
        roughness={1}
        castShadow={false}
      />
      <Box
        position={[0, 18, 2000]}
        size={[2800, 6, 1600]}
        color={rugInner}
        roughness={1}
        castShadow={false}
      />

      {/* Bed with its headboard against the back wall. */}
      <group position={[0, 0, 0]}>
        <Box position={[0, 540, 50]} size={[2000, 1080, 100]} color={headboard} roughness={1} />
        <Box position={[-500, 540, 104]} size={[28, 980, 12]} color="#7b6e60" roughness={1} />
        <Box position={[0, 540, 104]} size={[28, 980, 12]} color="#7b6e60" roughness={1} />
        <Box position={[500, 540, 104]} size={[28, 980, 12]} color="#7b6e60" roughness={1} />
        <Cylinder position={[-850, 75, 250]} radius={30} height={150} color={frame} roughness={0.7} />
        <Cylinder position={[850, 75, 250]} radius={30} height={150} color={frame} roughness={0.7} />
        <Cylinder position={[-850, 75, 2050]} radius={30} height={150} color={frame} roughness={0.7} />
        <Cylinder position={[850, 75, 2050]} radius={30} height={150} color={frame} roughness={0.7} />
        <Box position={[0, 300, 1150]} size={[1900, 300, 2100]} color={frame} roughness={0.7} />
        <Box position={[0, 580, 1150]} size={[1800, 260, 2000]} color={mattress} roughness={1} />
        <Box position={[0, 720, 1510]} size={[1900, 160, 1350]} color={duvet} roughness={1} />
        <Box position={[0, 805, 900]} size={[1920, 70, 300]} color={duvetFold} roughness={1} />
        <Box position={[-400, 770, 400]} rotation={[0.05, 0.06, 0]} size={[760, 190, 400]} color={pillow} roughness={1} />
        <Box position={[400, 770, 400]} rotation={[0.05, -0.06, 0]} size={[760, 190, 400]} color={pillow} roughness={1} />
        <Box position={[0, 790, 630]} rotation={[0.04, 0, 0]} size={[800, 150, 230]} color={accent} roughness={1} />
      </group>

      {/* Nightstands and lamps. */}
      <group position={[-1350, 0, 260]}>
        <Cylinder position={[-200, 40, -180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[200, 40, -180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[-200, 40, 180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[200, 40, 180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Box position={[0, 300, 0]} size={[520, 440, 440]} color={frame} roughness={0.68} />
        <Box position={[0, 535, 0]} size={[560, 30, 480]} color="#7d6044" roughness={0.55} />
        <Box position={[0, 385, 226]} size={[460, 190, 18]} color="#77593f" roughness={0.72} />
        <Box position={[0, 385, 240]} size={[180, 16, 16]} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder position={[0, 565, 0]} radius={55} height={20} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder position={[0, 645, 0]} radius={12} height={160} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder
          position={[0, 815, 0]}
          radius={140}
          radiusTop={90}
          height={190}
          color={shade}
          roughness={0.9}
          emissive="#ffd49a"
          emissiveIntensity={0.3}
        />
      </group>
      <group position={[1350, 0, 260]}>
        <Cylinder position={[-200, 40, -180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[200, 40, -180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[-200, 40, 180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Cylinder position={[200, 40, 180]} radius={18} height={80} color={frame} roughness={0.7} />
        <Box position={[0, 300, 0]} size={[520, 440, 440]} color={frame} roughness={0.68} />
        <Box position={[0, 535, 0]} size={[560, 30, 480]} color="#7d6044" roughness={0.55} />
        <Box position={[0, 385, 226]} size={[460, 190, 18]} color="#77593f" roughness={0.72} />
        <Box position={[0, 385, 240]} size={[180, 16, 16]} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder position={[0, 565, 0]} radius={55} height={20} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder position={[0, 645, 0]} radius={12} height={160} color={metal} roughness={0.35} metalness={0.6} />
        <Cylinder
          position={[0, 815, 0]}
          radius={140}
          radiusTop={90}
          height={190}
          color={shade}
          roughness={0.9}
          emissive="#ffd49a"
          emissiveIntensity={0.3}
        />
      </group>
    </>
  );
}

function Kitchen({ wallColor }: { wallColor: string }) {
  const floor = '#b3aa9e';
  const trim = '#f6f2e9';
  const cabinet = '#50665b';
  const door = '#5e766a';
  const counter = '#dcd5c8';
  const splash = '#f0ebe1';
  const grout = '#c8c1b4';
  const island = '#475b50';
  const islandDoor = '#546b5f';
  const metal = '#aab1b4';
  const brass = '#b08d57';
  const black = '#24282b';

  return (
    <>
      <Shell wall={wallColor} floor={floor} trim={trim} />

      {/* Base run along the back wall: toe kick, carcass, doors and handles. */}
      <Box position={[0, 50, 290]} size={[3600, 100, 540]} color="#2f3d37" roughness={0.9} />
      <Box position={[0, 485, 300]} size={[3600, 770, 600]} color={cabinet} roughness={0.72} />
      {[-1320, -440, 440, 1320].map((x) => (
        <Box key={`base-door-${x}`} position={[x, 495, 612]} size={[830, 690, 24]} color={door} roughness={0.62} />
      ))}
      {[-1320, -440, 440, 1320].map((x) => (
        <Box
          key={`base-handle-${x}`}
          position={[x, 790, 632]}
          size={[260, 20, 22]}
          color={brass}
          roughness={0.32}
          metalness={0.65}
        />
      ))}
      <Box position={[0, 900, 330]} size={[3720, 60, 660]} color={counter} roughness={0.38} />

      {/* Backsplash, kept low enough to sit under the artwork. */}
      <Box position={[0, 1090, 10]} size={[3600, 320, 20]} color={splash} roughness={0.5} />
      <Box position={[0, 1010, 21]} size={[3600, 5, 4]} color={grout} roughness={0.8} />
      <Box position={[0, 1170, 21]} size={[3600, 5, 4]} color={grout} roughness={0.8} />

      {/* Upper cabinets sit to either side, leaving the centre clear for art. */}
      {[-1500, 1500].map((x) => (
        <group key={`uppers-${x}`} position={[x, 0, 0]}>
          <Box position={[0, 1640, 170]} size={[900, 760, 340]} color={cabinet} roughness={0.72} />
          {[-225, 225].map((dx) => (
            <Box
              key={`upper-door-${dx}`}
              position={[dx, 1640, 352]}
              size={[420, 680, 24]}
              color={door}
              roughness={0.62}
            />
          ))}
          {[-225, 225].map((dx) => (
            <Box
              key={`upper-handle-${dx}`}
              position={[dx, 1360, 372]}
              size={[180, 18, 20]}
              color={brass}
              roughness={0.32}
              metalness={0.65}
            />
          ))}
        </group>
      ))}

      {/* Sink and faucet. */}
      <Box position={[450, 937, 330]} size={[760, 14, 460]} color={metal} roughness={0.28} metalness={0.75} />
      <Box position={[450, 946, 330]} size={[640, 5, 350]} color="#798184" roughness={0.5} metalness={0.3} />
      <Cylinder position={[450, 950, 90]} radius={30} height={30} color={metal} roughness={0.28} metalness={0.75} />
      <Cylinder position={[450, 1085, 90]} radius={16} height={270} color={metal} roughness={0.28} metalness={0.75} />
      <Cylinder
        position={[450, 1210, 200]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={14}
        height={250}
        color={metal}
        roughness={0.28}
        metalness={0.75}
      />
      <Cylinder position={[450, 1178, 325]} radius={12} height={64} color={metal} roughness={0.28} metalness={0.75} />

      {/* Cooktop with four burners. */}
      <Box position={[-1050, 937, 330]} size={[720, 14, 430]} color={black} roughness={0.18} metalness={0.25} />
      {[
        [-1200, 250],
        [-900, 250],
        [-1200, 420],
        [-900, 420],
      ].map(([x, z]) => (
        <Cylinder key={`burner-${x}-${z}`} position={[x, 946, z]} radius={70} height={3} color="#3a3f43" roughness={0.4} />
      ))}

      {/* Bowl of fruit under the right upper cabinet. */}
      <Cylinder position={[1600, 970, 350]} radius={100} radiusTop={160} height={80} color="#b87b52" roughness={0.7} />
      <Sphere position={[1540, 1030, 310]} radius={55} color="#d07a3f" roughness={0.75} />
      <Sphere position={[1660, 1030, 330]} radius={52} color="#8aab4f" roughness={0.75} />
      <Sphere position={[1590, 1035, 410]} radius={50} color="#e0b84a" roughness={0.75} />

      {/* Island forward of the run, with stools on the camera side. */}
      <group position={[0, 0, 2500]}>
        <Box position={[0, 50, -60]} size={[1500, 100, 620]} color="#2f3d37" roughness={0.9} />
        <Box position={[0, 500, -40]} size={[1500, 800, 700]} color={island} roughness={0.72} />
        <Box position={[0, 930, 0]} size={[1700, 60, 860]} color={counter} roughness={0.38} />
        {[-480, 0, 480].map((x) => (
          <Box key={`island-door-${x}`} position={[x, 520, 321]} size={[440, 620, 22]} color={islandDoor} roughness={0.62} />
        ))}
        {[-480, 0, 480].map((x) => (
          <Box
            key={`island-handle-${x}`}
            position={[x, 800, 344]}
            size={[220, 18, 20]}
            color={brass}
            roughness={0.32}
            metalness={0.65}
          />
        ))}
      </group>

      {[-420, 420].map((x) => (
        <group key={`stool-${x}`} position={[x, 0, 3300]}>
          <Cylinder position={[0, 690, 0]} radius={190} height={60} color="#8b5e3c" roughness={0.8} />
          <Cylinder position={[-115, 330, -115]} radius={18} height={660} color={black} roughness={0.45} metalness={0.4} />
          <Cylinder position={[115, 330, -115]} radius={18} height={660} color={black} roughness={0.45} metalness={0.4} />
          <Cylinder position={[-115, 330, 115]} radius={18} height={660} color={black} roughness={0.45} metalness={0.4} />
          <Cylinder position={[115, 330, 115]} radius={18} height={660} color={black} roughness={0.45} metalness={0.4} />
        </group>
      ))}
    </>
  );
}

export function RoomScene({ kind, wallColor }: { kind: RoomKind; wallColor: string }): JSX.Element {
  return (
    <group>
      {kind === 'living' && <LivingRoom wallColor={wallColor} />}
      {kind === 'bedroom' && <Bedroom wallColor={wallColor} />}
      {kind === 'kitchen' && <Kitchen wallColor={wallColor} />}
    </group>
  );
}
