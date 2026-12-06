import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';
import {
  createBeveledBoard,
  createCamLockGroup,
  createDowelGroup,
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

const sides = [-1, 1] as const;
type Sign = typeof sides[number];
type Piece = { geometry: THREE.BufferGeometry; position: Vec3; rotation?: Vec3; surface: StudioSurfaceKey };
type Entry = { spec: PartSpec; build: (palette: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

// Core BESTÅ dimensions (180 × 40 × 38 cm)
const width = 1.80;
const depth = 0.40;
const height = 0.38;
const footH = 0.010;
const horizontalT = 0.030;
const wallT = 0.019;
const bottomY = footH + horizontalT; // 0.040 m
const ceilingY = height - horizontalT; // 0.350 m
const wallH = ceilingY - bottomY; // 0.310 m
const wallY = (bottomY + ceilingY) / 2; // 0.195 m
const inner = width - 2 * wallT;
const bayW = (inner - 2 * wallT) / 3;
const bayPitch = bayW + wallT;
const wallXs = [-(width - wallT) / 2, -bayPitch / 2, bayPitch / 2, (width - wallT) / 2] as const;
const footXs = [-0.863, -bayPitch / 2, bayPitch / 2, 0.863] as const;
const footZs = [-0.160, 0.160] as const;

const dowelZ = [-0.115, 0.105] as const;
const holeZ = [-0.133, 0.129] as const;
const camY = [bottomY + 0.022, ceilingY - 0.022] as const;
const camRadius = 0.0068;

const rearPanelZ = -0.185;
const backT = 0.0046;
const grooveHalf = 0.0029;
const grooveDepthOuter = 0.0055;
const grooveDepthDivider = 0.0048;

const topSlotHalfWidth = 0.087;
const topSlotFront = -0.168;
const cableHalfWidth = 0.079;
const cableHeight = 0.026;

const shelfRowY = bottomY + 0.043 + 4 * 0.028; // mid-height peg row (0.195 m)
const shelfT = 0.020;
const shelfD = 0.352;
const shelfZ = 0.008;
const shelfPinZs = [-0.133, 0.129] as const;

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
type HardwareKey = 'foot' | 'peg' | 'bolt' | 'cam' | 'cabinet-peg';
type ItemKey = Code | HardwareKey;

const boardInfo = {
  A: ['带理线槽暖白顶板', '180 × 40 × 3 cm', 'panel-wide'],
  B: ['暖白通长底板', '180 × 40 × 3 cm', 'panel-wide'],
  C: ['外框侧板', '40 × 31 × 1.9 cm', 'panel-tall'],
  D: ['仓间立隔板', '39 × 31 × 1.9 cm', 'panel-tall'],
  E: ['两侧仓薄背板', '57.4 × 31.8 × 0.5 cm', 'back-panel'],
  F: ['中央带穿线口背板', '57.4 × 31.8 × 0.5 cm', 'back-panel'],
  G: ['活动搁板', '57.1 × 35.2 × 2 cm', 'panel'],
} satisfies Catalogue;

const hardwareInfo = {
  foot: ['底部可调支撑脚', 'Ø 34 × 10 mm', 'foot'],
  peg: ['定位木销', '8 × 24 mm', 'dowel'],
  bolt: ['偏心螺杆', '34 mm', 'cam-bolt'],
  cam: ['偏心轮', 'Ø 13.6 mm', 'cam-lock'],
  'cabinet-peg': ['层板托钉', 'Ø 5 × 16 mm', 'shelf-pin'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function piece(
  geometry: THREE.BufferGeometry,
  surface: StudioSurfaceKey,
  position: Vec3 = zero,
  rotation?: Vec3,
): Piece {
  return { geometry, surface, position, rotation };
}

function board(size: Vec3, surface: StudioSurfaceKey, position: Vec3 = zero, bevel = 0.0007): Piece {
  return piece(createBeveledBoard(...size, 0.002, bevel), surface, position);
}

function register(
  key: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  size: Vec3,
  material: string,
  position: Vec3,
  approach: Vec3,
  explode: Vec3,
  make: (palette: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  options: {
    rotation?: Vec3;
    screwAxis?: PartSpec['screwAxis'];
    buildRotateAxis?: PartSpec['buildRotateAxis'];
    buildRotationSteps?: number;
    ikeaCode?: string;
    stepIndex?: number;
    unpackPos?: Vec3;
    unpackRot?: Vec3;
    isDowel?: boolean;
  } = {},
): PartSpec {
  const isBoard = key in boardInfo;
  const [, detail, icon] = isBoard ? boardInfo[key as Code] : hardwareInfo[key as HardwareKey];
  const {
    rotation = zero,
    screwAxis,
    buildRotateAxis,
    buildRotationSteps,
    ikeaCode,
    stepIndex = -1,
    unpackPos,
    unpackRot,
    isDowel = false,
  } = options;

  const spec: PartSpec = {
    id,
    name,
    enName,
    ikeaCode,
    category,
    dimensions: size.map((v) => Math.round(v * 1000)).join(' × ') + ' mm',
    specDetail: detail,
    partCode: isBoard ? key : undefined,
    iconKind: icon,
    material,
    stepIndex,
    assembledPos: position,
    assembledRot: rotation,
    approachOffset: approach,
    explodeOffset: explode,
    screwAxis,
    buildRotateAxis,
    buildRotationSteps,
    trayGroup: category === 'hardware' ? key : undefined,
    unpackPos,
    unpackRot,
    tip: '',
    disassembleTip: '',
  };

  entries.push({
    spec,
    build(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) {
        return finalizeBuiltPart(id, output, false, isDowel);
      }
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, position: offset, rotation: rot, surface } of output) {
        const mesh = new THREE.Mesh(geometry, palette[surface].clone());
        mesh.position.set(...offset);
        if (rot) mesh.rotation.set(...rot);
        mesh.castShadow = mesh.receiveShadow = true;
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 36), palette.edge.clone());
        edge.position.copy(mesh.position);
        edge.rotation.copy(mesh.rotation);
        group.add(mesh, edge);
        meshes.push(mesh);
        edges.push(edge);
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
// 3D Geometry Builders (Machined Bores, Rear Dado Grooves & Realistic Hardware)
// ---------------------------------------------------------------------------

function turned(profile: [number, number][], n = 14) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
}

/** Open cross recess on a turned steel fastener */
function drivenFastener(
  id: string,
  p: StudioMaterialPalette,
  profile: [number, number][],
  faceY: number,
  face: Sign,
  r: number,
): BuiltPartObject {
  const depth = 0.00065;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, 0, Math.PI * 2, false);
  const slot = new THREE.Path();
  const a = r * 0.16;
  const b = r * 0.63;
  const pts = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]];
  pts.forEach(([x, y], i) => (i === 0 ? slot.moveTo(x, y) : slot.lineTo(x, y)));
  slot.closePath();
  shape.holes.push(slot);

  const head = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 8, bevelEnabled: false })
    .rotateX(-face * quarter)
    .translate(0, faceY - face * depth, 0);
  const shaft = turned(profile);
  const cap = mergeVertices(head, 0.000001);
  const geo = mergeGeometries([shaft, cap]);
  shaft.dispose();
  head.dispose();
  cap.dispose();

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geo, p.metal.clone());
  mesh.castShadow = mesh.receiveShadow = true;
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), p.edge.clone());
  group.add(mesh, edge);
  return finalizeBuiltPart(id, { group, meshes: [mesh], edges: [edge] }, false);
}

