import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBeveledBoard,
  createDowelGroup,
  createHexScrewGroup,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
  type StudioSurfaceKey,
} from '../three/materials';
import type {
  BuildInteractionKind,
  BuildTask,
  BuiltPartObject,
  FurnitureModelDefinition,
  PartPose,
  PartSpec,
  PrepGuide,
  StepNeedItem,
  StepSpec,
  UnpackChecklistItem,
  Vec3,
} from '../types/furniture';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';

/**
 * Authentic IKEA POÄNG Armchair (292.408.23) — Noboru Nakamura's cantilevered bentwood classic.
 * Dimensions: 680 mm (W) × 820 mm (D) × 1000 mm (H)
 */

const sides = [-1, 1] as const;
type Sign = typeof sides[number];
type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3; rotation?: Vec3 };
type Entry = { spec: PartSpec; build: (palette: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

const ARM_THICK = 0.034;
const INNER_HALF_X = 0.306;
const ARM_CENTER_X = INNER_HALF_X + ARM_THICK / 2; // ±0.323 m (outer width = 680 mm)
const SEAT_RAIL_THICK = 0.028;
const SEAT_RAIL_X = INNER_HALF_X - SEAT_RAIL_THICK / 2; // ±0.292 m
const SEAT_INNER_SPAN = (INNER_HALF_X - SEAT_RAIL_THICK) * 2; // 0.556 m

// True-scale silhouette multipliers baked directly into profile geometry (1:1 world meters)
const SCALE_Y = 1 / 0.980324749;
const SCALE_Z = 0.82 / 0.739678442;
const BOLT_INSET = 0.0021;
const shaftR = 0.004;
const boltHeadR = 0.0074;
const dowelR = 0.004;
const boreRot = new THREE.Euler(0, 0, quarter);

const PT_BASE_REAR = { z: -0.255 * SCALE_Z, y: 0.022 * SCALE_Y };
const PT_FRONT_MOUNT = { z: 0.348 * SCALE_Z, y: 0.362 * SCALE_Y };
const PT_BACK_MOUNT = { z: -0.178 * SCALE_Z, y: 0.546 * SCALE_Y };
const BASE_DOWEL_Y = PT_BASE_REAR.y + 0.012;

const SEAT_FRONT = new THREE.Vector2(0.366 * SCALE_Z, 0.365 * SCALE_Y);
const SEAT_CORNER = new THREE.Vector2(-0.088 * SCALE_Z, 0.282 * SCALE_Y);
const BACK_TOP = new THREE.Vector2(-0.336 * SCALE_Z, 0.946 * SCALE_Y);

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
type HardwareKey = 'dowel' | 'bolt-nut' | 'bolt';
type ItemKey = Code | HardwareKey;

const componentInfo = {
  A: ['悬臂曲木扶手框', '82 × 58 × 3.4 cm', 'leg'],
  B: ['底座后连接横档', '61.2 × 4.2 × 3.1 cm', 'rail-pair'],
  C: ['一体式 L 形曲木椅架', '61.2 × 72 × 68 cm', 'armchair'],
  D: ['座框与靠背横档', '55.6 × 2.8 × 2.5 cm', 'rail-pair'],
  E: ['连体燕麦白坐背软垫', '55 × 126 × 5.2 cm', 'panel'],
  F: ['顶部舒压头枕', '49 × 15 × 5.8 cm', 'panel'],
} satisfies Catalogue;

const hardwareInfo = {
  dowel: ['实木定位销', '8 × 30 mm', 'dowel'],
  'bolt-nut': ['圆柱螺母', 'Ø 10 × 14 mm', 'bolt'],
  bolt: ['内六角长螺栓', 'M6 × 52 mm', 'screw'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function register(
  key: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  dims: Vec3,
  material: string,
  pos: Vec3,
  approach: Vec3,
  explode: Vec3,
  make: (palette: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  options: Partial<PartSpec> & { isDowel?: boolean } = {},
): PartSpec {
  const isCode = key in componentInfo;
  const [, detail, icon] = isCode ? componentInfo[key as Code] : hardwareInfo[key as HardwareKey];
  const { isDowel = false, ...rest } = options;
  const spec: PartSpec = {
    id, name, enName, category,
    dimensions: dims.map((v) => Math.round(v * 1000)).join(' × ') + ' mm',
    specDetail: detail,
    partCode: isCode ? key : undefined,
    iconKind: icon,
    material,
    stepIndex: -1,
    assembledPos: pos,
    assembledRot: zero,
    approachOffset: approach,
    explodeOffset: explode,
    trayGroup: category === 'hardware' ? key : undefined,
    tip: '',
    disassembleTip: '',
    ...rest,
  };
  entries.push({
    spec,
    build(palette) {
      const out = make(palette);
      if (!Array.isArray(out)) {
        return finalizeBuiltPart(id, out, false, isDowel);
      }
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, surface, position, rotation } of out) {
        const mesh = new THREE.Mesh(geometry, palette[surface].clone());
        if (position) mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        mesh.castShadow = mesh.receiveShadow = true;
        const line = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), palette.edge.clone());
        line.position.copy(mesh.position);
        line.rotation.copy(mesh.rotation);
        group.add(mesh, line);
        meshes.push(mesh);
        edges.push(line);
      }
      return finalizeBuiltPart(id, { group, meshes, edges }, category !== 'hardware', isDowel);
    },
  });
  const list = groups.get(key) ?? [];
  list.push(spec);
  groups.set(key, list);
  return spec;
}

// ---------------------------------------------------------------------------
// 3D Geometry Builders (True-scale Bentwood Curves, Bores & Barrel Nuts)
// ---------------------------------------------------------------------------

function createRibbonShape(
  centerPoints: THREE.Vector2[],
  halfWidth: number,
  options: { roundStart?: boolean; roundEnd?: boolean } = {},
): THREE.Shape {
  const n = centerPoints.length;
  const upper: THREE.Vector2[] = [];
  const lower: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = centerPoints[Math.max(0, i - 1)];
    const next = centerPoints[Math.min(n - 1, i + 1)];
    const tangent = next.clone().sub(prev).normalize();
    const normal = new THREE.Vector2(-tangent.y, tangent.x);
    upper.push(centerPoints[i].clone().addScaledVector(normal, halfWidth));
    lower.push(centerPoints[i].clone().addScaledVector(normal, -halfWidth));
  }
  const shape = new THREE.Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < n; i++) shape.lineTo(upper[i].x, upper[i].y);
  if (options.roundEnd) {
    const end = centerPoints[n - 1];
    const angle = Math.atan2(end.y - centerPoints[n - 2].y, end.x - centerPoints[n - 2].x);
    for (let s = 1; s <= 8; s++) {
      const a = angle + quarter - (s / 8) * halfTurn;
      shape.lineTo(end.x + Math.cos(a) * halfWidth, end.y + Math.sin(a) * halfWidth);
    }
  } else {
    shape.lineTo(lower[n - 1].x, lower[n - 1].y);
  }
  for (let i = n - 2; i >= 0; i--) shape.lineTo(lower[i].x, lower[i].y);
  if (options.roundStart) {
    const start = centerPoints[0];
    const angle = Math.atan2(centerPoints[1].y - start.y, centerPoints[1].x - start.x);
    for (let s = 1; s <= 8; s++) {
      const a = angle - quarter - (s / 8) * halfTurn;
      shape.lineTo(start.x + Math.cos(a) * halfWidth, start.y + Math.sin(a) * halfWidth);
    }
  }
  shape.closePath();
  return shape;
}

