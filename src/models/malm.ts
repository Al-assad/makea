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
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';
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

// Core MALM 4-drawer chest dimensions (80 × 48 × 100 cm)
const width = 0.80;
const depth = 0.48;
const height = 1.00;
const sideT = 0.019;
const topT = 0.023;
const sideHeight = height - topT; // 0.977 m
const inner = width - 2 * sideT; // 0.762 m
const front = depth / 2; // 0.240 m
const faceT = 0.022;
const shellDepth = depth - faceT; // 0.458 m
const shellZ = -faceT / 2; // -0.011 m
const sideX = (width - sideT) / 2; // 0.3905 m

const bottomY = 0.0735;
const bottomT = 0.019;
const bottomD = 0.429;
const bottomZ = -0.0055;

const backZ = -0.229;
const backT = 0.005;
const grooveHalf = 0.003;
const grooveDepth = 0.005;

const drawerH = 0.212;
const drawerBottoms = [0.078, 0.303, 0.528, 0.753] as const;
const dowelZ = [-0.095, 0.105] as const;
const camZ = [-0.148, 0.148] as const;
const topCamY = 0.953;

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I';
type Fastener = 'dowel' | 'bolt' | 'cam' | 'rail' | 'rail-screw' | 'gusset' | 'bracket-screw';
type ItemKey = Code | Fastener;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3; rotation?: Vec3 };
type Entry = { spec: PartSpec; make: (palette: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const boardInfo = {
  A: ['柜体底板', '76.2 × 42.9 × 1.9 cm', 'panel-wide'],
  B: ['齐平踢脚板', '79.4 × 7.5 × 2.2 cm', 'plinth'],
  C: ['带背板凹槽侧板', '97.7 × 45.8 × 1.9 cm', 'panel-tall'],
  D: ['背部横向加固条', '74.8 × 3.8 × 1.8 cm', 'rail-pair'],
  E: ['抠手凹槽内隔条', '76.2 × 1.0 × 0.9 cm', 'rail-label'],
  F: ['薄纤维背板', '76.1 × 89.3 × 0.5 cm', 'back-panel'],
  G: ['厚实顶板', '80 × 48 × 2.3 cm', 'panel-wide'],
  H: ['斜切无拉手抽屉', '79.2 × 42.2 × 21.2 cm', 'panel'],
} satisfies Omit<Catalogue, 'I'>;

const hardwareInfo = {
  dowel: ['定位木销', '8 × 26 mm', 'dowel'],
  bolt: ['偏心螺杆', '34 mm', 'cam-bolt'],
  cam: ['偏心轮锁扣', 'Ø 13 mm', 'cam-lock'],
  rail: ['金属滚轮导轨', '390 mm', 'rail-pair'],
  'rail-screw': ['导轨锁紧螺丝', '3.5 × 9 mm', 'screw'],
  gusset: ['防倾倒上墙角码', '30 × 30 × 18 mm', 'wall-bracket'],
  'bracket-screw': ['角码固定螺丝', '3.5 × 14 mm', 'screw'],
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
  category: PartSpec['category'],
  size: Vec3,
  material: string,
  position: Vec3,
  approach: Vec3,
  explode: Vec3,
  make: (palette: StudioMaterialPalette) => Piece[] | Pick<BuiltPartObject, 'group' | 'meshes' | 'edges'>,
  options: Partial<PartSpec> = {},
): PartSpec {
  const isBoard = key in boardInfo;
  const [, detail, icon] = isBoard ? boardInfo[key as keyof typeof boardInfo] : hardwareInfo[key as Fastener];
  const spec: PartSpec = {
    id,
    name,
    enName,
    category,
    material,
    dimensions: size.map((v) => Math.round(v * 1000)).join(' × ') + ' mm',
    specDetail: detail,
    partCode: isBoard ? key : undefined,
    iconKind: icon,
    stepIndex: -1,
    assembledPos: position,
    assembledRot: zero,
    approachOffset: approach,
    explodeOffset: explode,
    trayGroup: category === 'hardware' ? `malm-${key}` : undefined,
    tip: '',
    disassembleTip: '',
    ...options,
  };

  entries.push({
    spec,
    build: undefined as never,
    make(palette) {
      const output = make(palette);
      if (!Array.isArray(output)) {
        return finalizeBuiltPart(id, output, false, category === 'hardware' && key === 'dowel');
      }
      const group = new THREE.Group();
      const meshes: THREE.Mesh[] = [];
      const edges: THREE.LineSegments[] = [];
      for (const { geometry, position: offset = zero, rotation: rot, surface } of output) {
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
      return finalizeBuiltPart(id, { group, meshes, edges }, category !== 'hardware', key === 'dowel');
    },
  } as Entry);

  const list = groups.get(key) ?? [];
  list.push(spec);
  groups.set(key, list);
  return spec;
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

function perforatedLeaf(w: number, h: number, r: number, t = 0.0016) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 8 });
}

function sideOutlineWithGroove(inward: Sign): [number, number][] {
  const localBackZ = backZ - shellZ; // -0.218
  const z1 = localBackZ - grooveHalf;
  const z2 = localBackZ + grooveHalf;
  const halfSide = sideT / 2;
  const halfDepth = shellDepth / 2;
  const pts: [number, number][] = [
    [-halfSide, -halfDepth],
    [halfSide, -halfDepth],
    [halfSide, z1],
    [halfSide - grooveDepth, z1],
    [halfSide - grooveDepth, z2],
    [halfSide, z2],
    [halfSide, halfDepth],
    [-halfSide, halfDepth],
  ];
  return inward === 1 ? pts : pts.map(([x, z]): [number, number] => [-x, z]).reverse();
}

function drawerFaceGeometry(): THREE.BufferGeometry {
  const profile = new THREE.Shape();
  profile.moveTo(0, -drawerH / 2);
  profile.lineTo(faceT, -drawerH / 2);
  profile.lineTo(faceT, drawerH / 2 - 0.006);
  profile.lineTo(faceT - 0.006, drawerH / 2 - 0.004);
  profile.lineTo(0, drawerH / 2);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: 0.792, bevelEnabled: false });
  geometry.rotateY(-quarter);
  geometry.translate(0.396, 0, front - faceT);
  return geometry;
}

