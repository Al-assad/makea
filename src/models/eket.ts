import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPanelGeometry, rectangularOutline } from './lack';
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

const sides = [-1, 1] as const;
type Sign = typeof sides[number];
type Piece = { geometry: THREE.BufferGeometry; position: Vec3; rotation?: Vec3; surface: StudioSurfaceKey };
type Entry = { spec: PartSpec; build: (palette: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

// Core EKET dimensions (35 × 35 × 35 cm cube body + 10 mm leveling feet)
const width = 0.350;
const halfW = width / 2; // 0.175 m
const thickness = 0.018;
const halfT = thickness / 2; // 0.009 m
const footH = 0.010;
const sideHeight = width - 2 * thickness; // 0.314 m
const sideCenter = halfW - halfT; // 0.166 m
const bodyCenter = footH + halfW; // 0.185 m
const lowerSeam = footH + thickness; // 0.028 m
const upperSeam = lowerSeam + sideHeight; // 0.342 m

const backThickness = 0.004;
const backZ = -0.154;
const grooveW = 0.005;
const grooveD = 0.0055;
const backSize = sideHeight + 0.010;
const pinZs = [-0.095, 0.095] as const;
const footCoords = [
  { key: 'fl', zh: '左前', en: 'Front left', x: -0.148, z: 0.148 },
  { key: 'fr', zh: '右前', en: 'Front right', x: 0.148, z: 0.148 },
  { key: 'bl', zh: '左后', en: 'Back left', x: -0.148, z: -0.148 },
  { key: 'br', zh: '右后', en: 'Back right', x: 0.148, z: -0.148 },
] as const;

type Code = 'A' | 'B' | 'C' | 'D' | 'E';
type HardwareKey = 'foot' | 'pin' | 'gusset' | 'bracket-screw';
type ItemKey = Code | HardwareKey;

const boardInfo = {
  A: ['45° 斜切底板', '35 × 35 × 1.8 cm', 'panel'],
  B: ['45° 斜切左侧板', '35 × 35 × 1.8 cm', 'panel'],
  C: ['45° 斜切右侧板', '35 × 35 × 1.8 cm', 'panel'],
  D: ['滑入式白色背板', '32.4 × 32.4 × 0.4 cm', 'back-panel'],
  E: ['45° 斜切顶板', '35 × 35 × 1.8 cm', 'panel'],
} satisfies Catalogue;

const hardwareInfo = {
  foot: ['底部可调支撑脚', 'Ø 26 × 10 mm', 'foot'],
  pin: ['45° 楔形定位卡扣', 'Ø 8.6 × 24 mm', 'dowel'],
  gusset: ['防倾倒 L 型挂件', '28 × 26 × 18 mm', 'wall-bracket'],
  'bracket-screw': ['挂件内六角螺丝', 'M4 × 12 mm', 'screw'],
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

function board(size: Vec3, surface: StudioSurfaceKey, position: Vec3 = zero, bevel = 0.0005): Piece {
  return piece(createBeveledBoard(...size, 0.0014, bevel), surface, position);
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
// 3D Geometry Builders (45° Mitered Panels + Dado Grooves + Wedge Dowels)
// ---------------------------------------------------------------------------

/** Canonical 350 × 350 × 18 mm board with 45° mitered left/right edges and rear dado groove on +Y inner face */
function buildMiteredPanel(withFootSockets = false): Piece[] {
  const innerHalf = halfW - thickness; // 0.157 m
  const zBack0 = -halfW;
  const zGroove0 = backZ - grooveW / 2;
  const zGroove1 = backZ + grooveW / 2;
  const zFront = halfW;

  const makeSlice = (topY: number, z0: number, z1: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfW, -halfT);
    shape.lineTo(halfW, -halfT);
    shape.lineTo(halfW - (topY + halfT), topY);
    shape.lineTo(-halfW + (topY + halfT), topY);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false });
    geo.translate(0, 0, z0);
    return geo;
  };

  const rearSlice = makeSlice(halfT, zBack0, zGroove0);
  const grooveSlice = makeSlice(halfT - grooveD, zGroove0, zGroove1);
  const frontSlice = makeSlice(halfT, zGroove1, zFront);
  const merged = mergeGeometries([rearSlice, grooveSlice, frontSlice]);
  rearSlice.dispose();
  grooveSlice.dispose();
  frontSlice.dispose();

  const pieces: Piece[] = [piece(merged, 'matteSage')];

  // Recessed wedge-dowel sockets on both 45° mitered faces at z = ±0.095
  for (const side of sides) {
    for (const pz of pinZs) {
      pieces.push(
        piece(
          new THREE.CylinderGeometry(0.0044, 0.0044, 0.0012, 16),
          'socket',
          [side * (innerHalf + halfT), 0, pz],
          [0, 0, side * (quarter / 2)],
        ),
      );
    }
  }

  // Bottom T-nut sockets for the 4 leveling feet
  if (withFootSockets) {
    for (const fc of footCoords) {
      pieces.push(
        piece(
          new THREE.CylinderGeometry(0.0052, 0.0052, 0.0015, 14),
          'socket',
          [fc.x, -halfT + 0.0004, fc.z],
        ),
      );
    }
  }

  return pieces;
}

/** Adjustable EKET leveling foot: rubber pad + hex adjuster + threaded M6 steel stem */
function buildLevelingFoot(): Piece[] {
  const padGeo = new THREE.CylinderGeometry(0.013, 0.0115, 0.005, 24);
  const hexGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.0035, 6);
  const stemGeo = new THREE.CylinderGeometry(0.0034, 0.0034, 0.009, 12);
  return [
    piece(padGeo, 'rubber', [0, -footH / 2 + 0.0025, 0]),
    piece(hexGeo, 'plasticLight', [0, 0.0018, 0]),
    piece(stemGeo, 'metal', [0, 0.0065, 0]),
  ];
}

