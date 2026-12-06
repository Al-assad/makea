import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createDowelGroup, createHexScrewGroup, createStudioMaterialPalette, finalizeBuiltPart,
  type StudioMaterialPalette,
} from '../three/materials';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition,
  PartPose, PartSpec, PrepGuide, StepNeedItem, StepSpec, UnpackChecklistItem, Vec3,
} from '../types/furniture';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

const signs = [-1, 1] as const;
type Sign = typeof signs[number];
const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
const halfTurn = Math.PI;

// Core KALLAX 2×2 dimensions (77 × 39 × 77 cm)
const width = 0.77, depth = 0.39, frameThickness = 0.038, dividerThickness = 0.016, dividerDepth = 0.386;
const sideHeight = width - frameThickness * 2; // 0.694 m
const uprightHeight = (sideHeight - dividerThickness) / 2; // 0.339 m
const innerHalf = sideHeight / 2, frameHalf = frameThickness / 2, dividerHalf = dividerThickness / 2;
const centerY = width / 2, sideX = centerY - frameHalf, lowSeam = frameThickness, highSeam = width - frameThickness;

const dowelZs = [-0.102, 0.102] as const;
const boltZs = [-0.139, 0.139] as const;
const dowelRadius = 0.00445, shaftRadius = 0.0042, screwLength = 0.065, screwHeadRadius = 0.009, headInset = 0.0021;
const bracketT = 0.0018, bracketX = 0.315, bracketBackZ = -depth / 2 + 0.002, bracketScrewZ = bracketBackZ + 0.015;
const bracketWallY = highSeam - 0.016;

const bottomId = 'kallax-bottom', topId = 'kallax-top', leftId = 'kallax-left', rightId = 'kallax-right';
const horizontalId = 'kallax-divider-horizontal', lowerId = 'kallax-divider-lower', upperId = 'kallax-divider-upper';

type ItemKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I';
const catalogue: Record<ItemKey, { name: string; spec: string; icon: string }> = {
  A: { name: '加厚蜂窝顶/底框板', spec: '770 × 390 × 38 mm', icon: 'panel-wide' },
  B: { name: '加厚蜂窝侧框板', spec: '694 × 390 × 38 mm', icon: 'panel-tall' },
  C: { name: '贯通横隔板', spec: '694 × 386 × 16 mm', icon: 'panel' },
  D: { name: '上下竖隔板', spec: '339 × 386 × 16 mm', icon: 'panel' },
  E: { name: '实木定位木销', spec: 'Ø 8.4 × 32 / 42 mm', icon: 'dowel' },
  F: { name: '长内六角框体粗螺钉', spec: 'Ø 6 × 65 mm', icon: 'screw' },
  G: { name: '墙面防倾倒 L 型角码', spec: '30 × 30 × 18 mm', icon: 'wall-bracket' },
  H: { name: '角码防倾倒垫片', spec: 'Ø 16 × 1 mm', icon: 'washer' },
  I: { name: '角码固定木螺钉', spec: '3.5 × 14 mm', icon: 'screw' },
};

type Entry = { spec: PartSpec; build: (p: StudioMaterialPalette) => BuiltPartObject };
const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function register(
  code: ItemKey,
  id: string,
  name: string,
  enName: string,
  category: PartSpec['category'],
  dimensions: string,
  material: string,
  stepIndex: number,
  assembledPos: Vec3,
  explodeOffset: Vec3,
  approachOffset: Vec3,
  unpackPos: Vec3,
  unpackRot: Vec3,
  build: (p: StudioMaterialPalette) => BuiltPartObject,
  extra: Partial<PartSpec> = {},
): PartSpec {
  const info = catalogue[code];
  const full: PartSpec = {
    id, name, enName, category, dimensions, material,
    partCode: code, specDetail: info.spec, iconKind: extra.iconKind ?? info.icon,
    stepIndex, assembledPos, assembledRot: extra.assembledRot ?? zero, explodeOffset, approachOffset,
    unpackPos, unpackRot, tip: '', disassembleTip: '', ...extra,
  };
  entries.push({ spec: full, build });
  const list = groups.get(code) ?? [];
  list.push(full);
  groups.set(code, list);
  return full;
}

function blindBore(mouth: Vec3, axis: 'x' | 'y', side: Sign, radius: number, reach: number): PanelBore {
  return { mouth, axis, side, profile: [[0, radius], [reach, radius], [reach, 0]] };
}

function chamferedPanel(w: number, h: number, d: number, bores: PanelBore[], bevel = 0.0007) {
  return createPanelGeometry(rectangularOutline(w, d), h, bores, {
    bevel,
    faceOutline: rectangularOutline(w - 2 * bevel, d - 2 * bevel),
  });
}

function perforatedLeaf(w: number, h: number, r: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2); shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2); shape.lineTo(-w / 2, h / 2); shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: bracketT, bevelEnabled: false, curveSegments: 8 });
}