function boreRibbon(shape: THREE.Shape, thickness: number, bores: PanelBore[], scaleProfile = false) {
  const pts = shape.getPoints().slice(0, -1).map(({ x, y }) => {
    const sy = scaleProfile ? y * SCALE_Y : y;
    const sz = scaleProfile ? x * SCALE_Z : x;
    return new THREE.Vector2(sy < 0.00001 ? 0 : sy, sz);
  });
  const outline = pts.filter((p, i) => i === 0 || p.distanceToSquared(pts[i - 1]) > 1e-16);
  if (THREE.ShapeUtils.isClockWise(outline)) outline.reverse();
  return createPanelGeometry(outline.map(({ x, y }) => [x, y]), thickness, bores, { rotation: boreRot });
}

function extrudeYZProfile(shape: THREE.Shape, widthX: number, bevel = 0.0022): THREE.BufferGeometry {
  const depth = Math.max(0.003, widthX - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-quarter);
  geo.computeVertexNormals();
  return geo;
}

function createCantileverArmGeometry(outer: Sign): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector2>();
  path.add(new THREE.LineCurve(new THREE.Vector2(-0.325, 0.022), new THREE.Vector2(0.285, 0.022)));
  path.add(new THREE.CubicBezierCurve(
    new THREE.Vector2(0.285, 0.022), new THREE.Vector2(0.352, 0.022),
    new THREE.Vector2(0.362, 0.068), new THREE.Vector2(0.358, 0.145),
  ));
  path.add(new THREE.CubicBezierCurve(
    new THREE.Vector2(0.358, 0.145), new THREE.Vector2(0.355, 0.255),
    new THREE.Vector2(0.350, 0.355), new THREE.Vector2(0.340, 0.435),
  ));
  path.add(new THREE.CubicBezierCurve(
    new THREE.Vector2(0.340, 0.435), new THREE.Vector2(0.325, 0.535),
    new THREE.Vector2(0.275, 0.568), new THREE.Vector2(0.185, 0.564),
  ));
  path.add(new THREE.LineCurve(
    new THREE.Vector2(0.185, 0.564),
    new THREE.Vector2(-0.178 - 0.012, 0.546 - 0.001),
  ));
  const shape = createRibbonShape(path.getSpacedPoints(72), 0.022, { roundStart: true, roundEnd: true });
  const bores: PanelBore[] = [
    ...[PT_BASE_REAR, PT_FRONT_MOUNT, PT_BACK_MOUNT].flatMap(({ y, z }): PanelBore[] => [
      {
        mouth: [outer * ARM_THICK / 2, y, z], axis: 'x', side: outer,
        profile: [[0, boltHeadR + 0.00045], [0.0043, boltHeadR + 0.00045], [0.0043, shaftR], [ARM_THICK, shaftR]],
      },
      { mouth: [-outer * ARM_THICK / 2, y, z], axis: 'x', side: -outer as Sign, profile: [[0, shaftR]] },
    ]),
    {
      mouth: [-outer * ARM_THICK / 2, BASE_DOWEL_Y, PT_BASE_REAR.z], axis: 'x', side: -outer as Sign,
      profile: [[0, dowelR + 0.0003], [0.015, dowelR + 0.0003], [0.015, 0]],
    },
  ];
  return boreRibbon(shape, ARM_THICK, bores, true);
}

