import * as THREE from 'three';
import {
  createCamLockGroup, createDowelGroup, createStudioMaterialPalette, finalizeBuiltPart,
  type StudioMaterialPalette, type StudioSurfaceKey,
} from '../three/materials';
import { buildPanelPart, createPanelGeometry, rectangularOutline, type PanelBore } from './panelGeometry';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureModelDefinition,
  PartPose, PartSpec, PrepGuide, StepNeedItem, StepSpec, Vec3,
} from '../types/furniture';

const width = 1, height = 2.01, depth = .58;
const sideT = .018, crossT = .022, innerX = width / 2 - sideT;
const innerW = 2 * innerX, rear = -depth / 2, front = depth / 2;
const footH = .012, sideH = height - footH, sideY = footH + sideH / 2;
const topY = height - crossT / 2, baseY = .085;
const plinthY = (baseY - crossT / 2 + footH) / 2, plinthH = 2 * (plinthY - footH);
const plinthZ = front - .04;
const rebateZ = rear + .014, rebateW = .008, backT = .003;
const backY = (topY + baseY) / 2, backH = topY - baseY + .012;
const backW = innerW + 2 * rebateW - .002, backZ = rebateZ - backT / 2;
const rowZ = [-.22, .22];
const rowStart = .144, rowPitch = .032, holeRows = 57;
const holeY = (index: number) => rowStart + index * rowPitch;
const shelfY = [holeY(8) + .0134, holeY(55) + .0134];
const shelfT = .018, shelfW = innerW - .002, shelfD = .521;
const barY = holeY(46) - .012;
const barRadius = .0125, socketDepth = .014;
const anchorX = .35, anchorZ = -.253;
const sides = [-1, 1] as const;
type Side = typeof sides[number];
type Key = keyof typeof catalogue;
type Piece = [THREE.BufferGeometry, StudioSurfaceKey, Vec3?];
type Entry = { part: PartSpec; size: Vec3; make: (p: StudioMaterialPalette) => BuiltPartObject };
type GuideCopy = [title: string, description: string, tip: string, undoTitle: string, undoDescription: string, undoTip: string];

const catalogue = {
  A: ['白色侧板', '199.8 × 58 × 1.8 cm', 'panel-tall'],
  B: ['白色顶板', '96.4 × 58 × 2.2 cm', 'panel-wide'],
  C: ['白色底板', '96.4 × 58 × 2.2 cm', 'panel-wide'],
  D: ['前踢脚板', '96.4 × 6.2 × 1.8 cm', 'plinth'],
  E: ['折叠纤维背板', '97.8 × 192.6 × 0.3 cm', 'back-panel'],
  F: ['KOMPLEMENT 白色搁板', '96.2 × 52.1 × 1.8 cm', 'shelf-panel'],
  G: ['KOMPLEMENT 钢挂衣杆', '94.0 × Ø 2.5 cm', 'rail-label'],
  dowel: ['定位木销', '8 × 30 mm', 'dowel'],
  bolt: ['偏心连接杆', '34 mm', 'cam-bolt'],
  cam: ['十字偏心轮', 'Ø 15 mm', 'cam-lock'],
  foot: ['调节脚', 'M8 × Ø 16 mm', 'leg'],
  nail: ['背板钉', '1.6 × 18 mm', 'nail'],
  bracket: ['防倾倒角码', '32 × 30 × 20 mm', 'wall-bracket'],
  anchorScrew: ['角码固定螺丝', '4 × 16 mm', 'screw'],
  pin: ['搁板托销', 'Ø 5 mm', 'shelf-pin'],
  socket: ['金属挂杆托座', 'Ø 28 mm', 'rail-pair'],
  socketScrew: ['托座固定螺丝', 'Ø 5 × 11 mm', 'screw'],
} as const;
const woodKeys = new Set<Key>(['A', 'B', 'C', 'D', 'E', 'F']);
const letterKeys = new Set<Key>([...woodKeys, 'G']);
const entries: Entry[] = [];
const groups = new Map<Key, PartSpec[]>();
const zero: Vec3 = [0, 0, 0];
const q = Math.PI / 2;
const flat: Vec3 = [q, 0, 0];

const pose = (pos: Vec3, rot: Vec3 = zero, approachOffset?: Vec3): PartPose => ({ pos, rot, approachOffset });
const assembled = (p: PartSpec) => pose(p.assembledPos, p.assembledRot, p.approachOffset);
const ids = (parts: PartSpec[]) => parts.map(p => p.id);
const turned = (profile: [number, number][], n = 20) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), n);
const blind = (mouth: Vec3, axis: PanelBore['axis'], side: Side, r: number, d: number): PanelBore => ({
  mouth, axis, side, profile: [[0, r], [d, r], [d, 0]],
});