// ---------------------------------------------------------------------------
// Register Cabinet Shell Panels & Rails
// ---------------------------------------------------------------------------

const bottomBores: PanelBore[] = [];
const bottom = register(
  'A',
  'malm-bottom',
  '柜体底板',
  'Bottom panel',
  'frame',
  [inner, bottomT, bottomD],
  '仿白色橡木贴面',
  [0, bottomY, bottomZ],
  [0, 0.09, 0.08],
  [0, -0.15, 0.05],
  () => [piece(createPanelGeometry(rectangularOutline(inner, bottomD), bottomT, bottomBores), 'oak')],
  { stepIndex: 0 },
);
holes.set(bottom.id, bottomBores);

const kick = register(
  'B',
  'malm-kick',
  '齐平踢脚板',
  'Flush plinth',
  'frame',
  [0.794, 0.075, faceT],
  '仿白色橡木贴面',
  [0, 0.0375, front - faceT / 2],
  [0, 0, 0.12],
  [0, -0.12, 0.18],
  () => [boardBox([0.794, 0.075, faceT], 'oak')],
  { stepIndex: 0 },
);

const sidePanels = sides.map((side, i) => {
  const bores: PanelBore[] = [];
  const p = register(
    'C',
    `malm-side-${i}`,
    side < 0 ? '左柜体侧板（带背板槽）' : '右柜体侧板（带背板槽）',
    side < 0 ? 'Left side panel' : 'Right side panel',
    'frame',
    [sideT, sideHeight, shellDepth],
    '仿白色橡木贴面',
    [side * sideX, sideHeight / 2, shellZ],
    [side * 0.17, 0, 0],
    [side * 0.25, 0, 0],
    () => [piece(createPanelGeometry(sideOutlineWithGroove(-side as Sign), sideHeight, bores), 'oak')],
    { stepIndex: i === 0 ? 1 : 2 },
  );
  holes.set(p.id, bores);
  return p;
});

const braces = [0.14, 0.49, 0.91].map((y, i) =>
  register(
    'D',
    `malm-brace-${i}`,
    `背部横向加固条 ${i + 1}`,
    'Rear cross rail',
    'rail',
    [inner - 0.014, 0.038, 0.018],
    '仿白色橡木贴面',
    [0, y, -0.209],
    [0, 0, -0.11],
    [0, (i - 1) * 0.04, -0.18],
    () => [boardBox([inner - 0.014, 0.038, 0.018], 'oak')],
    { stepIndex: 3 },
  ),
);

const gripRails = drawerBottoms.map((lower, i) =>
  register(
    'E',
    `malm-grip-rail-${i}`,
    `抠手凹槽内隔条 ${i + 1}`,
    'Recessed grip rail',
    'rail',
    [inner, 0.010, 0.009],
    '深色橡木饰面',
    [0, lower + 0.218, front - 0.019 - 0.0045],
    [0, 0, 0.12],
    [0, (i - 1.5) * 0.035, 0.17],
    () => [boardBox([inner, 0.010, 0.009], 'walnut')],
    { stepIndex: 4 },
  ),
);

const back = register(
  'F',
  'malm-back',
  '薄纤维背板',
  'Sliding back panel',
  'panel',
  [inner - 0.0008, 0.893, backT],
  '纤维板',
  [0, 0.5295, backZ],
  [0, 0.43, 0],
  [0, 0, -0.25],
  () => [boardBox([inner + 0.004, 0.893, backT], 'birchLight', zero, 0.00035)],
  { stepIndex: 6 },
);

const topBores: PanelBore[] = [];
const top = register(
  'G',
  'malm-top',
  '厚实顶板',
  'Thick cabinet top',
  'panel',
  [width, topT, depth],
  '仿白色橡木贴面',
  [0, height - topT / 2, 0],
  [0, 0.15, 0],
  [0, 0.21, 0],
  () => [piece(createPanelGeometry(rectangularOutline(width, depth), topT, topBores), 'oak')],
  { stepIndex: 7 },
);
holes.set(top.id, topBores);

// ---------------------------------------------------------------------------
// Register Dowels, Cam Bolts, Cam Locks & Anti-tip Wall Brackets
// ---------------------------------------------------------------------------