/** Iconic IKEA #139434 grooved tapered wedge dowel */
function buildWedgePin(palette: StudioMaterialPalette, id: string): BuiltPartObject {
  const pin = createDowelGroup(palette.plasticLight, palette.edge, 0.024, 0.0043);
  pin.group.scale.x = 0.84;
  const geometry = pin.meshes[0].geometry;
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const taper = y > 0 ? 0.72 : y < -0.005 ? 0.92 : 1.04;
    position.setX(i, position.getX(i) * taper);
    position.setZ(i, position.getZ(i) * taper);
  }
  geometry.computeVertexNormals();
  pin.edges[0].geometry.dispose();
  pin.edges[0].geometry = new THREE.EdgesGeometry(geometry, 30);

  // Center locking collar ring
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0049, 0.0049, 0.0022, 16),
    palette.plasticLight.clone(),
  );
  collar.castShadow = true;
  pin.group.add(collar);
  pin.meshes.push(collar);

  return finalizeBuiltPart(id, pin, false, true);
}

/** Anti-tip L-shaped steel wall bracket */
function buildWallBracket(): Piece[] {
  const t = 0.002;
  const leaf = (w: number, h: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, -h / 2);
    s.lineTo(w / 2, -h / 2);
    s.lineTo(w / 2, h / 2);
    s.lineTo(-w / 2, h / 2);
    s.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, r, 0, Math.PI * 2, true);
    s.holes.push(hole);
    return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 });
  };
  const topLeaf = leaf(0.018, 0.028, 0.0024).rotateX(quarter).translate(0, 0, 0.014);
  const wallLeaf = leaf(0.018, 0.026, 0.0034).translate(0, -0.013, 0);
  const merged = mergeGeometries([topLeaf, wallLeaf]);
  topLeaf.dispose();
  wallLeaf.dispose();
  return [piece(merged, 'steel')];
}

// ---------------------------------------------------------------------------
// Register All Parts
// ---------------------------------------------------------------------------

