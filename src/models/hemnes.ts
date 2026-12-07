import * as THREE from 'three';
import { createCamLockGroup, createDowelGroup, createStudioMaterialPalette, finalizeBuiltPart, type StudioMaterialPalette, type StudioSurfaceKey } from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type { BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition, PartPose, PartSpec, PrepGuide, StepNeedItem, StepSpec, UnpackChecklistItem, Vec3 } from '../types/furniture';

const W = 1.08, D = 0.50, H = 0.96;
const topT = 0.026, legW = 0.042, sideT = 0.018;
const bodyW = 1.02, bodyD = 0.46, bodyZ = -0.008;
const legX = (bodyW - legW) / 2;
const legFrontZ = bodyZ + (bodyD - legW) / 2;
const legBackZ = bodyZ - (bodyD - legW) / 2;
const legH = H - topT;
const innerW = bodyW - 2 * legW;
const sideX = (innerW + sideT) / 2;
const sideD = legFrontZ - legBackZ - legW;
const sideZ = bodyZ;
const panelBottom = 0.110;
const panelH = legH - panelBottom;
const panelY = panelBottom + panelH / 2;
const rebateZ = legBackZ - 0.009, rebateW = .010;
const backT = 0.004, backZ = rebateZ - backT / 2;
const backW = innerW + 2 * (rebateW - .001), backH = .807;
const backY = .119 + backH / 2;
const bottomY = 0.128;
const bottomD = legFrontZ - legW / 2 - rebateZ;
const bottomZ = rebateZ + bottomD / 2;
const apronY = .138, braceY = .910;
const railYs = [0.429, 0.686] as const;
const drawerYs = [0.184, 0.441, 0.698] as const;
const drawerH = 0.233, drawerW = innerW - 0.004, drawerD = 0.405;
const drawerFront = .222, drawerCenterZ = drawerFront - drawerD / 2;
const runnerZ = .002, runnerY = .032, railH = .020;
const runnerX = innerW / 2 - .0015;
const railHoles = [-.11, .11] as const;
const knobX = .24;
const camInset = .020;
const signs = [-1, 1] as const;
type Sign = typeof signs[number];

type Code = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I';
type Hardware = 'knob-screw' | 'dowel' | 'cam-bolt' | 'cam-lock' | 'rail' | 'rail-screw' | 'knob' | 'nail' | 'wall-bracket' | 'screw';
type ItemKey = Code | Hardware;
const zero: Vec3 = [0, 0, 0];
const quarter = Math.PI / 2;
type Piece = { geometry: THREE.BufferGeometry; surface: StudioSurfaceKey; position?: Vec3; rotation?: Vec3 };
type Entry = { spec: PartSpec; make: (p: StudioMaterialPalette) => BuiltPartObject };
type Catalogue = Record<string, [name: string, spec: string, icon: string]>;

const boardInfo = {
  A: ['倒角实木顶板', '108 × 50 × 2.6 cm', 'panel-wide'],
  B: ['实木方柱立腿', '93.4 × 4.2 × 4.2 cm', 'leg'],
  C: ['黑褐实木侧板', '82.4 × 37.6 × 1.8 cm', 'panel-tall'],
  D: ['底部拱形前围裙板', '93.6 × 9.2 × 1.8 cm', 'plinth'],
  E: ['前横档', '93.6 × 2 × 1.8 cm', 'rail-pair'],
  F: ['柜体底板', '93.6 × 40.8 × 1.8 cm', 'panel-wide'],
  G: ['薄纤维背板', '95.4 × 80.7 × 0.4 cm', 'back-panel'],
  H: ['大容量松木抽屉', '93.2 × 40.5 × 23.3 cm', 'drawer-unit'],
  I: ['柜体背加固条', '93.6 × 3.2 × 1.8 cm', 'rail-label'],
} satisfies Catalogue;

const hardwareInfo = {
  dowel: ['实木定位木销', '8 × 30 mm', 'dowel'],
  'cam-bolt': ['偏心螺杆', '34 mm', 'cam-bolt'],
  'cam-lock': ['偏心轮锁扣', 'Ø 15 mm', 'cam-lock'],
  rail: ['金属滚轮导轨', '370 mm', 'rail-pair'],
  'rail-screw': ['导轨固定螺丝', '3.5 × 12 mm', 'screw'],
  knob: ['圆形黑铁拉手', 'Ø 28 mm', 'bolt'],
  'knob-screw': ['拉手固定螺丝', '4 × 20 mm', 'screw'],
  nail: ['背板固定钉', '1.6 × 20 mm', 'nail'],
  'wall-bracket': ['防倾倒角码', '30 × 30 × 18 mm', 'wall-bracket'],
  screw: ['角码固定螺丝', '4 × 16 mm', 'screw'],
} satisfies Catalogue;

const entries: Entry[] = [];
const groups = new Map<ItemKey, PartSpec[]>();

function piece(geometry: THREE.BufferGeometry, surface: StudioSurfaceKey, position: Vec3 = zero, rotation?: Vec3): Piece {
  return { geometry, surface, position, rotation };
}
function register(
  key: ItemKey, suffix: string, pos: Vec3, rot: Vec3, step: number,
  make: (p: StudioMaterialPalette, id: string) => BuiltPartObject, opts: Partial<PartSpec> = {},
) {
  const isBoard = key in boardInfo;
  const [name, detail, icon] = isBoard ? boardInfo[key as Code] : hardwareInfo[key as Hardware];
  const id = 'hemnes-' + suffix;
  const spec: PartSpec = {
    id, name, enName: suffix.replace(/-/g, ' '),
    category: isBoard ? (key === 'B' ? 'leg' : key === 'D' || key === 'E' || key === 'I' ? 'rail' : 'panel') : 'hardware',
    material: isBoard ? (key === 'G' ? '纤维背板' : key === 'H' ? '黑褐松木面 · 原木抽箱' : '黑褐实心松木') : key === 'dowel' ? '实木' : key === 'knob' ? '黑漆铸铁' : '镀锌钢',
    dimensions: detail, specDetail: detail, partCode: isBoard ? key : undefined, iconKind: icon,
    stepIndex: step, assembledPos: pos, assembledRot: rot, approachOffset: [0, 0.08, 0], explodeOffset: [0, 0.14, 0.12],
    tip: '', disassembleTip: '', ...opts,
  };
  entries.push({ spec, make: (p) => make(p, id) });
  const list = groups.get(key) ?? [];
  list.push(spec); groups.set(key, list);
  return spec;
}
function multi(key: ItemKey, suffix: string, pos: Vec3, rot: Vec3, step: number, make: (p: StudioMaterialPalette) => Piece[], opts: Partial<PartSpec> = {}) {
  return register(key, suffix, pos, rot, step, (p, id) => {
    const group = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const edges: THREE.LineSegments[] = [];
    for (const { geometry, surface, position = zero, rotation } of make(p)) {
      const m = new THREE.Mesh(geometry, p[surface].clone());
      m.position.set(...position);
      if (rotation) m.rotation.set(...rotation);
      m.castShadow = m.receiveShadow = true;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 34), p.edge.clone());
      e.position.copy(m.position); e.rotation.copy(m.rotation);
      group.add(m, e); meshes.push(m); edges.push(e);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, key in boardInfo, key === 'dowel');
  }, opts);
}