function steelRing(outer: number, inner: number, t: number) {
  const shape = new THREE.Shape(), hole = new THREE.Path();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 10 })
    .rotateX(-quarter).translate(0, -t / 2, 0);
}

function phillipsScrew(id: string, p: StudioMaterialPalette, profile: [number, number][], faceY: number, face: Sign, r: number) {
  const recess = 0.00065, shape = new THREE.Shape(), slot = new THREE.Path();
  shape.absarc(0, 0, r, 0, Math.PI * 2, false);
  const a = r * 0.16, b = r * 0.63;
  [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]]
    .forEach(([x, y], i) => (i === 0 ? slot.moveTo(x, y) : slot.lineTo(x, y)));
  slot.closePath();
  shape.holes.push(slot);
  const head = new THREE.ExtrudeGeometry(shape, { depth: recess, curveSegments: 8, bevelEnabled: false })
    .rotateX(-face * quarter).translate(0, faceY - face * recess, 0);
  const shaft = new THREE.LatheGeometry(profile.map(([rad, y]) => new THREE.Vector2(rad, y)), 12);
  const cap = mergeVertices(head, 0.000001);
  const geo = mergeGeometries([shaft, cap]);
  shaft.dispose(); head.dispose(); cap.dispose();
  return buildPanelPart(id, geo, p.metal, p.edge, false);
}

// ---------------------------------------------------------------------------
// 1. Structural Cross Dividers & Thick Honeycomb Outer Frame Panels
// ---------------------------------------------------------------------------

const lowerDivider = register(
  'D', lowerId, '下方竖隔板', 'Lower upright divider', 'panel',
  '339 × 386 × 16 mm', '浅橡木饰面', 0,
  [0, lowSeam + uprightHeight / 2, 0], [-0.08, -0.05, 0.14], [0, 0.065, 0],
  [0.23, dividerHalf, 0.50], [0, 0, quarter],
  (p) => {
    const end = uprightHeight / 2;
    const bores = dowelZs.flatMap((z) => [
      blindBore([0, end, z], 'y', 1, dowelRadius, 0.0135),
      blindBore([0, -end, z], 'y', -1, dowelRadius, 0.0165),
    ]);
    return buildPanelPart(lowerId, chamferedPanel(dividerThickness, uprightHeight, dividerDepth, bores, 0.0004), p.oak, p.edge);
  },
  { buildRotationSteps: 1, buildRotateAxis: 'z' },
);

const horizontalDivider = register(
  'C', horizontalId, '贯通横隔板', 'Full-width horizontal divider', 'panel',
  '694 × 386 × 16 mm', '浅橡木饰面', 1,
  [0, centerY, 0], [0, 0, 0.22], [0, 0.12, 0],
  [-0.46, dividerHalf, 0.50], zero,
  (p) => {
    const bores: PanelBore[] = [
      blindBore([-innerHalf, 0, 0], 'x', -1, dowelRadius, 0.0165),
      blindBore([innerHalf, 0, 0], 'x', 1, dowelRadius, 0.0165),
    ];
    for (const z of dowelZs) {
      bores.push(
        { mouth: [0, dividerHalf, z], axis: 'y', side: 1, profile: [[0, dowelRadius], [dividerThickness, dowelRadius]] },
        { mouth: [0, -dividerHalf, z], axis: 'y', side: -1, profile: [[0, dowelRadius]] },
      );
    }
    return buildPanelPart(horizontalId, chamferedPanel(sideHeight, dividerThickness, dividerDepth, bores, 0.0004), p.oak, p.edge);
  },
  { buildRotationSteps: 1, buildRotateAxis: 'x' },
);

const upperDivider = register(
  'D', upperId, '上方竖隔板', 'Upper upright divider', 'panel',
  '339 × 386 × 16 mm', '浅橡木饰面', 1,
  [0, highSeam - uprightHeight / 2, 0], [0.08, 0.07, 0.14], [0, 0.215, 0],
  [0.64, dividerHalf, 0.50], [0, 0, quarter],
  (p) => {
    const end = uprightHeight / 2;
    const bores = dowelZs.flatMap((z) => [
      blindBore([0, -end, z], 'y', -1, dowelRadius, 0.0135),
      blindBore([0, end, z], 'y', 1, dowelRadius, 0.0165),
    ]);
    return buildPanelPart(upperId, chamferedPanel(dividerThickness, uprightHeight, dividerDepth, bores, 0.0004), p.oak, p.edge);
  },
  { buildRotationSteps: 1, buildRotateAxis: 'z' },
);