function boltReceiver(thickness: number, side: Sign, y: number, z: number): PanelBore {
  return { mouth: [side * thickness / 2, y, z], axis: 'x', side, profile: [[0, shaftR], [0.024, shaftR], [0.024, 0]] };
}

function dowelSocket(thickness: number, side: Sign, y: number, z: number): PanelBore {
  return {
    mouth: [side * thickness / 2, y, z], axis: 'x', side,
    profile: [[0, dowelR + 0.0003], [0.015, dowelR + 0.0003], [0.015, 0]],
  };
}

function sampleSeatBackCenterline(segments = 64): THREE.Vector2[] {
  const path = new THREE.CurvePath<THREE.Vector2>();
  const preBend = SEAT_CORNER.clone().lerp(SEAT_FRONT, 0.22);
  const postBend = SEAT_CORNER.clone().lerp(BACK_TOP, 0.16);
  path.add(new THREE.LineCurve(SEAT_FRONT, preBend));
  path.add(new THREE.QuadraticBezierCurve(preBend, SEAT_CORNER, postBend));
  path.add(new THREE.LineCurve(postBend, BACK_TOP));
  return path.getSpacedPoints(segments);
}

function createOffsetCurvePoints(basePoints: THREE.Vector2[], offsetNormal: number, trimStart = 0, trimEnd = 0): THREE.Vector2[] {
  const startIdx = Math.min(basePoints.length - 3, Math.max(0, trimStart));
  const endIdx = Math.max(startIdx + 2, basePoints.length - 1 - trimEnd);
  const out: THREE.Vector2[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    const prev = basePoints[Math.max(0, i - 1)];
    const next = basePoints[Math.min(basePoints.length - 1, i + 1)];
    const tangent = next.clone().sub(prev).normalize();
    const seatUp = new THREE.Vector2(tangent.y, -tangent.x);
    out.push(basePoints[i].clone().addScaledVector(seatUp, offsetNormal));
  }
  return out;
}

function createBarrelNutPieces(): Piece[] {
  return [
    { geometry: new THREE.CylinderGeometry(0.005, 0.005, 0.014, 16), surface: 'metal' },
    { geometry: new THREE.CylinderGeometry(0.0031, 0.0031, 0.0102, 12).rotateZ(quarter), surface: 'socket' },
    { geometry: new THREE.BoxGeometry(0.0085, 0.0014, 0.0016), surface: 'socket', position: [0, 0.0066, 0] },
  ];
}

// ---------------------------------------------------------------------------
// Parts Registration
// ---------------------------------------------------------------------------

const lCenter = sampleSeatBackCenterline(64);
const crossSpots = [
  lCenter[2],
  lCenter[Math.floor(lCenter.length * 0.44)],
  lCenter[Math.floor(lCenter.length * 0.72)],
  lCenter[lCenter.length - 3],
];

// A: Left & right cantilevered bentwood frames
const sideFrames = sides.map((side, i) =>
  register('A', i === 0 ? 'poang-left' : 'poang-right', i === 0 ? '左悬臂曲木扶手框' : '右悬臂曲木扶手框',
    i === 0 ? 'Left cantilevered bentwood frame' : 'Right cantilevered bentwood frame',
    'frame', [ARM_THICK, 0.58, 0.82], '浅桦木层压曲木',
    [side * ARM_CENTER_X, 0, 0], [side * 0.17, 0, 0], [side * 0.25, 0, 0],
    () => [
      { geometry: createCantileverArmGeometry(side), surface: 'birch' },
      { geometry: new THREE.BoxGeometry(ARM_THICK * 0.88, 0.0016, 0.042), surface: 'matteWarmGrey', position: [0, -0.0008, -0.32] },
      { geometry: new THREE.BoxGeometry(ARM_THICK * 0.88, 0.0016, 0.042), surface: 'matteWarmGrey', position: [0, -0.0008, 0.28] },
    ],
    {
      stepIndex: i === 0 ? 0 : 1,
      buildRotationSteps: 2, buildRotateAxis: 'y',
      unpackPos: [i === 0 ? -0.78 : -1.36, ARM_THICK / 2, i === 0 ? -0.36 : 0.44],
      unpackRot: [0, 0, i === 0 ? quarter : -quarter],
    }));

// B: Rear base stretcher rail with bolt cross-bores & dowel sockets
const baseRailW = INNER_HALF_X * 2;
const baseRail = register('B', 'poang-base-rail', '底座后连接横档', 'Rear base stretcher rail',
  'rail', [baseRailW, 0.042, 0.031], '实心桦木',
  [0, PT_BASE_REAR.y, PT_BASE_REAR.z], [0.10, 0, 0], [0, -0.08, -0.22],
  () => [{
    geometry: createPanelGeometry(rectangularOutline(baseRailW, 0.031), 0.042, [
      ...sides.map((s) => boltReceiver(baseRailW, s, 0, 0)),
      ...sides.map((s) => dowelSocket(baseRailW, s, BASE_DOWEL_Y - PT_BASE_REAR.y, 0)),
      ...sides.map((s): PanelBore => ({
        mouth: [s * (INNER_HALF_X - 0.022), 0.021, 0], axis: 'y', side: 1,
        profile: [[0, 0.0053], [0.028, 0.0053], [0.028, 0]],
      })),
    ]),
    surface: 'birch',
  }],
  {
    stepIndex: 1, buildRotationSteps: 2, buildRotateAxis: 'y',
    unpackPos: [-0.24, 0.0155, -0.64], unpackRot: [quarter, 0, 0],
  });