function register(
  key: Key, suffix: string, step: number, placement: PartPose,
  unpack: PartPose, explodeOffset: Vec3, size: Vec3,
  build: (p: StudioMaterialPalette, id: string) => BuiltPartObject,
  screwAxis?: PartSpec['screwAxis'],
) {
  const [name, specDetail, iconKind] = catalogue[key];
  const id = 'pax-' + suffix;
  const part: PartSpec = {
    id, name, enName: suffix.replace(/-/g, ' '),
    category: woodKeys.has(key) ? (key === 'D' ? 'rail' : 'panel') : key === 'G' ? 'rail' : 'hardware',
    material: key === 'E' ? '涂饰纤维板' : woodKeys.has(key) ? '白色贴面板材' : key === 'dowel' ? '实木' : key === 'foot' ? '钢芯 · 尼龙底座' : '镀锌钢',
    partCode: letterKeys.has(key) ? key : undefined, dimensions: specDetail, specDetail, iconKind,
    stepIndex: step, assembledPos: placement.pos, assembledRot: placement.rot,
    approachOffset: placement.approachOffset ?? zero, unpackPos: unpack.pos, unpackRot: unpack.rot,
    explodeOffset, tip: '', disassembleTip: '', screwAxis,
  };
  entries.push({ part, size, make: p => build(p, id) });
  const group = groups.get(key) ?? [];
  group.push(part);
  groups.set(key, group);
  return part;
}

function solid(
  key: Key, suffix: string, step: number, placement: PartPose,
  unpack: PartPose, explode: Vec3, size: Vec3, pieces: () => Piece[],
  screwAxis?: PartSpec['screwAxis'],
) {
  return register(key, suffix, step, placement, unpack, explode, size, (p, id) => {
    const group = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const edges: THREE.LineSegments[] = [];
    for (const [geometry, finish, [x, y, z] = zero] of pieces()) {
      const mesh = new THREE.Mesh(geometry, p[finish].clone());
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 32), p.edge.clone());
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      edge.position.copy(mesh.position);
      group.add(mesh, edge);
      meshes.push(mesh);
      edges.push(edge);
    }
    return finalizeBuiltPart(id, { group, meshes, edges }, woodKeys.has(key));
  }, screwAxis);
}

const joints = [
  { key: 'B', y: topY, z: 0, h: crossT, d: depth, boltZ: [-.17, .17], dowelZ: [-.117, .117], camFace: -1 },
  { key: 'C', y: baseY, z: 0, h: crossT, d: depth, boltZ: [-.17, .17], dowelZ: [-.117, .117], camFace: 1 },
  { key: 'D', y: plinthY, z: plinthZ, h: plinthH, d: sideT, boltZ: [], dowelZ: [plinthZ], camFace: 1 },
] as const;
const feetZ = [-.21, .21];

const sideBoards = sides.map((sx, i) => {
  const x = sx * (innerX + sideT / 2);
  const half = sideT / 2;
  // Six-sided cross-section removes the inner rear corner continuously.
  const outline: [number, number][] = sx > 0
    ? [[-half + rebateW, rear], [half, rear], [half, front], [-half, front], [-half, rebateZ], [-half + rebateW, rebateZ]]
    : [[-half, rear], [half - rebateW, rear], [half - rebateW, rebateZ], [half, rebateZ], [half, front], [-half, front]];
  const inner = -sx * half;
  const side = -sx as Side;
  const bores: PanelBore[] = [
    ...rowZ.flatMap(z => Array.from({ length: holeRows }, (_, j) => blind([inner, holeY(j) - sideY, z], 'x', side, .00255, .0115))),
    ...joints.flatMap(j => [
      ...j.dowelZ.map(z => blind([inner, j.y - sideY, z], 'x', side, .0041, .0155)),
      ...j.boltZ.map(z => blind([inner, j.y - sideY, z], 'x', side, .003, .012)),
    ]),
    blind([inner, barY - sideY, 0], 'x', side, .00255, .0115),
    ...feetZ.map(z => blind([0, -sideH / 2, z], 'y', -1, .0041, .016)),
  ];
  return solid('A', i ? 'right-side' : 'left-side', i ? 3 : 2,
    pose([x, sideY, 0], zero, [sx * .16, 0, 0]),
    pose([-1.30 + i * .64, half, 0], [0, q, -sx * q]), [sx * .25, 0, 0], [sideT, sideH, depth],
    () => [[createPanelGeometry(outline, sideH, bores), 'matteWhite']]);
});