// ---------------------------------------------------------------------------
// Geometry Builders
// ---------------------------------------------------------------------------

function turned(profile: [number, number][], n = 16) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
}
function blind(mouth: Vec3, axis: PanelBore['axis'], side: Sign, radius: number, depth: number): PanelBore {
  return { mouth, axis, side, profile: [[0, radius], [depth, radius], [depth, 0]] };
}

function drivenFastener(profile: [number, number][], faceY: number, face: Sign, r: number): Piece[] {
  const depth = 0.0006, shape = new THREE.Shape(), slot = new THREE.Path();
  shape.absarc(0, 0, r, 0, Math.PI * 2, false);
  const a = r * 0.16, b = r * 0.62;
  [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]]
    .forEach(([x, y], i) => (i === 0 ? slot.moveTo(x, y) : slot.lineTo(x, y)));
  slot.closePath();
  shape.holes.push(slot);
  const head = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 8, bevelEnabled: false })
    .rotateX(-face * quarter).translate(0, faceY - face * depth, 0);
  return [piece(turned(profile, 18), 'metal'), piece(head, 'metal')];
}

const topStations = signs.flatMap(sx => [legFrontZ, legBackZ].map(z => ({ sx, z })));
const topBores = topStations.flatMap(({ sx, z }) => [
  blind([sx * legX, -topT / 2, z + .011], 'y', -1, .0031, .013),
  blind([sx * legX, -topT / 2, z - .011], 'y', -1, .0042, .016),
]);
for (const sx of signs) topBores.push(blind([sx * .38, -topT / 2, -.221], 'y', -1, .00165, .016));
const topPanel = multi('A', 'top', [0, H - topT / 2, 0], zero, 5, () => [
  piece(createPanelGeometry(rectangularOutline(W, D), topT, topBores, {
    bevel: .003, faceOutline: rectangularOutline(W - .006, D - .006),
  }), 'blackBrown'),
], {
  explodeOffset: [0, 0.24, 0], approachOffset: [0, 0.14, 0],
  unpackPos: [0, topT / 2, -1.10], unpackRot: zero,
});

// Back posts have a real rebate to accept the fiberboard edge from the rear.
const legs = signs.flatMap((sx, i) => signs.map((sz, j) => {
  const z = sz < 0 ? legBackZ : legFrontZ;
  const half = legW / 2, inside = -sx * half, cut = rebateZ - legBackZ;
  const outline: [number, number][] = sz > 0 ? rectangularOutline(legW, legW) : sx > 0
    ? [[-half + rebateW, -half], [half, -half], [half, half], [-half, half], [-half, cut], [-half + rebateW, cut]]
    : [[-half, -half], [half - rebateW, -half], [half - rebateW, cut], [half, cut], [half, half], [-half, half]];
  const side = -sx as Sign;
  const bores: PanelBore[] = [
    blind([0, legH / 2, -.011], 'y', 1, .0041, .0155),
    blind([0, legH / 2, .011], 'y', 1, .0038, camInset),
    blind([inside, legH / 2 - camInset, .011], 'x', side, .0076, .022),
    blind([inside, (sz > 0 ? apronY : braceY) - legH / 2, 0], 'x', side, .0031, .012),
    ...(sz > 0 ? railYs.map(y => blind([inside, y - legH / 2, 0], 'x', side, .0041, .016)) : []),
    ...[.265, .765].map(y => blind([sideT / 2 * sx - sx * half, y - legH / 2, -sz * half], 'z', -sz as Sign, .0041, .016)),
  ];
  return multi('B', `leg-${i}-${j}`, [sx * legX, legH / 2, z], zero, sx < 0 ? 2 : 4, () => [
    piece(createPanelGeometry(outline, legH, bores), 'blackBrown'),
  ], {
    explodeOffset: [sx * 0.16, 0.04, sz * 0.10], approachOffset: [sx * 0.10, 0, 0],
    unpackPos: [-1.33 + (i * 2 + j) * 0.085, legW / 2, -.73], unpackRot: [quarter, 0, 0],
  });
}));

const sidePanels = signs.map((sx, i) => multi('C', i ? 'side-right' : 'side-left', [sx * sideX, panelY, sideZ], zero, i ? 4 : 2, () => {
  const inside = -sx * sideT / 2, face = -sx as Sign;
  const bores = [
    ...drawerYs.flatMap(y => railHoles.map(z => blind([inside, y + runnerY - panelY, runnerZ + z - sideZ], 'x', face, .00145, .012))),
    ...railHoles.map(z => blind([inside, bottomY - panelY, z], 'x', face, .0041, .0155)),
    ...signs.flatMap(sz => [.265, .765].map(y => blind([0, y - panelY, sz * sideD / 2], 'z', sz, .0041, .016))),
  ];
  return [piece(createPanelGeometry(rectangularOutline(sideT, sideD), panelH, bores), 'blackBrown')];
}, {
  explodeOffset: [sx * 0.21, 0.06, 0], approachOffset: [sx * 0.12, 0, 0],
  unpackPos: [-.51 + i * .92, sideT / 2, -.51], unpackRot: [0, 0, -sx * quarter],
}));