/** Adjustable leveling foot: stepped rubber pad + hex adjuster + M8 threaded steel stem */
function buildAdjustableFoot(): Piece[] {
  const padProfile: [number, number][] = [
    [0, -footH / 2],
    [0.0155, -footH / 2],
    [0.017, -footH / 2 + 0.002],
    [0.017, -footH / 2 + 0.0055],
    [0.012, -footH / 2 + 0.006],
    [0, -footH / 2 + 0.006],
  ];
  const hexCollar = new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 6);
  const stem = new THREE.CylinderGeometry(0.0038, 0.0038, 0.012, 12);
  return [
    piece(turned(padProfile, 24), 'rubber'),
    piece(hexCollar, 'plasticLight', [0, 0.0028, 0]),
    piece(stem, 'metal', [0, 0.0085, 0]),
  ];
}

/** Stepped shelf support pin (#113301 style) with flat support ledge */
function buildShelfPin(side: Sign): Piece[] {
  const pinBarrel = turned([
    [0, -0.006],
    [0.0024, -0.006],
    [0.0025, -0.005],
    [0.0025, 0.001],
    [0.0036, 0.0012],
    [0.0036, 0.0032],
    [0.0026, 0.0035],
    [0.0026, 0.011],
    [0, 0.0115],
  ], 14).rotateZ(-side * quarter);
  // Small flat resting pad on top of the exposed pin end
  const saddle = board([0.009, 0.0022, 0.009], 'plasticLight', [side * 0.007, 0.0028, 0], 0.0003);
  return [piece(pinBarrel, 'metal'), saddle];
}

/** Bottom panel with dowel bores, cam-bolt bores, T-nut underside bores, and continuous rear groove rail */
function buildBottomPanel(): Piece[] {
  const bores: PanelBore[] = [
    ...wallXs.flatMap((x) => dowelZ.map((z): PanelBore => ({
      mouth: [x, horizontalT / 2, z],
      axis: 'y',
      side: 1,
      profile: [[0, 0.0042], [0.012, 0.0042], [0.012, 0]],
    }))),
    ...wallXs.flatMap((x) => holeZ.map((z): PanelBore => ({
      mouth: [x, horizontalT / 2, z],
      axis: 'y',
      side: 1,
      profile: [[0, 0.0031], [0.011, 0.0031], [0.011, 0]],
    }))),
    ...footXs.flatMap((x) => footZs.map((z): PanelBore => ({
      mouth: [x, -horizontalT / 2, z],
      axis: 'y',
      side: -1,
      profile: [[0, 0.0043], [0.011, 0.0043], [0.011, 0]],
    }))),
  ];

  const mainPanel = piece(createPanelGeometry(rectangularOutline(width, depth), horizontalT, bores), 'matteWhite');
  // Subtle rear back-panel channel ribs along the top back edge of the base panel
  const grooveLips = [-grooveHalf - 0.0022, grooveHalf + 0.0022].map((dz) =>
    board([inner, 0.0045, 0.0035], 'matteWhite', [0, horizontalT / 2 + 0.0022, rearPanelZ + dz], 0.0003),
  );
  return [mainPanel, ...grooveLips];
}

/** Top panel with rear cable cutout, cable trim, downward dowel/cam-bolt bores, and rear channel ribs */
function buildTopPanel(): Piece[] {
  const x = width / 2;
  const z = depth / 2;
  const outline: [number, number][] = [
    [-x, -z],
    [-topSlotHalfWidth, -z],
    [-topSlotHalfWidth, topSlotFront],
    [topSlotHalfWidth, topSlotFront],
    [topSlotHalfWidth, -z],
    [x, -z],
    [x, z],
    [-x, z],
  ];
  const bores: PanelBore[] = [
    ...wallXs.flatMap((wx) => dowelZ.map((dz): PanelBore => ({
      mouth: [wx, -horizontalT / 2, dz],
      axis: 'y',
      side: -1,
      profile: [[0, 0.0042], [0.012, 0.0042], [0.012, 0]],
    }))),
    ...wallXs.flatMap((wx) => holeZ.map((hz): PanelBore => ({
      mouth: [wx, -horizontalT / 2, hz],
      axis: 'y',
      side: -1,
      profile: [[0, 0.0031], [0.011, 0.0031], [0.011, 0]],
    }))),
  ];

  const topGeo = createPanelGeometry(outline, horizontalT, bores);
  // Molded cable notch bezel trim & side rear back-panel retaining lips underneath top panel
  const notchTrim = board([topSlotHalfWidth * 2 + 0.006, 0.004, 0.006], 'plasticLight', [0, horizontalT / 2 + 0.001, topSlotFront + 0.0025], 0.0004);
  const bayCenters = [-bayPitch, bayPitch];
  const grooveLips = bayCenters.flatMap((bx) =>
    [-grooveHalf - 0.0022, grooveHalf + 0.0022].map((dz) =>
      board([bayW - 0.002, 0.0045, 0.0035], 'matteWhite', [bx, -horizontalT / 2 - 0.0022, rearPanelZ + dz], 0.0003),
    ),
  );
  return [piece(topGeo, 'matteWhite'), notchTrim, ...grooveLips];
}