const camOffset = .021;
const crossBoards = joints.map((j, i) => {
  // Rotate a height-by-depth profile so the extrusion runs across the width.
  const face = j.camFace;
  const endBores = sides.flatMap(sx => [
    ...j.dowelZ.map(z => blind([sx * innerX, 0, z - j.z], 'x', sx, .0041, .016)),
    ...j.boltZ.map(z => blind([sx * innerX, 0, z - j.z], 'x', sx, .0038, camOffset)),
    ...j.boltZ.map(z => blind([sx * (innerX - camOffset), face * j.h / 2, z - j.z], 'y', face, .0076, .016)),
  ]);
  if (i === 0) {
    for (const sx of sides) endBores.push(blind([sx * anchorX, -j.h / 2, anchorZ + .011], 'y', -1, .00165, .017));
  }
  const cutY = i === 0 ? .006 : -.006;
  const profile: [number, number][] = i === 0
    ? [[-j.h / 2, rebateZ], [cutY, rebateZ], [cutY, rear], [j.h / 2, rear], [j.h / 2, front], [-j.h / 2, front]]
    : [[-j.h / 2, rear], [cutY, rear], [cutY, rebateZ], [j.h / 2, rebateZ], [j.h / 2, front], [-j.h / 2, front]];
  const unpack = i === 2 ? pose([1.20, sideT / 2, -1.03], flat) : pose([1.20, j.h / 2, -.68 + i * .62]);
  return solid(j.key, ['top', 'base', 'plinth'][i], 2,
    pose([0, j.y, j.z], zero, [-.14, 0, 0]), unpack,
    [[0, .26, 0], [0, -.06, .12], [0, -.045, .21]][i] as Vec3,
    [innerW, j.h, j.d],
    () => [[i === 2
      ? createPanelGeometry(rectangularOutline(innerW, sideT), j.h, endBores)
      : createPanelGeometry(profile, innerW, endBores, { rotation: new THREE.Euler(0, 0, q) }),
    'matteWhite']]);
});

const back = solid('E', 'folding-back', 5, pose([0, backY, backZ], zero, [0, 0, -.12]),
  pose([.17, backT / 2 + .0005, 0], flat), [0, .04, -.26], [backW, backH, backT], () => {
    const gap = .0012, leafW = (backW - gap) / 2;
    return [
      ...sides.map((sx): Piece => [new THREE.BoxGeometry(leafW, backH, backT), 'matteWhite', [sx * (leafW + gap) / 2, 0, 0]]),
      [new THREE.BoxGeometry(.017, backH - .010, .0005), 'matteWarmGrey', [0, 0, -backT / 2 - .00025]],
    ];
  });

const shelves = shelfY.map((y, i) => solid('F', 'shelf-' + i, 8,
  pose([0, y, 0], zero, [0, .025, .27]), pose([1.20, shelfT / 2, .54 + i * .56]),
  [0, .04 + i * .06, .24], [shelfW, shelfT, shelfD],
  () => [[new THREE.BoxGeometry(shelfW, shelfT, shelfD), 'matteWhite']]));
const barL = innerW - .024;
const bar = solid('G', 'clothes-rail', 10, pose([0, barY, 0], [0, 0, q], [0, .09, 0]),
  pose([1.20, barRadius, 1.46], [0, 0, q]), [0, .10, .24], [2 * barRadius, barL, 2 * barRadius],
  () => [[new THREE.CylinderGeometry(barRadius, barRadius, barL, 32), 'steel']]);

function bag(x: number, z: number, y: number, rot: Vec3 = flat) {
  return pose([x, y, z], rot);
}

const dowelJoints = joints.flatMap((j, owner) => sides.flatMap(sx => j.dowelZ.map(z => ({ j, owner, sx, z }))));
const dowels = dowelJoints.map(({ j, sx, z }, i) => register('dowel', 'dowel-' + i, 0,
  pose([sx * innerX, j.y, z], [0, 0, q], [sx * .055, 0, 0]),
  bag(-1.61 + i * .075, 1.12, .004), [sx * .14, .04, .045], [.008, .03, .008],
  (p, id) => finalizeBuiltPart(id, createDowelGroup(p.dowel, p.edge, .03, .004), false, true)));

const camJoints = joints.flatMap(j => sides.flatMap(sx => j.boltZ.map(z => ({ j, sx, z }))));
const bolts = camJoints.map(({ j, sx, z }, i) => solid('bolt', 'bolt-' + i, 1,
  pose([sx * innerX, j.y, z], [0, 0, sx * q], [-sx * .06, 0, 0]),
  bag(-1.61 + i * .075, 1.19, .0037), [sx * .15, .07, .075], [.0074, .034, .0074], () => [
    [turned([[0, -.012], [.0024, -.012], [.0029, -.010], [.0029, 0], [.0037, 0], [.0037, .001], [.0025, .001], [.0025, .017], [.0036, .018], [.0036, .021], [0, .022]]), 'metal'],
    ...[.004, .007, .010].map((y): Piece => [new THREE.TorusGeometry(.0027, .00024, 6, 16).rotateX(q), 'metal', [0, -y, 0]]),
  ], 'y'));
const cams = camJoints.map(({ j, sx, z }, i) => {
  const face = j.camFace;
  const rot = new THREE.Euler(face < 0 ? Math.PI : 0, 0, 0);
  const orientation = new THREE.Quaternion().setFromEuler(rot);
  orientation.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sx * face * q + Math.PI));
  const euler = new THREE.Euler().setFromQuaternion(orientation);
  return register('cam', 'cam-' + i, 3, pose([sx * (innerX - camOffset), j.y + face * j.h / 2, z],
    [euler.x, euler.y, euler.z], [0, face * .048, 0]), bag(-1.61 + i * .075, 1.26, .008, zero),
    [sx * .12, face * .08, .04], [.015, .016, .015],
    (p, id) => finalizeBuiltPart(id, createCamLockGroup(p.metal, p.socket, p.edge), false), 'y');
});