// Arched front apron skirt (iconic HEMNES curved bottom cutout)
function lateralJointBores(thickness: number, face: Sign): PanelBore[] {
  return signs.flatMap(sx => [
    blind([sx * innerW / 2, 0, 0], 'x', sx, .0038, camInset),
    blind([sx * (innerW / 2 - camInset), 0, face * thickness / 2], 'z', face, .0076, .014),
  ]);
}

const apron = multi('D', 'apron', [0, apronY, legFrontZ], zero, 2, () => {
  const w = innerW, h = 0.092, t = 0.018;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(-w / 2 + 0.09, -h / 2);
  shape.quadraticCurveTo(0, -h / 2 + 0.058, w / 2 - 0.09, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const outline = shape.getPoints(24).slice(0, -1).map(({ x, y }): [number, number] => [x, y]);
  return [piece(createPanelGeometry(outline, t, lateralJointBores(t, -1), {
    rotation: new THREE.Euler(-quarter, 0, 0),
  }), 'blackBrown')];
}, {
  explodeOffset: [0, -0.05, 0.16], approachOffset: [-.10, 0, 0],
  unpackPos: [-0.51, 0.009, -.16], unpackRot: [quarter, 0, 0],
});

const bottomBoard = multi('F', 'bottom', [0, bottomY, bottomZ], zero, 2, () => [
  piece(createPanelGeometry(rectangularOutline(innerW, bottomD), .018, signs.flatMap(sx =>
    railHoles.map(z => blind([sx * innerW / 2, 0, sideZ + z - bottomZ], 'x', sx, .0041, .016)))), 'blackBrown'),
], {
  explodeOffset: [0, -0.04, 0], approachOffset: [-.10, 0, 0],
  unpackPos: [.39, .009, .295], unpackRot: zero,
});

const frontRails = railYs.map((y, i) => multi('E', `rail-${i}`, [0, y, legFrontZ], zero, 2, () => [
  piece(createPanelGeometry(rectangularOutline(innerW, 0.018), railH, signs.map(sx => blind([sx * innerW / 2, 0, 0], 'x', sx, .0041, .016))), 'blackBrown'),
], {
  explodeOffset: [0, 0.02 + i * 0.04, 0.15], approachOffset: [-.10, 0, 0],
  unpackPos: [-0.51, railH / 2, -.06 + i * .062], unpackRot: zero,
}));

const rearBrace = multi('I', 'rear-brace', [0, braceY, legBackZ], zero, 2, () => [
  piece(createPanelGeometry(rectangularOutline(innerW, 0.018), 0.032, lateralJointBores(.018, 1)), 'blackBrown'),
], {
  explodeOffset: [0, 0.08, -0.14], approachOffset: [-.10, 0, 0],
  unpackPos: [-0.51, 0.016, 0.074], unpackRot: zero,
});

const backPanel = multi('G', 'back', [0, backY, backZ], zero, 6, () => [
  piece(createPanelGeometry(rectangularOutline(backW, backT), backH), 'matteWarmGrey'),
], {
  explodeOffset: [0, 0.08, -0.22], approachOffset: [0, 0, -0.15],
  unpackPos: [0.52, backT / 2, .94], unpackRot: [quarter, 0, 0],
});

// Each runner is an L-section with two machined fixing holes and a front roller.
const runners = drawerYs.flatMap((y, rIdx) => signs.map((sx, sIdx) => multi('rail', `runner-${rIdx}-${sIdx}`,
  [sx * runnerX, y + runnerY, runnerZ], zero, 7, () => {
    const holes = railHoles.flatMap(z => [
      { mouth: [-.0015, 0, z] as Vec3, axis: 'x' as const, side: -1 as const, profile: [[0, .002], [.003, .002]] as PanelBore['profile'] },
      { mouth: [.0015, 0, z] as Vec3, axis: 'x' as const, side: 1 as const, profile: [[0, .002]] as PanelBore['profile'] },
    ]);
    return [
      piece(createPanelGeometry(rectangularOutline(.003, .37), .021, holes), 'steel'),
      piece(new THREE.BoxGeometry(.014, .002, .37), 'steel', [-sx * .0085, -.0095, 0]),
      piece(new THREE.CylinderGeometry(.0065, .0065, .005, 16).rotateZ(quarter), 'plasticLight', [-sx * .004, -.003, .172]),
    ];
  }, {
    explodeOffset: [-sx * .07, 0, .10], approachOffset: [-sx * .065, 0, 0],
    unpackPos: [-.97 + (rIdx * 2 + sIdx) * .036, .011, .62], unpackRot: zero,
  })));

const railScrewProfile: [number, number][] = [[0, .0008], [.0032, .0008], [.0032, .0012], [.0016, .002], [.0015, .011], [0, .0125]];
const runnerScrews = drawerYs.flatMap((y, rIdx) => signs.flatMap((sx, sIdx) => railHoles.map((dz, k) =>
  multi('rail-screw', `rscrew-${rIdx}-${sIdx}-${k}`, [sx * (runnerX - .0015), y + runnerY, runnerZ + dz], [0, 0, -sx * quarter], 7,
    () => drivenFastener(railScrewProfile, .0002, -1, .0032),
    { screwAxis: 'x', explodeOffset: [-sx * .105, 0, .11], approachOffset: [-sx * .045, 0, 0],
      unpackPos: [-.63 + (rIdx * 2 + sIdx) * .043, .0033, .64 + k * .045], unpackRot: [quarter, 0, 0] }))));

const frontT = .018, boxT = .014;
const drawerBoxW = innerW - .031, drawerBoxD = drawerD - frontT;
const drawerBoxH = .169, boxBottom = .028;
const faceZ = drawerD / 2 - frontT / 2;
const drawers = drawerYs.map((y, i) => multi('H', `drawer-${i}`, [0, y + drawerH / 2, drawerCenterZ], zero, 8, () => {
  const frontBores = signs.flatMap(sx => [
    { mouth: [sx * knobX, 0, -frontT / 2] as Vec3, axis: 'z' as const, side: -1 as const, profile: [[0, .0022], [frontT, .0022]] as PanelBore['profile'] },
    { mouth: [sx * knobX, 0, frontT / 2] as Vec3, axis: 'z' as const, side: 1 as const, profile: [[0, .0022]] as PanelBore['profile'] },
  ]);
  const boxY = boxBottom + (drawerBoxH - drawerH) / 2, boxZ = -frontT / 2;
  return [
    piece(createPanelGeometry(rectangularOutline(drawerW, frontT), drawerH, frontBores, {
      bevel: .0012, faceOutline: rectangularOutline(drawerW - .0024, frontT - .0024),
    }), 'blackBrown', [0, 0, faceZ]),
    ...signs.flatMap((sx): Piece[] => [
      piece(new THREE.BoxGeometry(boxT, drawerBoxH, drawerBoxD), 'pine', [sx * (drawerBoxW - boxT) / 2, boxY, boxZ]),
      piece(new THREE.BoxGeometry(.004, .011, .356), 'steel', [sx * (drawerBoxW / 2 + .002), boxBottom - drawerH / 2, boxZ]),
      piece(new THREE.CylinderGeometry(.0065, .0065, .007, 16).rotateZ(quarter), 'plasticLight',
        [sx * (drawerBoxW / 2 + .007), boxBottom - drawerH / 2, boxZ - .170]),
    ]),
    piece(new THREE.BoxGeometry(drawerBoxW - 2 * boxT, drawerBoxH, boxT), 'pine', [0, boxY, -drawerD / 2 + boxT / 2]),
    piece(new THREE.BoxGeometry(drawerBoxW - boxT, .004, drawerBoxD - boxT / 2), 'matteWarmGrey', [0, boxBottom - drawerH / 2 + .003, boxZ + boxT / 4]),
  ];
}, {
  explodeOffset: [0, 0.035 * i, 0.24 + i * 0.055], approachOffset: [0, 0, 0.24],
  unpackPos: [1.34, drawerH / 2, -.82 + i * .46], unpackRot: zero,
}));

const knobs = drawerYs.flatMap((y, i) => signs.map((sx, j) => multi('knob', `knob-${i}-${j}`,
  [sx * knobX, y + drawerH / 2, drawerFront], [quarter, 0, 0], 9, () => [
    piece(turned([[.002, 0], [.007, 0], [.006, .003], [.0045, .005], [.0045, .015], [.014, .017], [.014, .023], [.009, .026], [0, .0265]], 24), 'matteCharcoal'),
  ], {
    explodeOffset: [sx * .045, .03 * i, .30 + i * .055], approachOffset: [0, 0, .055],
    unpackPos: [1.02 + j * .075, .001, .38 + i * .073], unpackRot: zero,
  })));

const knobScrews = drawerYs.flatMap((y, i) => signs.map((sx, j) => multi('knob-screw', `knob-screw-${i}-${j}`,
  [sx * knobX, y + drawerH / 2, drawerFront - frontT], [quarter, 0, 0], 9,
  () => drivenFastener([[0, .0008], [.0035, .0008], [.0035, .0012], [.0019, .002], [.0019, .021], [0, .022]], .0002, -1, .0035),
  {
    screwAxis: 'z', explodeOffset: [sx * .03, .03 * i, .19 + i * .055], approachOffset: [0, 0, -.050],
    unpackPos: [1.23 + j * .075, .0035, .38 + i * .073], unpackRot: [quarter, 0, 0],
  })));

const dowelSites = [
  ...signs.flatMap(sx => railHoles.map(z => ({ owner: bottomBoard, pos: [sx * innerW / 2, bottomY, sideZ + z] as Vec3, axis: [sx, 0, 0] as Vec3 }))),
  ...frontRails.flatMap((owner, i) => signs.map(sx => ({ owner, pos: [sx * innerW / 2, railYs[i], legFrontZ] as Vec3, axis: [sx, 0, 0] as Vec3 }))),
  ...sidePanels.flatMap(owner => signs.flatMap(sz => [.265, .765].map(y => ({
    owner, pos: [owner.assembledPos[0], y, sideZ + sz * sideD / 2] as Vec3, axis: [0, 0, sz] as Vec3,
  })))),
  ...topStations.map(({ sx, z }) => ({ owner: topPanel, pos: [sx * legX, legH, z - .011] as Vec3, axis: [0, -1, 0] as Vec3 })),
];
function axialRotation(axis: Vec3): Vec3 {
  const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis)));
  return [rotation.x, rotation.y, rotation.z];
}
const dowels = dowelSites.map(({ pos, axis }, i) => register('dowel', `dowel-${i}`, pos, axialRotation(axis), 0,
  (p, id) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, .030, .004), false, true), {
    approachOffset: axis.map(n => n * .052) as Vec3,
    explodeOffset: [axis[0] * .095, axis[1] * .10 + .018, axis[2] * .09],
    unpackPos: [-1.14 + (i % 10) * .060, .0042, .116 + Math.floor(i / 10) * .055], unpackRot: [quarter, 0, 0],
  }));