function frameCapBores(outside: Sign): PanelBore[] {
  const inside = -outside as Sign;
  const bores: PanelBore[] = dowelZs.map((z) => blindBore([0, inside * frameHalf, z], 'y', inside, dowelRadius, 0.0165));
  for (const z of boltZs) {
    for (const x of [-sideX, sideX]) {
      bores.push({
        mouth: [x, outside * frameHalf, z], axis: 'y', side: outside,
        profile: [[0, 0.00935], [0.0043, 0.00935], [0.0043, shaftRadius], [frameThickness, shaftRadius]],
      });
      bores.push({ mouth: [x, inside * frameHalf, z], axis: 'y', side: inside, profile: [[0, shaftRadius]] });
    }
  }
  if (outside === 1) {
    for (const side of signs) {
      bores.push(blindBore([side * bracketX, -frameHalf, bracketScrewZ], 'y', -1, 0.0021, 0.015));
    }
  }
  return bores;
}

const bottomPanel = register(
  'A', bottomId, '厚底框板', 'Thick bottom frame panel', 'frame',
  '770 × 390 × 38 mm', '浅橡木饰面', 3,
  [0, frameHalf, 0], [0, -0.14, 0], [0, -0.11, 0],
  [-0.46, frameHalf, -0.44], zero,
  (p) => buildPanelPart(bottomId, chamferedPanel(width, frameThickness, depth, frameCapBores(-1)), p.oak, p.edge),
  { buildRotationSteps: 2, buildRotateAxis: 'x' },
);

const sidePanels = ([
  { id: leftId, zh: '左侧厚框板', en: 'Left thick frame panel', side: -1 as Sign, ux: -0.46 },
  { id: rightId, zh: '右侧厚框板', en: 'Right thick frame panel', side: 1 as Sign, ux: 0.46 },
]).map(({ id, zh, en, side, ux }) =>
  register(
    'B', id, zh, en, 'frame', '694 × 390 × 38 mm', '浅橡木饰面', 3,
    [side * sideX, centerY, 0], [side * 0.21, 0, 0], [side * 0.135, 0, 0],
    [ux, frameHalf, 0.04], [0, 0, side === -1 ? -quarter : quarter],
    (p) => {
      const inner = -side as Sign;
      const bores = [blindBore([inner * frameHalf, 0, 0], 'x', inner, dowelRadius, 0.0165)];
      for (const z of boltZs) {
        bores.push(
          blindBore([0, -innerHalf, z], 'y', -1, shaftRadius, 0.0315),
          blindBore([0, innerHalf, z], 'y', 1, shaftRadius, 0.0315),
        );
      }
      return buildPanelPart(id, chamferedPanel(frameThickness, sideHeight, depth, bores), p.oak, p.edge);
    },
    { buildRotationSteps: side === -1 ? 2 : 0, buildRotateAxis: 'y' },
  ),
);

const topPanel = register(
  'A', topId, '厚顶框板', 'Thick top frame panel', 'frame',
  '770 × 390 × 38 mm', '浅橡木饰面', 4,
  [0, width - frameHalf, 0], [0, 0.21, 0], [0, 0.13, 0],
  [0.46, frameHalf, -0.44], [halfTurn, 0, 0],
  (p) => buildPanelPart(topId, chamferedPanel(width, frameThickness, depth, frameCapBores(1)), p.oak, p.edge),
  { buildRotationSteps: 2, buildRotateAxis: 'x', iconKind: 'step-top' },
);

// ---------------------------------------------------------------------------
// 2. Hardware: 8 Dowels (#101350), 8 Long Hex Screws (#104322), Anti-tip Kit
// ---------------------------------------------------------------------------

const centerDowels = dowelZs.map((z, i) => {
  const id = `kallax-dowel-center-${i + 1}`;
  return register(
    'E', id, i === 0 ? '十字节点后木销' : '十字节点前木销', i === 0 ? 'Rear cross-joint dowel' : 'Front cross-joint dowel',
    'hardware', 'Ø 8.4 × 42 mm', '实木', 0,
    [0, centerY, z], [0, 0.10, i === 0 ? -0.05 : 0.05], [0, 0.105, 0],
    [-0.72 + i * 0.045, 0.0042, 0.84], [quarter, 0, 0],
    (p) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, 0.042), false, true),
    { ikeaCode: '#101350', trayGroup: 'kallax-dowels' },
  );
});

