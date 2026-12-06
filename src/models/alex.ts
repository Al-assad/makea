import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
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

const signs = [-1, 1] as const;
type Sign = typeof signs[number];

// Core ALEX 5-drawer dimensions (36 × 58 × 70 cm)
const W = 0.360;
const D = 0.580;
const H = 0.700;
const panelT = 0.016;
const halfT = panelT / 2;
const bay = W - 2 * panelT; // 0.328 m
const sideX = (W - panelT) / 2; // 0.172 m
const sideH = H - 2 * panelT; // 0.668 m
const front = D / 2; // 0.290 m

const backT = 0.005;
const backZ = -front + 0.014; // -0.276 m
const grooveHalf = 0.0029;
const grooveDepth = 0.005;
const backW = bay + 2 * 0.004;

const dowelZs = [-0.185, 0.185] as const;
const boltZs = [-0.105, 0.105] as const;
const camInsetY = 0.0235;
const runnerLength = 0.450;
const runnerZ = 0.006;
const runnerScrewZs = [-0.175, 0.175] as const;
const runnerRelY = 0.026;

const drawers = [0.139, 0.139, 0.139, 0.112, 0.112].map((h, index, heights) => {
  const lower = panelT + 0.005 + heights.slice(0, index).reduce((sum, prev) => sum + prev + 0.0045, 0);
  return { id: `alex-drawer-${index + 1}`, index, h, lower, y: lower + h / 2 };
});

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
type Fastener = 'dowel' | 'bolt' | 'cam' | 'runner' | 'runner-screw' | 'pad' | 'gusset' | 'bracket-screw';
type ItemKey = Code | Fastener;