const feet = sides.flatMap((sx, i) => feetZ.map((z, j) => solid('foot', `adjuster-${i}-${j}`, 4,
  pose([sx * (innerX + sideT / 2), footH, z], zero, [0, -.085, 0]),
  bag(-1.61 + (i * 2 + j) * .075, 1.33, .008, flat), [sx * .09, -.04, z * .28], [.016, .026, .016], () => [
    [turned([[0, -.012], [.007, -.012], [.008, -.010], [.008, -.002], [.0068, 0], [0, 0]]), 'rubber'],
    [turned([[0, -.002], [.004, -.002], [.0038, .014], [0, .014]]), 'metal'],
    ...[.003, .006, .009, .012].map(y => [new THREE.TorusGeometry(.0037, .00022, 6, 14).rotateX(q), 'metal', [0, y, 0]] as Piece),
  ], 'y')));

const nailLocations: [number, number][] = [
  ...sides.flatMap(sx => Array.from({ length: 9 }, (_, i): [number, number] => [sx * (innerX + .004), .19 + i * .209])),
  ...[baseY, topY].flatMap(y => [-.38, -.19, .19, .38].map((x): [number, number] => [x, y])),
];
const nails = nailLocations.map(([x, y], i) => solid('nail', 'back-nail-' + i, 5,
  pose([x, y, backZ - backT / 2], flat, [0, 0, -.045]), bag(-1.63 + (i % 13) * .052, 1.43 + Math.floor(i / 13) * .05, .002),
  [x * .055, .028, -.31], [.004, .019, .004], () => [
    [turned([[0, -.001], [.0019, -.001], [.0019, 0], [.0008, 0], [.0008, .015], [0, .018]], 14), 'metal'],
  ]));

// A perforated flange, bent at 90° to a slotted wall plate.
function flange(w: number, l: number, r: number, slot = false) {
  const shape = new THREE.Shape(rectangularOutline(w, l).map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = new THREE.Path();
  if (slot) {
    hole.absarc(0, .003, r, 0, Math.PI, false);
    hole.absarc(0, -.003, r, Math.PI, 2 * Math.PI, false);
    hole.closePath();
  } else hole.absarc(0, 0, r, 0, Math.PI * 2, false);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: .002, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -.001);
}
const anchors = sides.map((sx, i) => solid('bracket', 'wall-bracket-' + i, 6,
  pose([sx * anchorX, topY - crossT / 2 - .001, anchorZ], zero, [0, -.072, 0]),
  bag(-1.60 + i * .09, 1.56, .005, [-q, 0, 0]), [sx * .08, .14, -.09], [.02, .064, .056], () => [
    [flange(.02, .032, .0023).rotateX(q), 'steel', [0, 0, .011]],
    [flange(.02, .030, .0035, true), 'steel', [0, -.014, -.004]],
  ]));

function screwPieces(length: number, radius: number, shaftRadius: number): Piece[] {
  const shape = new THREE.Shape(), slot = new THREE.Path();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const a = radius * .14, b = radius * .62;
  const points = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a],
    [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]];
  for (const [i, [x, y]] of points.entries()) {
    if (i === 0) slot.moveTo(x, y);
    else slot.lineTo(x, y);
  }
  slot.closePath();
  shape.holes.push(slot);
  const head = new THREE.ExtrudeGeometry(shape, { depth: .0007, bevelEnabled: false, curveSegments: 10 })
    .rotateX(q).translate(0, -.0013, 0);
  const shaft = turned([[0, -.0013], [radius, -.0013], [radius, 0],
    [shaftRadius, .001], [shaftRadius, length - .003], [0, length]]);
  return [[head, 'metal'], [shaft, 'metal']];
}
const anchorScrews = sides.map((sx, i) => solid('anchorScrew', 'wall-bracket-screw-' + i, 6,
  pose([sx * anchorX, topY - crossT / 2 - .002, anchorZ + .011], zero, [0, -.055, 0]),
  bag(-1.42 + i * .055, 1.56, .004), [sx * .08, .09, -.09], [.007, .019, .007],
  () => screwPieces(.016, .0034, .0018), 'y'));

const pins = shelfY.flatMap((_, i) => sides.flatMap((sx, j) => rowZ.map((z, k) => solid('pin', `shelf-pin-${i}-${j}-${k}`, 7,
  pose([sx * innerX, holeY(i === 0 ? 8 : 55), z], [0, 0, -sx * q], [-sx * .058, 0, 0]),
  bag(-1.60 + (i * 4 + j * 2 + k) * .055, 1.64, .0045), [sx * -.075, .03, z * .2], [.009, .023, .009], () => [
    [turned([[0, -.012], [.0044, -.012], [.0044, -.002], [.004, 0], [.00245, 0], [.00245, .010], [0, .011]]), 'steel'],
  ]))));