const feet = footCoords.map(({ key, zh, en, x, z }, i) =>
  register(
    'foot',
    `eket-foot-${key}`,
    `${zh}底部调节脚`,
    `${en} leveling foot`,
    'hardware',
    [0.026, footH, 0.026],
    '钢制螺杆 · 深灰橡胶脚垫',
    [x, footH / 2, z],
    [0, -0.06, 0],
    [Math.sign(x) * 0.06, -0.04, Math.sign(z) * 0.06],
    buildLevelingFoot,
    {
      screwAxis: 'y',
      ikeaCode: '#139430',
      stepIndex: 0,
      unpackPos: [-0.46 + (i % 2) * 0.065, footH / 2, 0.36 + Math.floor(i / 2) * 0.065],
      unpackRot: zero,
    },
  ),
);

const bottom = register(
  'A',
  'eket-bottom',
  '45° 斜切底板',
  'Bottom panel',
  'panel',
  [width, thickness, width],
  '浅灰绿饰面板',
  [0, footH + halfT, 0],
  [0, 0.095, 0],
  [0, -0.02, 0],
  () => buildMiteredPanel(true),
  {
    stepIndex: 0,
    ikeaCode: '#100701',
    buildRotateAxis: 'x',
    buildRotationSteps: 2,
    unpackPos: [-0.46, halfT, -0.24],
    unpackRot: zero,
  },
);

