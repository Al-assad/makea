import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createBeveledBoard,
  createCamLockGroup,
  createDowelGroup,
  createHexScrewGroup,
  createStudioMaterialPalette,
  finalizeBuiltPart,
  type StudioMaterialPalette,
  type StudioSurfaceKey,
} from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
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

const signs = [-1, 1] as const;
type Sign = typeof signs[number];

// Core MICKE 105 × 50 × 75 cm desk dimensions
const W = 1.050;
const D = 0.500;
const H = 0.750;
const topT = 0.034;
const panelT = 0.016;
const topY = H - topT / 2; // 0.733
const underTopY = H - topT; // 0.716

const leftLegX = -0.495;
const legTube = 0.024;
const pedLeftX = 0.173;
const pedRightX = 0.497;
const pedCenterX = (pedLeftX + pedRightX) / 2; // 0.335
const pedInnerW = pedRightX - pedLeftX - panelT; // 0.308
const pedDepth = 0.470;
const pedZ = -0.005;
const pedH = underTopY - 0.055; // 0.661
const pedCenterY = 0.055 + pedH / 2; // 0.3855

const backT = 0.004;
const backZ = -0.224;
const trayX = ((leftLegX + legTube / 2) + (pedLeftX - panelT / 2)) / 2;
const trayW = (pedLeftX - panelT / 2) - (leftLegX + legTube / 2);
const grooveHalf = 0.0025;
const grooveDepth = 0.004;

const grommetX = -0.22;
const grommetZ = -0.175;
const grommetR = 0.030;

const wideCenterX = -0.165;
const wideW = 0.652;
const drawerH = 0.132;
const drawerY = 0.648;
const drawerRailY = 0.612;

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
type Fastener = 'dowel' | 'bolt' | 'cam' | 'leg-bolt' | 'runner' | 'runner-screw' | 'shelf-pin' | 'hinge' | 'foot' | 'grommet';
type ItemKey = Code | Fastener;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3; rotation?: Vec3 };
type BuiltGeometry = Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>;
type Entry = { spec: PartSpec; make: (p: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const boardInfo = {
  A: ['带穿线孔桌面', '105 × 50 × 3.4 cm', 'panel-wide'],
  B: ['隐藏式后理线槽', '64.8 × 13.2 × 8.4 cm', 'rail-pair'],
  C: ['左侧钢制桌腿框', '71.6 × 47 × 2.4 cm', 'frame-left'],
  D: ['右侧边柜立板', '66.1 × 47 × 1.6 cm', 'panel-tall'],
  E: ['边柜底板与分隔层板', '30.8 × 46.6 × 1.6 cm', 'panel-wide'],
  F: ['边柜薄纤维背板', '31.6 × 48.9 × 0.4 cm', 'back-panel'],
  G: ['左侧宽抽屉', '65.2 × 35 × 13.2 cm', 'panel'],
  H: ['右侧窄抽屉', '33.6 × 44 × 13.2 cm', 'panel'],
  I: ['边柜活动搁板', '30.5 × 43 × 1.6 cm', 'panel-wide'],
  J: ['边柜单开柜门', '33.6 × 51 × 1.6 cm', 'panel-tall'],
} satisfies Catalogue;

const hardwareInfo = {
  dowel: ['定位木销', '8 × 30 mm', 'dowel'],
  bolt: ['偏心螺杆', '34 mm', 'cam-bolt'],
  cam: ['偏心轮锁扣', 'Ø 13.6 mm', 'cam-lock'],
  'leg-bolt': ['钢架内六角螺栓', 'M6 × 35 mm', 'bolt'],
  runner: ['金属滚轮滑轨', '340–410 mm', 'rail-pair'],
  'runner-screw': ['导轨固定螺丝', '3.5 × 12 mm', 'screw'],
  'shelf-pin': ['层板托钉', 'Ø 5 × 16 mm', 'shelf-pin'],
  hinge: ['暗装杯状铰链', 'Ø 35 mm', 'rail-hole'],
  foot: ['底部支撑脚垫', 'Ø 28 × 55 mm', 'foot'],
  grommet: ['穿线孔保护圈', 'Ø 60 mm', 'washer'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();
const holes = new Map<string, PanelBore[]>();

function piece(geometry: THREE.BufferGeometry, surface: StudioSurfaceKey, position: Vec3 = zero, rotation?: Vec3): Piece {
  return { geometry, surface, position, rotation };
}

function boardBox(size: Vec3, surface: StudioSurfaceKey, position: Vec3 = zero, bevel = 0.0007): Piece {
  return piece(createBeveledBoard(...size, 0.002, bevel), surface, position);
}

function register(
  key: ItemKey,
  id: string,
  name: string,
  enName: string,
  pos: Vec3,
  rot: Vec3,
  step: number,
  make: (p: StudioMaterialPalette, id: string) => BuiltGeometry | BuiltPartObject | Piece[],
  extra: Partial<PartSpec> = {},
): PartSpec {
  const isBoard = key in boardInfo;
  const [, detail, icon] = isBoard ? boardInfo[key as Code] : hardwareInfo[key as Fastener];
  const isPureHardware = !isBoard && key !== 'runner';
  const spec: PartSpec = {
    id,
    name,
    enName,
    category: isBoard ? (key === 'B' ? 'rail' : key === 'C' ? 'frame' : 'panel') : key === 'runner' ? 'rail' : 'hardware',
    material: isBoard
      ? key === 'C'
        ? '粉末涂层钢'
        : key === 'F'
          ? '白色纤维板'
          : key === 'G' || key === 'H'
            ? '哑光白前板 · 浅桦木底 · 金属滑轨'
            : '哑光白饰面板'
      : key === 'dowel'
        ? '实木'
        : key === 'grommet'
          ? '工程塑料'
          : key === 'foot'
            ? '尼龙脚垫'
            : '镀锌钢',
    dimensions: detail,
    specDetail: detail,
    partCode: isBoard ? key : undefined,
    iconKind: icon,
    stepIndex: step,
    assembledPos: pos,
    assembledRot: rot,
    approachOffset: [0, 0.08, 0],
    explodeOffset: [0, 0.14, 0],
    trayGroup: isPureHardware ? `micke-${key}` : undefined,
    tip: '',
    disassembleTip: '',
    ...extra,
  };
  entries.push({
    spec,
    make: (palette) => {
      const result = make(palette, id);
      const isWood = (isBoard && key !== 'C') || key === 'dowel';
      if (Array.isArray(result)) return buildComposite(id, result, palette, isWood);
      return 'id' in result ? result : finalizeBuiltPart(id, result, isWood, key === 'dowel');
    },
  });
  const list = groups.get(key) ?? [];
  list.push(spec);
  groups.set(key, list);
  return spec;
}

function buildComposite(id: string, pieces: Piece[], p: StudioMaterialPalette, isWood: boolean, isDowel = false): BuiltPartObject {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];
  for (const item of pieces) {
    const mesh = new THREE.Mesh(item.geometry, p[item.surface].clone());
    if (item.position) mesh.position.set(...item.position);
    if (item.rotation) mesh.rotation.set(...item.rotation);
    mesh.castShadow = mesh.receiveShadow = true;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(item.geometry, 32), p.edge.clone());
    edge.position.copy(mesh.position);
    edge.rotation.copy(mesh.rotation);
    group.add(mesh, edge);
    meshes.push(mesh);
    edges.push(edge);
  }
  return finalizeBuiltPart(id, { group, meshes, edges }, isWood, isDowel);
}

function drill(owner: PartSpec, world: Vec3, axis: PanelBore['axis'], side: Sign, radius: number, reach: number) {
  const mouth = world.map((v, i) => v - owner.assembledPos[i]) as Vec3;
  holes.get(owner.id)!.push({
    mouth,
    axis,
    side,
    profile: reach > 0 ? [[0, radius], [reach, radius], [reach, 0]] : [[0, radius]],
  });
}

function turned(profile: [number, number][], segments = 14) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

function drivenFastener(
  id: string,
  p: StudioMaterialPalette,
  profile: [number, number][],
  faceY: number,
  face: Sign,
  r: number,
): BuiltPartObject {
  const slotDepth = 0.00065;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, 0, Math.PI * 2, false);
  const slot = new THREE.Path();
  const a = r * 0.16;
  const b = r * 0.63;
  const pts = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]];
  pts.forEach(([x, y], i) => (i === 0 ? slot.moveTo(x, y) : slot.lineTo(x, y)));
  slot.closePath();
  shape.holes.push(slot);

  const head = new THREE.ExtrudeGeometry(shape, { depth: slotDepth, curveSegments: 8, bevelEnabled: false })
    .rotateX(-face * quarter)
    .translate(0, faceY - face * slotDepth, 0);
  const shaft = turned(profile);
  const cap = mergeVertices(head, 0.000001);
  const geo = mergeGeometries([shaft, cap]);
  shaft.dispose();
  head.dispose();
  cap.dispose();
  return buildPanelPart(id, geo, p.metal, p.edge, false);
}