// C: Continuous L-shaped bentwood seat & back side rails + canvas sling
const seatFrame = register('C', 'poang-seat-frame', '一体式 L 形曲木椅架', 'Continuous bentwood seat & back frame',
  'frame', [0.612, 0.72, 0.68], '浅桦木曲木 · 高强承托帆布',
  zero, [0.14, 0, 0], [0, 0.16, 0.06],
  () => {
    const lRailShape = createRibbonShape(lCenter, 0.0195, { roundStart: true, roundEnd: true });
    const railPieces: Piece[] = sides.map((sign) => {
      const railGeo = boreRibbon(lRailShape, SEAT_RAIL_THICK, [
        ...[PT_FRONT_MOUNT, PT_BACK_MOUNT].map(({ y, z }) => boltReceiver(SEAT_RAIL_THICK, sign, y, z)),
        ...crossSpots.map((pt) => dowelSocket(SEAT_RAIL_THICK, -sign as Sign, pt.y, pt.x)),
      ]);
      railGeo.translate(sign * SEAT_RAIL_X, 0, 0);
      return { geometry: railGeo, surface: 'birchLight' };
    });
    const slingPts = createOffsetCurvePoints(lCenter, 0.011, 2, 2);
    const slingGeo = extrudeYZProfile(createRibbonShape(slingPts, 0.0045), SEAT_INNER_SPAN, 0.0008);
    return [...railPieces, { geometry: slingGeo, surface: 'matteWarmGrey' }];
  },
  {
    stepIndex: 3, buildRotationSteps: 1, buildRotateAxis: 'y',
    unpackPos: [0.22, -0.27, -0.02], unpackRot: zero,
  });

// D: Four birch cross-rails joining the left & right L-shaped side rails
const crossNames = ['前膝下弯边横档', '腰部弧形连接横档', '中背支撑横档', '顶部头枕横档'];
const crossRails = crossSpots.map((pt, i) =>
  register('D', `poang-cross-${i}`, crossNames[i], `Cross rail ${i + 1}`,
    'rail', [SEAT_INNER_SPAN, 0.024, 0.026], '实心桦木',
    [0, pt.y, pt.x], [0.10, 0, 0], [0, 0.09 + i * 0.04, 0.14 - i * 0.05],
    () => [{
      geometry: createBeveledBoard(SEAT_INNER_SPAN, 0.024, 0.026, 0.003, 0.0016),
      surface: 'birch',
    }],
    {
      stepIndex: 3,
      unpackPos: [-0.38, 0.012, -0.44 + i * 0.075], unpackRot: zero,
    }));

// Dowels (2× base rail + 8× cross-rail joints)
const baseDowels = sides.map((side, i) =>
  register('dowel', `poang-dowel-base-${i === 0 ? 'l' : 'r'}`, '底座定位木销', 'Wooden dowel',
    'hardware', [0.008, 0.030, 0.008], '实木',
    [side * INNER_HALF_X, BASE_DOWEL_Y, PT_BASE_REAR.z],
    [0.06, 0, 0], [side * 0.22, -0.02, -0.18],
    (p) => createDowelGroup(p.dowel, p.edge, 0.030, dowelR),
    {
      ikeaCode: '#101350', stepIndex: 1, assembledRot: [0, 0, side * quarter], isDowel: true,
      unpackPos: [-0.44 + i * 0.045, 0.004, 0.04], unpackRot: [quarter, 0, 0],
    }));

const seatDowels = crossSpots.flatMap((pt, i) => sides.map((side, j) =>
  register('dowel', `poang-dowel-cross-${i}-${j}`, '座背横档定位木销', 'Wooden dowel',
    'hardware', [0.008, 0.028, 0.008], '实木',
    [side * (SEAT_INNER_SPAN / 2), pt.y, pt.x],
    [0.055, 0, 0], [side * 0.15, 0.08 + i * 0.03, 0.10 - i * 0.04],
    (p) => createDowelGroup(p.dowel, p.edge, 0.028, dowelR),
    {
      ikeaCode: '#101350', stepIndex: 3, assembledRot: [0, 0, side * quarter], isDowel: true,
      unpackPos: [-0.53 + (i * 2 + j) * 0.042, 0.004, 0.095], unpackRot: [quarter, 0, 0],
    })));

// Cylindrical barrel nuts (2× base + 4× frame) & Hex bolts (2× base + 4× frame)
type MountInfo = { key: string; group: 'base' | 'front' | 'back'; side: Sign; zh: string; code: string; y: number; z: number; step: number };
const mounts: MountInfo[] = [
  ...sides.map((side, i): MountInfo => ({
    key: `base-${i === 0 ? 'l' : 'r'}`, group: 'base', side, zh: `${i ? '右' : '左'}底座后横档`,
    code: '#122604', ...PT_BASE_REAR, step: 2,
  })),
  ...sides.map((side, i): MountInfo => ({
    key: `front-${i === 0 ? 'l' : 'r'}`, group: 'front', side, zh: `${i ? '右' : '左'}前座框连接`,
    code: '#119046', ...PT_FRONT_MOUNT, step: 4,
  })),
  ...sides.map((side, i): MountInfo => ({
    key: `back-${i === 0 ? 'l' : 'r'}`, group: 'back', side, zh: `${i ? '右' : '左'}扶手靠背连接`,
    code: '#122604', ...PT_BACK_MOUNT, step: 4,
  })),
];