const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3; rotation?: Vec3 };
type Entry = { spec: PartSpec; make: (p: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const boardInfo = {
  A: ['柜体底板', '36 × 58 × 1.6 cm', 'panel-wide'],
  B: ['带背板凹槽侧板', '66.8 × 58 × 1.6 cm', 'panel-tall'],
  C: ['薄纤维背板', '33.6 × 66.8 × 0.5 cm', 'back-panel'],
  D: ['柜体顶板', '36 × 58 × 1.6 cm', 'panel-wide'],
  E: ['弧形扣手深抽屉', '32.4 × 53.2 × 13.9 cm', 'panel'],
  F: ['弧形扣手浅抽屉', '32.4 × 53.2 × 11.2 cm', 'panel'],
} satisfies Catalogue;

const hardwareInfo = {
  dowel: ['定位木销', '8 × 30 mm', 'dowel'],
  bolt: ['偏心螺杆', '34 mm', 'cam-bolt'],
  cam: ['偏心轮锁扣', 'Ø 13.6 mm', 'cam-lock'],
  runner: ['金属滚轮滑轨', '450 mm', 'rail-pair'],
  'runner-screw': ['滑轨固定螺丝', '3.5 × 12 mm', 'screw'],
  pad: ['底部防滑脚垫', 'Ø 18 × 2 mm', 'foot'],
  gusset: ['防倾倒上墙角码', '30 × 30 × 18 mm', 'wall-bracket'],
  'bracket-screw': ['角码固定螺丝', '3.5 × 14 mm', 'screw'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();
const holes = new Map<string, PanelBore[]>();

function register(
  key: ItemKey,
  id: string,
  name: string,
  enName: string,
  pos: Vec3,
  rot: Vec3,
  step: number,
  make: (p: StudioMaterialPalette, id: string) => BuiltPartObject,
  extra: Partial<PartSpec> = {},
): PartSpec {
  const isBoard = key in boardInfo;
  const [, detail, icon] = isBoard ? boardInfo[key as Code] : hardwareInfo[key as Fastener];
  const isPureHardware = !isBoard && key !== 'runner';
  const spec: PartSpec = {
    id,
    name,
    enName,
    category: isBoard ? 'panel' : key === 'runner' ? 'rail' : 'hardware',
    material: isBoard
      ? key === 'C'
        ? '纤维板'
        : key === 'E' || key === 'F'
          ? '暖灰前板 · 白色侧帮 · 金属导轨'
          : '暖灰饰面板'
      : key === 'dowel'
        ? '实木'
        : key === 'pad'
          ? '防滑橡胶垫'
          : key === 'runner'
            ? '镀锌钢 · 尼龙滚轮'
            : '镀锌钢',
    dimensions: detail,
    specDetail: detail,
    partCode: isBoard ? key : undefined,
    iconKind: icon,
    stepIndex: step,
    assembledPos: pos,
    assembledRot: rot,
    approachOffset: [0, 0.08, 0],
    explodeOffset: [0, 0.12, 0],
    trayGroup: isPureHardware ? `alex-${key}` : undefined,
    tip: '',
    disassembleTip: '',
    ...extra,
  };
  entries.push({ spec, make: (p) => make(p, id) });
  const list = groups.get(key) ?? [];
  list.push(spec);
  groups.set(key, list);
  return spec;
}

function buildComposite(
  id: string,
  pieces: Piece[],
  p: StudioMaterialPalette,
  isWood: boolean,
  isDowel = false,
): BuiltPartObject {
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

function boardPart(
  key: Code,
  id: string,
  name: string,
  enName: string,
  pos: Vec3,
  step: number,
  buildGeo: (bores: PanelBore[]) => THREE.BufferGeometry,
  extra: Partial<PartSpec> = {},
): PartSpec {
  const bores: PanelBore[] = [];
  const surface: StudioSurfaceKey = key === 'C' ? 'birchLight' : 'matteWarmGrey';
  const spec = register(
    key,
    id,
    name,
    enName,
    pos,
    zero,
    step,
    (p, pid) => buildPanelPart(pid, buildGeo(bores), p[surface], p.edge),
    extra,
  );
  holes.set(spec.id, bores);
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
  const z1 = backZ - grooveHalf;
  const z2 = backZ + grooveHalf;
  const pts: [number, number][] = [
    [-halfT, -front],
    [halfT, -front],
    [halfT, z1],
    [halfT - grooveDepth, z1],
    [halfT - grooveDepth, z2],
    [halfT, z2],
    [halfT, front],
    [-halfT, front],
  ];
  return inward === 1 ? pts : pts.map(([x, z]): [number, number] => [-x, z]).reverse();
}

function drawerFaceGeometry(h: number): THREE.BufferGeometry {
  const half = 0.162;
  const bottom = -h / 2;
  const top = h / 2;
  const profile = new THREE.Shape();
  profile.moveTo(-half, bottom);
  profile.lineTo(half, bottom);
  profile.lineTo(half, top);
  profile.lineTo(0.096, top);
  profile.bezierCurveTo(0.072, top, 0.074, top - 0.022, 0.049, top - 0.022);
  profile.lineTo(-0.049, top - 0.022);
  profile.bezierCurveTo(-0.074, top - 0.022, -0.072, top, -0.096, top);
  profile.lineTo(-half, top);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: panelT, bevelEnabled: false, curveSegments: 18 });
  geometry.translate(0, 0, front - panelT);
  return geometry;
}

// ---------------------------------------------------------------------------
// Register Cabinet Panels
// ---------------------------------------------------------------------------

const bottomPanel = boardPart(
  'A',
  'alex-bottom',
  '柜体底板',
  'Cabinet bottom',
  [0, halfT, 0],
  0,
  (bores) => createPanelGeometry(rectangularOutline(W, D), panelT, bores),
  {
    approachOffset: [0, 0, -0.10],
    explodeOffset: [0, -0.15, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
  },
);

const sidePanels = signs.map((side, i) =>
  boardPart(
    'B',
    i === 0 ? 'alex-left' : 'alex-right',
    i === 0 ? '左侧板（带背板槽）' : '右侧板（带背板槽）',
    i === 0 ? 'Left side panel' : 'Right side panel',
    [side * sideX, H / 2, 0],
    0,
    (bores) => createPanelGeometry(sideOutlineWithGroove(-side as Sign), sideH, bores),
    {
      approachOffset: [side * 0.14, 0, 0],
      explodeOffset: [side * 0.22, 0, 0],
      buildRotationSteps: i === 0 ? 2 : 0,
      buildRotateAxis: 'y',
    },
  ),
);

const backPanel = boardPart(
  'C',
  'alex-back',
  '薄纤维背板',
  'Sliding back panel',
  [0, H / 2, backZ],
  1,
  () => createPanelGeometry(rectangularOutline(backW, backT), sideH),
  {
    approachOffset: [0, 0.36, 0],
    explodeOffset: [0, 0, -0.24],
  },
);

const topPanel = boardPart(
  'D',
  'alex-top',
  '柜体顶板',
  'Cabinet top',
  [0, H - halfT, 0],
  1,
  (bores) => createPanelGeometry(rectangularOutline(W, D), panelT, bores),
  {
    approachOffset: [0, 0.14, 0],
    explodeOffset: [0, 0.18, 0],
    buildRotationSteps: 2,
    buildRotateAxis: 'x',
  },
);

// ---------------------------------------------------------------------------
// Register Structural Dowels, Cam Bolts, Cam Locks, Pads & Anti-tip Brackets
// ---------------------------------------------------------------------------

for (const [endIdx, endSign] of signs.entries()) {
  const isBottom = endIdx === 0;
  const step = isBottom ? 0 : 1;
  const capPanel = isBottom ? bottomPanel : topPanel;
  const seamY = isBottom ? panelT : H - panelT;
  const capFace: Sign = isBottom ? 1 : -1;
  const sideEndFace: Sign = isBottom ? -1 : 1;

  for (const [sIdx, side] of signs.entries()) {
    const sidePanel = sidePanels[sIdx];
    const inward = -side as Sign;
    const x = side * sideX;

    // 4 bottom + 4 top wooden dowels (#101350)
    for (const [zIdx, z] of dowelZs.entries()) {
      drill(capPanel, [x, seamY, z], 'y', capFace, 0.00415, 0.0155);
      drill(sidePanel, [x, seamY, z], 'y', sideEndFace, 0.00415, 0.0155);
      register(
        'dowel',
        `alex-dowel-${isBottom ? 'bot' : 'top'}-${sIdx}-${zIdx}`,
        `${isBottom ? '底端' : '顶端'}${side < 0 ? '左' : '右'}定位木销`,
        `${isBottom ? 'Bottom' : 'Top'} ${side < 0 ? 'left' : 'right'} wooden dowel`,
        [x, seamY, z],
        zero,
        step,
        (p, id) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, 0.030, 0.004), false, true),
        {
          ikeaCode: '#101350',
          approachOffset: [0, endSign * 0.06, 0],
          explodeOffset: [side * 0.06, endSign * 0.13, Math.sign(z) * 0.05],
        },
      );
    }

    // 4 bottom + 4 top cam bolts (#118331) & cam locks (#119030)
    for (const [zIdx, z] of boltZs.entries()) {
      drill(capPanel, [x, seamY, z], 'y', capFace, 0.0031, 0.0105);
      drill(sidePanel, [x, seamY, z], 'y', sideEndFace, 0.0037, 0.029);
      register(
        'bolt',
        `alex-bolt-${isBottom ? 'bot' : 'top'}-${sIdx}-${zIdx}`,
        `${isBottom ? '底端' : '顶端'}${side < 0 ? '左' : '右'}偏心螺杆`,
        `${isBottom ? 'Bottom' : 'Top'} ${side < 0 ? 'left' : 'right'} cam bolt`,
        [x, seamY, z],
        [isBottom ? 0 : halfTurn, 0, 0],
        step,
        (p, id) =>
          drivenFastener(
            id,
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
        {
          ikeaCode: '#118331',
          screwAxis: 'y',
          approachOffset: [0, capFace * 0.065, 0],
          explodeOffset: [side * 0.04, capFace * 0.14, Math.sign(z) * 0.04],
        },
      );

      const camY = isBottom ? panelT + camInsetY : H - panelT - camInsetY;
      drill(sidePanel, [side * (W / 2 - panelT), camY, z], 'x', inward, 0.0069, 0.012);
      register(
        'cam',
        `alex-cam-${isBottom ? 'bot' : 'top'}-${sIdx}-${zIdx}`,
        `${isBottom ? '底部' : '顶部'}${side < 0 ? '左' : '右'}偏心轮`,
        `${isBottom ? 'Bottom' : 'Top'} ${side < 0 ? 'left' : 'right'} cam lock`,
        [side * (W / 2 - panelT), camY, z],
        [0, 0, side * quarter],
        1,
        (p, id) => {
          const cam = createCamLockGroup(p.metal, p.socket, p.edge, 0.0068);
          cam.group.children.forEach((obj) => {
            obj.position.y *= 1.45;
            obj.scale.y *= 1.45;
            obj.rotateY((isBottom ? 1 : -1) * quarter);
          });
          return finalizeBuiltPart(id, cam, false);
        },
        {
          ikeaCode: '#119030',
          screwAxis: 'x',
          approachOffset: [inward * 0.055, 0, 0],
          explodeOffset: [inward * 0.10, endSign * 0.05, Math.sign(z) * 0.05],
        },
      );
    }
  }
}

// 4 non-slip rubber floor pads
for (const [xi, side] of signs.entries()) {
  for (const [zi, zSign] of signs.entries()) {
    register(
      'pad',
      `alex-pad-${xi}-${zi}`,
      `${side < 0 ? '左' : '右'}${zSign > 0 ? '前' : '后'}防滑脚垫`,
      'Non-slip floor pad',
      [side * 0.145, 0.001, zSign * 0.245],
      zero,
      1,
      (p, id) =>
        buildComposite(
          id,
          [{ geometry: new THREE.CylinderGeometry(0.009, 0.009, 0.002, 16), surface: 'rubber' }],
          p,
          false,
        ),
      {
        ikeaCode: '#121030',
        approachOffset: [0, -0.04, 0],
        explodeOffset: [side * 0.05, -0.10, zSign * 0.06],
      },
    );
  }
}

// 2 anti-tip wall brackets + 2 cabinet screws under top panel
const bracketT = 0.0016;
const bracketBackZ = backZ + backT / 2 + 0.002;
const topUnderY = H - panelT;
for (const [i, side] of signs.entries()) {
  const bx = side * 0.118;
  const screwZ = bracketBackZ + 0.015;
  register(
    'gusset',
    `alex-gusset-${i}`,
    `${side < 0 ? '左' : '右'}侧防倾倒上墙角码`,
    `${side < 0 ? 'Left' : 'Right'} anti-tip bracket`,
    [bx, topUnderY, bracketBackZ],
    zero,
    1,
    (p, id) => {
      const topLeaf = perforatedLeaf(0.018, 0.030, 0.0023, bracketT).rotateX(quarter).translate(0, 0, 0.015);
      const rearLeaf = perforatedLeaf(0.018, 0.030 - bracketT, 0.0035, bracketT).translate(0, -(0.030 + bracketT) / 2, 0);
      const merged = mergeGeometries([topLeaf, rearLeaf]);
      topLeaf.dispose();
      rearLeaf.dispose();
      return buildPanelPart(id, merged, p.metal, p.edge, false);
    },
    {
      ikeaCode: '#106989',
      approachOffset: [0, -0.055, 0],
      explodeOffset: [side * 0.07, 0.07, -0.15],
    },
  );

  drill(topPanel, [bx, topUnderY, screwZ], 'y', -1, 0.00185, 0.012);
  register(
    'bracket-screw',
    `alex-bracket-screw-${i}`,
    `${side < 0 ? '左' : '右'}角码固定螺丝`,
    'Bracket fixing screw',
    [bx, topUnderY - bracketT - 0.001, screwZ],
    zero,
    1,
    (p, id) =>
      drivenFastener(
        id,
        p,
        [[0, -0.00115], [0.0034, -0.00115], [0.0034, -0.0007], [0.002, 0], [0.00175, 0], [0.00175, 0.012], [0, 0.014]],
        -0.0018,
        -1,
        0.0034,
      ),
    {
      ikeaCode: '#109049',
      screwAxis: 'y',
      approachOffset: [0, -0.06, 0],
      explodeOffset: [side * 0.07, 0.02, -0.17],
    },
  );
}

// ---------------------------------------------------------------------------
// Register 10 Metal Roller Runners + 20 Runner Screws + 5 Handleless Drawers
// ---------------------------------------------------------------------------

for (const { id: drawerId, index, h, lower, y } of drawers) {
  const layer = index + 1;
  const railY = lower + runnerRelY;

  for (const [sIdx, side] of signs.entries()) {
    const sidePanel = sidePanels[sIdx];
    const inward = -side as Sign;
    const runnerX = side * (W / 2 - panelT - 0.005);

    for (const sz of runnerScrewZs) {
      drill(sidePanel, [side * (W / 2 - panelT), railY + 0.003, sz + runnerZ], 'x', inward, 0.0020, 0.007);
    }

    register(
      'runner',
      `alex-runner-${layer}-${sIdx === 0 ? 'left' : 'right'}`,
      `第 ${layer} 层${sIdx === 0 ? '左' : '右'}侧滚轮滑轨`,
      `Level ${layer} ${sIdx === 0 ? 'left' : 'right'} roller runner`,
      [runnerX, railY, runnerZ],
      zero,
      0,
      (p, id) =>
        buildComposite(
          id,
          [
            { geometry: new THREE.BoxGeometry(0.003, 0.017, runnerLength), surface: 'metal', position: [side * 0.0034, 0, 0] },
            { geometry: new THREE.BoxGeometry(0.0085, 0.003, runnerLength), surface: 'metal', position: [inward * 0.0024, -0.007, 0] },
            { geometry: new THREE.BoxGeometry(0.004, 0.012, 0.006), surface: 'plasticLight', position: [inward * 0.0015, 0.001, -runnerLength / 2 + 0.005] },
            {
              geometry: new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 16).rotateZ(quarter),
              surface: 'plasticLight',
              position: [inward * 0.002, 0, runnerLength / 2 - 0.012],
            },
          ],
          p,
          false,
        ),
      {
        ikeaCode: '#100401',
        approachOffset: [inward * 0.09, 0, 0],
        explodeOffset: [side * 0.11, (index - 2) * 0.015, 0.04],
      },
    );

    for (const [k, sz] of runnerScrewZs.entries()) {
      register(
        'runner-screw',
        `alex-runner-screw-${layer}-${sIdx}-${k}`,
        `第 ${layer} 层滑轨螺丝`,
        'Runner retaining screw',
        [side * (W / 2 - panelT - 0.0035), railY + 0.003, sz + runnerZ],
        [0, 0, -side * quarter],
        0,
        (p, id) => finalizeBuiltPart(id, createHexScrewGroup(0.009, p.metal, p.socket, p.edge, 0.0031), false),
        {
          ikeaCode: '#100372',
          screwAxis: 'x',
          approachOffset: [inward * 0.07, 0, 0],
          explodeOffset: [inward * 0.07, (index - 2) * 0.012, Math.sign(sz) * 0.05],
        },
      );
    }
  }

  const isDeep = index < 3;
  const label = `${['最下层', '下数第二层', '中层', '上数第二层', '最上层'][index]}${isDeep ? '深抽屉' : '浅抽屉'}`;
  register(
    isDeep ? 'E' : 'F',
    drawerId,
    label,
    `${isDeep ? 'Deep' : 'Shallow'} drawer ${layer}`,
    [0, y, 0],
    zero,
    index + 2,
    (p, id) => {
      const floorY = lower - y + 0.013;
      const wallH = h - 0.037;
      const wallY = floorY + 0.003 + wallH / 2;
      const bodyFront = front - panelT;
      const bodyBack = -0.248;
      const bodyDepth = bodyFront - bodyBack;
      const bodyCenterZ = (bodyFront + bodyBack) / 2;
      return buildComposite(
        id,
        [
          { geometry: drawerFaceGeometry(h), surface: 'matteWarmGrey' },
          { geometry: new THREE.BoxGeometry(0.298, 0.006, bodyDepth), surface: 'matteWhite', position: [0, floorY, bodyCenterZ] },
          { geometry: new THREE.BoxGeometry(0.274, wallH, 0.010), surface: 'matteWhite', position: [0, wallY, bodyBack + 0.005] },
          ...signs.flatMap((sign): Piece[] => [
            { geometry: new THREE.BoxGeometry(0.012, wallH, bodyDepth), surface: 'matteWhite', position: [sign * 0.143, wallY, bodyCenterZ] },
            { geometry: new THREE.BoxGeometry(0.005, 0.008, runnerLength - 0.024), surface: 'metal', position: [sign * 0.152, lower - y + runnerRelY, runnerZ] },
            {
              geometry: new THREE.CylinderGeometry(0.0052, 0.0052, 0.0028, 14).rotateZ(quarter),
              surface: 'plasticLight',
              position: [sign * 0.152, lower - y + runnerRelY + 0.002, bodyBack + 0.012],
            },
          ]),
        ],
        p,
        true,
      );
    },
    {
      approachOffset: [0, 0, 0.44],
      explodeOffset: [0, (index - 1) * 0.025, 0.28 + index * 0.095],
    },
  );
}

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

unpack(bottomPanel, [-0.52, halfT, -0.45]);
unpack(topPanel, [-0.52, halfT, 0.22]);
unpack(sidePanels[0], [0.16, halfT, -0.45], [0, 0, quarter]);
unpack(sidePanels[1], [0.16, halfT, 0.22], [0, 0, -quarter]);
unpack(backPanel, [0.80, backT / 2, -0.45]);
for (const [i, d] of groups.get('E')!.concat(groups.get('F')!).entries()) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  const h = drawers[i].h;
  unpack(d, [-0.62 + col * 0.46, h / 2, 0.88 + row * 0.64]);
}

const hwKeys: Fastener[] = ['dowel', 'bolt', 'cam', 'runner', 'runner-screw', 'pad', 'gusset', 'bracket-screw'];
for (const [i, key] of hwKeys.entries()) {
  const members = list(key);
  if (key === 'runner') {
    for (const [j, r] of members.entries()) {
      unpack(r, [0.68 + (j % 2) * 0.045, 0.0085, 0.06 + Math.floor(j / 2) * 0.065]);
    }
    continue;
  }
  const laneX = 0.62 + (i % 4) * 0.19;
  const laneZ = 0.45 + Math.floor(i / 4) * 0.24;
  for (const [j, p] of members.entries()) {
    const x = laneX + (j % 4) * 0.036;
    const z = laneZ + Math.floor(j / 4) * 0.036;
    if (key === 'cam') unpack(p, [x, 0.006, z]);
    else if (key === 'pad') unpack(p, [x, 0.001, z]);
    else if (key === 'gusset') unpack(p, [x, 0.030, z]);
    else unpack(p, [x, 0.004, z], [quarter, 0, 0]);
  }
}

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A':
    case 'D':
      return [W, panelT, D];
    case 'B':
      return [panelT, sideH, D];
    case 'C':
      return [backW, sideH, backT];
    case 'E':
      return [0.324, 0.139, 0.532];
    case 'F':
      return [0.324, 0.112, 0.532];
    default:
      return p.category === 'rail' ? [0.015, 0.018, runnerLength] : [0.04, 0.04, 0.04];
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
const sideDown = pose([H / 2, W / 2, 0], [0, 0, quarter]);
const faceDown = pose([0, D / 2, -H / 2], [quarter, 0, 0]);

const tools: PrepGuide['tools'] = [
  {
    id: 'phillips',
    name: '十字螺丝刀（PH2）',
    iconKind: 'screwdriver',
    required: true,
    workaround: '普通家用 PH2 手动十字起子即可；拧滑轨螺丝与偏心轮时不要用高速电钻，以防滑丝。',
  },
  {
    id: 'hammer',
    name: '橡胶槌 / 小木槌',
    iconKind: 'hammer',
    required: true,
    workaround: '没有橡胶槌时，可在木销顶面垫一本厚杂志或折好的纸板，用家中重物手柄轻敲。',
  },
  {
    id: 'cardboard',
    name: '铺地纸箱/软垫',
    iconKind: 'panel-wide',
    required: false,
    workaround: '拆平宜家外箱瓦楞纸板垫在地上，即可保护暖灰饰面不被沙粒划花。',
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
  floorSpace: '2.0 × 1.8 米空地',
  people: '1 人即可独立完成',
  notInBoxNote: '包装不含上墙用膨胀栓与墙钉，如需将防倾倒角码锚固到墙面，请按墙体材质另行选配。',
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
// 7 Guide Steps (compatible with flagshipLocale.ts) & 20 Grouped BuildTasks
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

const runners = list('runner');
const leftRunners = runners.filter((p) => p.id.endsWith('-left'));
const rightRunners = runners.filter((p) => p.id.endsWith('-right'));
const runnerScrews = list('runner-screw');
const leftRunnerScrews = runnerScrews.filter((p) => p.id.includes('-0-'));
const rightRunnerScrews = runnerScrews.filter((p) => p.id.includes('-1-'));
const dowels = list('dowel');
const botDowels = dowels.filter((p) => p.stepIndex === 0);
const topDowels = dowels.filter((p) => p.stepIndex === 1);
const bolts = list('bolt');
const botBolts = bolts.filter((p) => p.stepIndex === 0);
const topBolts = bolts.filter((p) => p.stepIndex === 1);
const cams = list('cam');
const pads = list('pad');
const gussets = list('gusset');
const bracketScrews = list('bracket-screw');
const drawerParts = [...list('E'), ...list('F')];

const step0Parts = [sidePanels[0], ...leftRunners, ...leftRunnerScrews, ...botDowels, ...botBolts, bottomPanel, sidePanels[1], ...rightRunners, ...rightRunnerScrews];
const step1Parts = [backPanel, ...topDowels, ...topBolts, topPanel, ...cams, ...pads, ...gussets, ...bracketScrews];

const steps: StepSpec[] = [
  (() => {
    const active = step0Parts;
    const visible = parts.filter((p) => p.stepIndex <= 0);
    const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), sideDown, [0.55, 0.72, 1.0]);
    const needs = [...need(active), tool(0), tool(1), tool(2)];
    return {
      index: 0,
      title: '侧卧拼装底板、两侧板与十道滚轮滑轨',
      disassembleTitle: '拆解柜框侧板与滑轨',
      description: '在纸箱垫上放平左侧板，装好五道左侧滚轮滑轨并拧紧螺丝，敲入底端木销、拧入偏心螺杆后对位底板与右侧板，再装好右侧滑轨。',
      disassembleDescription: '确认顶板与背板已卸下，松开底端偏心轮后扶稳侧板与底板分离，滑轨可保留或拆下装箱。',
      tip: '十道滚轮滑轨的滚轮端一律朝向前方，背板凹槽同朝柜后。',
      disassembleTip: '分开板件时托住底板，避免木销孔受力劈裂。',
      partIds: ids(active),
      stagePose: sideDown,
      needItems: needs,
      estimatedMinutesLeft: 30,
      hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
      usesAllenKey: true,
      hardwareBadge: { iconKind: 'dowel', count: 4 },
      loupe: { kind: 'dowel-tap', anchorPos: botDowels[0].assembledPos, caption: '底端木销露出约 15 mm，螺杆肩部贴面' },
      caution: { icon: 'protect', text: '在地板铺上纸箱保护饰面，确认所有滑轨滚轮朝前' },
      callouts: [
        callout(bottomPanel, 'A'),
        callout(sidePanels[0], 'B 2×', sidePanels),
      ],
      ...cam,
    };
  })(),
  (() => {
    const active = step1Parts;
    const visible = parts.filter((p) => p.stepIndex <= 1);
    const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), faceDown, [0.48, 0.85, 1.0]);
    const needs = [...need(active), tool(0), tool(1)];
    return {
      index: 1,
      title: '滑入背板、盖合顶板并锁紧八枚偏心轮',
      disassembleTitle: '松开偏心轮并取下顶板与背板',
      description: '将柜体正面朝下放稳，沿两侧背板槽滑入 C 薄背板；敲入顶端木销与偏心螺杆后扣合顶板，转紧上下 8 枚偏心轮，贴好脚垫并装上防倾倒角码。',
      disassembleDescription: '先卸下防倾倒角码，逆时针松开 8 枚偏心轮后抬走顶板，再沿凹槽抽出背板。',
      tip: '偏心轮箭头先朝向螺杆再顺时针拧半圈至止位；随后按墙体材质选配膨胀栓固定防倾倒角码。',
      disassembleTip: '拆下的偏心轮、木销与角码螺丝分袋收好。',
      partIds: ids(active),
      stagePose: faceDown,
      needItems: needs,
      estimatedMinutesLeft: 18,
      hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
      usesAllenKey: true,
      hardwareBadge: { iconKind: 'cam-lock', count: 8 },
      loupe: { kind: 'cam-lock', anchorPos: cams[0].assembledPos, caption: '箭头对准螺杆，顺时针旋 180° 锁紧' },
      caution: { icon: 'wall', text: '立起靠墙使用前请务必用防倾倒角码上墙固定' },
      callouts: [
        callout(backPanel, 'C'),
        callout(topPanel, 'D'),
      ],
      ...cam,
    };
  })(),
  ...drawers.map(({ index }, idx): StepSpec => {
    const drawer = drawerParts[idx];
    const stepIdx = index + 2;
    const isDeep = index < 3;
    const drawerTitle = `${['最下层', '下数第二层', '中层', '上数第二层', '最上层'][index]}${isDeep ? '深抽屉' : '浅抽屉'}`;
    const active = [drawer];
    const visible = parts.filter((p) => p.stepIndex <= stepIdx);
    const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.34, 1.0]);
    const needs = need(active);
    return {
      index: stepIdx,
      title: `立起柜体，滑入${drawerTitle}`,
      disassembleTitle: `抽出${drawerTitle}`,
      description: `将柜体立起放稳，双手托平${drawerTitle}底面，让左右抽轨同时卡入第 ${index + 1} 层滚轮滑轨并推到底。`,
      disassembleDescription: `清空${drawerTitle}后平拉至止挡位置，略微抬起前端即可脱出滚轮槽。`,
      tip: isDeep ? '深抽屉推入时先对齐两侧导轨滚轮，遇阻力不可硬推。' : '浅抽屉适配顶部两层窄轨，合拢后检查面板缝隙是否均匀。',
      disassembleTip: '抽出后将抽屉面板垫纸叠放，避免弧形扣手边缘磕碰。',
      partIds: ids(active),
      stagePose: upright,
      needItems: needs,
      estimatedMinutesLeft: Math.max(2, 12 - index * 2),
      hardwareSummary: `${drawer.name} × 1`,
      callouts: [callout(drawer, isDeep ? 'E' : 'F')],
      ...cam,
    };
  }),
];

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// 20 grouped buildTasks (within 16–22 target)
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
    id: `alex-${key}`,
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