function circleOutline(cx: number, cz: number, r: number, n = 20): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });
}

function pedestalWallOutline(inward: Sign): [number, number][] {
  const localBackZ = backZ - pedZ;
  const z1 = localBackZ - grooveHalf;
  const z2 = localBackZ + grooveHalf;
  const half = panelT / 2;
  const halfD = pedDepth / 2;
  const pts: [number, number][] = [
    [-half, -halfD],
    [half, -halfD],
    [half, z1],
    [half - grooveDepth, z1],
    [half - grooveDepth, z2],
    [half, z2],
    [half, halfD],
    [-half, halfD],
  ];
  return inward === 1 ? pts : pts.map(([x, z]): [number, number] => [-x, z]).reverse();
}

// ---------------------------------------------------------------------------
// Register Desktop, Cable Tray, Left Steel Leg Frame & Pedestal Cabinet
// ---------------------------------------------------------------------------

const topBores: PanelBore[] = [];
const desktop = register(
  'A',
  'micke-top',
  '带穿线孔桌面',
  'Desktop with cable outlet',
  [0, topY, 0],
  zero,
  0,
  (p, id) =>
    buildPanelPart(
      id,
      createPanelGeometry(rectangularOutline(W, D), topT, topBores, {
        throughSlot: circleOutline(grommetX, grommetZ, grommetR, 20),
      }),
      p.matteWhite,
      p.edge,
    ),
  { approachOffset: [0, -0.09, 0], explodeOffset: [0, 0.22, 0] },
);
holes.set(desktop.id, topBores);

const grommet = register(
  'grommet',
  'micke-grommet',
  '穿线孔保护圈',
  'Cable outlet grommet',
  [grommetX, H - 0.002, grommetZ],
  zero,
  0,
  (p, id) => {
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, grommetR - 0.0005, 0, Math.PI * 2, false);
    const innerHole = new THREE.Path();
    innerHole.absarc(0, 0, grommetR - 0.004, 0, Math.PI * 2, true);
    ringShape.holes.push(innerHole);
    const rim = new THREE.ExtrudeGeometry(ringShape, { depth: 0.004, bevelEnabled: false, curveSegments: 20 })
      .rotateX(-quarter)
      .translate(0, -0.002, 0);
    const sleeve = new THREE.CylinderGeometry(grommetR - 0.0005, grommetR - 0.0005, topT * 0.9, 20, 1, true)
      .translate(0, -topT * 0.45, 0);
    return buildComposite(id, [piece(rim, 'plasticLight'), piece(sleeve, 'plasticLight')], p, false);
  },
  { approachOffset: [0, 0.06, 0], explodeOffset: [0, 0.28, -0.04] },
);

const cableTray = register(
  'B',
  'micke-cable-tray',
  '隐藏式后理线槽',
  'Under-desk cable tray',
  [trayX, underTopY - 0.056, -0.178],
  zero,
  2,
  () => [
    boardBox([trayW - 0.020, 0.008, 0.116], 'matteWhite', [0, -0.024, 0], 0.0004),
    boardBox([trayW - 0.020, 0.048, 0.008], 'matteWhite', [0, 0, 0.062], 0.0004),
    boardBox([trayW - 0.020, 0.032, 0.008], 'matteWhite', [0, -0.008, -0.062], 0.0004),
    ...signs.map((s) => boardBox([0.010, 0.080, 0.132], 'matteWhite', [s * (trayW / 2 - 0.005), 0.016, 0], 0.0004)),
  ],
  { approachOffset: [0, -0.08, 0], explodeOffset: [-0.06, 0.06, -0.22] },
);