const barrelNuts = mounts.map((m, idx) => {
  const nutX = m.group === 'base' ? m.side * (INNER_HALF_X - 0.022) : m.side * SEAT_RAIL_X;
  return register('bolt-nut', `poang-bolt-nut-${m.key}`, `${m.zh}圆柱螺母`, 'Cylindrical barrel nut',
    'hardware', [0.010, 0.014, 0.010], '镀锌钢',
    [nutX, m.y, m.z],
    [0, 0.055, 0], [m.side * 0.30, m.group === 'base' ? -0.04 : 0.05, 0],
    createBarrelNutPieces,
    {
      ikeaCode: '#100514', stepIndex: m.step,
      unpackPos: [-0.44 + idx * 0.05, 0.005, 0.20], unpackRot: [quarter, 0, 0],
    });
});

const bolts = mounts.map((m, idx) =>
  register('bolt', `poang-bolt-${m.key}`, `${m.zh}螺栓`, 'Bentwood frame hex bolt',
    'hardware', [0.015, 0.052, 0.015], '哑光镀锌钢',
    [m.side * (ARM_CENTER_X + ARM_THICK / 2 - BOLT_INSET), m.y, m.z],
    [m.side * 0.095, 0, 0], [m.side * 0.38, m.group === 'base' ? -0.07 : 0.04, 0],
    (p) => createHexScrewGroup(0.050, p.metal, p.socket, p.edge, boltHeadR),
    {
      ikeaCode: m.code, stepIndex: m.step, screwAxis: 'x',
      assembledRot: [0, 0, m.side * quarter],
      unpackPos: [-0.44 + idx * 0.05, 0.0074, 0.38], unpackRot: [quarter, 0, 0],
    }));

// E: Continuous curved oat-white cushion + underside Velcro straps
const cushion = register('E', 'poang-cushion', '连体燕麦白坐背软垫', 'Continuous seat & back cushion',
  'panel', [0.550, 1.260, 0.052], '燕麦白织物 · 高回弹泡棉',
  zero, [0, 0.13, 0.15], [0, 0.22, 0.26],
  () => {
    const cushionCenter = createOffsetCurvePoints(lCenter, 0.051, 1, 1);
    const cushionGeo = extrudeYZProfile(
      createRibbonShape(cushionCenter, 0.025, { roundStart: true, roundEnd: true }),
      SEAT_INNER_SPAN - 0.006, 0.008,
    );
    const lumbarPt = cushionCenter[Math.floor(cushionCenter.length * 0.44)];
    const weltGeo = new THREE.CylinderGeometry(0.0028, 0.0028, SEAT_INNER_SPAN - 0.018, 10);
    weltGeo.rotateZ(quarter);
    weltGeo.translate(0, lumbarPt.y + 0.012, lumbarPt.x + 0.014);
    // Velcro hook-and-loop anchor straps on underside of cushion
    const straps: Piece[] = [0.10, 0.44, 0.80].map((t) => {
      const idx = Math.floor((cushionCenter.length - 1) * t);
      const p = cushionCenter[idx];
      const prev = cushionCenter[Math.max(0, idx - 1)];
      const next = cushionCenter[Math.min(cushionCenter.length - 1, idx + 1)];
      const tan = next.clone().sub(prev).normalize();
      return {
        geometry: new THREE.BoxGeometry(0.14, 0.004, 0.042),
        surface: 'matteCharcoal' as const,
        position: [0, p.y + tan.x * 0.032, p.x - tan.y * 0.032] as Vec3,
        rotation: [Math.atan2(tan.y, -tan.x), 0, 0] as Vec3,
      };
    });
    return [{ geometry: cushionGeo, surface: 'linen' }, { geometry: weltGeo, surface: 'matteWarmGrey' }, ...straps];
  },
  {
    stepIndex: 5,
    unpackPos: [0.92, -0.29, -0.02], unpackRot: zero,
  });

// F: Upper headrest pillow centered at its true mounted position
const backDir = BACK_TOP.clone().sub(lCenter[Math.floor(lCenter.length * 0.65)]).normalize();
const backPitch = Math.atan2(backDir.y, -backDir.x);
const topAnchor = createOffsetCurvePoints(lCenter, 0.114, lCenter.length - 10, 4);
const headCenter = topAnchor[Math.floor(topAnchor.length / 2)];
const headrest = register('F', 'poang-headrest', '顶部舒压头枕', 'Upper headrest cushion',
  'panel', [0.485, 0.058, 0.145], '燕麦白织物 · 柔软填充',
  [0, headCenter.y, headCenter.x], [0, 0.15, 0.22], [0, 0.28, 0.36],
  () => {
    const pillowGeo = new RoundedBoxGeometry(0.485, 0.058, 0.145, 5, 0.024);
    pillowGeo.rotateX(backPitch);
    const flapGeo = new THREE.BoxGeometry(0.32, 0.005, 0.055);
    flapGeo.rotateX(backPitch);
    return [
      { geometry: pillowGeo, surface: 'linen' },
      { geometry: flapGeo, surface: 'matteCharcoal', position: [0, -0.022, -0.024] },
    ];
  },
  {
    stepIndex: 5,
    unpackPos: [0.92, 0.030, 0.56], unpackRot: [-backPitch, 0, 0],
  });

// ---------------------------------------------------------------------------
// Prep Guide, Stage Poses (Lying Flat Steps 0-3 -> Upright Steps 4-5) & Framing
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);