// Step 0 tasks (9 tasks)
addTask(0, 'lay-left', [sidePanels[0]], 'snap', '放平左侧板', '内面朝上平铺在保护纸箱上，背板凹槽朝后');
addTask(0, 'fit-left-runners', leftRunners, 'snap', '装好左侧五道滚轮滑轨', '滚轮全部朝向前方，对齐侧板预钻孔');
addTask(0, 'screw-left-runners', leftRunnerScrews, 'screw', '拧紧左侧十颗滑轨螺丝', '十字起子垂直拧平，确保滑轮顺畅转动');
addTask(0, 'tap-bot-dowels', botDowels, 'tap-hammer', '敲入底端四枚定位木销', '沿端面孔位轻敲三次，留出半截定位销');
addTask(0, 'screw-bot-bolts', botBolts, 'screw', '拧入底端四颗偏心螺杆', '垂直入牙，螺肩轻触饰面即停手');
addTask(0, 'fit-bottom', [bottomPanel], 'snap', '对位柜体底板', '让底板端孔对齐左侧板木销与螺杆');
addTask(0, 'fit-right', [sidePanels[1]], 'snap', '盖合右侧板', '对齐底端木销与螺杆，背板凹槽朝后');
addTask(0, 'fit-right-runners', rightRunners, 'snap', '装入右侧五道滚轮滑轨', '与左侧滑轨高度一一对应，滚轮朝前');
addTask(0, 'screw-right-runners', rightRunnerScrews, 'screw', '拧紧右侧十颗滑轨螺丝', '拧至与滑轨片齐平，不刮抽屉侧帮');