const leftLeg = register(
  'C',
  'micke-left-leg',
  '左侧钢制桌腿框',
  'Left steel leg frame',
  [leftLegX, underTopY / 2, -0.005],
  zero,
  2,
  () => {
    const legH = underTopY - 0.008;
    const zSpan = 0.470;
    const zHalf = zSpan / 2 - legTube / 2;
    return [
      boardBox([legTube, legH, legTube], 'matteWhite', [0, 0.004, -zHalf], 0.0005),
      boardBox([legTube, legH, legTube], 'matteWhite', [0, 0.004, zHalf], 0.0005),
      boardBox([legTube, legTube, zSpan - 2 * legTube], 'matteWhite', [0, -legH / 2 + legTube / 2 + 0.004, 0], 0.0005),
      boardBox([legTube, legTube, zSpan - 2 * legTube], 'matteWhite', [0, legH / 2 - legTube / 2 + 0.004, 0], 0.0005),
      boardBox([0.016, 0.022, zSpan - 2 * legTube], 'matteWhite', [0.006, drawerRailY - underTopY / 2, 0], 0.0004),
    ];
  },
  { approachOffset: [0, -0.12, 0], explodeOffset: [-0.26, -0.04, 0] },
);

const wallBores: [PanelBore[], PanelBore[]] = [[], []];
const pedWalls = [pedLeftX, pedRightX].map((wx, i) => {
  const inward: Sign = i === 0 ? 1 : -1;
  const spec = register(
    'D',
    i === 0 ? 'micke-mid-wall' : 'micke-right-wall',
    i === 0 ? '边柜左侧立板' : '边柜右侧立板',
    i === 0 ? 'Pedestal inner upright' : 'Pedestal outer upright',
    [wx, pedCenterY, pedZ],
    zero,
    1,
    (p, id) => buildPanelPart(id, createPanelGeometry(pedestalWallOutline(inward), pedH, wallBores[i]), p.matteWhite, p.edge),
    { approachOffset: [0, -0.10, 0], explodeOffset: [i === 0 ? -0.05 : 0.24, 0, 0] },
  );
  holes.set(spec.id, wallBores[i]);
  return spec;
});

const pedBottomBores: PanelBore[] = [];
const pedBottom = register(
  'E',
  'micke-ped-bottom',
  '边柜底板',
  'Pedestal bottom panel',
  [pedCenterX, 0.063, pedZ],
  zero,
  1,
  (p, id) => buildPanelPart(id, createPanelGeometry(rectangularOutline(pedInnerW, pedDepth - 0.004), panelT, pedBottomBores), p.matteWhite, p.edge),
  { approachOffset: [0, -0.10, 0], explodeOffset: [0.08, -0.16, 0] },
);
holes.set(pedBottom.id, pedBottomBores);

const pedMidBores: PanelBore[] = [];
const pedMid = register(
  'E',
  'micke-ped-mid',
  '边柜分隔层板',
  'Pedestal divider shelf',
  [pedCenterX, 0.568, pedZ],
  zero,
  1,
  (p, id) => buildPanelPart(id, createPanelGeometry(rectangularOutline(pedInnerW, pedDepth - 0.004), panelT, pedMidBores), p.matteWhite, p.edge),
  { approachOffset: [0, -0.09, 0], explodeOffset: [0.08, 0.04, 0.08] },
);
holes.set(pedMid.id, pedMidBores);

const pedBack = register(
  'F',
  'micke-back',
  '边柜薄纤维背板',
  'Pedestal sliding back',
  [pedCenterX, 0.3155, backZ],
  zero,
  1,
  (p, id) => buildPanelPart(id, createPanelGeometry(rectangularOutline(pedInnerW + 0.008, backT), 0.489), p.matteWhite, p.edge),
  { approachOffset: [0, -0.24, 0], explodeOffset: [0.08, 0, -0.22] },
);

const adjShelf = register(
  'I',
  'micke-shelf',
  '边柜活动搁板',
  'Adjustable cabinet shelf',
  [pedCenterX, 0.316, 0.002],
  zero,
  3,
  () => [boardBox([pedInnerW - 0.003, panelT, 0.430], 'matteWhite')],
  { approachOffset: [0, 0, 0.24], explodeOffset: [0.08, 0.01, 0.20] },
);

const doorBores: PanelBore[] = [];
const door = register(
  'J',
  'micke-door',
  '边柜单开柜门',
  'Cabinet door',
  [pedCenterX, 0.315, 0.238],
  zero,
  4,
  (p, id) => buildPanelPart(
    id, createPanelGeometry(rectangularOutline(0.336, panelT), 0.510, doorBores), p.matteWhite, p.edge,
  ),
  { approachOffset: [0, 0, 0.14], explodeOffset: [0.10, 0, 0.30] },
);

// ---------------------------------------------------------------------------
// Hardware: Dowels, Cam Bolts, Cam Locks, Leg Bolts, Runners, Pins, Hinges, Feet
// ---------------------------------------------------------------------------

const jointZs = [-0.145, 0.145] as const;

// Top dowels & cam bolts (step 0) + Top cam locks (step 1)
for (const [wIdx, wall] of pedWalls.entries()) {
  const wx = wall.assembledPos[0];
  const inward: Sign = wIdx === 0 ? 1 : -1;
  for (const [zIdx, z] of jointZs.entries()) {
    // Dowels into desktop underside
    drill(desktop, [wx, underTopY, z], 'y', -1, 0.00415, 0.014);
    drill(wall, [wx, underTopY, z], 'y', 1, 0.00415, 0.015);
    register(
      'dowel',
      `micke-dowel-top-${wIdx}-${zIdx}`,
      '顶板定位木销',
      'Top locating dowel',
      [wx, underTopY, z],
      zero,
      0,
      (p) => createDowelGroup(p.dowel, p.edge, 0.028, 0.004),
      { ikeaCode: '#101350', approachOffset: [0, -0.06, 0], explodeOffset: [0.05, 0.14, Math.sign(z) * 0.04] },
    );

    // Cam bolts into desktop underside
    const bz = z * 0.65;
    drill(desktop, [wx, underTopY, bz], 'y', -1, 0.0031, 0.0105);
    drill(wall, [wx, underTopY, bz], 'y', 1, 0.0037, 0.028);
    register(
      'bolt',
      `micke-bolt-top-${wIdx}-${zIdx}`,
      '顶板偏心螺杆',
      'Top cam bolt',
      [wx, underTopY, bz],
      [halfTurn, 0, 0],
      0,
      (p, id) =>
        drivenFastener(
          id,
          p,
          [[0, -0.010], [0.0024, -0.010], [0.003, -0.007], [0.0028, 0.002], [0.0028, 0.017], [0.0033, 0.022], [0, 0.0235]],
          0.024,
          1,
          0.0033,
        ),
      { ikeaCode: '#118331', screwAxis: 'y', approachOffset: [0, -0.07, 0], explodeOffset: [0.05, 0.16, Math.sign(z) * 0.05] },
    );

    // Top cam locks on inner faces of pedWalls
    drill(wall, [wx + inward * (panelT / 2), underTopY - 0.024, bz], 'x', inward, 0.0068, 0.011);
    register(
      'cam',
      `micke-cam-top-${wIdx}-${zIdx}`,
      '上部柜体偏心轮',
      'Upper cam lock',
      [wx + inward * (panelT / 2), underTopY - 0.024, bz],
      [0, 0, -inward * quarter],
      1,
      (p) => createCamLockGroup(p.metal, p.socket, p.edge, 0.0066),
      { ikeaCode: '#119030', screwAxis: 'x', approachOffset: [inward * 0.05, 0, 0], explodeOffset: [inward * 0.09, 0.08, Math.sign(z) * 0.05] },
    );
  }
}