const mounts = sides.map((sx, i) => solid('socket', 'rail-socket-' + i, 9,
  pose([sx * innerX, barY, 0], [0, 0, sx * q], [-sx * .07, 0, 0]),
  bag(-1.60 + i * .09, 1.72, .014), [-sx * .10, .07, .035], [.028, socketDepth, .044], () => {
    const radius = .014, lip = new THREE.Shape();
    lip.absarc(0, 0, radius, 0, Math.PI * 2, false);
    const screwHole = new THREE.Path();
    screwHole.absarc(0, 0, .0027, 0, Math.PI * 2, false);
    lip.holes.push(screwHole);
    // An open saddle lets the bar be lowered onto both sockets from above.
    const innerRadius = barRadius + .0004;
    const collar = new THREE.Shape();
    const points: THREE.Vector2[] = [];
    const curve = (r: number, start: number, end: number) => {
      for (let i = 0; i <= 16; i++) {
        const t = start + (end - start) * i / 16;
        points.push(new THREE.Vector2(sx * r * Math.cos(t), r * Math.sin(t)));
      }
    };
    points.push(new THREE.Vector2(sx * .008, -radius));
    curve(radius, -q, -3 * q);
    points.push(new THREE.Vector2(sx * .008, radius), new THREE.Vector2(sx * .008, innerRadius));
    curve(innerRadius, q, 3 * q);
    points.push(new THREE.Vector2(sx * .008, -innerRadius));
    collar.setFromPoints(points);
    return [
      [new THREE.ExtrudeGeometry(lip, { depth: .002, bevelEnabled: false }).rotateX(-q), 'steel'],
      [new THREE.ExtrudeGeometry(collar, { depth: socketDepth - .002, bevelEnabled: false }).rotateX(-q).translate(0, .002, 0), 'steel'],
    ];
  }));
const mountScrews = sides.map((sx, i) => solid('socketScrew', 'rail-socket-screw-' + i, 9,
  pose([sx * (innerX - .002), barY, 0], [0, 0, -sx * q], [-sx * .044, 0, 0]),
  bag(-1.42 + i * .055, 1.72, .004), [-sx * .13, .07, .035], [.008, .014, .008],
  () => screwPieces(.011, .0033, .0024), 'x'));

const parts = entries.map(entry => entry.part);
const partSizes = new Map(entries.map(entry => [entry.part.id, entry.size]));
const tools: PrepGuide['tools'] = [
  { id: 'phillips', name: '十字螺丝刀（PH2）', iconKind: 'screwdriver', required: true, workaround: '可用棘轮手柄配 PH2 批头，手拧到止点。' },
  { id: 'hammer', name: '小铁锤', iconKind: 'hammer', required: true, workaround: '木销可用橡胶槌或垫木块轻敲，细背板钉使用小铁锤。' },
  { id: 'pad', name: '铺地软垫', iconKind: 'panel-wide', required: false, workaround: '可铺平外包装瓦楞纸保护白色饰面。' },
  { id: 'level', name: '水平尺', iconKind: 'tool', required: false, workaround: '可先校准手机水平仪，再测柜底前后与左右。' },
  { id: 'tape', name: '卷尺', iconKind: 'tool', required: true, workaround: '可用无弹性细绳比对两条对角线。' },
];
const checklist: PrepGuide['checklist'] = [...groups].sort(([a], [b]) => Number(letterKeys.has(b)) - Number(letterKeys.has(a)) || a.localeCompare(b)).map(([key, members]) => {
  const [name, spec, iconKind] = catalogue[key];
  return { id: key, code: letterKeys.has(key) ? key : undefined, name, spec, iconKind, qty: members.length, partIds: ids(members), isHardware: !letterKeys.has(key) };
});
const upright = pose(zero);
const onSide = pose([height / 2, width / 2, 0], [0, 0, q]);
const faceDown = pose([0, front, -height / 2], flat);

function matrix({ pos, rot }: PartPose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...pos);
}

function frame(visible: PartSpec[], placement: (p: PartSpec) => PartPose, stage: PartPose, direction: Vec3) {
  const corners: THREE.Vector3[] = [];
  const root = matrix(stage);
  for (const p of visible) {
    const [w, h, d] = partSizes.get(p.id)!;
    const transform = new THREE.Matrix4().multiplyMatrices(root, matrix(placement(p)));
    for (const sx of sides) for (const sy of sides) for (const sz of sides) {
      corners.push(new THREE.Vector3(sx * w / 2, sy * h / 2, sz * d / 2).applyMatrix4(transform));
    }
  }
  const center = new THREE.Box3().setFromPoints(corners).getCenter(new THREE.Vector3());
  const forward = new THREE.Vector3(...direction).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  const aperture = Math.tan(THREE.MathUtils.degToRad(17.5)) * .80;
  const distance = Math.max(...corners.map(v => {
    const offset = v.clone().sub(center);
    return offset.dot(forward) + Math.max(Math.abs(offset.dot(up)), Math.abs(offset.dot(right)) / .72) / aperture;
  }));
  return { cameraPos: forward.multiplyScalar(distance).add(center).toArray(), cameraTarget: center.toArray() };
}