const boltSites = [
  ...signs.flatMap((sx, i) => [legBackZ, legFrontZ].map((z, j) => ({
    owner: legs[i * 2 + j], pos: [sx * innerW / 2, j ? apronY : braceY, z] as Vec3, axis: [-sx, 0, 0] as Vec3,
  }))),
  ...topStations.map(({ sx, z }) => ({ owner: topPanel, pos: [sx * legX, legH, z + .011] as Vec3, axis: [0, -1, 0] as Vec3 })),
];
const boltProfile: [number, number][] = [[0, -.012], [.0025, -.012], [.0031, -.008], [.0031, 0], [.0036, 0], [.0036, .001], [.0025, .002], [.0025, .018], [.0033, .019], [.0033, .022]];
const bolts = boltSites.map(({ pos, axis }, i) => multi('cam-bolt', `bolt-${i}`, pos, axialRotation(axis), 1,
  () => drivenFastener(boltProfile, .022, 1, .0033), {
    screwAxis: 'y', approachOffset: axis.map(n => n * .055) as Vec3,
    explodeOffset: [axis[0] * .12, i < 4 ? .045 : .17, -.025],
    unpackPos: [-1.14 + i * .063, .004, .237], unpackRot: [quarter, 0, 0],
  }));

const camSites = [
  ...signs.flatMap(sx => [
    { pos: [sx * (innerW / 2 - camInset), apronY, legFrontZ - .009] as Vec3, out: [0, 0, -1] as Vec3, from: [sx, 0, 0] as Vec3, step: sx < 0 ? 3 : 4 },
    { pos: [sx * (innerW / 2 - camInset), braceY, legBackZ + .009] as Vec3, out: [0, 0, 1] as Vec3, from: [sx, 0, 0] as Vec3, step: sx < 0 ? 3 : 4 },
  ]),
  ...topStations.map(({ sx, z }) => ({
    pos: [sx * innerW / 2, legH - camInset, z + .011] as Vec3, out: [-sx, 0, 0] as Vec3, from: [0, 1, 0] as Vec3, step: 5,
  })),
];
const camLocks = camSites.map(({ pos, out, from, step }, i) => {
  const y = new THREE.Vector3(...out), z = new THREE.Vector3(...from).negate(), x = y.clone().cross(z);
  const rot = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return register('cam-lock', `cam-${i}`, pos, [rot.x, rot.y, rot.z], step,
    (p, id) => finalizeBuiltPart(id, createCamLockGroup(p.metal, p.socket, p.edge), false), {
      screwAxis: i < 4 ? 'z' : 'x', approachOffset: out.map(n => n * .050) as Vec3,
      explodeOffset: [Math.sign(pos[0]) * .08, i < 4 ? .035 : .14, out[2] * .085],
      unpackPos: [-1.14 + i * .063, .008, .298], unpackRot: zero,
    });
});