const perimeterDowels = [
  ...(['bottom', 'top'] as const).flatMap((key, kIdx) =>
    dowelZs.map((z, i) => {
      const id = `kallax-dowel-${key}-${i + 1}`;
      const isBot = key === 'bottom';
      return register(
        'E', id, `${isBot ? '底框' : '顶框'}${i === 0 ? '后' : '前'}木销`,
        `${isBot ? 'Bottom frame' : 'Top frame'} ${i === 0 ? 'rear' : 'front'} dowel`,
        'hardware', 'Ø 8.4 × 32 mm', '实木', 2,
        [0, isBot ? lowSeam : highSeam, z], [0, isBot ? -0.08 : 0.09, z < 0 ? -0.05 : 0.05],
        [0, isBot ? -0.065 : 0.065, 0], [-0.60 + (kIdx * 2 + i) * 0.045, 0.0042, 0.84], [quarter, 0, 0],
        (p) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, 0.032), false, true),
        { ikeaCode: '#101350', trayGroup: 'kallax-dowels' },
      );
    }),
  ),
  ...signs.map((side, idx) => {
    const id = `kallax-dowel-${side < 0 ? 'left' : 'right'}`;
    return register(
      'E', id, `${side < 0 ? '左' : '右'}侧板木销`, `${side < 0 ? 'Left' : 'Right'} side panel dowel`,
      'hardware', 'Ø 8.4 × 32 mm', '实木', 2,
      [side * innerHalf, centerY, 0], [side * 0.12, 0, 0], [side * 0.073, 0, 0],
      [-0.42 + idx * 0.045, 0.0042, 0.84], [quarter, 0, 0],
      (p) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, 0.032), false, true),
      { ikeaCode: '#101350', trayGroup: 'kallax-dowels', assembledRot: [0, 0, side < 0 ? quarter : -quarter] },
    );
  }),
];

const [bottomScrews, topScrews] = [
  { key: 'bottom', zh: '底框', en: 'Bottom frame', y: headInset, step: 5, dir: -1 as Sign },
  { key: 'top', zh: '顶框', en: 'Top frame', y: width - headInset, step: 6, dir: 1 as Sign },
].map((group) =>
  [
    { corner: 'fr', zh: '右前', en: 'front right', x: sideX, z: boltZs[1] },
    { corner: 'fl', zh: '左前', en: 'front left', x: -sideX, z: boltZs[1] },
    { corner: 'br', zh: '右后', en: 'back right', x: sideX, z: boltZs[0] },
    { corner: 'bl', zh: '左后', en: 'back left', x: -sideX, z: boltZs[0] },
  ].map((corner, cIdx) => {
    const id = `kallax-screw-${group.key}-${corner.corner}`;
    return register(
      'F', id, `${group.zh}${corner.zh}内六角螺丝`, `${group.en} ${corner.en} hex socket screw`,
      'hardware', 'Ø 6 × 65 mm（螺杆）', '镀锌钢', group.step,
      [corner.x, group.y, corner.z],
      [Math.sign(corner.x) * 0.03, group.dir * 0.14, Math.sign(corner.z) * 0.03],
      [0, group.dir * 0.085, 0],
      [-0.22 + cIdx * 0.052, 0.009, group.key === 'bottom' ? 0.84 : 0.94], [quarter, 0, 0],
      (p) => finalizeBuiltPart(id, createHexScrewGroup(screwLength, p.steel, p.socket, p.edge, screwHeadRadius), false),
      { ikeaCode: '#104322', screwAxis: 'y', trayGroup: 'kallax-screws', assembledRot: [group.dir === 1 ? halfTurn : 0, 0, 0] },
    );
  }),
);

const gussets = signs.map((side, i) => {
  const id = `kallax-gusset-${side < 0 ? 'left' : 'right'}`;
  return register(
    'G', id, `${side < 0 ? '左' : '右'}侧防倾倒 L 型角码`, `${side < 0 ? 'Left' : 'Right'} anti-tip wall bracket`,
    'hardware', '30 × 30 × 18 mm', '镀锌钢', 6,
    [side * bracketX, highSeam, bracketBackZ], [side * 0.07, -0.05, -0.10], [0, -0.06, 0.05],
    [0.14 + i * 0.06, 0.030, 0.85], zero,
    (p) => {
      const topLeaf = perforatedLeaf(0.018, 0.030, 0.0023).rotateX(quarter).translate(0, 0, 0.015);
      const rearLeaf = perforatedLeaf(0.018, 0.030 - bracketT, 0.0035).translate(0, -(0.030 + bracketT) / 2, 0);
      const shape = mergeGeometries([topLeaf, rearLeaf]);
      topLeaf.dispose(); rearLeaf.dispose();
      return buildPanelPart(id, shape, p.metal, p.edge, false);
    },
    { ikeaCode: '#103693', trayGroup: 'kallax-wall-kit' },
  );
});