// Pedestal bottom & mid-divider dowels + cam locks (step 1)
for (const [bIdx, board] of [pedBottom, pedMid].entries()) {
  const by = board.assembledPos[1];
  for (const [wIdx, side] of signs.entries()) {
    const wall = pedWalls[wIdx];
    const inward = -side as Sign;
    const seamX = pedCenterX + side * (pedInnerW / 2);
    for (const [zIdx, z] of jointZs.entries()) {
      drill(board, [seamX, by, z], 'x', side, 0.00415, 0.014);
      drill(wall, [seamX, by, z], 'x', inward, 0.00415, 0.012);
      register(
        'dowel',
        `micke-dowel-ped-${bIdx}-${wIdx}-${zIdx}`,
        '柜体定位木销',
        'Cabinet locating dowel',
        [seamX, by, z],
        [0, 0, side * quarter],
        1,
        (p) => createDowelGroup(p.dowel, p.edge, 0.026, 0.004),
        { ikeaCode: '#101350', approachOffset: [inward * 0.055, 0, 0], explodeOffset: [side * 0.08, -0.05, Math.sign(z) * 0.04] },
      );

      const bz = z * 0.65;
      drill(wall, [seamX, by, bz], 'x', inward, 0.0031, 0.010);
      drill(board, [seamX, by, bz], 'x', side, 0.0037, 0.025);
      register(
        'bolt',
        `micke-bolt-ped-${bIdx}-${wIdx}-${zIdx}`,
        '柜体偏心螺杆',
        'Cabinet cam bolt',
        [seamX, by, bz],
        [0, 0, side * quarter],
        1,
        (p, id) =>
          drivenFastener(
            id,
            p,
            [[0, -0.010], [0.0024, -0.010], [0.003, -0.007], [0.0028, 0.002], [0.0028, 0.017], [0.0033, 0.022], [0, 0.0235]],
            0.024,
            1,
            0.0033,
          ),
        { ikeaCode: '#118331', screwAxis: 'x', approachOffset: [inward * 0.06, 0, 0], explodeOffset: [side * 0.09, -0.06, Math.sign(z) * 0.04] },
      );

      const camFace: Sign = bIdx === 0 ? -1 : 1;
      const camPos: Vec3 = [seamX - side * 0.022, by + camFace * (panelT / 2), bz];
      drill(board, camPos, 'y', camFace, 0.0068, 0.011);
      register(
        'cam',
        `micke-cam-ped-${bIdx}-${wIdx}-${zIdx}`,
        '柜体偏心轮锁扣',
        'Cabinet cam lock',
        camPos,
        [camFace === 1 ? 0 : halfTurn, 0, 0],
        1,
        (p) => createCamLockGroup(p.metal, p.socket, p.edge, 0.0066),
        { ikeaCode: '#119030', screwAxis: 'y', approachOffset: [0, camFace * 0.05, 0], explodeOffset: [side * 0.07, camFace * 0.10, Math.sign(z) * 0.04] },
      );
    }
  }
}

// Left steel leg hex bolts (step 2)
for (const [i, z] of [-0.18, 0.18].entries()) {
  for (const [j, dx] of [-0.005, 0.005].entries()) {
    const bx = leftLegX + dx;
    drill(desktop, [bx, underTopY, z], 'y', -1, 0.0031, 0.018);
    register(
      'leg-bolt',
      `micke-leg-bolt-${i}-${j}`,
      '钢架内六角螺栓',
      'Leg frame hex bolt',
      [bx, underTopY - legTube, z],
      zero,
      2,
      (p) => createHexScrewGroup(0.032, p.metal, p.socket, p.edge, 0.0048),
      { ikeaCode: '#105251', screwAxis: 'y', approachOffset: [0, -0.07, 0], explodeOffset: [-0.26, -0.10 - j * .025, Math.sign(z) * 0.06] },
    );
  }
}

// Bottom feet (4 under pedestal + 2 glides under left steel leg, step 1 & 2)
for (const [xi, dx] of [-0.135, 0.135].entries()) {
  for (const [zi, dz] of [-0.195, 0.195].entries()) {
    register(
      'foot',
      `micke-foot-ped-${xi}-${zi}`,
      '边柜底部支撑脚垫',
      'Cabinet support foot',
      [pedCenterX + dx, 0.0275, pedZ + dz],
      zero,
      1,
      (p, id) =>
        buildComposite(
          id,
          [
            piece(new THREE.CylinderGeometry(0.013, 0.014, 0.051, 16), 'plasticLight', [0, 0.002, 0]),
            piece(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 16), 'rubber', [0, -0.0255, 0]),
          ],
          p,
          false,
        ),
      { ikeaCode: '#121030', approachOffset: [0, -0.05, 0], explodeOffset: [0.08 + dx * 0.2, -0.14, dz * 0.2] },
    );
  }
}
for (const [zi, dz] of [-0.223, 0.223].entries()) {
  register(
    'foot',
    `micke-foot-leg-${zi}`,
    '左侧钢架防滑脚垫',
    'Leg frame glide pad',
    [leftLegX, 0.004, pedZ + dz],
    zero,
    2,
    (p, id) => buildComposite(id, [piece(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 14), 'rubber')], p, false),
    { ikeaCode: '#121030', approachOffset: [0, -0.04, 0], explodeOffset: [-0.26, -0.12, dz * 0.2] },
  );
}

