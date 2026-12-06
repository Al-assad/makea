import * as THREE from 'three';
import { createPanelGeometry, rectangularOutline, type PanelBore } from './lack';
import {
  createBeveledBoard,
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

// Core IVAR dimensions (89 × 30 × 179 cm)
const W = 0.890;
const H = 1.790;
const D = 0.300;
const LEG = 0.030;
const LEG_D = 0.032;
const sideX = (W - LEG) / 2; // 0.430 m
const postZ = 0.128;
const span = W - LEG * 2; // 0.830 m
const thickness = 0.018;
const pinR = 0.00265;

const tieYs = [0.136, 0.420, 1.087, 1.710] as const;
const pinYs = [1.253, 1.760] as const;
const storageYs = [0.129, 0.539, 0.958] as const;
const braceYs = [0.199, 0.911] as const;
const braceMeshT = 0.0012;

const doorBottom = 0.138;
const doorTop = 0.950;
const doorH = doorTop - doorBottom;
const doorW = (span - 0.008) / 2;

const trayW = span - 0.006;
const trayD = 0.288;
const trayFloorT = 0.004;
const trayRim = 0.006;
const trayH = 0.041;

const rowYs = [
  ...Array.from({ length: 53 }, (_, i) => 0.064 + i * 0.032)
    .filter((y) => pinYs.every((pin) => Math.abs(pin - y) > 0.0075)),
  ...pinYs,
].sort((a, b) => a - b);

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
type HardwareKey = 'dowel' | 'peg' | 'brace-screw' | 'hinge-receiver';
type ItemKey = Code | HardwareKey;

const componentInfo = {
  A: ['实木侧梯立柱', '179 × 3.2 × 3 cm', 'leg'],
  B: ['梯架水平横木档', '22.4 × 3.4 × 2.5 cm', 'rail-pair'],
  C: ['背部斜拉撑（十字撑）', '114 × 1.3 × 0.1 cm', 'rail-pair'],
  D: ['带金属卡槽松木搁板', '82.8 × 30 × 1.8 cm', 'panel-wide'],
  E: ['下柜承托搁板', '82.9 × 26.4 × 1.8 cm', 'panel'],
  F: ['松木框炭黑毛毡门', '81.2 × 41.1 × 2.3 cm', 'panel-tall'],
  G: ['炭黑毛毡多格储物盘', '82.4 × 28.8 × 4.1 cm', 'cube'],
  H: ['托盘承托松木板', '82.9 × 26.4 × 1.8 cm', 'panel'],
} satisfies Catalogue;

const hardwareInfo = {
  dowel: ['梯架连接木销', '8 × 30 mm', 'dowel'],
  peg: ['金属搁板托销', 'Ø 5.3 × 20 mm', 'shelf-pin'],
  'brace-screw': ['十字撑固定螺丝', '3.5 × 12 mm', 'screw'],
  'hinge-receiver': ['毡门铰链卡座', '25 × 25 × 6 mm', 'rail-hole'],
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
  return piece(createBeveledBoard(...size, 0.0018, bevel), surface, position);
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
  const isCode = key in componentInfo;
  const [, detail, icon] = isCode ? componentInfo[key as Code] : hardwareInfo[key as HardwareKey];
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
    partCode: isCode ? key : undefined,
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
// 3D Geometry Builders
// ---------------------------------------------------------------------------

function buildPost(side: Sign, isRear: boolean): Piece[] {
  const inward: Sign = side === 1 ? -1 : 1;
  const bores: PanelBore[] = [];
  for (const y of rowYs) {
    bores.push({
      mouth: [inward * (LEG / 2), y - H / 2, 0],
      axis: 'x',
      side: inward,
      profile: [[0, 0.0029], [0.011, 0.0029], [0.011, 0]],
    });
    if (isRear) {
      bores.push({
        mouth: [0, y - H / 2, LEG_D / 2],
        axis: 'z',
        side: 1,
        profile: [[0, 0.0023], [0.006, 0.0023], [0.006, 0]],
      });
    }
  }
  // Ladder tie dowel mortises on inner Z face (facing the opposite post)
  const tieFace: Sign = isRear ? 1 : -1;
  for (const ty of tieYs) {
    bores.push({
      mouth: [0, ty - H / 2, tieFace * (LEG_D / 2)],
      axis: 'z',
      side: tieFace,
      profile: [[0, 0.0041], [0.014, 0.0041], [0.014, 0]],
    });
  }
  // Lower cabinet peg rows
  for (const sy of storageYs) {
    const py = sy - thickness / 2 - pinR;
    bores.push({
      mouth: [inward * (LEG / 2), py - H / 2, (isRear ? 1 : -1) * 0.009],
      axis: 'x',
      side: inward,
      profile: [[0, 0.0029], [0.011, 0.0029], [0.011, 0]],
    });
  }
  // Rear X-brace screw holes
  if (isRear) {
    for (const by of braceYs) {
      bores.push({
        mouth: [0, by - H / 2, -LEG_D / 2],
        axis: 'z',
        side: -1,
        profile: [[0, 0.0023], [0.011, 0.0023], [0.011, 0]],
      });
    }
  }
  return [piece(createPanelGeometry(rectangularOutline(LEG, LEG_D), H, bores), 'pine')];
}

function buildLadderTie(): Piece[] {
  const tieLen = 2 * postZ - LEG_D;
  const bores: PanelBore[] = sides.map((end) => ({
    mouth: [0, 0, end * (tieLen / 2)],
    axis: 'z',
    side: end,
    profile: [[0, 0.0041], [0.014, 0.0041], [0.014, 0]],
  }));
  return [piece(createPanelGeometry(rectangularOutline(0.025, tieLen), 0.034, bores), 'pine')];
}

/** Pine shelf with stamped galvanized steel end-clip brackets (with pin-hook notches) */
function buildPineShelfWithClips(shelfW: number, shelfD: number, clipZ: number): Piece[] {
  const clipT = 0.0016;
  const clipW = 0.016;
  const pieces: Piece[] = [board([shelfW, thickness, shelfD], 'pine')];
  for (const side of sides) {
    // Stamped steel end-cap wrap + side return channel + hooked pin saddles at ±clipZ
    pieces.push(
      board([clipT, thickness + 0.0015, shelfD - 0.004], 'steel', [side * (shelfW / 2 - clipT / 2 + 0.0006), 0, 0], 0.0002),
      board([clipW, clipT, shelfD - 0.006], 'steel', [side * (shelfW / 2 - clipW / 2), -thickness / 2 - clipT / 2 + 0.0003, 0], 0.0002),
      board([clipW, clipT, shelfD - 0.006], 'steel', [side * (shelfW / 2 - clipW / 2), thickness / 2 + clipT / 2 - 0.0003, 0], 0.0002),
      ...sides.map((end) =>
        board([0.008, 0.0045, 0.014], 'metal', [side * (shelfW / 2 - 0.004), -thickness / 2 - 0.0018, end * clipZ], 0.0002),
      ),
    );
  }
  return pieces;
}

/** OBSERVATÖR steel diagonal cross-brace strap with stamped mounting eyelets */
function buildDiagonalBrace(side: Sign, i: number): Piece[] {
  const low = new THREE.Vector2(-side * sideX, braceYs[0]);
  const high = new THREE.Vector2(side * sideX, braceYs[1]);
  const y = (low.y + high.y) / 2;
  const along = high.clone().sub(low).normalize();
  const across = new THREE.Vector2(-along.y, along.x).multiplyScalar(0.0068);
  const lowTip = low.clone().addScaledVector(along, -0.009);
  const highTip = high.clone().addScaledVector(along, 0.009);
  const ringPts = [
    lowTip.clone().add(across),
    highTip.clone().add(across),
    highTip.clone().sub(across),
    lowTip.clone().sub(across),
  ].map((p) => new THREE.Vector2(p.x, y - p.y));
  if (THREE.ShapeUtils.isClockWise(ringPts)) ringPts.reverse();

  const bores: PanelBore[] = [low, high].flatMap((p) => [
    { mouth: [p.x, p.y - y, -braceMeshT / 2], axis: 'z' as const, side: -1 as const, profile: [[0, 0.00235], [braceMeshT, 0.00235]] },
    { mouth: [p.x, p.y - y, braceMeshT / 2], axis: 'z' as const, side: 1 as const, profile: [[0, 0.00235]] },
  ]);

  const strapGeo = createPanelGeometry(
    ringPts.map((p): [number, number] => [p.x, p.y]),
    braceMeshT,
    bores,
    { rotation: new THREE.Euler(quarter, 0, 0) },
  );

  const pieces: Piece[] = [piece(strapGeo, 'steel')];
  if (i === 1) {
    // Stamped spacer rings behind the outer strap at both screw seats + central cross rivet
    for (const p of [low, high]) {
      const spacer = new THREE.Shape();
      spacer.absarc(0, 0, 0.0046, 0, Math.PI * 2);
      const hole = new THREE.Path();
      hole.absarc(0, 0, 0.0023, 0, Math.PI * 2, true);
      spacer.holes.push(hole);
      pieces.push(
        piece(
          new THREE.ExtrudeGeometry(spacer, { depth: 0.00155, bevelEnabled: false, curveSegments: 12 }),
          'steel',
          [p.x, p.y - y, braceMeshT / 2],
        ),
      );
    }
    pieces.push(
      piece(new THREE.CylinderGeometry(0.0032, 0.0032, 0.0032, 12).rotateX(quarter), 'metal', [0, 0, 0.0005]),
    );
  }
  return pieces;
}

/** Realistic metal shelf pin (#101324) with collared stop ring */
function buildShelfPin(side: Sign): Piece[] {
  return [
    piece(new THREE.CylinderGeometry(pinR, pinR, 0.020, 16).rotateZ(quarter), 'steel'),
    piece(new THREE.CylinderGeometry(0.0036, 0.0036, 0.002, 16).rotateZ(quarter), 'metal', [side * 0.001, 0, 0]),
  ];
}

function buildBraceScrew(): Piece[] {
  return [
    piece(new THREE.CylinderGeometry(0.0034, 0.0031, 0.0014, 18), 'steel'),
    piece(new THREE.CylinderGeometry(0.0017, 0.0015, 0.0095, 14), 'metal', [0, 0.0052, 0]),
    piece(new THREE.CylinderGeometry(0.0013, 0.0013, 0.0002, 6), 'socket', [0, -0.00065, 0]),
  ];
}

function buildFeltDoor(side: Sign): Piece[] {
  const stile = 0.048;
  const rail = 0.044;
  const doorT = 0.021;
  const hingeX = side * (doorW / 2 - stile / 2);
  return [
    ...sides.map((s) => board([stile, doorH, doorT], 'pine', [s * ((doorW - stile) / 2), 0, 0])),
    ...sides.map((s) => board([doorW - 2 * stile, rail, doorT], 'pine', [0, s * ((doorH - rail) / 2), 0])),
    board([doorW - 2 * stile, doorH - 2 * rail, 0.009], 'matteCharcoal', [0, 0, 0.001], 0.0004),
    // Subtle pull tab notch on inner stile edge
    board([0.005, 0.046, 0.004], 'metal', [-side * (doorW / 2 - 0.006), 0.12, 0.011], 0.0003),
    ...sides.flatMap((end) => [
      board([0.026, 0.029, 0.003], 'steel', [hingeX, end * doorH * 0.34, -0.012], 0.0002),
      piece(new THREE.CylinderGeometry(0.0032, 0.0032, 0.028, 12), 'metal', [hingeX + side * 0.011, end * doorH * 0.34, -0.016]),
    ]),
  ];
}

function buildFeltTray(): Piece[] {
  const innerW = trayW - 2 * trayRim;
  const innerD = trayD - 2 * trayRim;
  const wallH = trayH - trayFloorT;
  const wy = (trayH + trayFloorT) / 2;
  const cell = (innerW - 2 * trayRim) / 3;
  return [
    board([trayW, trayFloorT, trayD], 'matteCharcoal', [0, trayFloorT / 2, 0], 0.0005),
    ...sides.map((end) => board([trayW, wallH, trayRim], 'matteCharcoal', [0, wy, end * ((trayD - trayRim) / 2)], 0.0005)),
    ...sides.map((s) => board([trayRim, wallH, innerD], 'matteCharcoal', [s * ((trayW - trayRim) / 2), wy, 0], 0.0005)),
    ...sides.map((s) => board([trayRim, wallH - 0.003, innerD], 'matteCharcoal', [s * ((cell + trayRim) / 2), wy - 0.0015, 0], 0.0004)),
    board([cell, wallH - 0.003, trayRim], 'matteCharcoal', [cell + trayRim, wy - 0.0015, 0.009], 0.0004),
  ];
}

// ---------------------------------------------------------------------------
// Register All Parts
// ---------------------------------------------------------------------------

const postRows = sides.map((side, i) =>
  sides.map((front, j) =>
    register(
      'A',
      `ivar-post-${i}-${j}`,
      `${i ? '右' : '左'}${j ? '前' : '后'}实木立柱`,
      `${i ? 'Right' : 'Left'} ${j ? 'front' : 'rear'} upright`,
      'frame',
      [LEG, H, LEG_D],
      '实心松木',
      [side * sideX, H / 2, front * postZ],
      [0, 0, front * 0.09],
      [side * 0.14, 0, front * 0.05],
      () => buildPost(side, j === 0),
      {
        stepIndex: 0,
        ikeaCode: '#100801',
        unpackPos: [-1.10 + (2 * i + j) * 0.07, LEG_D / 2, 0],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const ties = sides.map((side, i) =>
  tieYs.map((y, j) =>
    register(
      'B',
      `ivar-ladder-tie-${i}-${j}`,
      `${i ? '右' : '左'}梯架横木档 ${j + 1}`,
      'Ladder rung',
      'rail',
      [0.025, 0.034, 2 * postZ - LEG_D],
      '实心松木',
      [side * sideX, y, 0],
      [0, 0, 0.09],
      [side * 0.14, (j - 1.5) * 0.02, 0],
      buildLadderTie,
      {
        stepIndex: 0,
        ikeaCode: '#100802',
        unpackPos: [-0.65 + i * 0.27, 0.017, -0.54 + j * 0.14],
        unpackRot: [0, quarter, 0],
      },
    ),
  ),
);

const dowels = sides.map((side, i) =>
  tieYs.flatMap((y, j) =>
    sides.map((end, k) =>
      register(
        'dowel',
        `ivar-dowel-${i}-${j}-${k}`,
        '梯架连接木销',
        'Wooden dowel',
        'hardware',
        [0.008, 0.030, 0.008],
        '实木',
        [side * sideX, y, end * (postZ - LEG_D / 2)],
        [0, 0, end * 0.045],
        [side * 0.14, 0, end * 0.04],
        ({ dowel, edge }) => createDowelGroup(dowel, edge, 0.030, 0.004),
        {
          rotation: [quarter, 0, 0],
          ikeaCode: '#101350',
          stepIndex: 0,
          isDowel: true,
          unpackPos: [-0.56 + (i * 4 + j) * 0.035, 0.004, 0.48 + k * 0.048],
          unpackRot: [quarter, 0, 0],
        },
      ),
    ),
  ),
);

const braces = sides.map((side, i) => {
  const z = -postZ - LEG_D / 2 - braceMeshT / 2 - i * 0.00155;
  const strap = register(
    'C',
    `ivar-diagonal-${i}`,
    `背部镀锌钢十字撑 ${i + 1}`,
    'Diagonal brace',
    'rail',
    [W - 0.004, braceYs[1] - braceYs[0] + 0.018, braceMeshT],
    '镀锌钢',
    [0, (braceYs[0] + braceYs[1]) / 2, z],
    [0, 0, -0.10],
    [0, 0.04 * side, -0.19 - i * 0.055],
    () => buildDiagonalBrace(side, i),
    {
      stepIndex: 1,
      ikeaCode: '#100805',
      unpackPos: [-0.30, 0.003, -0.76 - i * 0.05],
      unpackRot: [quarter, 0, -Math.atan2(braceYs[1] - braceYs[0], side * 2 * sideX)],
    },
  );
  const low = new THREE.Vector2(-side * sideX, braceYs[0]);
  const high = new THREE.Vector2(side * sideX, braceYs[1]);
  const fasteners = [low, high].map((p, j) =>
    register(
      'brace-screw',
      `ivar-brace-screw-${i}-${j}`,
      '十字撑固定螺丝',
      'Brace fixing screw',
      'hardware',
      [0.007, 0.011, 0.007],
      '镀锌钢',
      [p.x, p.y, z - braceMeshT / 2 - 0.00065],
      [0, 0, -0.075],
      [p.x * 0.12, 0.04 * side, -0.26],
      buildBraceScrew,
      {
        rotation: [quarter, 0, 0],
        screwAxis: 'z',
        ikeaCode: '#100806',
        stepIndex: 1,
        unpackPos: [-0.22 + (i * 2 + j) * 0.036, 0.0034, 0.48],
        unpackRot: [quarter, 0, 0],
      },
    ),
  );
  return { strap, fasteners };
});

const pegs = pinYs.map((y, row) =>
  sides.flatMap((side, i) =>
    sides.map((front, j) =>
      register(
        'peg',
        `ivar-peg-${row}-${i}-${j}`,
        `第 ${row + 1} 层金属托销`,
        'Shelf pin',
        'hardware',
        [0.020, pinR * 2, pinR * 2],
        '镀锌钢',
        [side * (span / 2 - 0.001), y, front * postZ],
        [-side * 0.05, 0, 0],
        [-side * 0.08, 0.05 + row * 0.04, front * 0.03],
        () => buildShelfPin(side),
        {
          ikeaCode: '#101324',
          stepIndex: 2,
          unpackPos: [0.02 + (row * 4 + i * 2 + j) * 0.032, pinR, 0.96],
          unpackRot: zero,
        },
      ),
    ),
  ),
);

const shelves = pinYs.map((y, i) =>
  register(
    'D',
    `ivar-pine-shelf-${i}`,
    i ? '顶层带卡槽松木搁板' : '中上层带卡槽松木搁板',
    'Pine shelf',
    'panel',
    [span - 0.002, thickness, D],
    '实心松木',
    [0, y + pinR + thickness / 2, 0],
    [0, 0.11, 0],
    [0, 0.10 + i * 0.07, 0.16],
    () => buildPineShelfWithClips(span - 0.002, D, postZ),
    {
      stepIndex: 3,
      ikeaCode: '#100810',
      unpackPos: [0.46, thickness / 2, -0.58 + i * 0.36],
      unpackRot: zero,
    },
  ),
);

const storagePegs = storageYs.map((shelfY, row) =>
  sides.flatMap((side, i) =>
    sides.map((front, j) =>
      register(
        'peg',
        `ivar-cabinet-peg-${row}-${i}-${j}`,
        '下柜金属托销',
        'Cabinet shelf pin',
        'hardware',
        [0.020, pinR * 2, pinR * 2],
        '镀锌钢',
        [side * (span / 2 - 0.001), shelfY - thickness / 2 - pinR, front * (postZ - 0.009)],
        [-side * 0.05, 0, 0],
        [-side * 0.08, -0.02 + row * 0.03, front * 0.03],
        () => buildShelfPin(side),
        {
          ikeaCode: '#101324',
          stepIndex: 4,
          unpackPos: [0.02 + (row * 4 + i * 2 + j) * 0.032, pinR, 1.04],
          unpackRot: zero,
        },
      ),
    ),
  ),
);

const storageShelves = storageYs.map((y, i) =>
  register(
    i === 2 ? 'H' : 'E',
    `ivar-storage-rail-${i}`,
    ['门柜底框搁板', '门柜内搁板', '托盘承托板'][i],
    'Cabinet pine shelf',
    'panel',
    [span - 0.001, thickness, 0.264],
    '实心松木',
    [0, y, -0.010],
    [0, 0, 0.16],
    [0, -0.02 + i * 0.035, 0.17],
    () => buildPineShelfWithClips(span - 0.001, 0.264, postZ - 0.009),
    {
      stepIndex: 4,
      ikeaCode: '#100811',
      unpackPos: [0.46, thickness / 2, 0.14 + i * 0.31],
      unpackRot: zero,
    },
  ),
);

const hingeLeaves = sides.flatMap((side, i) =>
  sides.map((end, j) => {
    const outer = span / 2;
    const inner = doorW + 0.002 - 0.024 + 0.011 + 0.0032;
    const size: Vec3 = [outer - inner, 0.025, 0.006];
    return register(
      'hinge-receiver',
      `ivar-hinge-receiver-${i}-${j}`,
      '毡门铰链卡座',
      'Hinge plate',
      'hardware',
      size,
      '镀锌钢',
      [side * ((outer + inner) / 2), (doorTop + doorBottom) / 2 + end * doorH * 0.34, 0.120],
      [-side * 0.04, 0, 0],
      [-side * 0.07, 0.02, 0.09],
      () => [board(size, 'steel', zero, 0.0002)],
      {
        ikeaCode: '#100815',
        stepIndex: 5,
        unpackPos: [0.48 + (i * 2 + j) * 0.04, 0.0125, 0.96],
        unpackRot: zero,
      },
    );
  }),
);

const doors = sides.map((side, i) =>
  register(
    'F',
    `ivar-felt-door-${i}`,
    `${i ? '右' : '左'}扇炭黑毛毡门`,
    `${i ? 'Right' : 'Left'} felt door`,
    'panel',
    [doorW, doorH, 0.023],
    '实心松木包边 · 炭黑毛毡 · 暗色铰链',
    [side * ((doorW + 0.004) / 2), (doorTop + doorBottom) / 2, 0.136],
    [0, 0, 0.18],
    [side * 0.12, 0.02, 0.24],
    () => buildFeltDoor(side),
    {
      stepIndex: 5,
      ikeaCode: '#100816',
      unpackPos: [1.38 + i * 0.48, 0.0115, -0.35],
      unpackRot: [quarter, 0, 0],
    },
  ),
);

const tray = register(
  'G',
  'ivar-felt-organizer',
  '炭黑毛毡多格浅储物盘',
  'Divided felt tray',
  'panel',
  [trayW, trayH, trayD],
  '炭黑成型毛毡',
  [0, 0.958 + thickness / 2, -0.003],
  [0, 0, 0.22],
  [0, 0.04, 0.28],
  buildFeltTray,
  {
    stepIndex: 6,
    ikeaCode: '#100820',
    unpackPos: [1.56, 0, 0.36],
    unpackRot: zero,
  },
);

// ---------------------------------------------------------------------------
// Camera Framing, Flat-Lay Prep & Step Overrides
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const owners = new Map<string, PartSpec>();
for (let i = 0; i < 2; i++) {
  for (let j = 0; j < 4; j++) {
    for (let k = 0; k < 2; k++) {
      owners.set(dowels[i][j * 2 + k].id, postRows[i][k]);
    }
  }
}

const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);

function pose(pos: Vec3, rot: Vec3 = zero): PartPose {
  return { pos, rot };
}

function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}

function readPose(m: THREE.Matrix4): PartPose {
  const e = new THREE.Euler().setFromRotationMatrix(m);
  return pose(new THREE.Vector3().setFromMatrixPosition(m).toArray() as Vec3, [e.x, e.y, e.z]);
}

function assembled(p: PartSpec) {
  return pose(p.assembledPos, p.assembledRot);
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [LEG, H, LEG_D];
    case 'B': return [0.025, 0.034, 2 * postZ - LEG_D];
    case 'C': return [W, braceYs[1] - braceYs[0] + 0.02, 0.01];
    case 'D': return [span, thickness, D];
    case 'E':
    case 'H': return [span, thickness, 0.264];
    case 'F': return [doorW, doorH, 0.023];
    case 'G': return [trayW, trayH, trayD];
    default: return [0.04, 0.04, 0.04];
  }
}

function frame(
  ps: PartSpec[],
  placement: (p: PartSpec) => PartPose,
  stagePose: PartPose,
  direction: Vec3,
) {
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
const faceDown = pose([0, D / 2, -H / 2], [-quarter, 0, 0]);

// Lay both ladder sides flat on the floor for Step 0
type Overrides = Record<string, PartPose>;
const flatLadderOverrides: Overrides = {};
for (const [i, side] of sides.entries()) {
  const zOff = side * 0.28;
  const ladderShift = new THREE.Matrix4()
    .makeTranslation(0, LEG / 2, zOff)
    .multiply(new THREE.Matrix4().makeRotationZ(quarter))
    .multiply(new THREE.Matrix4().makeTranslation(-side * sideX, -H / 2, 0));

  for (const p of [...postRows[i], ...ties[i], ...dowels[i]]) {
    const m = ladderShift.clone().multiply(matrix(assembled(p)));
    const placed = readPose(m);
    const app = new THREE.Vector3(...p.approachOffset)
      .applyMatrix3(new THREE.Matrix3().setFromMatrix4(ladderShift));
    flatLadderOverrides[p.id] = { ...placed, approachOffset: app.toArray() as Vec3 };
  }
}

const tools: PrepGuide['tools'] = [
  {
    id: 'hammer',
    name: '橡胶槌 / 小木槌',
    iconKind: 'hammer',
    required: true,
    workaround: '轻敲木销与金属搁板销时，可用厚书本垫在销端，再用家中重物手柄平敲到位，保护松木表面不留压痕。',
  },
  {
    id: 'phillips',
    name: '十字螺丝刀（PH2）',
    iconKind: 'screwdriver',
    required: true,
    workaround: '用于拧紧背部 OBSERVATÖR 十字斜拉撑的 4 颗镀锌螺丝；尽量手拧控制力矩，勿用电动起子硬拧裂实木。',
  },
  {
    id: 'level',
    name: '水平尺 / 卷尺',
    iconKind: 'spirit-level',
    required: false,
    workaround: '上十字撑前量一下左右立柱顶底对角线是否相等，并用手机水平仪核对每层搁板托销在同一排孔。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '把拆平的纸箱垫在地板上拼装梯架和扣十字撑，避免实心松木磕碰出凹痕。',
  },
];

const checklist: UnpackChecklistItem[] = (
  Object.keys({ ...componentInfo, ...hardwareInfo }) as ItemKey[]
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
  floorSpace: '2.5 × 1.8 米空地',
  people: '1–2 人（立起梯架与锁十字撑时两人配合更轻松）',
  notInBoxNote: '如将 IVAR 靠墙高架摆放，建议自备墙面膨胀栓与防倾倒固定件锁墙。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(componentInfo) as Code[]).map((code) => {
    const ps = list(code);
    const p = ps[0];
    const pos = [...p.unpackPos!] as Vec3;
    pos[1] += 0.05;
    return {
      id: code,
      text: ps.length > 1 ? `${code} ${ps.length}×` : code,
      pos,
      partIds: ids(ps),
    };
  }),
};

// ---------------------------------------------------------------------------
// Step-by-step Guide (7 steps matching flagshipLocale.ts) & 17 Build Tasks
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

function callout(p: PartSpec, text: string, over: Overrides = {}, family: PartSpec[] = [p]) {
  return { id: p.id, text, pos: over[p.id]?.pos ?? p.assembledPos, partIds: ids(family) };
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
  stagePose: PartPose,
  options: {
    partOverrides?: Overrides;
    usesAllenKey?: boolean;
    hardwareBadge?: StepSpec['hardwareBadge'];
    loupe?: StepSpec['loupe'];
    caution?: StepSpec['caution'];
    callouts?: StepSpec['callouts'];
    cameraDir?: Vec3;
  } = {},
) {
  const index = steps.length;
  const over = options.partOverrides;
  const visible = parts.filter((p) => p.stepIndex <= index);
  if (over) {
    for (const p of visible) {
      if (!over[p.id] && !active.includes(p)) over[p.id] = assembled(p);
    }
  }
  const camDir: Vec3 = options.cameraDir ?? [0.58, 0.32, 1.0];
  const cam = frame(visible, (p) => over?.[p.id] ?? assembled(p), stagePose, camDir);

  steps.push({
    index,
    title: meta[0],
    description: meta[1],
    tip: meta[2],
    disassembleTitle: meta[3],
    disassembleDescription: meta[4],
    disassembleTip: meta[5],
    partIds: ids(active),
    stagePose,
    partOverrides: over,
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
  needsAlign = interaction === 'snap' || interaction === 'slide-track',
) {
  buildTasks.push({
    id: 'build-' + key,
    label,
    sublabel,
    partIds: ids(ps),
    primaryPartId: ps[0].id,
    interaction,
    guideStepIndex: stepIndex,
    needsAlignment: needsAlign,
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

// Step 0: Flat-lay assembly of both pine side ladders with 16 wooden dowels
addStep(
  [
    '平铺拼合左右两片松木梯架',
    '在纸板上平放两根后立柱，敲入 16 枚连接木销，再将每侧四根 B 横木档与前立柱扣紧合成左右梯架。',
    '注意两根后立柱背面带有十字撑预钻小孔，先分清前后柱再敲木销。',
    '拆开左右松木梯架',
    '拆下全部搁板与十字撑后，将梯架放倒在软垫上，沿横档轴线轻轻分离前后立柱。',
    '拔出松动木销装袋，卡紧的可留原孔并用纸胶带包护。',
  ],
  [...postRows.flat(), ...ties.flat(), ...dowels.flat()],
  [...need([...postRows.flat(), ...ties.flat(), ...dowels.flat()]), tool(0), tool(3)],
  40,
  upright,
  {
    partOverrides: flatLadderOverrides,
    hardwareBadge: { iconKind: 'dowel', count: 16 },
    loupe: {
      kind: 'dowel-tap',
      anchorPos: flatLadderOverrides[dowels[0][0].id].pos,
      caption: '木销垂直敲入横档端孔一半深度',
    },
    caution: { icon: 'protect', text: '在软垫上平铺组装梯架，确保每侧内排搁板孔洞朝内相对' },
    callouts: [
      callout(postRows[0][0], 'A 4×', flatLadderOverrides, postRows.flat()),
      callout(ties[0][1], 'B 8×', flatLadderOverrides, ties.flat()),
    ],
    cameraDir: [0.35, 1.55, 1.0],
  },
);
addTask(0, 'ivar-rear-posts', [postRows[0][0], postRows[1][0]], 'snap', '平铺左右两根后立柱', '确认背面带螺丝孔朝外，内排搁板孔朝上', false);
addTask(0, 'ivar-ladder-dowels', dowels.flat(), 'tap-hammer', '敲入梯架十六枚连接木销', '沿两根后立柱内侧卯孔轻敲三次，留出半截木销');
addTask(0, 'ivar-left-ladder', [...ties[0], postRows[0][1]], 'snap', '扣合左梯架横档与前立柱', '四根横档对准木销后与前立柱压紧齐平', false);
addTask(0, 'ivar-right-ladder', [...ties[1], postRows[1][1]], 'snap', '扣合右梯架横档与前立柱', '四根横档对准木销后与前立柱压紧齐平', false);

// Step 1: Face-down attachment of rear OBSERVATÖR X-brace
const allStraps = braces.map((b) => b.strap);
const allBraceScrews = braces.flatMap((b) => b.fasteners);
addStep(
  [
    '翻面安装背部 OBSERVATÖR 十字撑',
    '将两片梯架正面朝下平放，把两根 C 镀锌钢拉撑交叉贴在后立柱背面，用四颗螺丝依次锁紧端点。',
    '两条拉撑处于不同前后平面，交叉中心保持自然重叠间隙，拧螺丝前先校准架体对角线方正。',
    '卸下背部十字斜拉撑',
    '架体放倒垫稳后，用十字螺丝刀退出四颗拉撑端头螺丝并收起两根钢拉撑。',
    '退完螺丝再扶稳两侧梯架，避免突然倾倒。',
  ],
  [...allStraps, ...allBraceScrews],
  [...need([...allStraps, ...allBraceScrews]), tool(1), tool(2)],
  32,
  faceDown,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'screw', count: 4 },
    caution: { icon: 'align', text: '先核对左右梯架呈矩形，再拧紧四颗十字撑固定螺丝' },
    callouts: [callout(allStraps[0], 'C 2×', {}, allStraps)],
    cameraDir: [0.35, 1.50, 1.0],
  },
);
addTask(1, 'ivar-x-brace', allStraps, 'snap', '交叉放置背部十字斜拉撑', '对齐两根后立柱上下四个预钻螺丝孔', false);
addTask(1, 'ivar-brace-screws', allBraceScrews, 'screw', '拧紧四颗十字撑固定螺丝', '长按用十字起子将四个端点拧紧贴合');

// Step 2: Stand upright & tap upper shelf pins (8 pins)
addStep(
  [
    '立起书架，敲入上部八枚搁板托销',
    '两人扶正书架靠墙摆稳，在中上层与顶层两组同一高度排孔内，分别敲入四枚金属托销。',
    '同一层四枚托销必须插在同一高度孔位，敲入时垂直轻敲直至止位领贴紧松木面。',
    '拔出上部八枚金属托销',
    '取走两块松木搁板后，用钳子垫软布捏住托销外端沿孔轴水平拔出。',
    '勿用硬金属直接夹伤镀锌表面。',
  ],
  pegs.flat(),
  [...need(pegs.flat()), tool(0)],
  24,
  upright,
  {
    hardwareBadge: { iconKind: 'shelf-pin', count: 8 },
    loupe: { kind: 'shelf-pin', anchorPos: pegs[0][0].assembledPos, caption: '止位领贴紧松木立柱内面' },
    caution: { icon: 'two-people', text: '立起 179 cm 高架时建议两人扶稳，防止未装搁板前左右晃动' },
    cameraDir: [0.64, 0.25, 1.0],
  },
);
addTask(2, 'ivar-upper-pegs-mid', pegs[0], 'tap-hammer', '敲入中上层四枚金属托销', '核对四角在同一排孔，轻敲至止位领贴柱');
addTask(2, 'ivar-upper-pegs-top', pegs[1], 'tap-hammer', '敲入顶层四枚金属托销', '顶层托销低于立柱顶端约 3 cm');

// Step 3: Click-latch 2 upper pine shelves with steel end clips
addStep(
  [
    '卡入两块上部带金属卡槽松木搁板',
    '托住 D 实木搁板两端，让端头金属卡槽件的凹口对准四枚托销垂直压入卡紧。',
    '压入时能感受到卡槽咬合托销的阻力，轻按四角确认无翘动。',
    '拆下两块上部松木搁板',
    '从顶层开始双手托住搁板两端向上轻抬，脱开托销卡槽后向前水平移出。',
    '叠放松木板时垫纸防擦伤软木表面。',
  ],
  shelves,
  need([...shelves, ...pegs.flat()]),
  18,
  upright,
  {
    callouts: [callout(shelves[1], 'D 2×', {}, shelves)],
    cameraDir: [0.64, 0.25, 1.0],
  },
);
addTask(3, 'ivar-shelf-mid', [shelves[0]], 'click-latch', '卡入中上层带卡槽松木搁板', '端头钢制卡槽对准四枚托销垂直卡入');
addTask(3, 'ivar-shelf-top', [shelves[1]], 'click-latch', '卡入顶层带卡槽松木搁板', '压紧卡槽使顶板与立柱顶部齐平');

// Step 4: Lower cabinet pegs (12) + 3 lower cabinet shelves (E x 2 + H x 1)
addStep(
  [
    '装入下柜托销与三块下部搁板',
    '在下部三个高度敲入 12 枚金属托销，依次卡入 E 门柜底板、内搁板与 H 托盘承托板。',
    '注意最上方一块承托板用于支撑毛毡储物盘，四枚托销同样需对齐水平线。',
    '拆出下部三块松木搁板与托销',
    '先取出毛毡储物盘与两扇毛毡门，再由上而下抬离三块松木板并拔出 12 枚托销。',
    '上下层托销统一收进五金袋即可。',
  ],
  [...storagePegs.flat(), ...storageShelves],
  [...need([...storagePegs.flat(), ...storageShelves]), tool(0)],
  11,
  upright,
  {
    hardwareBadge: { iconKind: 'shelf-pin', count: 12 },
    callouts: [
      callout(storageShelves[0], 'E 2×', {}, storageShelves.slice(0, 2)),
      callout(storageShelves[2], 'H'),
    ],
    cameraDir: [0.64, 0.22, 1.0],
  },
);
addTask(4, 'ivar-lower-pegs', storagePegs.flat(), 'tap-hammer', '敲入下柜三层共十二枚托销', '依次敲入底框、内层与承托板四组托销');
addTask(4, 'ivar-cabinet-shelves', storageShelves.slice(0, 2), 'click-latch', '卡入门柜底框与内搁板', '让金属端卡槽咬合下层八枚托销');
addTask(4, 'ivar-tray-shelf', [storageShelves[2]], 'click-latch', '卡入顶部托盘承托板', '稳稳卡在 95.8 cm 高度四枚托销上');

// Step 5: Hinge receivers + 2 felt doors
addStep(
  [
    '扣合铰链卡座与两扇炭黑毛毡门',
    '先在左右立柱前内侧按入四只铰链卡座，再托起 F 左右松木框毛毡门，将上下铰链轴对准卡座按压扣紧。',
    '关门试合一下，两扇门中央保持均匀窄缝，不磨擦上下松木板。',
    '卸下两扇毛毡门与铰链卡座',
    '先托住打开的门板，逐只拨松铰链卡座向前取下门扇，再取出四只金属卡座。',
    '毛毡门板之间垫布叠放，避免压毛毛毡表面。',
  ],
  [...hingeLeaves, ...doors],
  need([...hingeLeaves, ...doors]),
  5,
  upright,
  {
    hardwareBadge: { iconKind: 'rail-hole', count: 4 },
    caution: { icon: 'align', text: '扣门后开合检查中缝宽度，确保毛毡门板不蹭下柜底板' },
    callouts: [callout(doors[0], 'F 2×', {}, doors)],
    cameraDir: [0.58, 0.20, 1.0],
  },
);
addTask(5, 'ivar-hinge-receivers', hingeLeaves, 'click-latch', '按入四只毛毡门铰链卡座', '对准左右立柱前侧卡位稳稳压入');
addTask(5, 'ivar-door-left', [doors[0]], 'click-latch', '扣合左扇炭黑毛毡门', '上下铰链轴同时对齐左侧卡座按紧');
addTask(5, 'ivar-door-right', [doors[1]], 'click-latch', '扣合右扇炭黑毛毡门', '对齐右侧卡座按紧，留出均匀中缝');

// Step 6: Slide in divided felt tray
addStep(
  [
    '滑入顶部炭黑毛毡多格储物盘',
    '让 G 炭黑毛毡分隔盘开口朝上，顺着托盘承托板表面从正前方平滑推入到底。',
    '分隔盘恰好卡在门柜上方开放空间，四格方便分类收纳遥控器与小物件。',
    '抽出顶部毛毡分隔盘',
    '清空分隔盘内物品后，从正前方双手托住底缘水平抽出。',
    '搬运时切勿挤压毛毡隔断，保持成型轮廓。',
  ],
  [tray],
  need([tray]),
  1,
  upright,
  {
    callouts: [callout(tray, 'G')],
    cameraDir: [0.62, 0.28, 1.0],
  },
);
addTask(6, 'ivar-felt-tray', [tray], 'slide-track', '滑入炭黑毛毡多格储物盘', '沿着托盘承托板平面推入正中位置', false);

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

const frontView = frame(parts, assembled, upright, [0.56, 0.22, 1.0]);

export const ivarModel: FurnitureModelDefinition = {
  meta: {
    id: 'ivar',
    series: 'IVAR',
    cnName: '伊娃 搁架单元附储物盒',
    articleNumber: '394.015.20',
    subtitle: '实心松木梯架 · 端头金属卡槽 · 双扇炭黑毡门',
    category: 'shelf',
    categoryLabel: '书架与搁架',
    dimensions: '89 × 30 × 179 cm',
    materialSummary: '实心松木、镀锌钢十字撑/卡槽/托销、炭黑毛毡门板及分隔盘',
    difficulty: '适中',
    estimatedMinutes: 40,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '实木梯架配 OBSERVATÖR 十字撑稳固立身，带卡槽松木搁板之上敞开收纳，下设毛毡双门与多格浅盘。',
    swatchHex: '#D3B687',
    floorRingRadius: 0.56,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: frontView.cameraPos,
    heroCameraTarget: frontView.cameraTarget,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/ivar-yi-wa-ge-jia-dan-yuan-fu-chu-wu-he-song-mu-s39401520/',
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