// Bottom & Top wooden dowels (#101350) + Cam bolts (#118331) + Cam locks (#119030)
for (const [sIdx, side] of sides.entries()) {
  const sidePanel = sidePanels[sIdx];
  const inward = -side as Sign;

  // Bottom joint (side <-> bottom): step 1 (left) / step 2 (right)
  const botStep = sIdx === 0 ? 1 : 2;
  for (const [zIdx, z] of dowelZ.entries()) {
    const joint: Vec3 = [side * (inner / 2), bottomY, z];
    drill(bottom, joint, 'x', side, 0.00415, 0.0155);
    drill(sidePanel, joint, 'x', inward, 0.00415, 0.012);
    register(
      'dowel',
      `malm-dowel-bot-${sIdx}-${zIdx}`,
      `底端${side < 0 ? '左' : '右'}定位木销`,
      'Bottom locating dowel',
      'hardware',
      [0.008, 0.026, 0.008],
      '实木',
      joint,
      [inward * 0.06, 0, 0],
      [side * 0.11, -0.06, Math.sign(z) * 0.04],
      (p) => createDowelGroup(p.dowel, p.edge, 0.025, 0.00395),
      { assembledRot: [0, 0, side * quarter], ikeaCode: '#101350', stepIndex: botStep },
    );
  }

  for (const [zIdx, z] of camZ.entries()) {
    const seat: Vec3 = [side * (inner / 2), bottomY, z];
    drill(sidePanel, seat, 'x', inward, 0.0031, 0.0105);
    drill(bottom, seat, 'x', side, 0.0037, 0.026);
    register(
      'bolt',
      `malm-bolt-bot-${sIdx}-${zIdx}`,
      `底端${side < 0 ? '左' : '右'}偏心螺杆`,
      'Bottom cam bolt',
      'hardware',
      [0.008, 0.034, 0.008],
      '镀锌钢',
      seat,
      [inward * 0.065, 0, 0],
      [side * 0.11, -0.09, Math.sign(z) * 0.05],
      (p) =>
        drivenFastener(
          `malm-bolt-bot-${sIdx}-${zIdx}`,
          p,
          [
            [0, -0.010], [0.0024, -0.010], [0.003, -0.008], [0.0025, -0.007], [0.003, -0.006],
            [0.0025, -0.005], [0.003, -0.004], [0.0025, -0.003], [0.003, -0.002], [0.0034, 0],
            [0.0028, 0.002], [0.0028, 0.016], [0.0018, 0.018], [0.0018, 0.021],
            [0.0033, 0.021], [0.0033, 0.02335], [0, 0.02335],
          ],
          0.024,
          1,
          0.0033,
        ),
      { assembledRot: [0, 0, side * quarter], screwAxis: 'x', ikeaCode: '#118331', stepIndex: botStep },
    );

    const camPos: Vec3 = [side * (inner / 2 - 0.022), bottomY - bottomT / 2, z];
    drill(bottom, camPos, 'y', -1, 0.0067, 0.011);
    register(
      'cam',
      `malm-cam-bot-${sIdx}-${zIdx}`,
      `底部${side < 0 ? '左' : '右'}偏心轮`,
      'Bottom eccentric cam lock',
      'hardware',
      [0.013, 0.013, 0.013],
      '镀锌钢',
      camPos,
      [0, -0.06, 0],
      [side * 0.08, -0.14, Math.sign(z) * 0.05],
      (p) => {
        const cam = createCamLockGroup(p.metal, p.socket, p.edge, 0.0065);
        cam.group.children.forEach((obj) => obj.rotateY(-side * quarter));
        return cam;
      },
      { assembledRot: [halfTurn, 0, 0], screwAxis: 'y', ikeaCode: '#119030', stepIndex: 8 },
    );
  }

  // Top joint (side <-> top): step 5 (dowels + bolts), step 8 (cams)
  for (const [zIdx, z] of dowelZ.entries()) {
    const joint: Vec3 = [side * sideX, sideHeight, z];
    drill(sidePanel, joint, 'y', 1, 0.00415, 0.014);
    drill(top, joint, 'y', -1, 0.00415, 0.013);
    register(
      'dowel',
      `malm-dowel-top-${sIdx}-${zIdx}`,
      `顶端${side < 0 ? '左' : '右'}定位木销`,
      'Top locating dowel',
      'hardware',
      [0.008, 0.026, 0.008],
      '实木',
      joint,
      [0, 0.095, 0],
      [side * 0.11, 0.14, Math.sign(z) * 0.04],
      (p) => createDowelGroup(p.dowel, p.edge, 0.025, 0.00395),
      { ikeaCode: '#101350', stepIndex: 5 },
    );
  }

  for (const [zIdx, z] of camZ.entries()) {
    const seat: Vec3 = [side * sideX, sideHeight, z];
    drill(top, seat, 'y', -1, 0.0031, 0.0105);
    drill(sidePanel, seat, 'y', 1, 0.0037, 0.028);
    register(
      'bolt',
      `malm-bolt-top-${sIdx}-${zIdx}`,
      `顶端${side < 0 ? '左' : '右'}偏心螺杆`,
      'Top cam bolt',
      'hardware',
      [0.008, 0.034, 0.008],
      '镀锌钢',
      seat,
      [0, 0.075, 0],
      [side * 0.11, 0.17, Math.sign(z) * 0.05],
      (p) =>
        drivenFastener(
          `malm-bolt-top-${sIdx}-${zIdx}`,
          p,
          [
            [0, -0.010], [0.0024, -0.010], [0.003, -0.008], [0.0025, -0.007], [0.003, -0.006],
            [0.0025, -0.005], [0.003, -0.004], [0.0025, -0.003], [0.003, -0.002], [0.0034, 0],
            [0.0028, 0.002], [0.0028, 0.016], [0.0018, 0.018], [0.0018, 0.021],
            [0.0033, 0.021], [0.0033, 0.02335], [0, 0.02335],
          ],
          0.024,
          1,
          0.0033,
        ),
      { assembledRot: [halfTurn, 0, 0], screwAxis: 'y', ikeaCode: '#118331', stepIndex: 5 },
    );

    const camPos: Vec3 = [side * (inner / 2), topCamY, z];
    drill(sidePanel, camPos, 'x', inward, 0.0067, 0.011);
    register(
      'cam',
      `malm-cam-top-${sIdx}-${zIdx}`,
      `顶部${side < 0 ? '左' : '右'}偏心轮`,
      'Top eccentric cam lock',
      'hardware',
      [0.013, 0.013, 0.013],
      '镀锌钢',
      camPos,
      [inward * 0.08, 0, 0],
      [side * 0.08, 0.11, Math.sign(z) * 0.05],
      (p) => createCamLockGroup(p.metal, p.socket, p.edge, 0.0065),
      { assembledRot: [0, 0, side * quarter], screwAxis: 'x', ikeaCode: '#119030', stepIndex: 8 },
    );
  }
}