const washers = signs.flatMap((side, i) => {
  const sideKey = side < 0 ? 'left' : 'right', sideZh = side < 0 ? '左' : '右';
  return [
    register(
      'H', `kallax-pad-washer-${sideKey}-top`, `${sideZh}侧顶板角码垫片`, `${sideKey} top bracket washer`,
      'hardware', 'Ø 16 × 1 mm', '镀锌钢', 6,
      [side * bracketX, highSeam - bracketT - 0.0005, bracketScrewZ], [side * 0.07, -0.08, -0.09], [0, -0.055, 0],
      [0.30 + i * 0.05, 0.0005, 0.85], zero,
      (p) => buildPanelPart(`kallax-pad-washer-${sideKey}-top`, steelRing(0.008, 0.0023, 0.001), p.metal, p.edge, false),
      { ikeaCode: '#100823', trayGroup: 'kallax-wall-kit' },
    ),
    register(
      'H', `kallax-pad-washer-${sideKey}-wall`, `${sideZh}侧墙面角码垫片`, `${sideKey} wall bracket washer`,
      'hardware', 'Ø 16 × 1 mm', '镀锌钢', 6,
      [side * bracketX, bracketWallY, bracketBackZ + bracketT + 0.0005], [side * 0.07, -0.05, -0.14], [0, 0, 0.05],
      [0.30 + i * 0.05, 0.0005, 0.92], zero,
      (p) => buildPanelPart(`kallax-pad-washer-${sideKey}-wall`, steelRing(0.008, 0.0036, 0.001), p.metal, p.edge, false),
      { ikeaCode: '#100823', trayGroup: 'kallax-wall-kit', assembledRot: [quarter, 0, 0] },
    ),
  ];
});

const wallScrews = signs.map((side, i) => {
  const sideKey = side < 0 ? 'left' : 'right', id = `kallax-wall-screw-${sideKey}`;
  return register(
    'I', id, `${side < 0 ? '左' : '右'}侧角码固定螺钉`, `${sideKey} bracket fixing screw`,
    'hardware', '3.5 × 14 mm', '镀锌钢', 6,
    [side * bracketX, highSeam - bracketT - 0.001, bracketScrewZ], [side * 0.07, -0.11, -0.09], [0, -0.06, 0],
    [0.44 + i * 0.05, 0.0034, 0.85], [quarter, 0, 0],
    (p) => phillipsScrew(id, p, [[0, -0.00115], [0.0034, -0.00115], [0.0034, -0.0007], [0.002, 0], [0.00175, 0], [0.00175, 0.012], [0, 0.014]], -0.0018, -1, 0.0034),
    { ikeaCode: '#109049', screwAxis: 'y', trayGroup: 'kallax-wall-kit' },
  );
});

// ---------------------------------------------------------------------------
// 3. Camera Framing, Prep Guide & 7-Step Manual (flagshipLocale compatible)
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (key: ItemKey) => groups.get(key)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);
const pose = (pos: Vec3, rot: Vec3 = zero): PartPose => ({ pos, rot });
const matrix = (p: PartPose) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);

function boundsOf(p: PartSpec): Vec3 {
  switch (p.id) {
    case topId: case bottomId: return [width, frameThickness, depth];
    case leftId: case rightId: return [frameThickness, sideHeight, depth];
    case horizontalId: return [sideHeight, dividerThickness, dividerDepth];
    case lowerId: case upperId: return [dividerThickness, uprightHeight, dividerDepth];
    default: return [0.055, 0.055, 0.055];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stagePose: PartPose, direction: Vec3) {
  const vertices: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p), m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of signs) for (const sy of signs) for (const sz of signs) {
      vertices.push(new THREE.Vector3((sx * dims[0]) / 2, (sy * dims[1]) / 2, (sz * dims[2]) / 2).applyMatrix4(m));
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
  return {
    cameraPos: forward.multiplyScalar(distance).add(center).toArray() as Vec3,
    cameraTarget: center.toArray() as Vec3,
  };
}

const upright = pose(zero);
const crossUpright = pose([0, -lowSeam, 0]);
const crossFlat = pose([0, dividerDepth / 2, width / 2], [-quarter, 0, 0]);
const backDown = pose([0, depth / 2, width / 2], [-quarter, 0, 0]);

const tools: PrepGuide['tools'] = [
  { id: 'allen-key', name: '4 mm 内六角扳手（随附）', iconKind: 'allen-key', required: true, workaround: '包装内自带 L 型 4 mm 内六角扳手；也可换用 4 mm 棘轮内六角批头以省力，但最后半圈请手动收力。' },
  { id: 'mallet', name: '橡胶槌 / 小木槌', iconKind: 'hammer', required: true, workaround: '木销多可徒手压入；较紧时垫一本厚杂志或废木块，用重物手柄轻敲即可。' },
  { id: 'phillips', name: 'PH2 十字螺丝刀（装角码用）', iconKind: 'screwdriver', required: true, workaround: '普通家用 PH2 手动十字螺丝刀即可，供顶板下方拧紧墙面防倾倒角码螺钉使用。' },
  { id: 'cardboard', name: '铺地纸箱/毛毯', iconKind: 'panel-wide', required: false, workaround: '将拆平的宜家瓦楞纸箱铺在地面，保护 38 mm 蜂窝框板表面不被砂粒刮伤。' },
];