// 4 roller runners + 8 runner screws (Step 3, upright)
const runnerSpecs = [
  { id: 'wide-l', x: leftLegX + 0.016, side: -1 as Sign, len: 0.34, z: 0.055, label: '宽抽屉左侧滑轨' },
  { id: 'wide-r', x: pedLeftX - panelT / 2 - 0.005, side: 1 as Sign, len: 0.34, z: 0.055, label: '宽抽屉右侧滑轨' },
  { id: 'narrow-l', x: pedLeftX + panelT / 2 + 0.005, side: -1 as Sign, len: 0.40, z: 0.005, label: '窄抽屉左侧滑轨' },
  { id: 'narrow-r', x: pedRightX - panelT / 2 - 0.005, side: 1 as Sign, len: 0.40, z: 0.005, label: '窄抽屉右侧滑轨' },
];
for (const rs of runnerSpecs) {
  const inward = -rs.side as Sign;
  register(
    'runner',
    `micke-runner-${rs.id}`,
    rs.label,
    'Metal roller runner',
    [rs.x, drawerRailY, rs.z],
    zero,
    3,
    () => [
      boardBox([0.003, 0.017, rs.len], 'metal', [rs.side * 0.003, 0, 0], 0.0003),
      boardBox([0.008, 0.003, rs.len], 'metal', [inward * 0.002, -0.007, 0], 0.0003),
      piece(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 14).rotateZ(quarter), 'plasticLight', [inward * 0.002, 0, rs.len / 2 - 0.012]),
    ],
    { ikeaCode: '#100401', approachOffset: [inward * 0.07, 0, 0], explodeOffset: [rs.side * 0.06, 0.04, 0.14] },
  );
  for (const [k, dz] of [-0.11, 0.11].entries()) {
    register(
      'runner-screw',
      `micke-runner-screw-${rs.id}-${k}`,
      '导轨固定螺丝',
      'Runner fixing screw',
      [rs.x + rs.side * 0.001, drawerRailY + 0.003, rs.z + dz],
      [0, 0, -rs.side * quarter],
      3,
      (p) => createHexScrewGroup(0.009, p.metal, p.socket, p.edge, 0.003),
      { ikeaCode: '#100372', screwAxis: 'x', approachOffset: [inward * 0.06, 0, 0], explodeOffset: [inward * 0.06, 0.04, 0.16] },
    );
  }
}

// 4 shelf pins (Step 3) + 2 concealed hinges (Step 4)
for (const [si, side] of signs.entries()) {
  const px = pedCenterX + side * (pedInnerW / 2);
  for (const [zi, pz] of [-0.14, 0.14].entries()) {
    for (const y of [0.241, 0.273, 0.305, 0.337, 0.369]) {
      drill(pedWalls[si], [px, y, pz], 'x', -side as Sign, 0.0026, 0.008);
    }
    register(
      'shelf-pin',
      `micke-pin-${si}-${zi}`,
      '层板托钉',
      'Shelf pin',
      [px, 0.305, pz],
      [0, 0, side * quarter],
      3,
      () => [
        piece(turned([[0, -0.007], [0.0024, -0.007], [0.0025, 0.007], [0, 0.008]], 12), 'metal'),
      ],
      { ikeaCode: '#113301', approachOffset: [-side * 0.045, 0, 0], explodeOffset: [0.08 + side * 0.04, 0.01, Math.sign(pz) * 0.05] },
    );
  }
}

for (const [hi, hy] of [0.145, 0.485].entries()) {
  const innerFace = door.assembledPos[2] - panelT / 2;
  const mountX = pedRightX - panelT / 2 - 0.004;
  doorBores.push({
    mouth: [mountX - 0.016 - door.assembledPos[0], hy - door.assembledPos[1], -panelT / 2],
    axis: 'z', side: -1, profile: [[0, 0.0175], [0.009, 0.0175], [0.009, 0]],
  });
  register(
    'hinge',
    `micke-hinge-${hi}`,
    '暗装杯状铰链',
    'Concealed cabinet hinge',
    [mountX, hy, innerFace - 0.016],
    zero,
    4,
    () => [
      boardBox([0.005, 0.038, 0.036], 'metal', [0, 0, -0.012], 0.0003),
      boardBox([0.022, 0.016, 0.016], 'metal', [-0.010, 0, 0.006], 0.0003),
      piece(new THREE.CylinderGeometry(0.0174, 0.0165, 0.008, 24).rotateX(quarter), 'metal', [-0.016, 0, 0.020]),
    ],
    { ikeaCode: '#109336', screwAxis: 'x', approachOffset: [-0.05, 0, 0.04], explodeOffset: [0.14, 0, 0.22] },
  );
}

// ---------------------------------------------------------------------------
// Register 2 Handleless Drawers (Steps 5 & 6)
// ---------------------------------------------------------------------------

function makeDrawer(key: 'G' | 'H', id: string, name: string, enName: string, cx: number, w: number, bodyD: number, step: number) {
  const bodyCenterZ = 0.230 - bodyD / 2;
  return register(
    key,
    id,
    name,
    enName,
    [cx, drawerY, 0],
    zero,
    step,
    () => {
      const boxW = key === 'H' ? pedInnerW - 0.012 : w - 0.024;
      const wallH = drawerH - 0.034;
      const front = new THREE.Shape();
      const halfW = w / 2;
      const halfH = drawerH / 2;
      front.moveTo(-halfW, -halfH);
      front.lineTo(halfW, -halfH);
      front.lineTo(halfW, halfH);
      front.lineTo(0.052, halfH);
      front.quadraticCurveTo(0.046, halfH, 0.043, halfH - 0.012);
      front.quadraticCurveTo(0.041, halfH - 0.016, 0.036, halfH - 0.016);
      front.lineTo(-0.036, halfH - 0.016);
      front.quadraticCurveTo(-0.041, halfH - 0.016, -0.043, halfH - 0.012);
      front.quadraticCurveTo(-0.046, halfH, -0.052, halfH);
      front.lineTo(-halfW, halfH);
      front.closePath();
      const frontGeo = new THREE.ExtrudeGeometry(front, {
        depth: panelT, bevelEnabled: false, curveSegments: 6,
      }).translate(0, 0, 0.230);
      return [
        piece(frontGeo, 'matteWhite'),
        boardBox([boxW, 0.006, bodyD], 'birchLight', [0, 0.002 - wallH / 2 - 0.003, bodyCenterZ]),
        boardBox([boxW - 0.024, wallH, 0.012], 'matteWhite', [0, 0.002, bodyCenterZ - bodyD / 2 + 0.006]),
        ...signs.flatMap((s) => [
          boardBox([0.012, wallH, bodyD], 'matteWhite', [s * (boxW / 2 - 0.006), 0.002, bodyCenterZ]),
          boardBox([0.005, 0.008, bodyD - 0.02], 'metal', [s * (boxW / 2 + 0.003), -0.036, bodyCenterZ], 0.0003),
        ]),
      ];
    },
    { approachOffset: [0, 0, 0.36], explodeOffset: [cx < 0 ? -0.08 : 0.10, 0.04, 0.34] },
  );
}

