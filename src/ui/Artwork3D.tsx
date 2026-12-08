import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { sliceStrip, type Assembly, type AssembledStrip } from '../core/assembly';
import { buildStripGeometry, GROUP, makeGrainTexture, makePlyTexture, type StripFace } from './stripGeometry';
import { mixHex, paintAt } from '../core/paint';
import type { Backplate, Paint } from '../core/types';
import { WOODS } from '../core/wood';
import type { PlateBox } from '../core/backplate';
import type { PartBox, Support } from '../core/mounting';
import { extrudeOutline, placeRib, useWoodMaterials } from './GridArtwork3D';

interface Props {
  assembly: Assembly;
  plies: number;
  paint: Paint;
  backplate: Backplate;
  /** Backplate extents, or null when there is no backplate. */
  plate: PlateBox | null;
  /** Spacer bars and rails (solid boxes; the strips fill the rail slots). */
  parts?: PartBox[];
  /** Profiled supports (cross pieces on edge behind the strips). */
  supports?: Support[];
  hoverStrip?: number | null;
  onHover?: (i: number | null) => void;
}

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
  length,
  count,
  paint,
  mats,
  onHover,
}: {
  strip: AssembledStrip;
  ys: number[];
  /** Full strip length, for paint gradients (a block's `ys` covers only part of it). */
  length?: number;
  count: number;
  paint: Paint;
  mats: MaterialSet;
  onHover?: (i: number | null) => void;
}) {
  const painted = useMemo(() => paintedFaces(paint), [paint]);
  const geo = useMemo(() => {
    const L = length || ys[ys.length - 1] || 1;
    // Natural face-veneer tones, varied per strip so the stack reads as separate pieces.
    const tones = WOODS[paint.wood].face;
    const tone = lin(tones[strip.index % tones.length]);
    const colorAt = (face: StripFace, y: number, side?: number): V3 => {
      if (painted[face]) {
        const hex = paintAt(paint, strip.index, count, y / L, side);
        if (hex) {
          // A stain tints the wood rather than hiding it; lift it so the grain stays visible.
          return lin(paint.stain ? mixHex(hex, '#ffffff', 0.2) : hex);
        }
      }
      return face === 'side' ? tone : [1, 1, 1];
    };
    return buildStripGeometry(strip, ys, colorAt);
  }, [strip, ys, length, count, paint, painted]);
  useEffect(() => () => geo.dispose(), [geo]);

  const material = useMemo(() => {
    const coat = (face: StripFace, wood: THREE.Material) => (painted[face] && !paint.stain ? mats.paint : wood);
    const m: THREE.Material[] = [];
    m[GROUP.front] = coat('front', mats.ply);
    m[GROUP.backCaps] = coat('back', mats.ply);
    m[GROUP.sides] = coat('side', mats.grain);
    return m;
  }, [painted, paint.stain, mats]);

  const hoverProps = onHover
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(strip.index);
        },
        onPointerOut: () => onHover(null),
      }
    : {};

  return <mesh geometry={geo} material={material} castShadow receiveShadow {...hoverProps} />;
}