function pose(pos: Vec3, rot: Vec3 = zero): PartPose { return { pos, rot }; }
function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}
function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [ARM_THICK, 0.58, 0.82];
    case 'B': return [baseRailW, 0.042, 0.031];
    case 'C': return [0.612, 0.72, 0.68];
    case 'D': return [SEAT_INNER_SPAN, 0.024, 0.026];
    case 'E': return [0.550, 0.72, 0.82];
    case 'F': return [0.485, 0.065, 0.150];
    default: return [0.05, 0.05, 0.05];
  }
}
function centerOffset(p: PartSpec): Vec3 {
  if (p.partCode === 'A') return [0, 0.29, 0.03];
  if (p.partCode === 'C' || p.partCode === 'E') return [0, 0.64, 0.02];
  return zero;
}
function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const off = centerOffset(p);
    const m = matrix(stage).multiply(matrix(placement(p)));
    for (const sx of sides) for (const sy of sides) for (const sz of sides) {
      vertices.push(new THREE.Vector3(off[0] + sx * dims[0] / 2, off[1] + sy * dims[1] / 2, off[2] + sz * dims[2] / 2).applyMatrix4(m));
    }
  }
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize(), up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * 0.80;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.72) / aperture);
  }
  return { cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3, cameraTarget: center.toArray() as Vec3 };
}

const upright = pose(zero);
const sideDown = pose([0.46, ARM_CENTER_X + ARM_THICK / 2, 0], [0, 0, quarter]);

const tools: PrepGuide['tools'] = [
  {
    id: 'allen-key', name: '4 mm 内六角扳手（附带）', iconKind: 'allen-key', required: true,
    workaround: '包装内附带 #100001 扳手；也可用带 4 mm H4 六角批头的手动螺丝刀，锁紧长螺栓更省力。',
  },
  {
    id: 'hammer', name: '橡胶槌（敲入木销）', iconKind: 'hammer', required: false,
    workaround: '木销可用手掌或垫一本厚书轻敲到位，切勿用铁锤直接猛敲木销端面。',
  },
  {
    id: 'cardboard', name: '铺地纸箱/软垫', iconKind: 'panel-wide', required: false,
    workaround: '把外箱瓦楞纸板摊平在地面，平躺组装左右曲木扶手框时能保护清漆表层不被刮花。',
  },
];

const checklist: UnpackChecklistItem[] = (Object.keys({ ...componentInfo, ...hardwareInfo }) as ItemKey[]).map((key) => {
  const members = list(key);
  const first = members[0];
  return {
    id: key, code: first.partCode, name: first.name, spec: first.specDetail!,
    qty: members.length, iconKind: first.iconKind!, partIds: ids(members), isHardware: first.category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.10, 2.75, 1.05]);
const prepGuide: PrepGuide = {
  tools, checklist,
  floorSpace: '2.2 × 1.6 米空地',
  people: '1 人即可轻松完成',
  notInBoxNote: '全部 6 颗长螺栓先带丝八分紧，待整椅立正贴地后再对称复紧，能确保两片悬臂曲木弹力均衡。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(componentInfo) as Code[]).map((code) => {
    const ps = list(code);
    const pos = [...ps[0].unpackPos!] as Vec3;
    pos[1] += code === 'C' || code === 'E' ? 0.50 : 0.05;
    if (code === 'A') pos[0] -= 0.25;
    return { id: code, text: ps.length > 1 ? `${code} ${ps.length}×` : code, pos, partIds: ids(ps) };
  }),
};

function need(ps: PartSpec[]): StepNeedItem[] {
  const rows: StepNeedItem[] = [];
  for (const item of checklist) {
    const matches = ps.filter((p) => item.partIds.includes(p.id));
    if (matches.length) {
      rows.push({
        iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec,
        qty: String(matches.length), highlightPartIds: ids(matches),
      });
    }
  }
  return rows;
}
const tool = (idx: number): StepNeedItem => ({ iconKind: tools[idx].iconKind, name: tools[idx].name, qty: '1' });

const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
type StepMeta = [string, string, string, string, string, string];

function addStep(
  meta: StepMeta, active: PartSpec[], needs: StepNeedItem[], remaining: number, stage: PartPose,
  options: {
    usesAllenKey?: boolean; hardwareBadge?: StepSpec['hardwareBadge']; loupe?: StepSpec['loupe'];
    caution?: StepSpec['caution']; callouts?: StepSpec['callouts']; cameraDir?: Vec3;
  } = {},
) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const camDir: Vec3 = options.cameraDir ?? (index < 4 ? [0.42, 1.35, 1.05] : [0.76, 0.42, 1.0]);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stage, camDir);
  steps.push({
    index, title: meta[0], description: meta[1], tip: meta[2],
    disassembleTitle: meta[3], disassembleDescription: meta[4], disassembleTip: meta[5],
    partIds: ids(active), stagePose: stage, needItems: needs, estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    ...options, ...cam,
  });
}

function addTask(stepIndex: number, key: string, ps: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string) {
  buildTasks.push({
    id: 'poang-' + key, label, sublabel, partIds: ids(ps), primaryPartId: ps[0].id,
    guideStepIndex: stepIndex, interaction,
    needsAlignment: interaction === 'snap',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
    hardwareHint: ps[0].ikeaCode ? `${ps[0].ikeaCode} × ${ps.length}` : undefined,
  });
}