// 2 anti-tip wall brackets + 2 cabinet screws under top panel (Step 8)
const bracketT = 0.0016;
const bracketBackZ = backZ + backT / 2 + 0.002;
for (const [i, side] of sides.entries()) {
  const bx = side * 0.305;
  const screwZ = bracketBackZ + 0.015;
  register(
    'gusset',
    `malm-gusset-${i}`,
    `${side < 0 ? '左' : '右'}侧防倾倒上墙角码`,
    `${side < 0 ? 'Left' : 'Right'} anti-tip bracket`,
    'hardware',
    [0.018, 0.030, 0.030],
    '镀锌钢',
    [bx, sideHeight, bracketBackZ],
    [0, -0.055, 0],
    [side * 0.10, 0.08, -0.18],
    (p) => {
      const topLeaf = perforatedLeaf(0.018, 0.030, 0.0023, bracketT).rotateX(quarter).translate(0, 0, 0.015);
      const rearLeaf = perforatedLeaf(0.018, 0.030 - bracketT, 0.0035, bracketT).translate(0, -(0.030 + bracketT) / 2, 0);
      const merged = mergeGeometries([topLeaf, rearLeaf]);
      topLeaf.dispose();
      rearLeaf.dispose();
      return buildPanelPart(`malm-gusset-${i}`, merged, p.metal, p.edge, false);
    },
    { ikeaCode: '#106989', stepIndex: 8 },
  );

  drill(top, [bx, sideHeight, screwZ], 'y', -1, 0.00185, 0.012);
  register(
    'bracket-screw',
    `malm-bracket-screw-${i}`,
    `${side < 0 ? '左' : '右'}角码固定螺丝`,
    'Bracket fixing screw',
    'hardware',
    [0.008, 0.015, 0.008],
    '镀锌钢',
    [bx, sideHeight - bracketT - 0.001, screwZ],
    [0, -0.06, 0],
    [side * 0.10, 0.03, -0.20],
    (p) =>
      drivenFastener(
        `malm-bracket-screw-${i}`,
        p,
        [[0, -0.00115], [0.0034, -0.00115], [0.0034, -0.0007], [0.002, 0], [0.00175, 0], [0.00175, 0.012], [0, 0.014]],
        -0.0018,
        -1,
        0.0034,
      ),
    { screwAxis: 'y', ikeaCode: '#109049', stepIndex: 8 },
  );
}

// ---------------------------------------------------------------------------
// Register 8 Roller Runners, 16 Runner Screws & 4 Handleless Drawers (Steps 9..20)
// ---------------------------------------------------------------------------

for (const [i, lower] of drawerBottoms.entries()) {
  const layer = i + 1;
  const railY = lower + 0.040;
  const baseStep = 9 + i * 3;

  for (const [j, side] of sides.entries()) {
    const sidePanel = sidePanels[j];
    const inward = -side as Sign;

    for (const sz of [-0.128, 0.127]) {
      drill(sidePanel, [side * (inner / 2), railY + 0.004, sz], 'x', inward, 0.0020, 0.007);
    }

    register(
      'rail',
      `malm-rail-${i}-${j}`,
      `第 ${layer} 层${side < 0 ? '左' : '右'}侧滚轮导轨`,
      `Level ${layer} ${side < 0 ? 'left' : 'right'} roller runner`,
      'rail',
      [0.012, 0.021, 0.39],
      '镀锌钢、塑料滚轮',
      [side * (inner / 2 - 0.005), railY, 0.004],
      [inward * 0.10, 0, 0],
      [side * 0.14, (i - 1.5) * 0.03, 0.05],
      () => [
        boardBox([0.003, 0.019, 0.39], 'metal', [side * 0.0034, 0, 0], 0.0003),
        boardBox([0.009, 0.003, 0.39], 'metal', [inward * 0.0026, -0.008, 0], 0.0003),
        boardBox([0.004, 0.012, 0.006], 'plasticLight', [inward * 0.0018, 0.001, -0.188], 0.0002),
        piece(new THREE.CylinderGeometry(0.0075, 0.0075, 0.003, 16).rotateZ(quarter), 'plasticLight', [inward * 0.002, 0, 0.183]),
      ],
      { ikeaCode: '#100402', stepIndex: baseStep },
    );

    for (const [k, z] of [-0.128, 0.127].entries()) {
      register(
        'rail-screw',
        `malm-rail-screw-${i}-${j}-${k}`,
        `第 ${layer} 层导轨锁紧螺丝`,
        'Runner retaining screw',
        'hardware',
        [0.009, 0.008, 0.008],
        '镀锌钢',
        [side * (inner / 2 - 0.0037), railY + 0.004, z],
        [inward * 0.08, 0, 0],
        [inward * 0.08, (i - 1.5) * 0.03, Math.sign(z) * 0.05],
        (p) => createHexScrewGroup(0.008, p.metal, p.socket, p.edge, 0.00315),
        { assembledRot: [0, 0, -side * quarter], screwAxis: 'x', ikeaCode: '#100372', stepIndex: baseStep + 1 },
      );
    }
  }

  register(
    'H',
    `malm-drawer-${i}`,
    `第 ${layer} 层斜切无拉手抽屉`,
    `Handleless full-width drawer ${layer}`,
    'panel',
    [0.792, drawerH, 0.422],
    '仿白色橡木前板、浅桦木底、金属抽轨',
    [0, lower + drawerH / 2, 0],
    [0, 0, 0.44],
    [0, (i - 1.5) * 0.035, 0.28 + i * 0.10],
    () => {
      const floor = -drawerH / 2 + 0.022;
      const wallY = floor + 0.058;
      const bodyDepth = 0.40;
      return [
        piece(drawerFaceGeometry(), 'oak'),
        boardBox([0.700, 0.006, bodyDepth], 'birchLight', [0, floor, 0.018]),
        boardBox([0.700, 0.110, 0.012], 'oak', [0, wallY, -0.177]),
        ...sides.flatMap((side) => [
          boardBox([0.012, 0.110, bodyDepth], 'oak', [side * 0.356, wallY, 0.018]),
          boardBox([0.005, 0.008, 0.376], 'metal', [side * 0.3665, -drawerH / 2 + 0.048, 0.002], 0.0004),
          piece(
            new THREE.CylinderGeometry(0.006, 0.006, 0.003, 14).rotateZ(quarter),
            'plasticLight',
            [side * 0.3665, -drawerH / 2 + 0.050, -0.175],
          ),
        ]),
      ];
    },
    { stepIndex: baseStep + 2 },
  );
}