/** A flat board behind the piece: wood (grain faces, ply edges) or painted. */
export function BackplateMesh({ bp, box, plyThickness }: { bp: Backplate; box: PlateBox; plyThickness: number }) {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const t = box.z1 - box.z0;
  const materials = useMemo(() => {
    if (bp.surface === 'paint') {
      const m = new THREE.MeshStandardMaterial({ color: bp.color, roughness: ROUGHNESS[bp.finish], metalness: 0 });
      return { list: [m, m, m, m, m, m], dispose: [m], textures: [] as THREE.Texture[] };
    }
    const look = WOODS[bp.wood];
    const grain = makeGrainTexture(bp.wood);
    grain.repeat.set(w / 120, h / 400);
    const plies = Math.max(3, Math.round(t / Math.max(0.5, plyThickness)));
    const edgeZ = makePlyTexture(plies, bp.wood); // ±x faces: u runs through the thickness
    const edgeY = makePlyTexture(plies, bp.wood); // ±y faces: v runs through the thickness
    edgeY.center.set(0.5, 0.5);
    edgeY.rotation = Math.PI / 2;
    const face = new THREE.MeshStandardMaterial({ map: grain, color: look.face[0], roughness: 0.7 });
    const sideX = new THREE.MeshStandardMaterial({ map: edgeZ, roughness: 0.85 });
    const sideY = new THREE.MeshStandardMaterial({ map: edgeY, roughness: 0.85 });
    // BoxGeometry order: +x, −x, +y, −y, +z (front), −z (back)
    return { list: [sideX, sideX, sideY, sideY, face, face], dispose: [face, sideX, sideY], textures: [grain, edgeZ, edgeY] };
  }, [bp.surface, bp.color, bp.finish, bp.wood, w, h, t, plyThickness]);
  useEffect(
    () => () => {
      materials.dispose.forEach((m) => m.dispose());
      materials.textures.forEach((x) => x.dispose());
    },
    [materials],
  );
  return (
    <mesh position={[(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, (box.z0 + box.z1) / 2]} material={materials.list} castShadow receiveShadow>
      <boxGeometry args={[w, h, t]} />
    </mesh>
  );
}

/** Spacer bars and rails: plywood boxes sharing one set of materials. */
function PartsMesh({ boxes, wood }: { boxes: PartBox[]; wood: Paint['wood'] }) {
  const mats = useMemo(() => {
    const look = WOODS[wood];
    const grain = makeGrainTexture(wood);
    const ply = makePlyTexture(3, wood);
    const face = new THREE.MeshStandardMaterial({ map: grain, color: look.face[0], roughness: 0.7 });
    const side = new THREE.MeshStandardMaterial({ map: ply, roughness: 0.85 });
    // BoxGeometry order: +x, -x, +y, -y, +z (front), -z (back)
    return { list: [side, side, side, side, face, face], dispose: [face, side], textures: [grain, ply] };
  }, [wood]);
  useEffect(
    () => () => {
      mats.dispose.forEach((m) => m.dispose());
      mats.textures.forEach((x) => x.dispose());
    },
    [mats],
  );
  return (
    <>
      {boxes.map((b, i) => (
        <mesh
          key={i}
          position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2]}
          material={mats.list}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0]} />
        </mesh>
      ))}
    </>
  );
}

/** A profiled support: its outline extruded one sheet thick and stood on edge across the strips. */
function SupportMesh({ support, materials }: { support: Support; materials: THREE.Material[] }) {
  const t = support.thickness;
  const geo = useMemo(() => {
    const g = placeRib(extrudeOutline(support.outline, t), [support.x0, support.y], [1, 0], t);
    g.translate(0, 0, support.zBack);
    return g;
  }, [support, t]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={materials} castShadow receiveShadow />;
}

function SupportsMesh({ supports, wood, plies }: { supports: Support[]; wood: Paint['wood']; plies: number }) {
  const mats = useWoodMaterials(wood, plies);
  return (
    <>
      {supports.map((s) => (
        <SupportMesh key={s.key} support={s} materials={mats.normal} />
      ))}
    </>
  );
}

/** The finished piece in its own assembly coordinates: strips plus optional backplate. */
export function Artwork3D({ assembly, plies, paint, backplate, plate, parts, supports, hoverStrip, onHover }: Props) {
  const plyTex = useMemo(() => makePlyTexture(plies, paint.wood), [plies, paint.wood]);
  const grain = useMemo(() => makeGrainTexture(paint.wood), [paint.wood]);
  useEffect(
    () => () => {
      plyTex.dispose();
      grain.dispose();
    },
    [plyTex, grain],
  );
  const mats = useMemo(() => makeMaterials(plyTex, grain, paint.finish, false), [plyTex, grain, paint.finish]);
  const hoverMats = useMemo(() => makeMaterials(plyTex, grain, paint.finish, true), [plyTex, grain, paint.finish]);
  useEffect(
    () => () => {
      for (const set of [mats, hoverMats]) Object.values(set).forEach((m) => m.dispose());
    },
    [mats, hoverMats],
  );

  const plyThickness = assembly.strips.length ? (assembly.strips[0].x1 - assembly.strips[0].x0) / Math.max(1, plies) : 2;

  return (
    <group>
      {assembly.strips.flatMap((s) =>
        // Shape / outline images: one piece per kept span, cut square at its ends.
        (s.spans ?? [null]).map((span, k) => {
          const piece = span ? sliceStrip(s, assembly.ys, span[0], span[1]) : { strip: s, ys: assembly.ys };
          return (
            <StripMesh
              key={`${s.index}.${k}`}
              strip={piece.strip}
              ys={piece.ys}
              length={assembly.ys[assembly.ys.length - 1]}
              count={assembly.strips.length}
              paint={paint}
              mats={hoverStrip === s.index ? hoverMats : mats}
              onHover={onHover}
            />
          );
        }),
      )}
      {parts && parts.length > 0 && <PartsMesh boxes={parts} wood={paint.wood} />}
      {supports && supports.length > 0 && (
        <SupportsMesh supports={supports} wood={paint.wood} plies={plies} />
      )}
      {plate && <BackplateMesh bp={backplate} box={plate} plyThickness={plyThickness} />}
    </group>
  );
}