// Step 0: Lay out left cantilevered bentwood frame flat on padded floor
addStep([
  '平放左悬臂曲木扶手框', '在软垫上平铺左 A 曲木侧框，贴地长脚朝后、弧形前柱朝前，三个沉孔朝外贴地。',
  '平躺装配能让木销与螺栓垂直落位，一人也能稳稳拼合。',
  '收起左悬臂曲木框', '卸下底座后横档后，用软布包裹曲木弯角平放收纳。', '避免磕碰层压曲木清漆表面。',
], [sideFrames[0]], [...need([sideFrames[0]]), tool(2)], 25, sideDown, {
  caution: { icon: 'protect', text: '在地板铺上纸箱软垫，将左曲木框的三个沉孔朝下平放' },
  callouts: [{ id: 'A0', text: 'A', pos: [-ARM_CENTER_X, 0.30, 0], partIds: [sideFrames[0].id] }],
});
addTask(0, 'left-task', [sideFrames[0]], 'snap', '平铺左悬臂曲木扶手框', '贴地长脚朝后、弧形前柱朝前，沉孔面贴垫');

// Step 1: Tap base dowels + seat base rail + close right bentwood frame
addStep([
  '敲入底座木销并扣合右曲木框', '将两枚木销敲入底座后横档两端，插进左框底孔后盖合右 A 曲木框。',
  '木销露出约一半即可，扣合右框时使前后两端同时落位。',
  '分离右曲木框与底座横档', '拧出底座螺丝后，垂直向上提起右曲木框并取出后横档。', '松动的木销装袋保存。',
], [...baseDowels, baseRail, sideFrames[1]], [...need([...baseDowels, baseRail, sideFrames[1]]), tool(1)], 20, sideDown, {
  hardwareBadge: { iconKind: 'dowel', count: 2 },
  loupe: { kind: 'dowel-tap', anchorPos: baseDowels[0].assembledPos, caption: '底座横档木销留出约 14 mm' },
  callouts: [
    { id: 'B', text: 'B', pos: baseRail.assembledPos, partIds: [baseRail.id] },
    { id: 'A1', text: 'A', pos: [ARM_CENTER_X, 0.30, 0], partIds: [sideFrames[1].id] },
  ],
});
addTask(1, 'dowel-base-task', baseDowels, 'tap-hammer', '敲入底座横档定位木销', '沿端孔轻敲三下，各留一半外露长度');
addTask(1, 'base-rail-task', [baseRail], 'snap', '插装底座后连接横档', '对准左框后端定位孔垂直落位');
addTask(1, 'right-task', [sideFrames[1]], 'snap', '盖合右悬臂曲木扶手框', '镜像对齐前端与底座，保持两侧对称');

// Step 2: Insert base barrel nuts + start 2 base hex bolts
const baseNuts = barrelNuts.slice(0, 2);
const baseBolts = bolts.slice(0, 2);
addStep([
  '嵌入圆柱螺母并预紧底座螺栓', '在底座横档两端孔放入两枚圆柱螺母，从外侧拧入两颗 #122604 长螺栓至八分紧。',
  '圆柱螺母一字槽朝外对准螺栓孔，保留轻微弹性方便嵌装一体椅架。',
  '松开底座 2 颗后横档螺栓', '用 4 mm 内六角扳手逆时针卸下底座后方 2 颗螺栓与螺母。', '圆柱螺母与长螺栓分袋收纳。',
], [...baseNuts, ...baseBolts], [...need([...baseNuts, ...baseBolts]), tool(0)], 16, sideDown, {
  usesAllenKey: true,
  hardwareBadge: { iconKind: 'screw', count: 2 },
  loupe: { kind: 'cam-bolt', anchorPos: baseBolts[1].assembledPos, caption: '圆柱螺母对齐后拧至八分紧' },
  caution: { icon: 'align', text: '底座两颗螺栓暂不拧死，方便下一步卡入椅架' },
});
addTask(2, 'nut-base-task', baseNuts, 'click-latch', '嵌入底座两枚圆柱螺母', '将螺母侧孔对准横档两端螺栓通道');
addTask(2, 'base-bolts-task', baseBolts, 'screw', '预紧底座两颗长螺栓', '长按带丝至八分紧，保留装配微调余量');

// Step 3: Tap seat dowels + fit 4 birch cross-rails + fit L-shaped bentwood seat & back frame
addStep([
  '装入座背横档并嵌入 L 形椅架', '敲入八枚定位木销装好四道 D 横档，将一体式 C 曲木椅架平放进两侧扶手框之间。',
  '前座孔对齐前立柱、靠背孔对齐扶手末端，L 形转角无须额外拼接。',
  '抬出一体式 L 形曲木椅架', '拆下四颗侧螺栓后，向上平稳提起整副 L 形椅架并拆开四道横档。', '注意保护帆布承托面。',
], [...seatDowels, ...crossRails, seatFrame], [...need([...seatDowels, ...crossRails, seatFrame]), tool(1)], 11, sideDown, {
  hardwareBadge: { iconKind: 'dowel', count: 8 },
  loupe: { kind: 'dowel-tap', anchorPos: seatDowels[0].assembledPos, caption: '四道横档与八枚木销对齐卡紧' },
  caution: { icon: 'align', text: '坐面前端对齐前柱孔、靠背侧边紧贴扶手末端孔' },
  callouts: [
    { id: 'C', text: 'C', pos: [0, 0.62, -0.05], partIds: [seatFrame.id] },
    { id: 'D', text: 'D 4×', pos: crossRails[1].assembledPos, partIds: ids(crossRails) },
  ],
});
addTask(3, 'dowel-seat-task', seatDowels, 'tap-hammer', '敲入八枚座背横档木销', '为四道桦木横档两端敲入定位木销');
addTask(3, 'cross-seat-task', crossRails.slice(0, 2), 'snap', '装入前座与腰部两道横档', '对齐左内框木销孔平稳卡入');
addTask(3, 'cross-back-task', crossRails.slice(2, 4), 'snap', '装入靠背中段与顶部横档', '扣合靠背两侧横撑形成完整椅框');
addTask(3, 'seat-frame-task', [seatFrame], 'snap', '嵌入一体式 L 形曲木椅架', '前端对齐前柱孔、靠背贴紧扶手末端');