const wideDrawer = makeDrawer('G', 'micke-drawer-wide', '左侧宽抽屉', 'Wide desk drawer', wideCenterX, wideW, 0.335, 5);
const narrowDrawer = makeDrawer('H', 'micke-drawer-narrow', '右侧窄抽屉', 'Narrow pedestal drawer', pedCenterX, 0.336, 0.410, 6);

// ---------------------------------------------------------------------------
// Unpack Flat-Lay Layout, Camera Framing & PrepGuide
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

function unpack(p: PartSpec, pos: Vec3, rot: Vec3 = zero) {
  p.unpackPos = pos;
  p.unpackRot = rot;
}

unpack(desktop, [-0.82, topT / 2, -0.58]);
unpack(cableTray, [-0.82, 0.030, -0.14]);
unpack(leftLeg, [-0.82, legTube / 2, 0.24], [0, 0, quarter]);
unpack(pedWalls[0], [0.12, panelT / 2, -0.58], [0, 0, quarter]);
unpack(pedWalls[1], [0.12, panelT / 2, -0.04], [0, 0, -quarter]);
unpack(pedBottom, [0.78, panelT / 2, -0.58]);
unpack(pedMid, [0.78, panelT / 2, -0.06]);
unpack(pedBack, [1.28, backT / 2, -0.55], [quarter, 0, 0]);
unpack(adjShelf, [1.28, panelT / 2, 0.02]);
unpack(door, [0.12, panelT / 2, 0.56], [quarter, 0, 0]);
unpack(wideDrawer, [-0.82, drawerH / 2, 0.80]);
unpack(narrowDrawer, [-0.23, drawerH / 2, 0.80]);

const hwKeys: Fastener[] = ['dowel', 'bolt', 'cam', 'leg-bolt', 'runner', 'runner-screw', 'shelf-pin', 'hinge', 'foot', 'grommet'];
for (const [i, key] of hwKeys.entries()) {
  const members = list(key);
  const laneX = 0.34 + (i % 4) * 0.25;
  const laneZ = 0.44 + Math.floor(i / 4) * 0.28;
  for (const [j, p] of members.entries()) {
    const x = laneX + (j % 4) * 0.044;
    const z = laneZ + Math.floor(j / 4) * 0.048;
    if (key === 'runner') unpack(p, [0.34 + j * 0.045, 0.01, 1.39]);
    else if (key === 'grommet') unpack(p, [x, 0.031, z]);
    else if (key === 'cam' || key === 'hinge') unpack(p, [x, 0.018, z]);
    else if (key === 'foot') unpack(p, [x, p.id.includes('-leg-') ? 0.004 : 0.0275, z]);
    else unpack(p, [x, 0.005, z], [quarter, 0, 0]);
  }
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [W, topT, D];
    case 'B': return [trayW, 0.112, 0.132];
    case 'C': return [legTube, underTopY, 0.470];
    case 'D': return [panelT, pedH, pedDepth];
    case 'E': return [pedInnerW, panelT, pedDepth];
    case 'F': return [pedInnerW + 0.008, 0.489, backT];
    case 'G': return [wideW, drawerH, 0.35];
    case 'H': return [0.336, drawerH, 0.44];
    case 'I': return [pedInnerW, panelT, 0.43];
    case 'J': return [0.336, 0.510, panelT];
    default: return p.category === 'rail' ? [0.014, 0.018, 0.40] : [0.04, 0.04, 0.04];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stage).multiply(matrix(placement(p)));
    for (const sx of signs) {
      for (const sy of signs) {
        for (const sz of signs) {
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
const upsideDown = pose([0, H, 0], [halfTurn, 0, 0]);

const tools: PrepGuide['tools'] = [
  {
    id: 'phillips',
    name: '十字螺丝刀（PH2）',
    iconKind: 'screwdriver',
    required: true,
    workaround: '普通家用 PH2 手动十字起子即可；拧偏心轮与导轨螺丝时切勿高速电拧，以免崩牙。',
  },
  {
    id: 'allen',
    name: '4 mm 内六角扳手',
    iconKind: 'allen-key',
    required: true,
    workaround: '包装附带 L 型六角扳手，拧钢制桌腿螺栓时短边先快拧、长边再力矩锁紧。',
  },
  {
    id: 'hammer',
    name: '橡胶槌 / 小木槌',
    iconKind: 'hammer',
    required: true,
    workaround: '可用厚书或折好的纸箱垫在木销顶端，再用重物手柄轻敲。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '将宜家外箱拆平铺地，倒扣桌面拼装时能完美防止哑光白贴面刮花。',
  },
];

const checklist: UnpackChecklistItem[] = (Object.keys({ ...boardInfo, ...hardwareInfo }) as ItemKey[]).map((key, index) => {
  const members = list(key);
  const first = members[0];
  const [name, spec] = key in boardInfo ? boardInfo[key as Code] : hardwareInfo[key as Fastener];
  return {
    id: key,
    code: String.fromCharCode(65 + index),
    name,
    spec,
    qty: members.length,
    iconKind: first.iconKind!,
    partIds: ids(members),
    isHardware: first.category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.08, 2.8, 1.02]);
const prepGuide: PrepGuide = {
  tools,
  checklist,
  floorSpace: '约 3 × 2.2 米，用于平铺零件和翻转桌体',
  people: '1–2 人（翻转书桌立正时建议两人配合）',
  notInBoxNote: '米克边柜支持左右互换装配（本演示按经典左腿右柜配置），装钢架前请先确定房间靠墙布局。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Code[]).map((code) => {
    const ps = list(code);
    const p = ps[0];
    const pos = [...p.unpackPos!] as Vec3;
    pos[1] += 0.045;
    return { id: code, text: ps.length > 1 ? `${code} ${ps.length}×` : code, pos, partIds: ids(ps) };
  }),
};

// ---------------------------------------------------------------------------
// 7 Steps & 20 Grouped BuildTasks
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

const tool = (idx: number): StepNeedItem => ({ iconKind: tools[idx].iconKind, name: tools[idx].name, qty: '1' });
const callout = (p: PartSpec, text: string, family: PartSpec[] = [p]) => ({ id: p.id, text, pos: p.assembledPos, partIds: ids(family) });

const dowels = list('dowel');
const bolts = list('bolt');
const topDowels = dowels.filter((p) => p.stepIndex === 0);
const pedDowels = dowels.filter((p) => p.stepIndex === 1);
const topBolts = bolts.filter((p) => p.stepIndex === 0);
const pedBolts = bolts.filter((p) => p.stepIndex === 1);
const cams = list('cam');
const legBolts = list('leg-bolt');
const runners = list('runner');
const runnerScrews = list('runner-screw');
const pins = list('shelf-pin');
const hinges = list('hinge');
const feet = list('foot');
const pedFeet = feet.filter((f) => f.id.includes('-ped-'));
const legFeet = feet.filter((f) => f.id.includes('-leg-'));

const steps: StepSpec[] = [];
function addStep(
  title: string,
  description: string,
  tip: string,
  undoTitle: string,
  undoDesc: string,
  undoTip: string,
  active: PartSpec[],
  needs: StepNeedItem[],
  remaining: number,
  stage: PartPose,
  camDir: Vec3,
  detail: Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'callouts' | 'usesAllenKey'> = {},
) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stage, camDir);
  steps.push({
    index,
    title,
    description,
    tip,
    disassembleTitle: undoTitle,
    disassembleDescription: undoDesc,
    disassembleTip: undoTip,
    partIds: ids(active),
    stagePose: stage,
    needItems: needs,
    estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    ...cam,
    ...detail,
  });
}