const unpacked = (p: PartSpec) => pose(p.unpackPos!, p.unpackRot!);
const unpackView = frame(parts, unpacked, upright, [.12, 2.7, 1]);
const prepGuide: PrepGuide = {
  tools, checklist, floorSpace: '至少 3.4 × 3.4 米；先核对柜体翻起所需净高', people: '两人，合框、翻身、立起和上墙时一起扶稳',
  notInBoxNote: '墙钉及锚栓按墙体另配。搁板和挂衣杆使用独立 KOMPLEMENT 配件。',
  unpackCameraPos: unpackView.cameraPos, unpackCameraTarget: unpackView.cameraTarget,
  unpackCallouts: checklist.filter(item => item.code).map(item => {
    const first = parts.find(p => p.id === item.partIds[0])!;
    const [x, y, z] = first.unpackPos!;
    return { id: item.id, text: item.qty > 1 ? `${item.code} ${item.qty}×` : item.code!, pos: [x, y + .045, z], partIds: item.partIds };
  }),
};

const steps: StepSpec[] = [];
const buildTasks: BuildTask[] = [];
function guide(
  copy: GuideCopy, active: PartSpec[], stagePose: PartPose, remaining: number,
  features: Pick<StepSpec, 'hardwareBadge' | 'loupe' | 'caution' | 'partOverrides'> = {},
  toolIds: string[] = [], anchors = active,
) {
  const index = steps.length;
  const [title, description, tip, disassembleTitle, disassembleDescription, disassembleTip] = copy;
  const placement = (p: PartSpec) => features.partOverrides?.[p.id] ?? assembled(p);
  const visible = features.partOverrides
    ? parts.filter(p => features.partOverrides?.[p.id] || active.includes(p))
    : parts.filter(p => p.stepIndex <= index);
  const needItems: StepNeedItem[] = checklist.flatMap(item => {
    const needed = anchors.filter(p => item.partIds.includes(p.id));
    return needed.length ? [{ iconKind: item.iconKind, code: item.code, name: item.name, spec: item.spec, qty: String(needed.length), highlightPartIds: ids(needed) }] : [];
  });
  for (const tool of tools.filter(item => toolIds.includes(item.id))) needItems.push({ name: tool.name, iconKind: tool.iconKind });
  const callouts = checklist.flatMap(item => {
    const associated = anchors.filter(p => item.partIds.includes(p.id));
    if (!associated.length) return [];
    const [x, y, z] = placement(associated.find(p => p === anchorScrews[1] || p === mountScrews[1]) ?? associated[0]).pos;
    return [{ id: item.id, text: item.code ?? item.name, sub: associated.length > 1 ? `${associated.length}×` : undefined, pos: [x, y, z] as Vec3, partIds: ids(associated) }];
  });
  steps.push({
    index, title, description, tip, disassembleTitle, disassembleDescription, disassembleTip,
    partIds: ids(active), hardwareSummary: needItems.filter(item => item.qty).map(item => `${item.name} × ${item.qty}`).join(' · '),
    stagePose, estimatedMinutesLeft: remaining, needItems, callouts, ...features,
    ...(features.partOverrides ? { isolateParts: true } : {}),
    ...frame(visible, placement, stagePose, stagePose === upright ? [.55, index < 2 ? 2 : .27, 1] : [.44, 1.35, 1]),
  });
}

function task(suffix: string, parts: PartSpec[], interaction: BuildInteractionKind, label: string, sublabel: string) {
  buildTasks.push({
    id: 'pax-' + suffix, label, sublabel, partIds: ids(parts), primaryPartId: parts[0].id, interaction,
    needsAlignment: false, guideStepIndex: steps.length - 1, ...(interaction === 'tap-hammer' ? { tapCount: 3 } : {}),
  });
}

const badge = (key: Key, members: PartSpec[]) => ({ iconKind: catalogue[key][2], count: members.length });
const dowelPrep: Record<string, PartPose> = {};
for (const board of crossBoards) dowelPrep[board.id] = unpacked(board);
for (const [i, dowel] of dowels.entries()) {
  const { j, owner, sx, z } = dowelJoints[i];
  const board = crossBoards[owner];
  const [bx, by, bz] = board.unpackPos!;
  dowelPrep[dowel.id] = pose([bx + sx * innerX, by, bz + (owner === 2 ? 0 : z - j.z)], [0, 0, q], [sx * .055, 0, 0]);
}
guide(['给顶板、底板和踢脚板装木销', '在包装纸板上平放 B、C、D，把十枚木销轻敲入两端的定位孔。', '每枚木销留出约 15 mm。',
  '收好定位木销', '用手沿孔轴拔出松动的木销。', '较紧的木销可留在板内，用纸包住外露端。'],
  dowels, upright, 65, {
    partOverrides: dowelPrep, hardwareBadge: badge('dowel', dowels),
    loupe: { kind: 'dowel-tap', anchorPos: dowelPrep[dowels[0].id].pos },
    caution: { icon: 'protect', text: '先垫平瓦楞纸再放板，保护白色饰面。' },
  }, ['hammer', 'pad'], [...crossBoards, ...dowels]);