// Step 4: Stand chair upright + insert 4 barrel nuts + tighten 4 core bolts
const frameNuts = barrelNuts.slice(2);
const frontBolts = bolts.slice(2, 4);
const backBolts = bolts.slice(4, 6);
addStep([
  '立正座椅并锁紧四颗悬臂螺栓', '扶正整椅贴地，在椅架四处嵌入圆柱螺母，依次锁紧前柱与扶手末端共四颗螺栓，再复紧底座。',
  '整椅平贴地面时对称锁紧，曲木悬臂弹感最均衡不偏斜。',
  '拧松前柱与扶手末端四颗螺栓', '先卸下前柱与扶手末端 4 颗螺栓与螺母，即可将椅架与两侧外框一分为三平放。', '长短螺栓分别装袋标记。',
], [...frameNuts, ...frontBolts, ...backBolts], [...need([...frameNuts, ...frontBolts, ...backBolts]), tool(0)], 5, upright, {
  usesAllenKey: true,
  hardwareBadge: { iconKind: 'screw', count: 4 },
  loupe: { kind: 'cam-bolt', anchorPos: frontBolts[1].assembledPos, caption: '立正贴地后对称锁牢四处受力螺栓' },
  caution: { icon: 'align', text: '立起椅子四脚平贴地面后，再对称锁紧全部 6 颗长螺栓' },
});
addTask(4, 'nut-frame-task', frameNuts, 'click-latch', '嵌入四枚悬臂圆柱螺母', '对准前座框与靠背侧孔放入四枚螺母');
addTask(4, 'front-bolts-task', frontBolts, 'screw', '锁紧前柱两颗座框螺栓', '长按用内六角扳手对称锁牢前柱受力点');
addTask(4, 'back-bolts-task', backBolts, 'screw', '锁紧扶手末端靠背螺栓', '锁紧扶手末端并顺手复紧底座两颗螺栓');

// Step 5: Velcro-latch continuous cushion & headrest
addStep([
  '铺平软垫并魔术贴固定头枕', '顺着 L 形椅架曲线铺平 E 连体软垫并扣紧背面魔术贴，最后把 F 头枕居中贴合在靠背上沿。',
  '压贴腰部折角处的魔术贴绑带，久坐不易下滑移位。',
  '最先取下头枕与连体软垫', '揭开顶部头枕与背面魔术贴，零工具即可取下软垫清洗或收纳。', '避免重压或锐折泡棉垫芯。',
], [cushion, headrest], need([cushion, headrest]), 1, upright, {
  caution: { icon: 'protect', text: '压平腰部折角并扣好背面魔术贴绑带，防止坐垫前滑' },
  callouts: [
    { id: 'E', text: 'E', pos: [0, 0.44, 0.14], partIds: [cushion.id] },
    { id: 'F', text: 'F', pos: headrest.assembledPos, partIds: [headrest.id] },
  ],
});
addTask(5, 'cushion-task', [cushion], 'click-latch', '铺平并魔术贴固定连体软垫', '顺着 L 形弯角压实并扣紧底部魔术贴');
addTask(5, 'headrest-task', [headrest], 'click-latch', '魔术贴扣合顶部舒压头枕', '居中绕过顶横档贴牢背面魔术贴');

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

const defaultView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.78, 0.40, 1.0]);
const heroView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.72, 0.42, 1.0]);

export const poangModel: FurnitureModelDefinition = {
  meta: {
    id: 'poang',
    series: 'POÄNG',
    cnName: '波昂 扶手椅',
    subtitle: '悬臂曲木 · 连体 L 形椅架',
    articleNumber: '292.408.23',
    category: 'chair',
    categoryLabel: '扶手椅',
    dimensions: '68 × 82 × 100 cm',
    materialSummary: '浅桦木层压曲木 · 圆柱螺母与实木定位销 · 连体燕麦白软垫',
    difficulty: '适中',
    estimatedMinutes: 25,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '两片 C 形悬臂曲木在四处螺栓点悬吊一体式 L 形椅架，坐感轻弹服帖。',
    swatchHex: '#EDE0CB',
    floorRingRadius: 0.62,
    defaultCameraPos: defaultView.cameraPos,
    defaultCameraTarget: defaultView.cameraTarget,
    heroCameraPos: heroView.cameraPos,
    heroCameraTarget: heroView.cameraTarget,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/poaeng-bo-ang-dan-ren-sha-fa-fu-shou-yi-hua-mu-tie-mian-qi-lin-mi-huang-se-s49625299/',
  },
  parts,
  steps,
  buildTasks,
  prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, build }) => [spec.id, build(palette)]));
  },
};