addStep(
  '桌面反扣垫布，装入木销与偏心螺杆',
  '先从正面压入穿线保护圈，再将 A 桌面反扣在垫布上。在底面的柜框连接孔敲入四枚木销，拧入四颗偏心螺杆。',
  '木销露出约一半长度；偏心螺杆拧到肩部贴紧白板表面即停。',
  '平放桌面并退出连接杆',
  '拆下桌架后将桌面反扣垫布，逆时针旋出螺杆装袋。',
  '穿线孔保护圈可随桌面一起收存。',
  [desktop, grommet, ...topDowels, ...topBolts],
  [...need([desktop, grommet, ...topDowels, ...topBolts]), tool(0), tool(2), tool(3)],
  55,
  upsideDown,
  [0.54, 0.85, 1.0],
  {
    hardwareBadge: { iconKind: 'dowel', count: topDowels.length },
    loupe: { kind: 'cam-bolt', anchorPos: topBolts[0].assembledPos, caption: '螺杆垂直起牙，螺肩轻触底面' },
    caution: { icon: 'protect', text: '用平整纸板垫住桌面，避免贴面被硬地砂砾划伤。' },
    callouts: [callout(desktop, 'A')],
  },
);

addStep(
  '倒扣拼装右侧小柜体、背板与偏心轮',
  '先落入两块 D 边柜立板，在立板内侧装入木销和偏心螺杆。接着插合 E 分隔层板，沿后槽滑入 F 薄背板，再装底板、四只底脚并锁紧偏心轮。',
  '确保两块立板的背板凹槽朝后贯通；偏心轮箭头先对准螺杆再半圈拧紧。',
  '释放偏心轮并拆开边柜',
  '逆时针松开 12 枚偏心轮后拔出底板、背板与立板。',
  '薄背板沿长边托平避免折弯。',
  [...pedWalls, ...pedDowels, ...pedBolts, pedMid, pedBack, pedBottom, ...pedFeet, ...cams],
  [...need([...pedWalls, ...pedDowels, ...pedBolts, pedMid, pedBottom, pedBack, ...pedFeet, ...cams]), tool(0), tool(2)],
  42,
  upsideDown,
  [0.58, 0.72, 1.0],
  {
    hardwareBadge: { iconKind: 'cam-lock', count: 12 },
    loupe: { kind: 'cam-lock', anchorPos: cams[0].assembledPos, caption: '箭头朝向连接螺杆，顺时针旋 180° 锁紧' },
    caution: { icon: 'align', text: '两侧立板背板凹槽务必同朝后方，使背板平滑落槽' },
    callouts: [callout(pedWalls[0], 'D 2×', pedWalls), callout(pedBack, 'F')],
  },
);

addStep(
  '装入隐藏理线槽与左侧钢制桌腿框',
  '在桌面后穿线孔正下方装入 B 隐藏理线槽，再对准左侧孔位装好 C 钢制桌腿框与脚垫并锁紧 4 颗内六角螺栓。',
  '左侧钢腿内侧焊有抽屉导轨托条，安装时须朝向桌面内侧。',
  '卸下左钢腿与理线槽',
  '用内六角扳手松开 4 颗螺栓后抬走左钢架与理线槽。',
  '翻转前先确认全部结构螺栓已复紧。',
  [cableTray, leftLeg, ...legFeet, ...legBolts],
  [...need([cableTray, leftLeg, ...legFeet, ...legBolts]), tool(1)],
  30,
  upsideDown,
  [0.55, 0.74, 1.0],
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'bolt', count: 4 },
    caution: { icon: 'two-people', text: '下一步翻转书桌立正时请两人各托一端同步抬起' },
    callouts: [callout(cableTray, 'B'), callout(leftLeg, 'C')],
  },
);

addStep(
  '翻转立正，固定滑轨并放入活动搁板',
  '两人将书桌翻转立正，装好 4 道金属滚轮滑轨与 8 颗螺丝，扣入 4 枚层板托钉后放平 I 活动搁板。',
  '四道滑轨的滚轮一律朝前，层板托钉确认插入同一高度排孔。',
  '取出活动搁板并卸下导轨',
  '撤走抽屉后取出 I 搁板与托钉，再拧下 8 颗导轨螺丝。',
  '托钉 4 枚一组收袋保存。',
  [...runners, ...runnerScrews, ...pins, adjShelf],
  [...need([...runners, ...runnerScrews, ...pins, adjShelf]), tool(0)],
  18,
  upright,
  [0.58, 0.34, 1.0],
  {
    hardwareBadge: { iconKind: 'shelf-pin', count: 4 },
    loupe: { kind: 'shelf-pin', anchorPos: pins[0].assembledPos, caption: '同一高度排孔插入 4 枚托钉承托搁板' },
    caution: { icon: 'two-people', text: '先托住两端翻转桌体，再装入导轨与搁板。' },
    callouts: [callout(adjShelf, 'I')],
  },
);

addStep(
  '安装暗装铰链并挂合右侧柜门',
  '将两副暗装杯状铰链拧入右立板内壁并扣合 J 单开柜门，轻推调节门缝至上下左右均匀。',
  '关门后检查门板与桌面下缘及分隔板间留有均匀 3 mm 缝隙。',
  '取下右侧柜门与铰链',
  '扶住门板按下铰链快拆扣卸下 J 门板，再拆下铰链底座。',
  '门板四角包纸避免磕伤封边。',
  [...hinges, door],
  [...need([...hinges, door]), tool(0)],
  12,
  upright,
  [0.58, 0.34, 1.0],
  {
    hardwareBadge: { iconKind: 'rail-hole', count: hinges.length },
    caution: { icon: 'align', text: '扶稳门板再扣合铰链，手指避开铰链臂。' },
    callouts: [callout(door, 'J')],
  },
);