const checklist: UnpackChecklistItem[] = (Object.keys(catalogue) as ItemKey[]).map((key) => {
  const members = list(key);
  return {
    id: key, code: key, name: catalogue[key].name, spec: catalogue[key].spec,
    qty: members.length, iconKind: members[0].iconKind!, partIds: ids(members),
    isHardware: members[0].category === 'hardware',
  };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.08, 2.7, 1.0]);
const prepGuide: PrepGuide = {
  tools, checklist,
  floorSpace: '2.2 × 1.8 米空地',
  people: '1–2 人（合框及翻面拧螺丝时建议两人）',
  notInBoxNote: '如需靠墙固定防倾倒角码，请按墙体材质（砖墙/石膏板/混凝土）自备匹配的墙面螺钉与膨胀栓。',
  unpackCameraPos: unpackView.cameraPos,
  unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (['A', 'B', 'C', 'D', 'E', 'F', 'G'] as ItemKey[]).map((code) => {
    const ps = list(code), pos = [...ps[0].unpackPos!] as Vec3;
    pos[1] += 0.038;
    return { id: code, text: ps.length > 1 ? `${code} ${ps.length}×` : code, pos, partIds: ids(ps) };
  }),
};

function need(ps: PartSpec[]): StepNeedItem[] {
  return checklist.flatMap((item) => {
    const matches = ps.filter((p) => item.partIds.includes(p.id));
    return matches.length ? [{
      iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec,
      qty: String(matches.length), highlightPartIds: ids(matches),
    }] : [];
  });
}

const tool = (idx: number): StepNeedItem => ({ iconKind: tools[idx].iconKind, name: tools[idx].name, qty: '1' });
const callout = (p: PartSpec, text: string, family: PartSpec[] = [p]) => ({ id: p.id, text, pos: p.assembledPos, partIds: ids(family) });

const steps: StepSpec[] = [];
type StepText = [string, string, string, string, string, string];
type StepExtra = Pick<StepSpec, 'usesAllenKey' | 'hardwareBadge' | 'loupe' | 'caution' | 'callouts'>;

function addStep(text: StepText, active: PartSpec[], needs: StepNeedItem[], remaining: number, stagePose: PartPose, cameraDir: Vec3, extra: StepExtra = {}) {
  const index = steps.length;
  const visible = parts.filter((p) => p.stepIndex <= index);
  const cam = frame(visible, (p) => pose(p.assembledPos, p.assembledRot), stagePose, cameraDir);
  steps.push({
    index, title: text[0], description: text[1], tip: text[2],
    disassembleTitle: text[3], disassembleDescription: text[4], disassembleTip: text[5],
    partIds: ids(active), stagePose, needItems: needs, estimatedMinutesLeft: remaining,
    hardwareSummary: needs.filter((n) => n.qty).map((n) => `${n.name} × ${n.qty}`).join(' · '),
    ...cam, ...extra,
  });
}

addStep([
  '立起下隔板并敲入两枚中央长木销', '在铺好纸箱的地面立起一块 D 短竖隔板，沿窄端两个深孔敲入两枚较长的中央 E 木销（42 mm）。',
  '先区分 42 mm 中央长木销和 32 mm 外围木销；中央木销贯穿横隔板连接三片隔板。', '拔出中央木销并保护短隔板',
  '取下两枚中央木销装袋，卡紧的木销可留板内并垫软纸护住端头。', '保护裸露薄板窄边，防止磕掉饰面贴皮。',
], [lowerDivider, ...centerDowels], [...need([lowerDivider, ...centerDowels]), tool(1), tool(3)], 25, crossUpright, [0.54, 0.45, 1.0], {
  hardwareBadge: { iconKind: 'dowel', count: 2 },
  loupe: { kind: 'dowel-tap', anchorPos: centerDowels[0].assembledPos, caption: '中央长木销留出约 28 mm 以贯穿横隔板' },
  caution: { icon: 'protect', text: '在地板铺平包装纸箱再拼装隔板，保护饰面边角' },
  callouts: [callout(lowerDivider, 'D')],
});

addStep([
  '套入贯通横隔板并接上竖隔板成十字', '把 C 贯通横隔板中央两孔垂直套在中央木销上，再接上上方 D 竖隔板，使上下两片竖板成一条直线。',
  '若感觉卡阻，轻抬横隔板重新对正两根木销，切忌用锤子硬敲薄隔板边缘。', '拆开十字隔板组件',
  '扶稳十字中心，先沿木销垂直拔出上竖隔板，再双手托平抬走横隔板。', '叠放薄隔板时在板面之间垫入软纸。',
], [horizontalDivider, upperDivider], need([horizontalDivider, upperDivider]), 21, crossUpright, [0.58, 0.36, 1.0], {
  callouts: [callout(horizontalDivider, 'C'), callout(upperDivider, 'D')],
});