const lowerPins = sides.flatMap((side, sIdx) =>
  pinZs.map((pz, zIdx) =>
    register(
      'pin',
      `eket-pin-bottom-${side < 0 ? 'left' : 'right'}-${zIdx}`,
      `${side < 0 ? '左' : '右'}下 45° 楔形卡扣 ${zIdx + 1}`,
      `Lower ${side < 0 ? 'left' : 'right'} wedge pin`,
      'hardware',
      [0.009, 0.024, 0.009],
      '浅色工程塑料',
      [side * sideCenter, lowerSeam - halfT, pz],
      [-side * 0.045, 0.045, 0],
      [side * 0.08, 0.03, Math.sign(pz) * 0.04],
      (p) => buildWedgePin(p, `eket-pin-bottom-${side < 0 ? 'left' : 'right'}-${zIdx}`),
      {
        rotation: [0, 0, side * (quarter / 2)],
        ikeaCode: '#139434',
        stepIndex: 1,
        isDowel: true,
        unpackPos: [-0.24 + sIdx * 0.055, 0.0045, 0.36 + zIdx * 0.052],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const sidePanels = sides.map((side, i) =>
  register(
    side < 0 ? 'B' : 'C',
    side < 0 ? 'eket-left' : 'eket-right',
    side < 0 ? '45° 斜切左侧板' : '45° 斜切右侧板',
    `${side < 0 ? 'Left' : 'Right'} side panel`,
    'panel',
    [thickness, width, width],
    '浅灰绿饰面板',
    [side * sideCenter, bodyCenter, 0],
    [side * 0.085, 0.06, 0],
    [side * 0.16, 0.05, 0],
    () => buildMiteredPanel(false),
    {
      rotation: [0, 0, side * quarter],
      stepIndex: 2,
      ikeaCode: '#100702',
      buildRotateAxis: 'y',
      buildRotationSteps: 2,
      unpackPos: [side < 0 ? -0.02 : 0.42, halfT, -0.24],
      unpackRot: zero,
    },
  ),
);

const backPanel = register(
  'D',
  'eket-back',
  '滑入式白色背板',
  'Slide-in back panel',
  'panel',
  [backSize, backSize, backThickness],
  '哑光白纤维板',
  [0, bodyCenter, backZ],
  [0, 0.28, 0],
  [0, 0.09, -0.17],
  () => [piece(createPanelGeometry(rectangularOutline(backSize, backThickness), backSize), 'matteWhite')],
  {
    stepIndex: 3,
    ikeaCode: '#100704',
    buildRotateAxis: 'x',
    buildRotationSteps: 1,
    unpackPos: [0.84, backThickness / 2, -0.24],
    unpackRot: [quarter, 0, 0],
  },
);

const upperPins = sides.flatMap((side, sIdx) =>
  pinZs.map((pz, zIdx) =>
    register(
      'pin',
      `eket-pin-top-${side < 0 ? 'left' : 'right'}-${zIdx}`,
      `${side < 0 ? '左' : '右'}上 45° 楔形卡扣 ${zIdx + 1}`,
      `Upper ${side < 0 ? 'left' : 'right'} wedge pin`,
      'hardware',
      [0.009, 0.024, 0.009],
      '浅色工程塑料',
      [side * sideCenter, upperSeam + halfT, pz],
      [-side * 0.045, 0.045, 0],
      [side * 0.08, 0.12, Math.sign(pz) * 0.04],
      (p) => buildWedgePin(p, `eket-pin-top-${side < 0 ? 'left' : 'right'}-${zIdx}`),
      {
        rotation: [0, 0, -side * (quarter / 2)],
        ikeaCode: '#139434',
        stepIndex: 4,
        isDowel: true,
        unpackPos: [-0.08 + sIdx * 0.055, 0.0045, 0.36 + zIdx * 0.052],
        unpackRot: [quarter, 0, 0],
      },
    ),
  ),
);

const topPanel = register(
  'E',
  'eket-top',
  '45° 斜切顶板',
  'Top panel',
  'panel',
  [width, thickness, width],
  '浅灰绿饰面板',
  [0, upperSeam + halfT, 0],
  [0, 0.11, 0],
  [0, 0.17, 0],
  () => buildMiteredPanel(false),
  {
    rotation: [0, 0, halfTurn],
    stepIndex: 5,
    ikeaCode: '#100703',
    buildRotateAxis: 'x',
    buildRotationSteps: 2,
    unpackPos: [0.42, halfT, 0.22],
    unpackRot: zero,
  },
);

const brackets = sides.map((side, i) =>
  register(
    'gusset',
    `eket-gusset-${i}`,
    `${side < 0 ? '左' : '右'}防倾倒 L 型挂件`,
    `${side < 0 ? 'Left' : 'Right'} anti-tip wall bracket`,
    'hardware',
    [0.018, 0.028, 0.028],
    '镀锌钢',
    [side * 0.128, upperSeam - 0.002, backZ + 0.005],
    [0, -0.05, 0.04],
    [side * 0.06, 0.13, -0.10],
    buildWallBracket,
    {
      ikeaCode: '#100708',
      stepIndex: 5,
      unpackPos: [0.10 + i * 0.06, 0.026, 0.36],
      unpackRot: zero,
    },
  ),
);

const bracketScrews = sides.map((side, i) =>
  register(
    'bracket-screw',
    `eket-bracket-screw-${i}`,
    '挂件固定螺丝',
    'Bracket fixing screw',
    'hardware',
    [0.009, 0.014, 0.009],
    '镀锌钢',
    [side * 0.128, upperSeam - 0.005, backZ + 0.019],
    [0, -0.055, 0],
    [side * 0.06, 0.10, -0.10],
    ({ metal, socket, edge }) => {
      const s = createHexScrewGroup(0.012, metal, socket, edge, 0.0042);
      s.meshes.slice(-4).forEach((ring, k) => {
        ring.position.y = 0.005 + k * 0.0022;
      });
      return s;
    },
    {
      screwAxis: 'y',
      ikeaCode: '#100709',
      stepIndex: 5,
      unpackPos: [0.24 + i * 0.045, 0.0042, 0.46],
      unpackRot: [quarter, 0, 0],
    },
  ),
);

// ---------------------------------------------------------------------------
// Camera Framing & Prep Guide
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);

function pose(pos: Vec3, rot: Vec3 = zero): PartPose {
  return { pos, rot };
}

function assembled(p: PartSpec) {
  return pose(p.assembledPos, p.assembledRot);
}

function matrix(p: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A':
    case 'B':
    case 'C':
    case 'E': return [width, thickness, width];
    case 'D': return [backSize, backSize, backThickness];
    default: return [0.035, 0.035, 0.035];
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

const tools: PrepGuide['tools'] = [
  {
    id: 'hammer',
    name: '橡胶槌 / 软垫敲击物',
    iconKind: 'hammer',
    required: false,
    workaround: '45° 楔形卡扣可用掌心直接按入；合缝若略紧，垫厚毛巾用橡胶槌轻拍 45° 边棱即可咬合。',
  },
  {
    id: 'allen-key',
    name: '4 mm 内六角扳手 / 十字起子',
    iconKind: 'allen-key',
    required: true,
    workaround: '用于拧紧顶部防倾倒挂件固定螺丝，也可用家用手动螺丝刀代替。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '45° 斜切锋利角边在翻转时容易磕伤，拆平纸箱垫底能完好护住浅灰绿饰面。',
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
  floorSpace: '1.5 × 1.1 米桌面或地板空地',
  people: '1 人即可轻松完成',
  notInBoxNote: '如将 EKET 靠墙放置或叠放多格，请自备与墙体材质匹配的膨胀栓通过防倾倒挂件上墙固定。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Code[]).map((code) => {
    const ps = list(code);
    const p = ps[0];
    const pos = [...p.unpackPos!] as Vec3;
    pos[1] += 0.04;
    return {
      id: code,
      text: ps.length > 1 ? `${code} ${ps.length}×` : code,
      pos,
      partIds: ids(ps),
    };
  }),
};

// ---------------------------------------------------------------------------
// Step-by-step Guide (6 steps matching flagshipLocale.ts) & 14 Build Tasks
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
  const camDir: Vec3 = options.cameraDir ?? [0.68, 0.56, 1.0];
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

// Step 0: 4 adjustable feet + 45° mitered bottom panel
addStep(
  [
    '调平底部四只支撑脚并安放底板',
    '在垫纸箱的工作面上摆好 4 只底部调节脚，再将 A 45° 斜切底板（背板槽朝上、靠后）稳稳扣入四角螺杆。',
    '先核对 4 只脚的六角调节环高度一致，背板凹槽务必留在后缘。',
    '移开底板并收好四只调节脚',
    '拆空方格后平抬起底板放在软垫上，旋下 4 只调节脚装入五金袋。',
    '注意保护底板四周 45° 尖角，避免碰撞缺口。',
  ],
  [...feet, bottom],
  [...need([...feet, bottom]), tool(2)],
  15,
  {
    hardwareBadge: { iconKind: 'foot', count: 4 },
    caution: { icon: 'protect', text: '在桌面或地面铺好软垫纸板，保护 45° 斜切边角' },
    callouts: [callout(bottom, 'A')],
    cameraDir: [0.64, 0.72, 1.0],
  },
);
addTask(0, 'eket-feet-front', feet.slice(0, 2), 'screw', '旋入前侧两只底部调节脚', '对齐底板前侧两孔并调平至 10 mm 高度');
addTask(0, 'eket-feet-rear', feet.slice(2, 4), 'screw', '旋入后侧两只底部调节脚', '保持四只脚垫水平一致，橡胶面贴地');
addTask(0, 'eket-fit-bottom', [bottom], 'snap', '定向安放 45° 斜切底板', '旋转 180° 使背板凹槽朝上且位于后缘');

// Step 1: Lower 4 wedge pins
addStep(
  [
    '卡入底部四枚 45° 楔形定位卡扣',
    '在底板左右两道 45° 斜切面上，垂直压入前后共 4 枚 #139434 楔形卡扣。',
    '卡扣中间限位环贴紧斜切面即可，另一半外露楔头用来直接咬合侧板。',
    '拔出底部楔形卡扣',
    '沿 45° 法线方向拔出松动的楔形卡扣，卡紧的可留在斜面上用气泡膜包护。',
    '切勿横向掰断塑料楔形翼片。',
  ],
  lowerPins,
  need(lowerPins),
  12,
  {
    hardwareBadge: { iconKind: 'dowel', count: 4 },
    loupe: { kind: 'dowel-tap', anchorPos: lowerPins[0].assembledPos, caption: '垂直斜切面压入，中间限位环贴边' },
    cameraDir: [0.62, 0.75, 1.0],
  },
);
addTask(1, 'eket-lower-pins-left', lowerPins.slice(0, 2), 'click-latch', '卡入左下角两枚楔形卡扣', '垂直压入底板左侧 45° 斜边前后两孔');
addTask(1, 'eket-lower-pins-right', lowerPins.slice(2, 4), 'click-latch', '卡入右下角两枚楔形卡扣', '垂直压入底板右侧 45° 斜边前后两孔');

// Step 2: Left & Right 45° mitered side panels
addStep(
  [
    '扣合左右两块 45° 斜切侧板',
    '让 B 左侧板与 C 右侧板的背板凹槽朝内、靠后，顺着底板左右两端的楔形卡扣压紧 45° 接缝。',
    '用手摸一下底角接缝，两侧斜切边应严丝合缝且两道后槽处于同一垂直面。',
    '分离左右侧板',
    '先脱开顶部与背板，再双手托住侧板沿 45° 倾斜角向上提起脱离楔形卡扣。',
    '切勿单手强行外掰，以免撕裂楔形榫槽。',
  ],
  sidePanels,
  need(sidePanels),
  9,
  {
    caution: { icon: 'align', text: '确认左右两道背板凹槽均靠后且面对面齐平，背板才能顺利滑入' },
    callouts: [
      callout(sidePanels[0], 'B'),
      callout(sidePanels[1], 'C'),
    ],
    cameraDir: [0.68, 0.56, 1.0],
  },
);
addTask(2, 'eket-fit-left', [sidePanels[0]], 'snap', '扣入 45° 斜切左侧板', '使背板凹槽朝向柜内后侧，对准左下楔扣压紧');
addTask(2, 'eket-fit-right', [sidePanels[1]], 'snap', '扣入 45° 斜切右侧板', '使左右凹槽相对成线，对准右下楔扣压紧');

// Step 3: Slide in white back panel
addStep(
  [
    '沿两侧凹槽滑入白色背板',
    '双手托住 D 哑光白背板左右边缘，同时送入两侧板的后方滑槽并匀速推到底板凹槽。',
    '推到底后背板上沿应与两侧板顶缘齐平，确保方块端正不菱形偏移。',
    '沿滑槽抽出背板',
    '打开顶板后，捏住背板上缘两端均匀向上抽出，切勿单侧斜拉。',
    '薄纤维板单独平放收纳，防折弯。',
  ],
  [backPanel],
  need([backPanel]),
  6,
  {
    callouts: [callout(backPanel, 'D')],
    cameraDir: [0.65, 0.70, 1.0],
  },
);
addTask(3, 'eket-slide-back', [backPanel], 'slide-track', '沿两侧凹槽滑入白色背板', '转正方向后左右同步下滑至底槽止位');

// Step 4: Upper 4 wedge pins (tap-hammer)
addStep(
  [
    '压入顶部四枚 45° 楔形卡扣',
    '在左右侧板顶端两道 45° 斜切面上，分别轻敲压入前后共 4 枚 #139434 楔形卡扣。',
    '四枚外露楔头高度保持一致，下一步盖合顶板时才能同步咬死四角。',
    '取下顶部楔形卡扣',
    '揭开顶板后，沿 45° 斜面法线方向轻拔顶部四枚楔形卡扣并分袋收存。',
    '过紧可留原孔加保护套。',
  ],
  upperPins,
  [...need(upperPins), tool(0)],
  4,
  {
    hardwareBadge: { iconKind: 'dowel', count: 4 },
    loupe: { kind: 'dowel-tap', anchorPos: upperPins[0].assembledPos, caption: '轻敲压入顶部斜切孔，留出等高楔头' },
    cameraDir: [0.66, 0.76, 1.0],
  },
);
addTask(4, 'eket-upper-pins-left', upperPins.slice(0, 2), 'tap-hammer', '轻敲压入左上角两枚楔形卡扣', '轻敲三次至限位环贴住左侧板斜边');
addTask(4, 'eket-upper-pins-right', upperPins.slice(2, 4), 'tap-hammer', '轻敲压入右上角两枚楔形卡扣', '保持前后四枚楔头外露一致');

// Step 5: Close mitered top panel + install anti-tip brackets & screws
addStep(
  [
    '合盖顶板并装好防倾倒挂件',
    '让 E 顶板斜切面与背板槽口向下扣住背板上沿，均匀下压咬死四枚楔扣；再在柜内顶角装好左右防倾倒挂件并拧紧固定螺丝。',
    '合盖后轻压顶板四角检查 45° 斜接缝是否贴合；靠墙摆放时务必通过防倾倒挂件锁墙。',
    '卸下防倾倒挂件与顶板',
    '先解除墙面锚固并旋出柜内两颗挂件螺丝，再双手抓紧顶板左右缘垂直轻晃上提脱开楔扣。',
    '45° 斜切边缘脆弱，拆下后单独垫纸平放。',
  ],
  [topPanel, ...brackets, ...bracketScrews],
  [...need([topPanel, ...brackets, ...bracketScrews]), tool(1)],
  1,
  {
    usesAllenKey: true,
    hardwareBadge: { iconKind: 'wall-bracket', count: 2 },
    loupe: { kind: 'wall-bracket', anchorPos: brackets[0].assembledPos, caption: '防倾倒挂件顶叶贴紧顶板内面并拧紧螺丝' },
    caution: { icon: 'wall', text: '如叠放或高置使用，请配合墙体膨胀栓将防倾倒挂件固定在墙面' },
    callouts: [callout(topPanel, 'E')],
    cameraDir: [0.68, 0.56, 1.0],
  },
);
addTask(5, 'eket-fit-top', [topPanel], 'snap', '合盖 45° 斜切顶板', '背槽朝下对准背板上缘，均匀下压咬合楔扣');
addTask(5, 'eket-fit-gusset-left', [brackets[0]], 'snap', '放入左防倾倒 L 型挂件', '贴紧柜内左上后角顶板下缘', false);
addTask(5, 'eket-fit-gusset-right', [brackets[1]], 'snap', '放入右防倾倒 L 型挂件', '贴紧柜内右上后角顶板下缘', false);
addTask(5, 'eket-screw-brackets', bracketScrews, 'screw', '拧紧防倾倒挂件固定螺丝', '长按用内六角扳手将左右挂件固定在顶板内侧');

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

const frontView = frame(parts, assembled, upright, [0.64, 0.45, 1.0]);

export const eketModel: FurnitureModelDefinition = {
  meta: {
    id: 'eket',
    series: 'EKET',
    cnName: '埃克特 立方体储物柜',
    articleNumber: '703.346.04',
    subtitle: '浅灰绿 · 45° 斜切楔形榫槽 · 防倾倒挂件',
    category: 'storage',
    categoryLabel: '储物柜',
    dimensions: '35 × 35 × 35 cm（柜身）',
    materialSummary: '浅灰绿 45° 斜切饰面、白色背板、8 枚楔形卡扣、调节脚与防倾倒挂件',
    difficulty: '适中',
    estimatedMinutes: 15,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '四块 45° 斜切围板以楔形卡扣免钉咬合，滑入式白色背板收口，配有可调底脚与防倾倒挂件。',
    swatchHex: '#C5D2C5',
    floorRingRadius: 0.33,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [0.63, 0.52, 0.83],
    heroCameraTarget: [0, 0.183, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/eket-ai-ke-te-gui-zi-qian-hui-lv-70334604/',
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