task('tap-dowels', dowels, 'tap-hammer', '敲入十枚定位木销', '轻敲至保留半截外露');

const boltPrep = { ...dowelPrep };
for (const side of sideBoards) boltPrep[side.id] = unpacked(side);
for (const [i, bolt] of bolts.entries()) {
  const { j, sx, z } = camJoints[i];
  const side = sideBoards[sx < 0 ? 0 : 1];
  const placed = unpacked(side);
  const location = new THREE.Vector3(-sx * sideT / 2, j.y - sideY, z).applyMatrix4(matrix(placed));
  boltPrep[bolt.id] = pose(location.toArray(), zero, [0, .060, 0]);
}
guide(['给两块侧板装连接杆', '让两块 A 板的排孔朝上，把八枚偏心连接杆拧入顶端与底端的预钻孔。', '连接杆肩部刚贴侧板即停手。',
  '从侧板退下连接杆', '扶住侧板，逐一逆时针旋出连接杆。', '收齐八枚，避免划伤饰面。'],
  bolts, upright, 58, {
    partOverrides: boltPrep, hardwareBadge: badge('bolt', bolts), loupe: { kind: 'cam-bolt', anchorPos: boltPrep[bolts[0].id].pos },
  }, ['phillips'], [...sideBoards, ...bolts]);
task('drive-bolts', bolts, 'screw', '拧入八枚连接杆', '确认两块侧板的连接杆镜像对应');

guide(['以左侧板为底接上顶底板和踢脚板', '左侧板外面朝下，两人扶住顶板、底板和踢脚板，对齐木销和连接杆插入。', '顶底板的背槽应与左侧板后口连成一线。',
  '提离左侧板上的三块横板', '一人按住左侧板，另一人逐块垂直提走横板。', '离开销头后再将各板平放。'],
  [sideBoards[0], ...crossBoards], onSide, 51, {
    caution: { icon: 'two-people', text: '长侧板保持平放，扶住尚未锁紧的横板。' },
  });
task('lay-left', [sideBoards[0]], 'snap', '铺好左侧板', '排孔朝上，后槽对齐背面');
task('fit-crossboards', crossBoards, 'snap', '合入顶板、底板和踢脚板', '横板沿木销轴线压入');

guide(['盖上右侧板，锁紧八枚偏心轮', '让右侧板与顶、底板和踢脚板对齐后平稳盖合。偏心轮箭头对准连接杆，旋至止点。', '依序锁紧两侧顶角和底角。',
  '释放偏心轮并移开右侧板', '回转偏心轮到开位，再由两人平抬右侧板。', '可先松开顶板，再松底板。'],
  [sideBoards[1], ...cams], onSide, 44, {
    hardwareBadge: badge('cam', cams), loupe: { kind: 'cam-lock', anchorPos: cams[0].assembledPos, caption: '箭头先朝向板端连接杆' },
  }, ['phillips']);
task('close-frame', [sideBoards[1]], 'snap', '盖合右侧板', '两人协调，让各连接杆同时进孔');
task('lock-cams', cams, 'cam-lock', '锁紧四角八枚偏心轮', '拧至止点即可');

guide(['装上四只调节脚', '柜身仍然侧卧，在两块侧板的底端各装前后两只调节脚。', '四只调节脚先拧到同样的露出量。',
  '取下调节脚', '在侧卧状态下将四只调节脚依次旋出。', '尼龙底朝外的一端用于手拧。'],
  feet, onSide, 37, { hardwareBadge: badge('foot', feet) });
task('adjuster-feet', feet, 'screw', '旋入四枚调节脚', '钢螺杆朝向预装螺孔');

guide(['翻成正面朝下，装背板并钉牢', '两人将柜身翻成正面朝下。展开两折背板并落入背槽，量等两条对角线，再沿四边钉牢。', '中间折缝拉直，钉头与板面贴合。',
  '起钉并取下折叠背板', '垫木保护柜面后起钉，向上抬走整张背板。', '折回背板时托住中缝，避免扯裂。'],
  [back, ...nails], faceDown, 31, {
    hardwareBadge: badge('nail', nails), loupe: { kind: 'back-nail', anchorPos: nails[0].assembledPos },
    caution: { icon: 'align', text: '钉第一颗钉前先量两条对角线，确认柜体方正。' },
  }, ['hammer', 'tape', 'pad']);
task('seat-back', [back], 'slide-track', '展开并嵌入长背板', '沿背槽落下，四边全部坐实');
task('nail-back', nails, 'tap-hammer', '沿四边钉牢背板', '交替固定对边，保持柜体方正');