addStep([
  '放平十字隔板，敲入六枚外围木销', '将拼好的十字隔板平放在垫纸上，在上下端各敲入两枚 32 mm E 木销，横隔板左右两端各敲入一枚。',
  '每枚木销推入约一半深度即可，留出约 15 mm 露头与加厚蜂窝外框接榫。', '收回六枚外围定位木销',
  '顺孔轴拔出松动的外围木销并分袋收好；紧木销可原位留存并加软垫保护。', '不要左右掰拔木销，以免撑裂 16 mm 薄隔板端孔。',
], perimeterDowels, [...need(perimeterDowels), tool(1)], 18, crossFlat, [0.44, 0.78, 1.0], {
  hardwareBadge: { iconKind: 'dowel', count: 6 },
  loupe: { kind: 'dowel-tap', anchorPos: perimeterDowels[2].assembledPos, caption: '外围木销留出约 15 mm 接合外框' },
});

addStep([
  '合拢底框板与左右厚侧框板', '将十字组件对准 A 底框板中央木销孔垂直压实，再从左右合上两块 B 加厚侧框板，对齐中间木销与底部螺丝过孔。',
  '先确认侧板与底板接缝贴紧对齐；靠螺丝强行拉合歪斜的蜂窝板接口容易压碎板芯。', '依次分离左右侧框与底框',
  '螺钉全部退出后，两人托住柜体，沿横向平稳拔出左右 B 侧框，再分离 A 底框。', '移动 38 mm 厚框板时保护外侧拐角。',
], [bottomPanel, ...sidePanels], need([bottomPanel, ...sidePanels]), 14, upright, [0.58, 0.36, 1.0], {
  caution: { icon: 'align', text: '两侧板中间木销孔朝内对准横隔板，外端沉孔与底板对齐' },
  callouts: [callout(bottomPanel, 'A'), callout(sidePanels[0], 'B 2×', sidePanels)],
});

addStep([
  '平稳盖合加厚蜂窝顶框板', '双手抬平 A 顶框板，使中央两孔精准套入上竖隔板木销，同时四角过孔对准左右侧框板端孔。',
  '确认顶板沉孔朝上；若一角略翘，微抬重新对正中央木销再轻压落位。', '平抬揭开厚顶框板',
  '退下顶部四颗内六角螺丝后，一人扶稳侧框，另一人双手水平抬起顶框板。', '沉孔周围饰面较薄，卸板后避免硬物碰撞孔口。',
], [topPanel], need([topPanel]), 11, upright, [0.58, 0.44, 1.0], {
  callouts: [callout(topPanel, 'A')],
});

addStep([
  '背向放平柜体，锁紧四颗底框粗螺钉', '两人托稳柜体背面朝下垫在纸箱上，从底框外侧依次旋入四颗 F 长内六角粗螺钉（#104322），交叉两轮拧紧。',
  '先将四颗螺钉各自手动拧入几牙咬合，确认四条接缝贴齐后再用 4 mm 内六角扳手对角锁紧至齐平。', '背向放平柜体并退下底框螺钉',
  '两人托起空柜背面朝下放在垫纸上，用 4 mm 内六角扳手交叉松开并退出四颗底框粗螺钉。', '退最后两颗螺钉时扶住两侧框，防止框体散开。',
], bottomScrews, [...need(bottomScrews), tool(0)], 7, backDown, [0.52, 0.68, 1.0], {
  usesAllenKey: true,
  hardwareBadge: { iconKind: 'screw', count: 4 },
  loupe: { kind: 'cam-bolt', anchorPos: bottomScrews[0].assembledPos, caption: '65 mm 粗螺钉拧至沉孔齐平即停手' },
  caution: { icon: 'two-people', text: '放平柜体与翻正立起时建议两人合力扶稳框架' },
});

addStep([
  '翻正立起，锁紧顶框并装防倾倒角码', '两人扶正立起书架，从顶板外侧交叉拧紧四颗 F 粗螺钉；随后在顶板下方后左右两角装好 G 防倾倒角码、H 垫片与 I 固定螺钉。',
  '墙面端须按家中实际墙体自备膨胀栓锚固；全部紧固后再摆放书本与收纳盒，检查四格接缝平齐不晃。', '解除上墙固定并松开顶框螺钉',
  '清空四格收纳盒后，一人扶住柜身解除墙端固定、拆下角码与垫片，再用内六角扳手交叉卸下顶部四颗粗螺钉。', '五金按粗螺钉、木销、角码套件分袋封装。',
], [...topScrews, ...gussets, ...washers, ...wallScrews], [...need([...topScrews, ...gussets, ...washers, ...wallScrews]), tool(0), tool(2)], 2, upright, [0.58, 0.36, 1.0], {
  usesAllenKey: true,
  hardwareBadge: { iconKind: 'wall-bracket', count: 2 },
  loupe: { kind: 'wall-bracket', anchorPos: gussets[0].assembledPos, caption: '角码贴紧顶板底面后缘，垫片与螺钉压实' },
  caution: { icon: 'wall', text: '使用前务必按墙体类型通过 L 型角码上墙固定，防止前倾' },
});