// Step 1 tasks (6 tasks)
addTask(1, 'slide-back', [backPanel], 'slide-track', '沿背槽推入薄纤维背板', '两侧同时入槽，平稳推到底部贴齐底板');
addTask(1, 'tap-top-dowels', topDowels, 'tap-hammer', '敲入顶端四枚定位木销', '轻敲两侧板顶端孔位，外露长度保持一致');
addTask(1, 'screw-top-bolts', topBolts, 'screw', '拧入顶端四颗偏心螺杆', '拧紧顶板内侧四颗偏心螺杆准备合盖');
addTask(1, 'fit-top', [topPanel], 'snap', '扣合柜体顶板', '对准四枚木销、四颗螺杆与背板顶边压平');
addTask(1, 'lock-cams', cams, 'cam-lock', '半圈锁紧八枚偏心轮', '箭头指向螺杆，顺时针旋 180° 至卡停');
addTask(1, 'fit-pads-brackets', [...pads, ...gussets, ...bracketScrews], 'screw', '贴好防滑脚垫并固定防倾倒角码', '四角贴垫，顶板后缘装好角码与固定螺丝');

// Steps 2–6 tasks (5 tasks: one per drawer)
for (const { index } of drawers) {
  const drawer = drawerParts[index];
  addTask(
    index + 2,
    `slide-${index + 1}`,
    [drawer],
    'slide-track',
    `推入${drawer.name}`,
    '双手托平，让左右抽轨同步卡入滚轮槽推到底',
  );
}

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.58, 0.34, 1.0]);

export const alexModel: FurnitureModelDefinition = {
  meta: {
    id: 'alex',
    series: 'ALEX',
    cnName: '阿来斯 五抽屉柜',
    articleNumber: '104.735.48',
    subtitle: '暖灰 · 弧形扣手与十道滚轮滑轨',
    category: 'storage',
    categoryLabel: '抽屉柜',
    dimensions: '36 × 58 × 70 cm',
    materialSummary: '暖灰饰面板、纤维背板、实木销与金属滚轮滑轨',
    difficulty: '适中',
    estimatedMinutes: 35,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '两浅三深五只无拉手抽屉，配实木木销、偏心锁扣与滚轮滑轨稳固顺滑开合。',
    swatchHex: '#D9D5CB',
    floorRingRadius: 0.48,
    defaultCameraPos: frontView.cameraPos,
    defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [1.24, 0.88, 1.50],
    heroCameraTarget: [0, 0.35, 0.04],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/alex-a-lai-si-wu-chou-ti-gui-nuan-hui-se-10473548/',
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