guide(['立起调平并安装防倾倒角码', '两人一起把柜身立起。用水平尺检查底板，调整四脚，将两只防倾倒角码固定在顶板下并与墙体连接。', '仍需按墙体材质选择墙面固定件。',
  '拆开墙面固定并收起角码', '先清空柜内物品，请另一人扶稳衣柜，再解除墙面固定并从顶板卸下角码。', '两人扶住柜身后再放平。'],
  [...anchors, ...anchorScrews], upright, 23, {
    hardwareBadge: badge('anchorScrew', anchorScrews),
    loupe: { kind: 'wall-bracket', anchorPos: anchors[0].assembledPos },
    caution: { icon: 'wall', text: '柜体超过两米。两人扶立并固定到墙体后，再安装搁板和挂衣杆。' },
  }, ['phillips', 'level']);
task('position-anchors', anchors, 'snap', '贴合顶部防倾倒角码', '长孔朝向墙面');
task('fasten-anchors', anchorScrews, 'screw', '把角码拧到柜顶板内侧', '配合适合墙体的固定件完成上墙');

guide(['在排孔里扣入八枚托销', '按标记选择上下两层孔位，每层在两块侧板的前后孔各压入一枚托销。', '沿排孔数孔位，确保每层四个支点等高。',
  '抽出八枚搁板托销', '先抬离两块搁板，再沿孔口方向抽出托销。', '用另一只手护住孔周饰面。'],
  pins, upright, 15, { hardwareBadge: badge('pin', pins), loupe: { kind: 'shelf-pin', anchorPos: pins[0].assembledPos } });
task('clip-pins', pins, 'click-latch', '扣入两组搁板托销', '左右两侧一一对应');

guide(['滑入上下两块白色搁板', '逐块将搁板放入柜口，沿前后方向推到托销正上方，再轻轻放平。', '轻按各角，确认四处均已落稳。',
  '抬起并取出两块搁板', '清空搁板，双手托起前缘再平移取出。', '先卸下层可留出抬板空间。'],
  shelves, upright, 11);
task('lower-shelf', [shelves[0]], 'slide-track', '滑入下层搁板', '两侧同步送入');
task('upper-shelf', [shelves[1]], 'slide-track', '滑入上层搁板', '居中放稳后检查四角');

guide(['固定一对金属挂杆托座', '在上层板下方，将两只挂杆托座固定在左右侧板对应高度。', '两座中心必须同高，托座开口朝上。',
  '拆下挂杆托座', '先卸挂杆，再旋出固定螺丝并取下两只托座。', '扶住托座避免跌落。'],
  [...mounts, ...mountScrews], upright, 7, { hardwareBadge: badge('socketScrew', mountScrews) }, ['phillips']);
task('seat-rail-mounts', mounts, 'snap', '对齐左右托座', '托座开口朝上');
task('fasten-rail-mounts', mountScrews, 'screw', '拧紧两只托座', '手拧到托座贴稳侧板');

guide(['挂上金属衣杆', '将横杆两端对准左右托座的上开口，平稳落入托座。', '轻摇横杆，确认两端均在托座内。',
  '卸下金属衣杆', '移走衣物后，托住横杆两端，从托座中解开并取下。', '双手托住横杆，从上开口垂直抬起。'],
  [bar], upright, 2, {}, [], [...mounts, bar]);
task('latch-rail', [bar], 'click-latch', '扣入金属挂衣杆', '确认两端完全落座');

for (const part of parts) {
  part.tip = steps[part.stepIndex].tip;
  part.disassembleTip = steps[part.stepIndex].disassembleTip!;
}
const hero = frame(parts, assembled, upright, [.52, .26, 1]);

export const paxModel: FurnitureModelDefinition = {
  meta: {
    id: 'pax', series: 'PAX', cnName: '帕克思 衣柜框架', articleNumber: '105.886.55',
    category: 'storage', categoryLabel: '衣柜', dimensions: '100 × 58 × 201 cm',
    subtitle: '白色衣柜框架 · KOMPLEMENT 双排调节孔',
    materialSummary: '白色贴面板、折叠纤维背板、镀锌钢挂杆与连接件',
    difficulty: '进阶', estimatedMinutes: 65,
    partCount: parts.filter(p => p.category !== 'hardware').length,
    hardwareCount: parts.filter(p => p.category === 'hardware').length,
    tagline: '两米高白色柜身，内壁双排孔可调整两层搁板与挂衣空间。',
    swatchHex: '#F0EDE5', floorRingRadius: .66,
    defaultCameraPos: hero.cameraPos, defaultCameraTarget: hero.cameraTarget,
    heroCameraPos: hero.cameraPos, heroCameraTarget: hero.cameraTarget,
    ikeaUrl: 'https://www.ikea.cn/cn/zh/p/pax-pa-ke-si-yi-gui-kuang-jia-bai-se-10588655/',
  },
  parts, prepGuide, steps, buildTasks,
  buildParts() {
    const palette = createStudioMaterialPalette();
    return new Map(entries.map(({ part, make }) => [part.id, make(palette)]));
  },
};