for (const p of parts) {
  p.tip = steps[p.stepIndex].tip;
  p.disassembleTip = steps[p.stepIndex].disassembleTip!;
}

// 14 comfortable grouped Build Tasks
const buildTasks: BuildTask[] = [];
function addTask(guideStepIndex: number, id: string, ps: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string, hardwareHint?: string) {
  buildTasks.push({
    id, label, sublabel, partIds: ids(ps), primaryPartId: ps[0].id, guideStepIndex, interaction,
    needsAlignment: interaction === 'snap',
    ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
    ...(hardwareHint ? { hardwareHint } : {}),
  });
}

addTask(0, 'kallax-fit-lower', [lowerDivider], 'snap', '立起下方竖隔板', '窄边两个深木销孔朝上');
addTask(0, 'kallax-fit-center-dowels', centerDowels, 'tap-hammer', '敲入两枚中央长木销', '沿轴轻敲三下，留出上截穿接横隔板', '#101350 × 2');
addTask(1, 'kallax-fit-horizontal', [horizontalDivider], 'snap', '套入贯通横隔板', '对准中央两枚长木销平稳下压');
addTask(1, 'kallax-fit-upper', [upperDivider], 'snap', '接上上方竖隔板', '旋转对齐并与下竖隔板成一直线');
addTask(2, 'kallax-fit-perimeter-dowels', perimeterDowels, 'tap-hammer', '敲入六枚外围定位木销', '上下端各两枚、左右端各一枚定位销', '#101350 × 6');
addTask(3, 'kallax-fit-bottom', [bottomPanel], 'snap', '合拢厚底框板', '沉孔朝外、木销孔朝内接住十字底端');
addTask(3, 'kallax-fit-left', [sidePanels[0]], 'snap', '合上左侧厚框板', '中央木销孔朝向横隔板左端');
addTask(3, 'kallax-fit-right', [sidePanels[1]], 'snap', '合上右侧厚框板', '同步对准横隔板木销与底板螺丝孔');
addTask(4, 'kallax-fit-top', [topPanel], 'snap', '盖上厚顶框板', '沉孔朝上对齐中央木销与两侧框');
addTask(5, 'kallax-tighten-bottom', bottomScrews, 'screw', '锁紧四颗底框粗螺钉', '背向放平，长按转动 4 mm 扳手交叉拧紧', '#104322 × 4');
addTask(6, 'kallax-tighten-top', topScrews, 'screw', '翻正锁紧四颗顶框螺钉', '长按将顶板四角粗螺钉收进沉孔齐平', '#104322 × 4');
addTask(6, 'kallax-fit-brackets', gussets, 'snap', '贴合两只防倾倒 L 型角码', '置入顶板下方后左右内角贴紧背缘', '#103693 × 2');
addTask(6, 'kallax-fit-washers', washers, 'click-latch', '扣齐四片角码垫片', '顶板底面与靠墙侧各配一片金属垫片', '#100823 × 4');
addTask(6, 'kallax-fasten-brackets', wallScrews, 'screw', '拧紧角码固定木螺钉', '长按拧紧两颗角码顶板固定螺钉', '#109049 × 2');

const frontView = frame(parts, (p) => pose(p.assembledPos, p.assembledRot), upright, [0.56, 0.34, 1.0]);

export const kallaxModel: FurnitureModelDefinition = {
  meta: {
    id: 'kallax', series: 'KALLAX', cnName: '卡莱克 2×2 四格书架', articleNumber: '202.758.14',
    subtitle: '浅橡木 · 38 mm 蜂窝厚边框与防倾倒角码', category: 'shelf', categoryLabel: '书架与搁架',
    dimensions: '77 × 39 × 77 cm',
    materialSummary: '浅橡木蜂窝饰面板 · 8 枚实木销 · 8 颗内六角粗螺钉 · 防倾倒角码套组',
    difficulty: '进阶', estimatedMinutes: 25,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '16 mm 内部十字隔板以长木销定位，38 mm 蜂窝厚外框用八颗粗螺钉收紧，并配墙面防倾倒角码。',
    swatchHex: '#E3CDA9', floorRingRadius: 0.54,
    defaultCameraPos: frontView.cameraPos, defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: [1.27, 1.02, 1.65], heroCameraTarget: [0, 0.395, 0],
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/kallax-qia-lai-ke-ge-jia-dan-yuan-qian-xiang-mu-wen-20275814/',
  },
  parts, steps, buildTasks, prepGuide,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, build }) => [spec.id, build(palette)]));
  },
};