// ---------------------------------------------------------------------------
// Unpack Layout, Camera Framing & PrepGuide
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

unpack(bottom, [-1.25, bottomT / 2, -0.52]);
unpack(kick, [-1.25, faceT / 2, -0.18], [quarter, 0, 0]);
unpack(sidePanels[0], [-0.30, sideT / 2, -0.45], [0, 0, quarter]);
unpack(sidePanels[1], [-0.30, sideT / 2, 0.10], [0, 0, -quarter]);
for (const [i, b] of braces.entries()) unpack(b, [0.58, 0.019, -0.66 + i * 0.08]);
for (const [i, g] of gripRails.entries()) unpack(g, [0.58, 0.005, -0.34 + i * 0.06]);
unpack(back, [1.46, backT / 2, -0.35], [quarter, 0, 0]);
unpack(top, [-1.25, topT / 2, 0.32]);
for (const [i, d] of list('H').entries()) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  unpack(d, [-0.95 + col * 0.92, drawerH / 2, 0.96 + row * 0.56]);
}

const hwOrder: Fastener[] = ['dowel', 'bolt', 'cam', 'rail', 'rail-screw', 'gusset', 'bracket-screw'];
for (const [i, key] of hwOrder.entries()) {
  const members = list(key);
  if (key === 'rail') {
    for (const [j, r] of members.entries()) {
      unpack(r, [0.50 + (j % 4) * 0.055, 0.010, 0.14 + Math.floor(j / 4) * 0.44]);
    }
    continue;
  }
  const laneX = 0.96 + (i % 3) * 0.24;
  const laneZ = 0.06 + Math.floor(i / 3) * 0.26;
  for (const [j, p] of members.entries()) {
    const x = laneX + (j % 4) * 0.044;
    const z = laneZ + Math.floor(j / 4) * 0.044;
    if (key === 'cam') unpack(p, [x, 0.0065, z]);
    else if (key === 'gusset') unpack(p, [x, 0.030, z]);
    else unpack(p, [x, 0.004, z], [quarter, 0, 0]);
  }
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [inner, bottomT, bottomD];
    case 'B': return [0.794, 0.075, faceT];
    case 'C': return [sideT, sideHeight, shellDepth];
    case 'D': return [inner - 0.014, 0.038, 0.018];
    case 'E': return [inner, 0.010, 0.009];
    case 'F': return [inner, 0.893, backT];
    case 'G': return [width, topT, depth];
    case 'H': return [0.792, drawerH, 0.422];
    default: return p.category === 'rail' ? [0.014, 0.021, 0.39] : [0.045, 0.045, 0.045];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p);
    const m = matrix(stage).multiply(matrix(placement(p)));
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
const sideDown = pose([height / 2, width / 2, 0], [0, 0, quarter]);
const faceDown = pose([0, depth / 2, -height / 2], [quarter, 0, 0]);

const tools: PrepGuide['tools'] = [
  {
    id: 'phillips',
    name: '十字螺丝刀（PH2）',
    iconKind: 'screwdriver',
    required: true,
    workaround: '普通家用 PH2 手动十字螺丝刀即可；拧偏心轮与导轨螺丝时切勿用高速电动起子，避免滑牙。',
  },
  {
    id: 'hammer',
    name: '橡胶槌 / 小木槌',
    iconKind: 'hammer',
    required: true,
    workaround: '可用厚书本或纸板垫住木销端头，再用重物手柄轻敲就位。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '将宜家外箱拆平铺在地板上，可保护仿白色橡木贴面与地板不受划伤。',
  },
];