function insideFaces(index: number): readonly Sign[] {
  if (index === 0) return [1];
  if (index === 3) return [-1];
  return sides;
}

/** Vertical wall / bay divider with machined rear back-panel dado grooves, 9-row shelf holes, cam bores, and top/bottom dowel+bolt bores */
function buildVerticalWall(index: number): Piece[] {
  const outer = index === 0 || index === 3;
  const wallD = outer ? depth : 0.390;
  const wallZ = (depth - wallD) / 2;
  const halfX = wallT / 2;
  const halfZ = wallD / 2;

  const gBack = rearPanelZ - grooveHalf - wallZ;
  const gFront = rearPanelZ + grooveHalf - wallZ;

  // Counterclockwise XZ horizontal cross-section with real machined dado groove(s)
  const outline: [number, number][] = [];
  if (outer) {
    const innerSide: Sign = index === 0 ? 1 : -1;
    if (innerSide === 1) {
      outline.push(
        [-halfX, -halfZ],
        [halfX, -halfZ],
        [halfX, gBack],
        [halfX - grooveDepthOuter, gBack],
        [halfX - grooveDepthOuter, gFront],
        [halfX, gFront],
        [halfX, halfZ],
        [-halfX, halfZ],
      );
    } else {
      outline.push(
        [-halfX, -halfZ],
        [halfX, -halfZ],
        [halfX, halfZ],
        [-halfX, halfZ],
        [-halfX, gFront],
        [-halfX + grooveDepthOuter, gFront],
        [-halfX + grooveDepthOuter, gBack],
        [-halfX, gBack],
      );
    }
  } else {
    // Center dividers have back-panel dado channels on BOTH faces
    outline.push(
      [-halfX, -halfZ],
      [halfX, -halfZ],
      [halfX, gBack],
      [halfX - grooveDepthDivider, gBack],
      [halfX - grooveDepthDivider, gFront],
      [halfX, gFront],
      [halfX, halfZ],
      [-halfX, halfZ],
      [-halfX, gFront],
      [-halfX + grooveDepthDivider, gFront],
      [-halfX + grooveDepthDivider, gBack],
      [-halfX, gBack],
    );
  }

  const bores: PanelBore[] = [
    ...dowelZ.flatMap((z): PanelBore[] => [
      { mouth: [0, -wallH / 2, z - wallZ], axis: 'y', side: -1, profile: [[0, 0.00415], [0.012, 0.00415], [0.012, 0]] },
      { mouth: [0, wallH / 2, z - wallZ], axis: 'y', side: 1, profile: [[0, 0.00415], [0.012, 0.00415], [0.012, 0]] },
    ]),
    ...holeZ.flatMap((z): PanelBore[] => [
      { mouth: [0, -wallH / 2, z - wallZ], axis: 'y', side: -1, profile: [[0, 0.0036], [0.024, 0.0036], [0.024, 0]] },
      { mouth: [0, wallH / 2, z - wallZ], axis: 'y', side: 1, profile: [[0, 0.0036], [0.024, 0.0036], [0.024, 0]] },
    ]),
  ];

  for (const side of insideFaces(index)) {
    for (const z of holeZ) {
      for (let row = 0; row < 9; row++) {
        bores.push({
          mouth: [side * halfX, bottomY + 0.043 + row * 0.028 - wallY, z - wallZ],
          axis: 'x',
          side,
          profile: [[0, 0.0025], [0.006, 0.0025], [0.006, 0]],
        });
      }
      for (const y of camY) {
        bores.push({
          mouth: [side * halfX, y - wallY, z - wallZ],
          axis: 'x',
          side,
          profile: [[0, camRadius + 0.00025], [0.012, camRadius + 0.00025], [0.012, 0]],
        });
      }
    }
  }

  return [piece(createPanelGeometry(outline, wallH, bores), 'matteWhite')];
}

/** Thin sliding fiberboard back panel (center bay includes cable cutout) */
function buildBackPanel(center: boolean): Piece[] {
  const w = bayW + 0.006; // engages inside the left & right dado grooves!
  const h = wallH + 0.005;
  const x = w / 2;
  const y = h / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-x, -y);
  if (center) {
    outline.lineTo(-cableHalfWidth, -y);
    outline.lineTo(-cableHalfWidth, -y + cableHeight);
    outline.lineTo(cableHalfWidth, -y + cableHeight);
    outline.lineTo(cableHalfWidth, -y);
  }
  outline.lineTo(x, -y);
  outline.lineTo(x, y);
  outline.lineTo(-x, y);
  outline.closePath();

  const frontSkin = new THREE.ExtrudeGeometry(outline, { depth: backT * 0.72, bevelEnabled: false })
    .translate(0, 0, -backT * 0.22);
  const backKraft = new THREE.ExtrudeGeometry(outline, { depth: backT * 0.28, bevelEnabled: false })
    .translate(0, 0, -backT / 2);

  return [
    piece(frontSkin, 'matteWhite'),
    piece(backKraft, 'matteWarmGrey'),
  ];
}

/** Adjustable bay shelf with underside pin-locating recesses */
function buildShelf(): Piece[] {
  const w = bayW - 0.003;
  const bores: PanelBore[] = sides.flatMap((sx) =>
    shelfPinZs.map((z): PanelBore => ({
      mouth: [sx * (w / 2 - 0.008), -shelfT / 2, z - shelfZ],
      axis: 'y',
      side: -1,
      profile: [[0, 0.004], [0.0022, 0.004], [0.0022, 0]],
    })),
  );
  return [piece(createPanelGeometry(rectangularOutline(w, shelfD), shelfT, bores), 'matteWhite')];
}

// ---------------------------------------------------------------------------
// Register All Parts (100% compatible with flagshipLocale.ts)
// ---------------------------------------------------------------------------

const feet = footXs.flatMap((x, i) =>
  footZs.map((z, j) =>
    register(
      'foot',
      `besta-foot-${i}-${j}`,
      '底部可调支撑脚',
      'Adjustable leveling foot',
      'hardware',
      [0.034, footH, 0.034],
      '钢制螺杆 · 深灰橡胶脚垫',
      [x, footH / 2, z],
      [0, -0.075, 0],
      [x * 0.055, -0.025, Math.sign(z) * 0.05],
      buildAdjustableFoot,
      {
        screwAxis: 'y',
        ikeaCode: '#124400',
        stepIndex: 0,
        unpackPos: [-0.74 + i * 0.065, footH / 2, 0.44 + j * 0.065],
        unpackRot: zero,
      },
    ),
  ),
);