const nails = Array.from({ length: 12 }, (_, i) => {
  const x = i < 6 ? -0.40 + i * 0.16 : (i % 2 ? .472 : -.472);
  const y = i < 6 ? braceY : 0.22 + Math.floor((i - 6) / 2) * 0.28;
  return register('nail', `nail-${i}`, [x, y, backZ - backT / 2], [quarter, 0, 0], 6,
    (p, id) => buildPanelPart(id, turned([[0, -0.0008], [0.0018, -0.0008], [0.0018, 0], [0.0008, 0], [0.0008, 0.018], [0, 0.020]], 10), p.metal, p.edge, false),
    { approachOffset: [0, 0, -0.05], explodeOffset: [0, 0.04, -0.26], unpackPos: [-1.14 + i * 0.046, 0.002, .365], unpackRot: [quarter, 0, 0] });
});

function bracketPlate(length: number, slotted: boolean) {
  const outline = new THREE.Shape(rectangularOutline(.018, length).map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = new THREE.Path();
  if (slotted) {
    hole.absarc(0, .004, .0026, 0, Math.PI, false);
    hole.absarc(0, -.004, .0026, Math.PI, 2 * Math.PI, false);
    hole.closePath();
  } else hole.absarc(0, 0, .0021, 0, Math.PI * 2, false);
  outline.holes.push(hole);
  return new THREE.ExtrudeGeometry(outline, { depth: .002, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -.001);
}
const brackets = signs.map((sx, i) => multi('wall-bracket', `bracket-${i}`, [sx * .38, legH - .001, -.235], zero, 7, () => [
  piece(bracketPlate(.030, false).rotateX(quarter), 'steel', [0, 0, .014]),
  piece(bracketPlate(.030, true), 'steel', [0, -.014, -.006]),
], { explodeOffset: [sx * .05, .14, -.08], approachOffset: [0, -.05, 0], unpackPos: [-.56 + i * .055, .007, .365], unpackRot: [-quarter, 0, 0] }));

const bracketScrews = signs.map((sx, i) => multi('screw', `bscrew-${i}`, [sx * .38, legH - .002, -.221], zero, 7,
  () => drivenFastener([[0, .0009], [.0034, .0009], [.0034, .0012], [.0018, .002], [.0018, .014], [0, .016]], .0003, -1, .0034),
  { screwAxis: 'y', approachOffset: [0, -.05, 0], explodeOffset: [sx * .05, .12, -.08], unpackPos: [-.43 + i * .050, .0035, .365], unpackRot: [quarter, 0, 0] }));

// ---------------------------------------------------------------------------
// Framing, PrepGuide, StagePoses & BuildTasks
// ---------------------------------------------------------------------------

const parts = entries.map((e) => e.spec);
const list = (k: ItemKey) => groups.get(k)!;
const ids = (ps: PartSpec[]) => ps.map((p) => p.id);
const pose = (pos: Vec3, rot: Vec3 = zero): PartPose => ({ pos, rot });
const assembled = (p: PartSpec) => pose(p.assembledPos, p.assembledRot);
const matrix = (p: PartPose) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).setPosition(...p.pos);

function boundsOf(p: PartSpec): Vec3 {
  switch (p.partCode) {
    case 'A': return [W, topT, D];
    case 'B': return [legW, legH, legW];
    case 'C': return [sideT, panelH, sideD];
    case 'D': return [innerW, 0.092, 0.018];
    case 'E': return [innerW, railH, 0.018];
    case 'F': return [innerW, 0.018, bottomD];
    case 'G': return [backW, backH, backT];
    case 'H': return [drawerW, drawerH, drawerD];
    case undefined: return p.iconKind === 'rail-pair' ? [.016, .022, .37] : [.035, .035, .035];
    case 'I': return [innerW, 0.032, 0.018];
    default: return [.035, .035, .035];
  }
}

function frame(ps: PartSpec[], placement: (p: PartSpec) => PartPose, stagePose: PartPose, direction: Vec3) {
  const vs: THREE.Vector3[] = [];
  for (const p of ps) {
    const dims = boundsOf(p), m = matrix(stagePose).multiply(matrix(placement(p)));
    for (const sx of signs) for (const sy of signs) for (const sz of signs)
      vs.push(new THREE.Vector3(sx * dims[0] / 2, sy * dims[1] / 2, sz * dims[2] / 2).applyMatrix4(m));
  }
  const center = new THREE.Box3().setFromPoints(vs).getCenter(new THREE.Vector3());
  const fwd = new THREE.Vector3(...direction).normalize(), right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize(), up = fwd.clone().cross(right);
  const ap = Math.tan(THREE.MathUtils.degToRad(17.5)) * 0.80;
  let dist = 0;
  for (const v of vs) { v.sub(center); dist = Math.max(dist, v.dot(fwd) + Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) / 0.72) / ap); }
  return { cameraPos: fwd.multiplyScalar(dist).add(center).toArray() as Vec3, cameraTarget: center.toArray() as Vec3 };
}

const upright = pose(zero);
const sideDown = pose([legH / 2, bodyW / 2, 0], [0, 0, quarter]);
const faceDown = pose([0, D / 2, -H / 2], [quarter, 0, 0]);