const checklist: UnpackChecklistItem[] = (Object.keys({ ...boardInfo, ...hardwareInfo }) as ItemKey[]).map((key) => {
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
  floorSpace: '2.8 × 2.0 米空地',
  people: '1–2 人（翻身与合盖厚顶板时建议两人配合）',
  notInBoxNote: '包装不含上墙用膨胀栓与墙钉，务必按墙体材质（砖墙/石膏板/混凝土）另购并用防倾倒角码锚固上墙。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Array<keyof typeof boardInfo>).map((code) => {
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
// 21 Guide Steps (100% aligned with flagshipLocale.ts) & 21 Grouped BuildTasks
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
type Detail = Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'callouts' | 'usesAllenKey'>;

function addGuideStep(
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
  detail: Detail = {},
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

const frontDir: Vec3 = [0.58, 0.34, 1.0];
const rearDir: Vec3 = [-0.58, 0.38, -1.0];
const sideDir: Vec3 = [0.54, 0.72, 1.0];

const dowels = list('dowel');
const botDowelsLeft = dowels.filter((p) => p.id.startsWith('malm-dowel-bot-0'));
const botDowelsRight = dowels.filter((p) => p.id.startsWith('malm-dowel-bot-1'));
const topDowels = dowels.filter((p) => p.id.startsWith('malm-dowel-top'));

const bolts = list('bolt');
const botBoltsLeft = bolts.filter((p) => p.id.startsWith('malm-bolt-bot-0'));
const botBoltsRight = bolts.filter((p) => p.id.startsWith('malm-bolt-bot-1'));
const topBolts = bolts.filter((p) => p.id.startsWith('malm-bolt-top'));

const cams = list('cam');
const gussets = list('gusset');
const bracketScrews = list('bracket-screw');
const rails = list('rail');
const railScrews = list('rail-screw');
const drawers = list('H');

// 0
addGuideStep(
  '摆好底板与齐平踢脚',
  '在铺好保护纸箱的地面放稳 A 底板，将 B 齐平踢脚板前缘与抽屉面基准线对齐。',
  '踢脚板前缘与抽屉面齐平，只在顶部留下细接缝。',
  '撤除底板与齐平踢脚',
  '托住底板并向前退出踢脚板，分开放置保护封边。',
  '将长板平放于纸箱垫上。',
  [bottom, kick],
  [...need([bottom, kick]), tool(2)],
  75,
  upright,
  frontDir,
  { caution: { icon: 'protect', text: '在地面铺好瓦楞纸箱，保护底板与踢脚板前缘饰面' }, callouts: [callout(bottom, 'A'), callout(kick, 'B')] },
);

// 1
addGuideStep(
  '装入左端木销螺杆并对接左侧板',
  '在底板左端敲入两枚木销，在左 C 侧板内面拧入两颗偏心螺杆，随后使背板凹槽朝后靠拢底板。',
  '偏心螺杆拧到肩部贴面即停，木销与背板槽同朝柜内与柜后。',
  '退下左侧板与左端螺杆',
  '松开底部左侧偏心轮后，扶稳左侧板沿木销轴向外退出。',
  '退出后将左侧板平放并旋下螺杆。',
  [...botDowelsLeft, ...botBoltsLeft, sidePanels[0]],
  [...need([sidePanels[0], ...botDowelsLeft, ...botBoltsLeft]), tool(0), tool(1)],
  70,
  upright,
  frontDir,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'cam-bolt', count: 2 },
    loupe: { kind: 'cam-bolt', anchorPos: botBoltsLeft[0].assembledPos, caption: '螺肩紧贴左侧板内面，垂直入牙' },
    callouts: [callout(sidePanels[0], 'C')],
  },
);

// 2
addGuideStep(
  '侧卧放倒，对位右端木销螺杆与右侧板',
  '将半框向左侧卧放倒在软垫上，装好底板右端木销与右侧板底部螺杆后，垂直盖合右 C 侧板。',
  '保持侧板水平下落，使偏心螺杆与木销同步进入底板端孔。',
  '抬离右侧板',
  '松开右侧偏心轮后，双手水平托起右侧板脱离木销。',
  '保持水平起落，防止撬裂端孔。',
  [...botDowelsRight, ...botBoltsRight, sidePanels[1]],
  [...need([sidePanels[1], ...botDowelsRight, ...botBoltsRight]), tool(0), tool(1)],
  65,
  sideDown,
  sideDir,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'dowel', count: 2 },
    callouts: [callout(sidePanels[1], 'C')],
  },
);

// 3
addGuideStep(
  '装入后方三根横向加固条',
  '将三根 D 背部加固横档按自下而上位置卡入两侧板后端，保证背板凹槽保持贯通。',
  '让横档贴住柜背内侧定位点，背板槽保持畅通。',
  '退出三根背部加固条',
  '逐根托住横档并从柜背方向平直退出。',
  '三根横档尺寸一致，可并排捆扎收纳。',
  braces,
  need(braces),
  60,
  sideDown,
  sideDir,
  { callouts: [callout(braces[1], 'D 3×', braces)] },
);

// 4
addGuideStep(
  '装入四条抠手凹槽内隔条',
  '将四条深色橡木 E 隔条分别落入四层抽屉上方的定位线，形成通长隐藏抠手暗槽。',
  '隔条前缘退到抽屉正面后方 19 毫米，留出通长抠手暗槽。',
  '拆下四条抠手内隔条',
  '抽出抽屉后，从前方逐条卸下深色隔条。',
  '注意保护深色饰面避免刮擦。',
  gripRails,
  need(gripRails),
  55,
  sideDown,
  sideDir,
  { callouts: [callout(gripRails[1], 'E 4×', gripRails)] },
);