const bottom = register(
  'B',
  'besta-bottom',
  '暖白通长底板',
  'Full-length warm white base',
  'frame',
  [width, horizontalT, depth],
  '暖白哑光饰面板',
  [0, footH + horizontalT / 2, 0],
  [0, 0.085, 0.10],
  [0, 0.04, 0],
  buildBottomPanel,
  {
    stepIndex: 1,
    ikeaCode: '#100310',
    unpackPos: [0, horizontalT / 2, -0.52],
    unpackRot: zero,
  },
);

const bottomPegs = wallXs.flatMap((x, i) =>
  dowelZ.map((z, j) =>
    register(
      'peg',
      `besta-peg-bot-${i}-${j}`,
      '底板定位木销',
      'Bottom locating dowel',
      'hardware',
      [0.008, 0.024, 0.008],
      '实木',
      [x, bottomY, z],
      [0, 0.085, 0],
      [Math.sign(x) * 0.025, 0.065, Math.sign(z) * 0.025],
      ({ dowel, edge }) => createDowelGroup(dowel, edge, 0.024, 0.004),
      {
        ikeaCode: '#101350',
        stepIndex: 2,
        isDowel: true,
        unpackPos: [-0.42 + i * 0.045, 0.004, 0.44 + j * 0.042],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const bottomBolts = wallXs.flatMap((x, i) =>
  holeZ.map((z, j) =>
    register(
      'bolt',
      `besta-bolt-bot-${i}-${j}`,
      '底板偏心螺杆',
      'Bottom cam bolt',
      'hardware',
      [0.007, 0.034, 0.007],
      '镀锌钢',
      [x, bottomY, z],
      [0, 0.08, 0],
      [Math.sign(x) * 0.035, 0.085, Math.sign(z) * 0.035],
      (p) =>
        drivenFastener(
          `besta-bolt-bot-${i}-${j}`,
          p,
          [
            [0, -0.011], [0.0024, -0.011], [0.003, -0.009], [0.0025, -0.007], [0.003, -0.005],
            [0.0025, -0.003], [0.003, -0.001], [0.0034, 0.001], [0.0028, 0.003], [0.0028, 0.015],
            [0.0018, 0.017], [0.0018, 0.020], [0.0033, 0.020], [0.0033, 0.023], [0, 0.023],
          ],
          0.0235,
          1,
          0.0033,
        ),
      {
        screwAxis: 'y',
        ikeaCode: '#118331',
        stepIndex: 2,
        unpackPos: [-0.16 + i * 0.045, 0.0035, 0.44 + j * 0.052],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const walls = wallXs.map((x, i) => {
  const outer = i === 0 || i === 3;
  const wallD = outer ? depth : 0.390;
  const wallZ = (depth - wallD) / 2;
  return register(
    outer ? 'C' : 'D',
    `besta-wall-${i}`,
    outer ? (i === 0 ? '左侧外框侧板' : '右侧外框侧板') : (i === 1 ? '左仓立隔板' : '右仓立隔板'),
    outer ? 'Outer side panel' : 'Bay partition',
    'frame',
    [wallT, wallH, wallD],
    '暖白哑光饰面板',
    [x, wallY, wallZ],
    [0, 0.13, 0],
    [i === 0 ? -0.17 : i === 3 ? 0.17 : (i === 1 ? -0.06 : 0.06), 0.14, 0],
    () => buildVerticalWall(i),
    {
      stepIndex: outer ? 3 : 3 + i,
      ikeaCode: outer ? '#100312' : '#100313',
      buildRotateAxis: 'z',
      buildRotationSteps: outer ? (i === 0 ? 1 : 3) : 0,
      unpackPos: outer ? [-0.66 + (i === 3 ? 0.36 : 0), wallT / 2, 0.02] : [0.08 + (i - 1) * 0.35, wallT / 2, 0.02],
      unpackRot: [0, 0, outer ? (i === 0 ? -quarter : quarter) : quarter],
    },
  );
});

const backs = [-1, 0, 1].map((bay) => {
  const idx = bay + 1;
  return register(
    bay === 0 ? 'F' : 'E',
    `besta-back-${idx}`,
    bay === 0 ? '中央带穿线口背板' : bay < 0 ? '左侧仓薄背板' : '右侧仓薄背板',
    'Sliding rear panel',
    'panel',
    [bayW + 0.006, wallH + 0.005, backT],
    '暖白纤维板',
    [bay * bayPitch, wallY, rearPanelZ],
    [0, 0.28, 0],
    [bay * 0.07, 0.15, -0.18],
    () => buildBackPanel(bay === 0),
    {
      stepIndex: 6 + idx,
      ikeaCode: bay === 0 ? '#100315' : '#100314',
      buildRotateAxis: 'y',
      buildRotationSteps: bay === 0 ? 2 : 0,
      unpackPos: [0.92 + idx * 0.63, backT / 2, 0.02],
      unpackRot: [quarter, 0, 0],
    },
  );
});

const topPegs = wallXs.flatMap((x, i) =>
  dowelZ.map((z, j) =>
    register(
      'peg',
      `besta-peg-top-${i}-${j}`,
      '顶板定位木销',
      'Top locating dowel',
      'hardware',
      [0.008, 0.024, 0.008],
      '实木',
      [x, ceilingY, z],
      [0, 0.085, 0],
      [Math.sign(x) * 0.025, 0.22, Math.sign(z) * 0.025],
      ({ dowel, edge }) => createDowelGroup(dowel, edge, 0.024, 0.004),
      {
        ikeaCode: '#101350',
        stepIndex: 9,
        isDowel: true,
        unpackPos: [-0.42 + i * 0.045, 0.004, 0.54 + j * 0.042],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const topBolts = wallXs.flatMap((x, i) =>
  holeZ.map((z, j) =>
    register(
      'bolt',
      `besta-bolt-top-${i}-${j}`,
      '顶板偏心螺杆',
      'Top cam bolt',
      'hardware',
      [0.007, 0.034, 0.007],
      '镀锌钢',
      [x, ceilingY, z],
      [0, -0.07, 0],
      [Math.sign(x) * 0.035, 0.23, Math.sign(z) * 0.035],
      (p) =>
        drivenFastener(
          `besta-bolt-top-${i}-${j}`,
          p,
          [
            [0, -0.011], [0.0024, -0.011], [0.003, -0.009], [0.0025, -0.007], [0.003, -0.005],
            [0.0025, -0.003], [0.003, -0.001], [0.0034, 0.001], [0.0028, 0.003], [0.0028, 0.015],
            [0.0018, 0.017], [0.0018, 0.020], [0.0033, 0.020], [0.0033, 0.023], [0, 0.023],
          ],
          0.0235,
          1,
          0.0033,
        ),
      {
        rotation: [halfTurn, 0, 0],
        screwAxis: 'y',
        ikeaCode: '#118331',
        stepIndex: 9,
        unpackPos: [-0.16 + i * 0.045, 0.0035, 0.54 + j * 0.052],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const top = register(
  'A',
  'besta-top',
  '带理线槽暖白顶板',
  'Warm white top with rear cable notch',
  'panel',
  [width, horizontalT, depth],
  '暖白哑光饰面板',
  [0, height - horizontalT / 2, 0],
  [0, 0.14, 0],
  [0, 0.29, 0],
  buildTopPanel,
  {
    stepIndex: 9,
    ikeaCode: '#100311',
    buildRotateAxis: 'y',
    buildRotationSteps: 2,
    unpackPos: [0, horizontalT / 2, -1.04],
    unpackRot: zero,
  },
);

const cams = wallXs.flatMap((x, i) =>
  insideFaces(i).flatMap((side) =>
    camY.flatMap((y, j) =>
      holeZ.map((z, k) =>
        register(
          'cam',
          `besta-cam-${i}-${side}-${j}-${k}`,
          '柜框偏心锁扣',
          'Recessed eccentric cam',
          'hardware',
          [0.014, 0.014, 0.014],
          '镀锌钢',
          [x + side * (wallT / 2), y, z],
          [side * 0.065, 0, 0],
          [side * 0.06, j === 0 ? 0.08 : 0.21, Math.sign(z) * 0.025],
          ({ metal, socket, edge }) => {
            const cam = createCamLockGroup(metal, socket, edge, camRadius);
            cam.group.children.forEach((obj) => {
              obj.position.y *= 1.45;
              obj.scale.y *= 1.45;
              obj.rotateY(j === 0 ? quarter : -quarter);
            });
            return cam;
          },
          {
            rotation: [0, 0, -side * quarter],
            screwAxis: 'x',
            ikeaCode: '#119030',
            stepIndex: 10,
            unpackPos: [
              0.12 + i * 0.06 + side * 0.014,
              0.008,
              0.44 + (j * 2 + k) * 0.045,
            ],
            unpackRot: zero,
          },
        ),
      ),
    ),
  ),
);

// 12 Shelf support pins (4 per bay across the 3 bays)
const shelfPins = [-1, 0, 1].flatMap((bay) => {
  const leftWallIdx = bay + 1;
  const rightWallIdx = bay + 2;
  const baySides: Array<[number, Sign]> = [
    [wallXs[leftWallIdx] + wallT / 2, 1],
    [wallXs[rightWallIdx] - wallT / 2, -1],
  ];
  return baySides.flatMap(([px, side], sIdx) =>
    shelfPinZs.map((pz, zIdx) =>
      register(
        'cabinet-peg',
        `besta-cabinet-peg-${bay + 1}-${sIdx}-${zIdx}`,
        '金属层板托钉',
        'Shelf support pin',
        'hardware',
        [0.017, 0.008, 0.009],
        '镀锌钢',
        [px, shelfRowY, pz],
        [-side * 0.045, 0, 0],
        [bay * 0.06 + side * 0.03, 0.16, Math.sign(pz) * 0.04],
        () => buildShelfPin(side),
        {
          ikeaCode: '#113301',
          stepIndex: 10,
          unpackPos: [0.44 + (bay + 1) * 0.09 + sIdx * 0.04, 0.004, 0.44 + zIdx * 0.045],
          unpackRot: zero,
        },
      ),
    ),
  );
});

// 3 Adjustable interior shelves (1 per bay)
const shelves = [-1, 0, 1].map((bay) => {
  const idx = bay + 1;
  return register(
    'G',
    `besta-shelf-${idx}`,
    ['左仓活动搁板', '中仓活动搁板', '右仓活动搁板'][idx],
    'Adjustable interior shelf',
    'panel',
    [bayW - 0.003, shelfT, shelfD],
    '暖白哑光饰面板',
    [bay * bayPitch, shelfRowY + shelfT / 2 + 0.0035, shelfZ],
    [0, 0.04, 0.22],
    [bay * 0.09, 0.17, 0.19],
    buildShelf,
    {
      stepIndex: 10,
      ikeaCode: '#100316',
      unpackPos: [-0.62 + idx * 0.62, shelfT / 2, -1.52],
      unpackRot: zero,
    },
  );
});

// ---------------------------------------------------------------------------
// Camera Framing & Prep Guide (matching billy.ts quality)
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);

function pose(pos: Vec3, rot: Vec3 = zero): PartPose {
  return { pos, rot };
}

function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A':
    case 'B': return [width, horizontalT, depth];
    case 'C': return [wallT, wallH, depth];
    case 'D': return [wallT, wallH, 0.39];
    case 'E':
    case 'F': return [bayW + 0.006, wallH + 0.005, backT];
    case 'G': return [bayW - 0.003, shelfT, shelfD];
    default: return [0.04, 0.04, 0.04];
  }
}

function frame(
  ps: PartSpec[],
  placement: (p: PartSpec) => PartPose,
  stagePose: PartPose,
  direction: Vec3,
): { cameraPos: Vec3; cameraTarget: Vec3 } {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of sides) {
      for (const sy of sides) {
        for (const sz of sides) {
          vertices.push(new THREE.Vector3((sx * dims[0]) / 2, (sy * dims[1]) / 2, (sz * dims[2]) / 2).applyMatrix4(m));
        }
      }
    }
  }
  const center = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * 0.80;
  let distance = 0;
  for (const v of vertices) {
    v.sub(center);
    distance = Math.max(distance, v.dot(forward) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.72) / aperture);
  }
  return {
    cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3,
    cameraTarget: center.toArray() as Vec3,
  };
}

const upright = pose(zero);

const tools: PrepGuide['tools'] = [
  {
    id: 'phillips',
    name: '十字螺丝刀（PH2）',
    iconKind: 'screwdriver',
    required: true,
    workaround: '普通家用 PH2 手动十字螺丝刀即可；拧偏心轮与偏心螺杆时避免使用高速电钻，以防滑丝或拧爆板芯。',
  },
  {
    id: 'hammer',
    name: '橡胶槌 / 小木槌',
    iconKind: 'hammer',
    required: true,
    workaround: '可用书本或叠好的厚纸板垫在木销顶端，再用家中重物手柄轻敲到位。',
  },
  {
    id: 'level',
    name: '水平尺（调平底脚用）',
    iconKind: 'spirit-level',
    required: false,
    workaround: '可用手机自带水平仪 App 放在顶板上，旋转底部 8 只支撑脚的六角调节环即可找平。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '拆平宜家外包装 180 cm 长条瓦楞纸箱垫在地板上，保护哑光白饰面不被沙粒刮花。',
  },
];

const checklist: UnpackChecklistItem[] = (
  Object.keys({ ...boardInfo, ...hardwareInfo }) as ItemKey[]
).map((key) => {
  const members = list(key);
  const first = members[0];
  return {
    id: key,
    code: first.partCode,
    name: first.name,
    spec: first.specDetail!,
    qty: members.length,
    iconKind: first.iconKind!,
    partIds: ids(members),
    isHardware: first.category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.10, 2.75, 1.05]);
const prepGuide: PrepGuide = {
  tools,
  checklist,
  floorSpace: '2.6 × 1.8 米空地',
  people: '1–2 人（合盖 180 cm 长顶板时建议两人配合）',
  notInBoxNote: '如需壁挂安装或额外增加防倾倒固定，请按家里墙体材质另行选购墙面膨胀栓与螺钉。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Code[]).map((code) => {
    const ps = list(code);
    const p = ps[0];
    const pos = [...p.unpackPos!] as Vec3;
    pos[1] += 0.045;
    return {
      id: code,
      text: ps.length > 1 ? `${code} ${ps.length}×` : code,
      pos,
      partIds: ids(ps),
    };
  }),
};

// ---------------------------------------------------------------------------
// Step-by-step Guide (11 steps aligned with flagshipLocale.ts) & Build Tasks
// ---------------------------------------------------------------------------

function need(ps: PartSpec[]): StepNeedItem[] {
  const rows: StepNeedItem[] = [];
  for (const item of checklist) {
    const matches = ps.filter((p) => item.partIds.includes(p.id));
    if (matches.length) {
      rows.push({
        iconKind: item.iconKind,
        code: item.code,
        name: item.name,
        spec: item.spec,
        qty: String(matches.length),
        highlightPartIds: ids(matches),
      });
    }
  }
  return rows;
}

const tool = (idx: number): StepNeedItem => ({
  iconKind: tools[idx].iconKind,
  name: tools[idx].name,
  qty: '1',
});

function callout(p: PartSpec, text: string, family: PartSpec[] = [p]) {
  return { id: p.id, text, pos: p.assembledPos, partIds: ids(family) };
}

const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];

type StepMeta = [
  title: string,
  description: string,
  tip: string,
  disassembleTitle: string,
  disassembleDescription: string,
  disassembleTip: string,
];

function addStep(
  meta: StepMeta,
  active: PartSpec[],
  needs: StepNeedItem[],
  remaining: number,
  options: {
    usesAllenKey?: boolean;
    hardwareBadge?: StepSpec['hardwareBadge'];
    loupe?: StepSpec['loupe'];
    caution?: StepSpec['caution'];
    callouts?: StepSpec['callouts'];
    cameraDir?: Vec3;
  } = {},
) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const camDir: Vec3 = options.cameraDir ?? [0.58, 0.34, 1.0];
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), upright, camDir);

  steps.push({
    index,
    title: meta[0],
    description: meta[1],
    tip: meta[2],
    disassembleTitle: meta[3],
    disassembleDescription: meta[4],
    disassembleTip: meta[5],
    partIds: ids(active),
    stagePose: upright,
    needItems: needs,
    estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    usesAllenKey: options.usesAllenKey,
    hardwareBadge: options.hardwareBadge,
    loupe: options.loupe,
    caution: options.caution,
    callouts: options.callouts,
    ...cam,
  });
}

function addTask(
  stepIndex: number,
  key: string,
  ps: PartSpec[],
  interaction: BuildInteractionKind,
  label: string,
  sublabel: string,
) {
  buildTasks.push({
    id: 'build-' + key,
    label,
    sublabel,
    partIds: ids(ps),
    primaryPartId: ps[0].id,
    interaction,
    guideStepIndex: stepIndex,
    needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

const frontDir: Vec3 = [0.60, 0.36, 1.0];
const rearDir: Vec3 = [-0.62, 0.38, -1.0];

// Step 0: 8 Adjustable feet
addStep(
  [
    '摆齐八只底部可调支撑脚',
    '在垫纸箱的地面上按两排四列摆好 8 只底部调节脚，橡胶防滑垫朝下、M8 螺杆朝上。',
    '先将 8 只脚的六角调节环旋至同一基准高度，后续立柜后可微调消除地面不平。',
    '取下八只底部支撑脚',
    '两人托起空底板后，将 8 只调节脚逐个旋下装袋。',
    '旋回调节环归零保存，防止螺杆弯折。',
  ],
  feet,
  [...need(feet), tool(2), tool(3)],
  45,
  {
    hardwareBadge: { iconKind: 'foot', count: 8 },
    caution: { icon: 'protect', text: '在地面铺好瓦楞纸箱，保护底板饰面与地板' },
    cameraDir: [0.52, 0.48, 1.0],
  },
);
addTask(0, 'besta-feet', feet, 'screw', '旋入并调平八只底部调节脚', '按前后两列对齐底板螺母座，统一调节到 10 mm 高度');

// Step 1: Full-length bottom panel
addStep(
  [
    '安放暖白通长底板',
    '将 B 通长底板落在 8 只调节脚上，确认四列木销/螺杆孔与后缘背板导向槽朝上。',
    '后缘两条薄挡边用于承托背板下沿，摆放时须朝向柜背方向。',
    '平抬移走通长底板',
    '拆下全部立板与背板后，双手从两端平抬 B 底板放在软垫上。',
    '避免拖拉底板磕碰地面，保护前后封边。',
  ],
  [bottom],
  need([bottom]),
  41,
  {
    callouts: [callout(bottom, 'B')],
    cameraDir: frontDir,
  },
);
addTask(1, 'besta-bottom', [bottom], 'snap', '安放暖白通长底板', '后缘背板导向槽朝后，稳稳落到八只调节脚上');

// Step 2: Bottom 8 dowels (tap-hammer) + Bottom 8 cam bolts (screw)
addStep(
  [
    '敲入定位木销并拧入底板偏心螺杆',
    '沿底板四条安装线各敲入 2 枚木销，再在对应孔位垂直拧入 8 颗 #118331 偏心螺杆。',
    '木销敲入约一半深度；偏心螺杆拧到肩部刚贴紧饰面板面即可停手。',
    '退下底板偏心螺杆与木销',
    '拆走立板后，用十字起子逆时针旋出 8 颗偏心螺杆，拔出松动的木销装袋。',
    '过紧的木销可留板内并套上护帽。',
  ],
  [...bottomPegs, ...bottomBolts],
  [...need([...bottomPegs, ...bottomBolts]), tool(0), tool(1)],
  36,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'cam-bolt', count: 8 },
    loupe: { kind: 'dowel-tap', anchorPos: bottomPegs[0].assembledPos, caption: '木销露出约 12 mm，螺杆肩部贴板面' },
    cameraDir: [0.46, 0.56, 1.0],
  },
);
addTask(2, 'besta-tap-bot-pegs', bottomPegs, 'tap-hammer', '敲入八枚底板定位木销', '沿孔轴轻敲三次，使八枚木销外露高度一致');
addTask(2, 'besta-screw-bot-bolts', bottomBolts, 'screw', '拧入八颗底板偏心螺杆', '垂直起牙，螺肩轻触饰面即停手');

// Step 3: Outer side panels
addStep(
  [
    '对位左右外框侧板',
    '将两块 C 外框侧板带有 9 排层板孔与背板凹槽的内面朝内、凹槽朝后，垂直落到两侧木销与螺杆上。',
    '轻晃检查外侧板前缘是否与底板前边齐平、后缘背板槽是否贯通。',
    '提起左右外框侧板',
    '拧松底层偏心轮并取走顶板后，沿木销轴向上平稳提起左右两块 C 侧板。',
    '提起时保持垂直，防止撬裂底板木销孔。',
  ],
  [walls[0], walls[3]],
  need([walls[0], walls[3], bottom]),
  30,
  {
    caution: { icon: 'align', text: '两侧板内置的背板凹槽务必同朝后方对齐' },
    callouts: [callout(walls[0], 'C 2×', [walls[0], walls[3]])],
    cameraDir: frontDir,
  },
);
addTask(3, 'besta-outer-walls', [walls[0], walls[3]], 'snap', '对位左右外框侧板', '层板排孔与背板凹槽朝内、朝后，垂直压入外排木销');

// Step 4: Left divider
addStep(
  [
    '落下左仓立隔板',
    '把左侧 D 仓间立隔板的双面背板凹槽朝后对齐底板中线，顺着中间偏左一列的木销与螺杆平稳放下。',
    '注意立隔板比外侧板略短 10 mm，前缘与外侧板齐平即可。',
    '提起左仓立隔板',
    '解除偏心轮锁定并撤走背板后，双手垂直向上拔起左立隔板。',
    '隔板两面均有排孔，平放时垫好防刮纸。',
  ],
  [walls[1]],
  need([walls[1]]),
  26,
  {
    callouts: [callout(walls[1], 'D')],
    cameraDir: frontDir,
  },
);
addTask(4, 'besta-divider-left', [walls[1]], 'snap', '落下左仓立隔板', '双面背板凹槽朝后，前缘与侧框齐平');

// Step 5: Right divider
addStep(
  [
    '落下右仓立隔板',
    '将右侧 D 仓间立隔板垂直套上中间偏右一列的木销与螺杆，隔出三等宽开放格。',
    '用手沿四块立板后缘摸一遍，确保四道背板凹槽在同一直线上。',
    '提起右仓立隔板',
    '确认顶板与背板均已拆离后，双手扶稳并沿轴拔出右立隔板。',
    '若木销偏紧，轻拍隔板两侧微松后再提。',
  ],
  [walls[2]],
  need([walls[2]]),
  22,
  {
    callouts: [callout(walls[2], 'D')],
    cameraDir: frontDir,
  },
);
addTask(5, 'besta-divider-right', [walls[2]], 'snap', '落下右仓立隔板', '确认与左侧隔板平行，后槽成一线');

// Steps 6–8: Slide in 3 thin back panels (Left, Center with cable slot, Right)
addStep(
  [
    '沿后槽滑入左仓薄背板',
    '将左仓 E 薄背板（白色面朝柜内）双边对准左侧板与左隔板的凹槽，自上而下平稳推到底部导向槽。',
    '推到底后背板上沿应与立板顶面齐平，不卡阻、不起拱。',
    '抽出左仓薄背板',
    '拆下顶板后，捏住左仓背板上缘沿两侧凹槽垂直向上抽出。',
    '薄纤维板较软，切勿单角硬拉。',
  ],
  [backs[0]],
  need([backs[0]]),
  18,
  {
    callouts: [callout(backs[0], 'E')],
    cameraDir: rearDir,
  },
);
addTask(6, 'besta-back-0', [backs[0]], 'slide-track', '沿后槽滑入左仓薄背板', '白色饰面朝前，双手对称沿两道凹槽送到底');

addStep(
  [
    '沿后槽滑入中仓带穿线口背板',
    '辨认 F 中仓背板底部的矩形穿线口并朝下，对准两块中隔板背面的凹槽缓缓滑到底。',
    '穿线口朝下贴合底板，方便机顶盒与游戏机线缆隐蔽穿过。',
    '抽出中仓带穿线口背板',
    '松开顶板后，沿双中隔板凹槽垂直向上拉出 F 背板。',
    '注意保护矩形穿线口边缘，避免折断薄边。',
  ],
  [backs[1]],
  need([backs[1]]),
  15,
  {
    caution: { icon: 'align', text: '中仓背板的矩形穿线口务必朝下贴合底板' },
    callouts: [callout(backs[1], 'F')],
    cameraDir: rearDir,
  },
);
addTask(7, 'besta-back-1', [backs[1]], 'slide-track', '沿后槽滑入中仓穿线口背板', '先旋转 180° 确认穿线开口朝下，再沿双槽推入');

addStep(
  [
    '沿后槽滑入右仓薄背板',
    '将右仓 E 薄背板白色面朝前对准右隔板与右侧板凹槽，垂直送入底板后槽。',
    '三块背板全部落槽后，四块立板顶部应处于同一水平高度。',
    '抽出右仓薄背板',
    '取下顶板后托住右仓背板两侧向上抽出。',
    '将三块薄背板叠放压平，避免翘曲。',
  ],
  [backs[2]],
  need([backs[2]]),
  12,
  {
    callouts: [callout(backs[2], 'E')],
    cameraDir: rearDir,
  },
);
addTask(8, 'besta-back-2', [backs[2]], 'slide-track', '沿后槽滑入右仓薄背板', '白色饰面朝前，平稳推至底槽止位');

// Step 9: Top dowels (tap-hammer) + Top cam bolts (screw) + Top panel (snap)
addStep(
  [
    '安装顶端木销螺杆并合盖暖白顶板',
    '在四块立板顶缘敲入 8 枚木销、装好 8 颗偏心螺杆，随后两人抬起 A 顶板（后缘理线槽朝后对准中仓）平稳扣合。',
    '落盖时须同时对准四组木销、螺杆与三块背板顶边，切勿硬砸。',
    '揭开顶板并退出顶缘螺杆木销',
    '松开上部 8 枚偏心轮后，两人双手同步垂直抬起 A 顶板，再旋出顶缘螺杆。',
    '180 cm 长板务必两人同步起落，保护边角饰面。',
  ],
  [...topPegs, ...topBolts, top],
  [...need([...topPegs, ...topBolts, top]), tool(0), tool(1)],
  7,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'cam-bolt', count: 8 },
    loupe: { kind: 'cam-bolt', anchorPos: topBolts[0].assembledPos, caption: '对齐理线槽朝后，垂直落盖压紧' },
    caution: { icon: 'two-people', text: '180 cm 顶板跨度较长，合盖时建议两人托住两端同步下压' },
    callouts: [callout(top, 'A')],
    cameraDir: frontDir,
  },
);
addTask(9, 'besta-tap-top-pegs', topPegs, 'tap-hammer', '敲入八枚顶缘定位木销', '沿四块立板顶面孔位轻敲三下，留出半截定位销');
addTask(9, 'besta-screw-top-bolts', topBolts, 'screw', '旋紧八颗顶缘偏心螺杆', '垂直拧入到位，准备迎接顶板落合');
addTask(9, 'besta-fit-top', [top], 'snap', '合盖带理线槽暖白顶板', '先旋转 180° 使长条理线槽朝后对准中仓，再平稳盖合');

// Step 10: Lock 16 cams (cam-lock) + Insert 12 shelf pins (click-latch) + Fit 3 adjustable shelves (snap)
addStep(
  [
    '锁紧十六枚偏心轮并装入三块活动搁板',
    '从三仓内侧将 16 枚偏心轮按箭头对准螺杆后顺时针旋半圈锁死，再在中间排孔扣入 12 枚层板托钉并放入 3 块 G 活动搁板。',
    '锁紧偏心轮前轻拍柜角合缝；放搁板时注意底面小凹槽扣进托钉防滑出。',
    '取出活动搁板与托钉并释放偏心轮',
    '先向上略抬取出 3 块 G 搁板并拔出 12 枚托钉，再用起子逆时针回转半圈释放 16 枚偏心轮。',
    '所有五金按品类分袋封口，搁板之间垫软纸叠放。',
  ],
  [...cams, ...shelfPins, ...shelves],
  [...need([...cams, ...shelfPins, ...shelves]), tool(0)],
  2,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'cam-lock', count: 16 },
    loupe: { kind: 'cam-lock', anchorPos: cams[0].assembledPos, caption: '箭头朝向顶/底板螺杆，顺时针旋 180° 锁紧' },
    caution: { icon: 'align', text: '每个仓内四角托钉需插在同一高度排孔，确保搁板平整不晃' },
    callouts: [callout(shelves[0], 'G 3×', shelves)],
    cameraDir: frontDir,
  },
);
addTask(10, 'besta-lock-cams', cams, 'cam-lock', '半圈锁紧十六枚柜框偏心轮', '长按用十字起子将上下四角偏心轮顺时针旋至止点');
addTask(10, 'besta-insert-pins', shelfPins, 'click-latch', '卡入十二枚金属层板托钉', '在三仓左右内壁同一排孔位扣入四枚一组托钉');
for (const [i, shelf] of shelves.entries()) {
  const bayName = ['左仓', '中仓', '右仓'][i];
  addTask(10, `besta-shelf-${i}`, [shelf], 'snap', `放入${bayName}活动搁板`, '托住前缘平推入仓，底面定位孔扣住四枚托钉');
}

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.31, 1.0]);

export const bestaModel: FurnitureModelDefinition = {
  meta: {
    id: 'besta',
    series: 'BESTÅ',
    cnName: '贝达 电视柜',
    articleNumber: '902.945.26',
    subtitle: '暖白哑光 · 三仓活动搁板与双理线孔',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '180 × 40 × 38 cm',
    materialSummary: '暖白哑光饰面板、实木定位销、镀锌偏心五金与可调支撑脚',
    difficulty: '适中',
    estimatedMinutes: 45,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '三段开放格配 3 块活动搁板，内置双背板凹槽与理线口，八只调节脚稳稳找平地面。',
    swatchHex: '#E7E2D8',
    floorRingRadius: 1.03,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [1.86, 0.97, 3.30],
    heroCameraTarget: [0, 0.19, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/90294526/',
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