const tools: PrepGuide['tools'] = [
  { id: 'phillips', name: '十字螺丝刀（PH2）', iconKind: 'screwdriver', required: true, workaround: '普通手动十字起子即可；实木拧偏心螺杆与抽屉拉手时控制手感，避免用电动起子拧滑丝。' },
  { id: 'hammer', name: '橡胶槌 / 小铁锤', iconKind: 'hammer', required: true, workaround: '敲木销可用厚书垫压手按；背部 12 枚背板钉建议用小铁锤逐颗钉实。' },
  { id: 'cardboard', name: '铺地纸箱/软垫', iconKind: 'panel-wide', required: false, workaround: '把外包装长瓦楞纸箱摊平垫在地上，翻面钉背板时保护黑褐色实木漆面。' },
  { id: 'tape', name: '卷尺', iconKind: 'tool', required: true, workaround: '可用无弹性细绳比对两道对角线。' },
];

const checklist: UnpackChecklistItem[] = (Object.keys({ ...boardInfo, ...hardwareInfo }) as ItemKey[]).map((key) => {
  const members = list(key), first = members[0];
  return { id: key, code: first.partCode, name: first.name, spec: first.specDetail!, qty: members.length, iconKind: first.iconKind!, partIds: ids(members), isHardware: first.category === 'hardware' };
});

const unpackView = frame(parts, (p) => pose(p.unpackPos!, p.unpackRot!), upright, [0.10, 2.75, 1.05]);
const prepGuide: PrepGuide = {
  tools, checklist, floorSpace: '3.3 × 2.8 米空地', people: '1–2 人（立起实木柜体时建议两人）',
  notInBoxNote: '随箱含防倾倒角码，请根据家中墙体（砖墙/石膏板/混凝土）另备墙面膨胀栓完成锁墙。',
  unpackCameraPos: unpackView.cameraPos, unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: (Object.keys(boardInfo) as Code[]).map((c) => {
    const ps = list(c), pos = [...ps[0].unpackPos!] as Vec3; pos[1] += 0.05;
    return { id: c, text: ps.length > 1 ? `${c} ${ps.length}×` : c, pos, partIds: ids(ps) };
  }),
};

function need(ps: PartSpec[]): StepNeedItem[] {
  return checklist.flatMap((item) => {
    const m = ps.filter((p) => item.partIds.includes(p.id));
    return m.length ? [{ iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec, qty: String(m.length), highlightPartIds: ids(m) }] : [];
  });
}
const tool = (i: number): StepNeedItem => ({ iconKind: tools[i].iconKind, name: tools[i].name, qty: '1' });

const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
type GuideCopy = [string, string, string, string, string, string];
function step(
  copy: GuideCopy, active: PartSpec[], needs: StepNeedItem[], remaining: number, st: PartPose,
  extra: Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'partOverrides'> = {},
  context = active,
) {
  const [title, description, tip, disassembleTitle, disassembleDescription, disassembleTip] = copy;
  const index = steps.length;
  const overrides = extra.partOverrides;
  const placement = (p: PartSpec) => overrides?.[p.id] ?? assembled(p);
  const visible = overrides ? parts.filter(p => overrides[p.id] || active.includes(p)) : parts.filter(p => p.stepIndex <= index);
  const direction: Vec3 = index < 2 ? [.30, 2, 1] : st === upright ? [.58, .34, 1] : [.50, 1.35, 1.05];
  const cam = frame(visible, placement, st, direction);
  const callouts = need(context).map(item => {
    const related = context.filter(p => item.highlightPartIds?.includes(p.id));
    return {
      id: related[0].id, text: item.code ?? item.name, sub: related.length > 1 ? `${related.length}×` : undefined,
      pos: placement(related.find(p => p === bracketScrews[1] || p === knobScrews[1]) ?? related[0]).pos, partIds: ids(related),
    };
  });
  steps.push({
    index, title, description, tip, disassembleTitle, disassembleDescription, disassembleTip,
    partIds: ids(active), stagePose: st, needItems: needs, estimatedMinutesLeft: remaining, callouts,
    hardwareSummary: needs.filter(n => n.qty).map(n => `${n.name} × ${n.qty}`).join(' · '), ...cam, ...extra,
    ...(overrides ? { isolateParts: true } : {}),
  });
}