addStep(
  '滑入左侧宽抽屉',
  '双手托平 G 左侧宽抽屉，让左右抽轨同时接住前滚轮，平稳推入直至面板与桌框齐平。',
  '宽抽屉背后留有隐藏理线槽空间，推进遇到阻力时先退回对齐滑轮。',
  '抽出左侧宽抽屉',
  '清空抽屉后平拉至止挡位置，微抬前端脱离滚轮。',
  '拆下后将面板朝上垫纸放置。',
  [wideDrawer],
  need([wideDrawer]),
  6,
  upright,
  [0.58, 0.34, 1.0],
  {
    caution: { icon: 'align', text: '两侧滚轮同时对准导轨，推进受阻时回退检查。' },
    callouts: [callout(wideDrawer, 'G')],
  },
);

addStep(
  '滑入右侧窄抽屉，完成整桌检验',
  '将 H 右侧窄抽屉对齐边柜上方两道滚轮滑轨平直推入，试拉两只抽屉与柜门检查顺畅度。',
  '电源线可直接从桌面左侧圆孔穿入下方理线槽隐藏走线。',
  '抽出右侧窄抽屉',
  '清空后平拉到底再微抬前端退出，完成整桌拆解收纳。',
  '全桌五金按品类装入密封袋。',
  [narrowDrawer],
  need([narrowDrawer]),
  1,
  upright,
  [0.58, 0.34, 1.0],
  {
    caution: { icon: 'align', text: '先空载试拉，确认抽屉止挡与柜门开合顺畅。' },
    callouts: [callout(narrowDrawer, 'H')],
  },
);

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// 20 grouped buildTasks
const buildTasks: BuildTask[] = [];
function addTask(
  guideStepIndex: number,
  key: string,
  ps: PartSpec[],
  interaction: BuildInteractionKind,
  label: string,
  sublabel: string,
) {
  buildTasks.push({
    id: `micke-${key}`,
    label,
    sublabel,
    partIds: ids(ps),
    primaryPartId: ps[0].id,
    interaction,
    guideStepIndex,
    needsAlignment: interaction === 'snap' || interaction === 'slide-track',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

addTask(0, 'top', [desktop, grommet], 'snap', '反扣带穿线孔桌面并扣入保护圈', '白色面朝下平放保护纸箱上，穿线孔位于后左方');
addTask(0, 'top-dowels', topDowels, 'tap-hammer', '敲入四枚桌面定位木销', '沿桌面底部孔位轻敲，留出半截销体');
addTask(0, 'top-bolts', topBolts, 'screw', '拧入四颗桌面偏心螺杆', '垂直起牙，螺肩轻触贴面即停手');
addTask(1, 'ped-walls', pedWalls, 'snap', '对齐边柜两块立板', '背板凹槽朝后，插合桌面木销与螺杆');
addTask(1, 'ped-dowels', pedDowels, 'tap-hammer', '敲入八枚柜体木销', '沿立板内侧轻敲，留出半截销体');
addTask(1, 'ped-bolts', pedBolts, 'screw', '拧入八颗柜体偏心螺杆', '在两侧立板内面垂直起牙');
addTask(1, 'slide-back', [pedBack], 'slide-track', '沿后槽滑入边柜薄背板', '白色面朝内沿双槽平滑送到底部');
addTask(1, 'ped-panels', [pedMid, pedBottom, ...pedFeet], 'snap', '合上分隔层板、底板与四只支撑脚', '对齐端面木销与螺杆，压实底脚垫');
addTask(1, 'lock-cams', cams, 'cam-lock', '半圈锁紧十二枚偏心轮', '箭头指向螺杆，顺时针旋 180° 锁死柜框');
addTask(2, 'cable-tray', [cableTray], 'snap', '装入桌面下方隐藏理线槽', '开口朝后对准桌面穿线孔正下方扣紧');
addTask(2, 'left-leg', [leftLeg, ...legFeet], 'snap', '对位左侧钢制桌腿框与脚垫', '内侧导轨托条朝向柜内，对齐桌面安装孔');
addTask(2, 'leg-bolts', legBolts, 'screw', '锁紧四颗钢架内六角螺栓', '4 mm 六角扳手交叉拧紧左侧桌腿框架');
addTask(3, 'runners', runners, 'snap', '装好四道抽屉金属滚轮滑轨', '滚轮全部朝前，左右导轨保持水平齐平');
addTask(3, 'runner-screws', runnerScrews, 'screw', '拧紧八颗导轨固定螺丝', '十字起子逐一锁平，保证滑轮不刮碰');
addTask(3, 'shelf-pins', pins, 'click-latch', '卡入四枚金属层板托钉', '在边柜左右内壁同一排孔位扣入四枚托钉');
addTask(3, 'adj-shelf', [adjShelf], 'snap', '放入边柜活动搁板', '托住前缘平放落定在四枚托钉上');
addTask(4, 'hinges', hinges, 'screw', '安装两副暗装铰链', '先让安装座贴合右立板内侧');
addTask(4, 'door', [door], 'click-latch', '挂合右侧柜门', '托住门板扣合铰链，校齐柜门上下边缘');
addTask(5, 'drawer-wide', [wideDrawer], 'slide-track', '推入左侧宽抽屉', '双手托平，左右抽轨同步卡入滚轮滑到底');
addTask(6, 'drawer-narrow', [narrowDrawer], 'slide-track', '推入右侧窄抽屉', '对齐边柜上方滑轨平滑推入至齐平');

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.34, 1.0]);

export const mickeModel: FurnitureModelDefinition = {
  meta: {
    id: 'micke',
    series: 'MICKE',
    cnName: '米克 书桌',
    articleNumber: '803.542.76',
    subtitle: '白色极简 · 隐藏理线槽与双抽单门边柜',
    category: 'desk',
    categoryLabel: '书桌',
    dimensions: '105 × 50 × 75 cm',
    materialSummary: '哑光白饰面板、白色粉末涂层钢架、实木木销与金属滑轨',
    difficulty: '适中',
    estimatedMinutes: 55,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '桌面后方圆孔直通隐藏理线槽，左侧钢架与右侧单门双抽小柜体组成极简工作台。',
    swatchHex: '#E7E2D8',
    floorRingRadius: 0.72,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [1.45, 1.05, 1.95],
    heroCameraTarget: [0, 0.38, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/micke-mi-ke-shu-zhuo-bai-se-80354276/',
  },
  parts,
  steps,
  buildTasks,
  prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, make }) => [spec.id, make(palette)]));
  },
};