// 5
addGuideStep(
  '敲入顶缘定位木销并拧入偏心螺杆',
  '在左右侧板顶面敲入四枚定位木销，并在厚顶板底面四角拧入四颗 #118331 偏心螺杆。',
  '沿竖向轻敲三次让木销半截外露，顶板螺杆垂直起牙至肩部贴面。',
  '拔出顶缘木销与螺杆',
  '抬走顶板后，顺轴拔出木销并逆时针旋出顶板偏心螺杆。',
  '紧固的木销可留板内并包住端头。',
  [...topDowels, ...topBolts],
  [...need([...topDowels, ...topBolts]), tool(0), tool(1)],
  50,
  sideDown,
  sideDir,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'dowel', count: 4 },
    loupe: { kind: 'dowel-tap', anchorPos: topDowels[0].assembledPos, caption: '顶缘木销外露约 13 mm' },
  },
);

// 6
addGuideStep(
  '俯卧翻面，沿竖槽滑入薄纤维背板',
  '两人将柜体正面朝下翻放在垫布上，把 F 薄背板两边同时对准侧板内侧凹槽平稳推至底板止口。',
  '从上方把背板两边同时送进竖槽，平推到下方止口。',
  '抽出薄纤维背板',
  '打开顶板后，沿两道竖槽向上平直抽出背板。',
  '薄纤维板较软，搬运时沿长边托稳。',
  [back],
  need([back]),
  46,
  faceDown,
  [0.45, 0.88, 1.0],
  {
    caution: { icon: 'two-people', text: '翻转百厘米高柜体建议两人配合，先校对角线再滑入背板' },
    callouts: [callout(back, 'F')],
  },
);

// 7
addGuideStep(
  '扶正柜体并压合厚实顶板',
  '两人扶起柜身立稳，平抬 G 厚顶板让底面四枚木销与四颗螺杆同时对齐侧板顶孔落下。',
  '平抬顶板，让四枚木销和四颗螺杆同时进入对应定位孔。',
  '平抬卸下顶板',
  '松开上部偏心轮后，两人双手平抬取走厚顶板。',
  '顶板较重，放下时垫好纸箱护角。',
  [top],
  need([top]),
  42,
  upright,
  frontDir,
  {
    caution: { icon: 'two-people', text: 'G 厚顶板跨度 80 cm，请双手对称平压落合' },
    callouts: [callout(top, 'G')],
  },
);

// 8
addGuideStep(
  '锁紧八枚偏心轮并安装防倾倒角码',
  '在底板底面与顶板内侧放入 8 枚偏心轮并顺时针旋半圈锁死，随后在顶板后缘装好左右防倾倒角码。',
  '让偏心轮箭头朝向连接螺杆后顺时针旋 180° 至止位；靠墙摆放时务必选配膨胀栓固定上墙。',
  '解除防倾倒角码并松开偏心轮',
  '先拆除上墙角码与固定螺丝，再逆时针回转 8 枚偏心轮。',
  '所有五金按品类分袋标号保存。',
  [...cams, ...gussets, ...bracketScrews],
  [...need([...cams, ...gussets, ...bracketScrews]), tool(0)],
  36,
  upright,
  frontDir,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'cam-lock', count: 8 },
    loupe: { kind: 'cam-lock', anchorPos: cams[2].assembledPos, caption: '箭头朝向螺杆，半圈锁死接缝' },
    caution: { icon: 'wall', text: '高斗柜使用前须用防倾倒角码上墙固定，防止抽屉全拉时前倾' },
  },
);

// 9..20 (4 drawers × 3 steps each, matching flagshipLocale.ts)
for (const [i, lower] of drawerBottoms.entries()) {
  const layer = i + 1;
  const levelRails = rails.filter((r) => r.id.startsWith(`malm-rail-${i}-`));
  const levelScrews = railScrews.filter((s) => s.id.startsWith(`malm-rail-screw-${i}-`));
  const drawer = drawers[i];
  const minutesBase = 32 - i * 8;

  addGuideStep(
    `摆正第 ${layer} 层两道滚轮导轨`,
    `将第 ${layer} 层左右金属滚轮导轨贴靠侧板内壁，滚轮端朝向柜口，对准预钻安装孔。`,
    '滚轮朝向柜口，左右导轨保持同一水平高度。',
    `取下第 ${layer} 层导轨`,
    '卸下螺丝后，双手从柜内取下左右导轨。',
    '左右导轨可成对标记层号收存。',
    levelRails,
    need(levelRails),
    minutesBase,
    upright,
    frontDir,
  );

  addGuideStep(
    `拧紧第 ${layer} 层导轨锁紧螺丝`,
    `用十字起子将四颗 #100372 导轨螺丝分别拧入第 ${layer} 层左右导轨的前后孔位。`,
    '先让各枚螺丝吃牙，核对导轨水平后再锁紧至沉头齐平。',
    `退出第 ${layer} 层导轨螺丝`,
    '沿侧板法线退出四颗固定螺丝，防止滑轨变形。',
    '小号螺丝集中装入同一密封袋。',
    levelScrews,
    [...need(levelScrews), tool(0)],
    minutesBase - 2,
    upright,
    frontDir,
    {
      usesAllenKey: true,
      hardwareBadge: { iconKind: 'screw', count: 4 },
    },
  );

  addGuideStep(
    `推入第 ${layer} 层无拉手抽屉`,
    `双手托平第 ${layer} 层斜切扣手抽屉，让左右抽屉轨道同时接住柜内滚轮后向后顺畅推入。`,
    '托平抽屉，使两侧轨道同步越过前滚轮再推到底。',
    `抽出第 ${layer} 层抽屉`,
    '清空抽屉后平拉至止挡，略微抬起前端即可脱出滚轮。',
    '叠放抽屉时在斜切扣手面板间垫软纸。',
    [drawer],
    need([drawer]),
    Math.max(1, minutesBase - 5),
    upright,
    frontDir,
    { callouts: [callout(drawer, 'H')] },
  );
  void lower;
}

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// ---------------------------------------------------------------------------
// 21 Grouped BuildTasks (within 16–22 target, grouped runner alignment & screws)
// ---------------------------------------------------------------------------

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
    id: `build-${key}`,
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