function task(key: string, ps: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string) {
  buildTasks.push({
    id: 'hemnes-' + key, label, sublabel, partIds: ids(ps), primaryPartId: ps[0].id,
    interaction, guideStepIndex: steps.length - 1, needsAlignment: false, ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

function unpacked(p: PartSpec): PartPose {
  return pose(p.unpackPos!, p.unpackRot!);
}
type JointSite = { owner: PartSpec; pos: Vec3; axis: Vec3 };
function flatJoint(site: JointSite, placement: PartPose, distance: number): PartPose {
  const owner = site.owner;
  const orientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(...placement.rot));
  const axis = new THREE.Vector3(...site.axis).applyQuaternion(orientation).toArray();
  const pos = new THREE.Vector3(...site.pos).sub(new THREE.Vector3(...owner.assembledPos))
    .applyQuaternion(orientation).add(new THREE.Vector3(...placement.pos)).toArray();
  return { pos, rot: axialRotation(axis), approachOffset: axis.map(value => value * distance) as Vec3 };
}
const dowelOwners = [...new Set(dowelSites.map(site => site.owner))];
const dowelPrep: Record<string, PartPose> = {};
for (const owner of dowelOwners) {
  dowelPrep[owner.id] = owner === topPanel
    ? pose([0, topT / 2, -1.10], [0, 0, Math.PI])
    : unpacked(owner);
}
for (const [index, site] of dowelSites.entries()) dowelPrep[dowels[index].id] = flatJoint(site, dowelPrep[site.owner.id], .052);
step(['给顶板、底板、侧板和横档装木销', '把 A、C、E、F 平铺在软垫上，沿孔轴轻敲二十枚木销。', '木销留出约一半，方便随后对孔。',
  '收存端部木销', '拆开框体后拔出松动木销装袋，较紧的留在板内。', '搬运实木件时保护外露的销头。'],
  dowels, [...need([...dowelOwners, ...dowels]), tool(1), tool(2)], 60, upright, {
    partOverrides: dowelPrep, hardwareBadge: { iconKind: 'dowel', count: dowels.length },
    loupe: { kind: 'dowel-tap', anchorPos: dowelPrep[dowels[0].id].pos },
    caution: { icon: 'protect', text: '先摊平瓦楞纸，再翻放实木饰面。' },
  }, [...dowelOwners, ...dowels]);
task('tap-dowels', dowels, 'tap-hammer', '敲入二十枚定位木销', '沿孔轴轻敲，留出约一半长度');

const boltPrep = { ...dowelPrep };
for (const [i, leg] of legs.entries()) {
  const sx = i < 2 ? -1 : 1;
  boltPrep[leg.id] = pose(leg.unpackPos!, [0, quarter, -sx * quarter]);
}
for (const [index, site] of boltSites.entries()) boltPrep[bolts[index].id] = flatJoint(site, boltPrep[site.owner.id], .055);
step(['拧入八颗偏心连接杆', '柱脚内侧朝上，各装一颗连接杆；顶板底面朝上，在四角各装一颗。', '肩部贴合木面就停手。',
  '退下偏心连接杆', '从四柱与顶板逆时针旋出连接杆收袋。', '提走松开的螺杆，避免划伤实木。'],
  bolts, [...need([...legs, topPanel, ...bolts]), tool(0)], 53, upright, {
    partOverrides: boltPrep, hardwareBadge: { iconKind: 'cam-bolt', count: bolts.length },
    loupe: { kind: 'cam-bolt', anchorPos: boltPrep[bolts[0].id].pos },
  }, [...legs, topPanel, ...bolts]);
task('screw-bolts', bolts, 'screw', '拧入八颗偏心连接杆', '四颗入柱脚，四颗入顶板底面');

const leftShell = [legs[0], legs[1], sidePanels[0]];
const crossPieces = [bottomBoard, apron, ...frontRails, rearBrace];
const shellPrep: Record<string, PartPose> = {};
for (const [i, site] of [...dowelSites, ...boltSites].entries()) {
  const fastener = i < dowels.length ? dowels[i] : bolts[i - dowels.length];
  const owner = site.owner;
  if (leftShell.includes(owner)) shellPrep[fastener.id] = assembled(fastener);
  if (crossPieces.includes(owner)) {
    const placed = assembled(fastener);
    shellPrep[fastener.id] = { ...placed, approachOffset: [-.10, 0, 0] };
  }
}
step(['侧卧拼合左框和横向件', '将左侧前后柱脚外侧朝下平放，把左侧板插入两柱，再接上底板、前围裙、两条前横档和背加固条。', '拱口指向柱脚底端，背条后缘要接上背板槽。',
  '拆出左侧框与横向件', '沿连接件轴向分开横向件，再分离立柱和侧板。', '扶住拱形围裙较薄的中段。'],
  [...leftShell, ...crossPieces], need([...leftShell, ...crossPieces]), 46, sideDown,
  { partOverrides: shellPrep, caution: { icon: 'two-people', text: '一人固定前后立柱，另一人扶住横向件。' } });
task('left-shell', leftShell, 'snap', '铺好左侧立柱与侧板', '导轨孔朝上，背板槽齐线');
task('left-rails', crossPieces, 'snap', '插入横向板件和背条', '围裙弧口朝柜底');

const leftCams = camLocks.filter(c => c.stepIndex === 3);
const rightCams = camLocks.filter(c => c.stepIndex === 4);
const topCams = camLocks.filter(c => c.stepIndex === 5);
const leftPrep = Object.fromEntries([...leftShell, ...crossPieces, ...parts.filter(p => shellPrep[p.id])].map(p => [p.id, assembled(p)]));
step(['锁紧左前围裙和后背条的偏心轮', '把偏心轮放入围裙背面孔和背加固条内侧孔，箭头对准柱脚连接杆，转到止点。', '两颗偏心轮均从柜内操作。',
  '释放左侧两颗偏心轮', '一人扶住围裙及背条，另一人把偏心轮回转到开位。', '取下松动偏心轮收袋。'],
  leftCams, [...need(leftCams), tool(0)], 40, sideDown, {
    partOverrides: leftPrep, hardwareBadge: { iconKind: 'cam-lock', count: leftCams.length },
    loupe: { kind: 'cam-lock', anchorPos: leftCams[0].assembledPos },
  }, [apron, rearBrace, ...leftCams]);
task('lock-left', leftCams, 'cam-lock', '锁紧左侧偏心轮', '箭头先对准连接杆');

const rightShell = [legs[2], legs[3], sidePanels[1]];
const rightPrep = { ...leftPrep };
for (const part of leftCams) rightPrep[part.id] = assembled(part);
for (const [i, site] of [...dowelSites, ...boltSites].entries()) {
  const fastener = i < dowels.length ? dowels[i] : bolts[i - dowels.length];
  if (rightShell.includes(site.owner)) rightPrep[fastener.id] = assembled(fastener);
}
step(['盖合右侧框并锁紧偏心轮', '把右侧柱脚和侧板对准各横向件的接头盖合，再锁紧前围裙和后背条右端。', '检查两条横档的前缘是否与左侧等高。',
  '打开右侧框架', '松开右侧偏心轮后把右侧框平抬起来。', '两人同时抬起前后立柱。'],
  [...rightShell, ...rightCams], [...need([...rightShell, ...rightCams]), tool(0)], 34, sideDown, {
    partOverrides: rightPrep, hardwareBadge: { iconKind: 'cam-lock', count: rightCams.length },
    loupe: { kind: 'cam-lock', anchorPos: rightCams[0].assembledPos },
  });
task('close-right', rightShell, 'snap', '盖合右侧立柱与侧板', '同步对齐前、后端');
task('lock-right', rightCams, 'cam-lock', '锁紧右侧偏心轮', '围裙和背条各一枚');

step(['装倒角实木顶板并锁紧顶角', '柜体保持侧卧，将 A 顶板沿四角销头推入，再从柜内锁紧四枚偏心轮。', '调整四边探出量，确认左右对称后锁紧。',
  '卸下倒角实木顶板', '松开四角偏心轮，两人从板两端沿销头方向抬离。', '顶板平放到包装软垫上。'],
  [topPanel, ...topCams], [...need([topPanel, ...topCams]), tool(0)], 28, pose([H / 2, W / 2, 0], [0, 0, quarter]), {
    hardwareBadge: { iconKind: 'cam-lock', count: topCams.length },
    loupe: { kind: 'cam-lock', anchorPos: topCams[0].assembledPos },
  });
task('fit-top', [topPanel], 'snap', '合上倒角实木顶板', '四角同时对准后推入');
task('lock-top', topCams, 'cam-lock', '锁紧顶部四角偏心轮', '从柜内锁紧四枚偏心轮');

step(['翻面校方，装入薄背板并落钉', '将柜身正面朝下放稳，把 G 背板嵌入后柱槽口。量好对角线后沿顶边与两侧钉入十二枚背板钉。', '先确认柜身方正，后续抽屉才能平行滑行。',
  '起钉并取下薄背板', '用起钉器垫薄木片拔出背钉，再沿槽口提起背板。', '背钉收齐装袋。'],
  [backPanel, ...nails], [...need([backPanel, ...nails]), tool(1), tool(2), tool(3)], 22, faceDown, {
    hardwareBadge: { iconKind: 'nail', count: nails.length },
    loupe: { kind: 'back-nail', anchorPos: nails[0].assembledPos },
    caution: { icon: 'align', text: '两条对角线等长后，再沿边线钉入背钉。' },
  });
task('fit-back', [backPanel], 'slide-track', '将背板放入后柱槽口', '确认边缘与背条贴合');
task('nail-back', nails, 'tap-hammer', '钉入十二枚背板钉', '沿顶边与两侧均匀落钉');

step(['立起柜体，安装滑轨和防倾倒角码', '两人立起柜体。将六道滑轨靠紧侧板，滚轮朝前，拧紧导轨螺丝。将角码固定在顶板下方并连接墙体。', '检查三对滑轨的左右安装高度。',
  '拆下防倾倒角码与滑轨', '请另一人扶稳空柜，先解除墙体固定和角码，再拆下六道导轨。', '左右滑轨成对收好。'],
  [...runners, ...runnerScrews, ...brackets, ...bracketScrews],
  [...need([...runners, ...runnerScrews, ...brackets, ...bracketScrews]), tool(0)], 15, upright, {
    hardwareBadge: { iconKind: 'screw', count: runnerScrews.length + bracketScrews.length },
    loupe: { kind: 'wall-bracket', anchorPos: brackets[0].assembledPos },
    caution: { icon: 'wall', text: '选用与墙体相配的固定件。先固定家具，再装抽屉。' },
  });
task('fit-rails', runners, 'click-latch', '将六道导轨对准安装孔', '滚轮全部朝前');
task('screw-rails', runnerScrews, 'screw', '拧紧导轨螺丝', '每道滑轨两颗');
task('fit-anchors', brackets, 'snap', '放好顶后角码', '墙面长孔朝后');
task('screw-anchors', bracketScrews, 'screw', '拧紧柜端角码螺丝', '随后使用适配墙体的固定件锁墙');

step(['依次滑入下、中、上三只抽屉', '抬起抽屉前缘，让后方滚轮越过柜内前轮。放平抽屉，再双侧同步推入。', '出现单侧卡阻时，退回一些再对齐左右滑轨。',
  '抽出三只抽屉', '清空抽屉并拉到止位，略抬前缘，脱开滚轮后沿滑轨拉出。', '抽屉叠放时垫软纸保护漆面。'],
  drawers, need(drawers), 8, upright);
for (const [i, drawer] of drawers.entries()) {
  task(`slide-drawer-${i}`, [drawer], 'slide-track', `推入第 ${i + 1} 只抽屉`, '对准滚轮滑轨，保持双侧同步');
}

step(['给三只抽屉装上黑色圆拉手', '将拉手底座对准前板预钻孔。装配时可稍拉开当前抽屉，从内侧拧紧螺丝，再把抽屉推回。', '拉手底座贴平面板即可。',
  '拆下黑色圆拉手', '从抽屉内侧退下螺丝，扶住前侧拉手并取下。', '六个拉手分开包好。'],
  [...knobs, ...knobScrews], [...need([...drawers, ...knobs, ...knobScrews]), tool(0)], 4, upright, {
    hardwareBadge: { iconKind: 'screw', count: knobScrews.length },
  }, [...drawers, ...knobs, ...knobScrews]);
task('fit-knobs', knobs, 'snap', '把六只圆拉手对准前板孔', '每只抽屉左右各一个');
task('screw-knobs', knobScrews, 'screw', '从抽屉内侧拧紧拉手', '均匀锁牢后推回抽屉');

for (const p of parts) { p.tip = steps[p.stepIndex].tip; p.disassembleTip = steps[p.stepIndex].disassembleTip!; }
const frontView = frame(parts, assembled, upright, [0.58, 0.25, 1.0]);

export const hemnesModel: FurnitureModelDefinition = {
  meta: {
    id: 'hemnes', series: 'HEMNES', cnName: '汉尼斯 三斗抽屉柜', articleNumber: '303.556.88',
    category: 'storage', categoryLabel: '储物柜', dimensions: '108 × 50 × 96 cm',
    subtitle: '黑褐实心松木 · 外露柱脚与拱形底裙 · 三斗大抽屉',
    materialSummary: '黑褐染漆实心松木、原木抽箱、黑铁圆拉手、滚轮金属滑轨',
    difficulty: '进阶', estimatedMinutes: 60,
    partCount: parts.filter((p) => p.category !== 'hardware').length,
    hardwareCount: parts.filter((p) => p.category === 'hardware').length,
    tagline: '四根修长实木柱脚托起拱形底裙与外探倒角顶板，三只大抽屉配双黑铁圆拉手滑行顺畅。',
    swatchHex: '#4A3C35', floorRingRadius: 0.68,
    defaultCameraPos: frontView.cameraPos, defaultCameraTarget: frontView.cameraTarget,
    heroCameraPos: frontView.cameraPos, heroCameraTarget: frontView.cameraTarget,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/hemnes-han-ni-si-san-dou-chou-ti-gui-hei-he-se-30355688/',
  },
  parts, steps, buildTasks, prepGuide,
  buildParts() {
    const p = createStudioMaterialPalette();
    return new Map(entries.map(({ spec, make }) => [spec.id, make(p)]));
  },
};