// Cabinet frame (13 tasks)
addTask(0, 'malm-base-kick', [bottom, kick], 'snap', '摆好底板与齐平踢脚', '踢脚板前缘与底板对齐，留出顶部细接缝');
addTask(1, 'malm-bot-dowels', [...botDowelsLeft, ...botDowelsRight], 'tap-hammer', '敲入底端四枚定位木销', '沿底板左右端孔轻敲三下，外露约一半长度');
addTask(1, 'malm-fit-left', [sidePanels[0]], 'snap', '对位左柜体侧板', '背板凹槽朝后，对齐底板左端木销');
addTask(1, 'malm-bot-bolts', [...botBoltsLeft, ...botBoltsRight], 'screw', '拧入左右底端四颗偏心螺杆', '垂直拧入左右侧板下端孔，肩部轻触板面');
addTask(2, 'malm-fit-right', [sidePanels[1]], 'snap', '侧卧盖合右柜体侧板', '对准底板右端木销与螺杆，背板槽朝后');
addTask(3, 'malm-fit-braces', braces, 'snap', '装入后方三根横向加固条', '贴住柜背定位线，确保背板凹槽保持畅通');
addTask(4, 'malm-fit-grips', gripRails, 'snap', '装入四条抠手凹槽内隔条', '前缘内退 19 mm，留出隐藏指抠暗槽');
addTask(5, 'malm-tap-top-dowels', topDowels, 'tap-hammer', '敲入顶缘四枚定位木销', '沿左右侧板顶缘孔位轻敲三下，留出定位销');
addTask(5, 'malm-screw-top-bolts', topBolts, 'screw', '拧入顶端四颗偏心螺杆', '垂直拧入顶板下方对应孔位，准备合盖');
addTask(6, 'malm-slide-back', [back], 'slide-track', '俯卧滑入薄纤维背板', '两侧同时送入竖槽，平推到底部止口');
addTask(7, 'malm-fit-top', [top], 'snap', '扶正柜体并压合厚顶板', '对准四枚木销与四颗螺杆同时落平');
addTask(8, 'malm-lock-cams', cams, 'cam-lock', '半圈锁紧八枚偏心轮', '箭头对准螺杆方向，顺时针旋 180° 至卡停');
addTask(8, 'malm-wall-brackets', [...gussets, ...bracketScrews], 'screw', '固定防倾倒上墙角码', '顶板后缘装好左右角码并拧紧固定螺丝');

// Runners & Drawers (8 tasks: 2 runner groups + 2 screw groups + 4 individual slide-track drawers)
addTask(
  9,
  'malm-rails-lower',
  rails.filter((r) => r.id.startsWith('malm-rail-0-') || r.id.startsWith('malm-rail-1-')),
  'snap',
  '摆正第 1–2 层四道滚轮导轨',
  '滚轮全部朝向柜口，对齐侧板预钻安装孔',
);
addTask(
  10,
  'malm-rail-screws-lower',
  railScrews.filter((s) => s.id.startsWith('malm-rail-screw-0-') || s.id.startsWith('malm-rail-screw-1-')),
  'screw',
  '拧紧第 1–2 层八颗导轨螺丝',
  '先让螺丝吃牙，检查左右导轨同高后再锁紧',
);
addTask(
  15,
  'malm-rails-upper',
  rails.filter((r) => r.id.startsWith('malm-rail-2-') || r.id.startsWith('malm-rail-3-')),
  'snap',
  '摆正第 3–4 层四道滚轮导轨',
  '滚轮朝前对齐上两层安装孔，左右保持平行',
);
addTask(
  16,
  'malm-rail-screws-upper',
  railScrews.filter((s) => s.id.startsWith('malm-rail-screw-2-') || s.id.startsWith('malm-rail-screw-3-')),
  'screw',
  '拧紧第 3–4 层八颗导轨螺丝',
  '螺丝头与导轨槽齐平，避免刮擦抽屉滑轮',
);
for (const [i, drawer] of drawers.entries()) {
  addTask(
    11 + i * 3,
    `malm-drawer-${i}`,
    [drawer],
    'slide-track',
    `推入第 ${i + 1} 层斜切扣手抽屉`,
    '双手托平，让两侧抽轨同步接住前滚轮向后推进',
  );
}

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.34, 1.0]);

export const malmModel: FurnitureModelDefinition = {
  meta: {
    id: 'malm',
    series: 'MALM',
    cnName: '马尔姆 四斗抽屉柜',
    articleNumber: '903.546.62',
    subtitle: '仿白色橡木 · 四只斜切扣手抽屉与滚轮导轨',
    category: 'storage',
    categoryLabel: '储物',
    dimensions: '80 × 48 × 100 cm',
    materialSummary: '仿白色橡木贴面、浅色桦木底、实木销与金属滚轮轨道',
    difficulty: '进阶',
    estimatedMinutes: 75,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '沿四条细缝找出斜切扣手，搭配实木木销、偏心锁扣与防倾倒角码，稳固滑入四只满宽抽屉。',
    swatchHex: '#D3B692',
    floorRingRadius: 0.62,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [1.46, 1.22, 1.96],
    heroCameraTarget: [0, 0.48, 0.02],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/malm-ma-er-mu-si-dou-chou-ti-gui-bai-se-xiang-mu-tie-mian-90354662/',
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
