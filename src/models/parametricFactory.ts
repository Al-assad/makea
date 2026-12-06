import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  BuildInteractionKind, BuildTask, BuiltPartObject, FurnitureArchetype, FurnitureModelDefinition,
  IkeaCatalogItem, ParametricBlueprint, PartSpec, StepSpec, Vec3,
} from '../types/furniture';
import {
  createBeveledBoard, createDoubleEndedBoltGroup, createDowelGroup, createHexScrewGroup,
  createRoundedRectShape, createStudioMaterialPalette, finalizeBuiltPart, finishToneToSurfaceKey, type StudioMaterialPalette,
} from '../three/materials';
import { buildCamFastener, createPanelGeometry, rectangularOutline, type PanelBore } from './lack';

type Axis = 'x' | 'y' | 'z';
type Sign = -1 | 1;
type Surface = Exclude<keyof StudioMaterialPalette, 'edge'>;
type Profile = {
  outline: [number, number][];
  rotation?: THREE.Euler;
  bevel?: number;
  faceOutline?: [number, number][];
};
type MeshSpec = { geometry: THREE.BufferGeometry; surface?: Surface; at?: Vec3 };
type Piece = {
  spec: PartSpec;
  make: (palette: StudioMaterialPalette) => BuiltPartObject;
};
type Board = Piece & { size: Vec3; bores: PanelBore[] };
type Task = { pieces: Piece[]; align?: Axis; interaction?: BuildInteractionKind };
type Stage = {
  label: string; direction: string; undo: string; tip: string; tasks: Task[];
};

const signs = [-1, 1] as const;
const axisIndex: Record<Axis, number> = { x: 0, y: 1, z: 2 };
const origin: Vec3 = [0, 0, 0];
const defaultBlueprints: Record<IkeaCatalogItem['category'], ParametricBlueprint> = {
  stool: { archetype: 'step-stool', dimsCm: [43, 39, 50], finish: 'birch' },
  table: { archetype: 'four-leg-table', dimsCm: [55, 55, 45], finish: 'white' },
  storage: { archetype: 'cabinet-door', dimsCm: [60, 40, 70], finish: 'white' },
  shelf: { archetype: 'tall-bookcase', dimsCm: [80, 28, 180], finish: 'oak' },
  chair: { archetype: 'seating-chair', dimsCm: [48, 50, 85], finish: 'birch' },
  desk: { archetype: 'office-desk', dimsCm: [120, 60, 75], finish: 'white' },
};

function bounded(value: number | undefined, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function count(value: number | undefined, fallback: number, min: number, max: number) {
  return Math.round(bounded(value, fallback, min, max));
}
function sizeOf([w, h, d]: Vec3) {
  return [w, d, h].map((measure) => Math.round(measure * 1000)).join(' × ') + ' mm';
}
function along(axis: Axis, amount: number): Vec3 {
  const v: Vec3 = [0, 0, 0];
  v[axisIndex[axis]] = amount;
  return v;
}
function faceRotation(axis: Axis, outward: Sign): Vec3 {
  if (axis === 'x') return [0, 0, outward * Math.PI / 2];
  if (axis === 'z') return [-outward * Math.PI / 2, 0, 0];
  return [outward > 0 ? Math.PI : 0, 0, 0];
}
function box(size: Vec3, at?: Vec3, surface?: Surface): MeshSpec {
  return { geometry: new THREE.BoxGeometry(...size), at, surface };
}
function beveled([w, h, d]: Vec3, round = 0.003) {
  const bevel = Math.min(0.0012, h / 8, w / 8, d / 8);
  return createBeveledBoard(w, h, d, Math.min(round, w / 5, d / 5), bevel);
}
function roundedProfile(w: number, d: number, radius: number): Profile {
  const bevel = Math.min(0.0015, radius * 0.22);
  const outline = (width: number, depth: number, corner: number) =>
    createRoundedRectShape(width, depth, corner).getPoints(7).slice(0, -1)
      .map(({ x, y }): [number, number] => [x, y]);
  return {
    outline: outline(w, d, radius),
    faceOutline: outline(w - bevel * 2, d - bevel * 2, radius - bevel),
    bevel,
  };
}
function physicalPart(id: string, entries: MeshSpec[], material: Surface, palette: StudioMaterialPalette, solid = true) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const edges: THREE.LineSegments[] = [];
  for (const { geometry, surface = material, at = origin } of entries) {
    const mesh = new THREE.Mesh(geometry, palette[surface].clone());
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 36), palette.edge.clone());
    mesh.position.set(...at);
    edge.position.copy(mesh.position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh, edge);
    meshes.push(mesh);
    edges.push(edge);
  }
  return finalizeBuiltPart(id, { group, meshes, edges }, solid);
}
function localAt(piece: Piece, at: Vec3): Vec3 {
  const [x, y, z] = piece.spec.assembledPos;
  return [at[0] - x, at[1] - y, at[2] - z];
}

class Assembly {
  readonly pieces: Piece[] = [];
  readonly stages: Stage[] = [];
  readonly t: number;
  readonly material: Surface;
  readonly accent?: Surface;
  readonly shelfSurface: Surface;
  readonly supportSurface: Surface;

  constructor(
    readonly item: IkeaCatalogItem,
    readonly blueprint: ParametricBlueprint,
    readonly w: number,
    readonly d: number,
    readonly h: number,
  ) {
    this.material = finishToneToSurfaceKey(blueprint.finish);
    this.accent = blueprint.accentFinish ? finishToneToSurfaceKey(blueprint.accentFinish) : undefined;
    this.shelfSurface = blueprint.hasGlass ? 'glass' : this.material;
    this.supportSurface = this.accent ?? (['birch', 'oak', 'pine', 'walnut', 'bamboo'].includes(this.material) ? 'birchLight' : 'steel');
    this.t = Math.min(0.018, w / 16, d / 14, h / 16);
  }

  piece(
    key: string,
    name: string,
    size: Vec3,
    at: Vec3,
    make: Piece['make'],
    options: Partial<PartSpec> = {},
  ): Piece {
    const id = `${this.item.id}-${key}`;
    const piece = {
      spec: {
        id, name, enName: key.replace(/-/g, ' '), category: 'panel', iconKind: 'panel',
        dimensions: sizeOf(size), material: this.item.material, tip: `安装${name}前先对齐接缝和孔位。`,
        disassembleTip: `托住${name}，沿安装方向缓慢退出并保护边角。`,
        assembledPos: at, assembledRot: origin, stepIndex: -1,
        explodeOffset: [0, 0.10, 0.075], approachOffset: [0, 0.105, 0],
        ...options,
      } satisfies PartSpec,
      make,
    };
    this.pieces.push(piece);
    return piece;
  }

  shape(
    key: string, name: string, size: Vec3, at: Vec3, meshes: () => MeshSpec[],
    opts: Partial<PartSpec> = {}, surface = this.material,
  ) {
    return this.piece(key, name, size, at, (palette) =>
      physicalPart(`${this.item.id}-${key}`, meshes(), surface, palette, opts.category !== 'hardware'), opts);
  }

  board(
    key: string, name: string, size: Vec3, at: Vec3, opts: Partial<PartSpec> = {},
    profile?: Profile,
    extras?: () => MeshSpec[],
    surface = this.material,
  ): Board {
    const bores: PanelBore[] = [];
    const piece = this.shape(key, name, size, at, () => {
      const geometry = profile
        ? createPanelGeometry(profile.outline, profile.rotation ? size[0] : size[1], bores, profile)
        : bores.length
          ? createPanelGeometry(rectangularOutline(size[0], size[2]), size[1], bores)
          : beveled(size);
      return [{ geometry }, ...(extras?.() ?? [])];
    }, opts, surface);
    return Object.assign(piece, { size, bores });
  }

  bore(part: Board, world: Vec3, axis: Axis, side: Sign, profile: PanelBore['profile']) {
    const mouth = localAt(part, world);
    const i = axisIndex[axis];
    mouth[i] = side * part.size[i] / 2;
    part.bores.push({ mouth, axis, side, profile });
  }

  screw(
    key: string, first: Board, receiver: Board, anchor: Vec3, axis: Axis,
    outward: Sign, code = '#105251', name = '内六角锁紧螺丝',
  ) {
    const i = axisIndex[axis];
    const thickness = first.size[i];
    const receiverThickness = receiver.size[i];
    const shaft = thickness + Math.min(0.023, receiverThickness * 0.60);
    const faceClearances = first.size.flatMap((dimension, axis) => axis === i ? [] : [
      dimension * 0.36,
      dimension / 2 - Math.abs(anchor[axis] - first.spec.assembledPos[axis]) - 0.00075,
    ]);
    const head = Math.min(0.0062, ...faceClearances);
    const mouth: Vec3 = [...anchor];
    mouth[i] = first.spec.assembledPos[i] + outward * thickness / 2;
    const opposite: Sign = outward === 1 ? -1 : 1;
    this.bore(first, mouth, axis, outward, [
      [0, head + 0.00045], [0.0043, head + 0.00045],
      [0.0043, 0.004], [thickness, 0.004],
    ]);
    this.bore(first, mouth, axis, opposite, [[0, 0.004]]);
    const holeDepth = Math.min(receiverThickness - 0.0005, shaft - thickness + 0.0044);
    this.bore(receiver, mouth, axis, outward, [[0, 0.004], [holeDepth, 0.004], [holeDepth, 0]]);
    const at = [...mouth] as Vec3;
    at[i] -= outward * 0.0021;
    return this.piece(key, code === '#118331' ? '偏心锁扣' : name, [head * 2, shaft, head * 2], at, (palette) => {
      const cam = code === '#118331';
      const screw = cam ? buildCamFastener(palette, shaft, head) : createHexScrewGroup(shaft, palette.metal, palette.socket, palette.edge, head);
      screw.meshes.slice(-4).forEach((ring, index) => { ring.position.y = shaft * (0.42 + index * 0.15); });
      return finalizeBuiltPart(`${this.item.id}-${key}`, screw, false);
    }, {
      category: 'hardware', iconKind: 'screw', ikeaCode: code, material: '镀锌钢',
      assembledRot: faceRotation(axis, outward), screwAxis: axis,
      trayGroup: code, explodeOffset: along(axis, outward * 0.115), approachOffset: along(axis, outward * 0.076),
      tip: '先送入几牙，再交替收紧同一处接缝的螺丝。',
      disassembleTip: '托住板件，沿螺丝轴线逐颗退出并把同型号螺丝收好。',
    });
  }

  dowel(key: string, left: Board, right: Board, xy: Vec3, axis: Axis) {
    const i = axisIndex[axis];
    const length = Math.min(0.028, left.size[i] + right.size[i] - 0.008, left.size[i] * 1.8, right.size[i] * 1.8);
    const pos = [...xy] as Vec3;
    pos[i] = left.spec.assembledPos[i] + left.size[i] / 2;
    const boreDepth = length / 2 + 0.0005;
    const radius = Math.min(0.0042, ...left.size.filter((_, dim) => dim !== i).map((n) => n * 0.38),
      ...right.size.filter((_, dim) => dim !== i).map((n) => n * 0.38));
    const pocket: PanelBore['profile'] = [[0, radius + 0.00025], [boreDepth, radius + 0.00025], [boreDepth, 0]];
    this.bore(left, pos, axis, 1, pocket);
    this.bore(right, pos, axis, -1, pocket);
    return this.piece(key, '定位木销', [radius * 2, length, radius * 2], pos, (palette) =>
      finalizeBuiltPart(`${this.item.id}-${key}`, createDowelGroup(palette.dowel, palette.edge, length, radius), false, true), {
      category: 'hardware', iconKind: 'dowel', ikeaCode: '#101350', material: '实木',
      trayGroup: '#101350', assembledRot: faceRotation(axis, -1),
      explodeOffset: along(axis, -0.085), approachOffset: along(axis, -0.060),
      tip: '沿孔轴压入木销，留出另一端定位相邻板件。',
      disassembleTip: '沿孔轴缓慢拔出；卡紧的木销可原位保护后运输。',
    });
  }

  stage(label: string, direction: string, undo: string, tip: string, ...tasks: Task[]) {
    this.stages.push({ label, direction, undo, tip, tasks });
  }
}

const task = (pieces: Piece | Piece[], align?: Axis, interaction?: BuildInteractionKind): Task => ({
  pieces: Array.isArray(pieces) ? pieces : [pieces], align, interaction,
});
const legs = (w: number, d: number, inset: number) =>
  signs.flatMap((z) => signs.map((x) => ({ x: x * (w / 2 - inset), z: z * (d / 2 - inset) })));
const lateral = (x: number): Partial<PartSpec> => ({
  explodeOffset: [Math.sign(x) * 0.18, 0, 0], approachOffset: [Math.sign(x) * 0.13, 0, 0],
});
const frontOut = (distance = 0.22): Partial<PartSpec> => ({
  explodeOffset: [0, 0.02, distance], approachOffset: [0, 0, 0.20],
});

function fourLegTable(a: Assembly) {
  const { w, h, d } = a;
  const topT = Math.min(0.042, h * 0.16);
  const legW = Math.min(0.055, w / 6, d / 6);
  const legH = h - topT;
  const top = a.board('top', '厚桌面', [w, topT, d], [0, h - topT / 2, 0], {
    tip: '桌面底部四孔朝向方腿，翻转前先铺软垫。',
  }, roundedProfile(w, d, Math.min(0.012, w / 17, d / 17)));
  const cornerPositions = legs(w, d, legW * 0.63);
  const padH = Math.min(0.005, legH * 0.06);
  const tableLegs = cornerPositions.map(({ x, z }, i) => a.board(`leg-${i + 1}`, `方桌腿 ${i + 1}`, [legW, legH - padH, legW], [x, (legH + padH) / 2, z], {
    category: 'leg', iconKind: 'leg', explodeOffset: [Math.sign(x) * 0.16, 0, Math.sign(z) * 0.16],
    approachOffset: [0, -0.10, 0],
  }, undefined, () => [box([legW, padH, legW], [0, -legH / 2, 0], 'rubber')], a.supportSurface));
  const bolts = cornerPositions.map(({ x, z }, i) => {
    const key = `hanger-bolt-${i + 1}`;
    const at: Vec3 = [x, legH, z];
    const profile: PanelBore['profile'] = [[0, 0.0052], [0.0275, 0.0052], [0.0275, 0]];
    a.bore(top, at, 'y', -1, profile);
    a.bore(tableLegs[i], at, 'y', 1, profile);
    return a.piece(key, '双头螺杆', [0.0097, 0.052, 0.0097], at, (palette) =>
      finalizeBuiltPart(`${a.item.id}-${key}`, createDoubleEndedBoltGroup(0.048, palette.metal, palette.edge), false), {
      category: 'hardware', iconKind: 'double-bolt', ikeaCode: '#104321', material: '镀锌钢',
      trayGroup: '#104321', screwAxis: 'y', explodeOffset: [0, -0.11, Math.sign(z) * 0.085], approachOffset: [0, -0.08, 0],
    });
  });
  a.stage('辨认桌面的四个安装孔', '将桌面放在软垫上，找出底面四个安装孔。', '给桌面四角套护角后平放。', '先扫掉保护垫上的硬屑。', task(top, 'x'));
  a.stage('拧入四枚双头螺杆', '扶直螺杆旋入桌面底孔，留出相同的外露长度。', '拔出松动螺杆装袋，牢靠的可以套保护帽。', '阻力异常时先回退找正螺牙。', task(bolts));
  a.stage('旋入两条前腿', '让前腿带孔的一端套上螺杆，旋至接缝贴合。', '沿腿轴慢慢旋下两条前腿。', '护住方腿棱角，拧紧后让外侧面齐平。', task(tableLegs.slice(2), 'x'));
  a.stage('旋入两条后腿', '依次装上两条后腿，对齐四脚。', '把桌面倒扣在软垫上，再旋下两条后腿。', '只托桌面翻转，翻正后逐角试压。', task(tableLegs.slice(0, 2), 'z'));
  if (a.blueprint.hasLowerShelf) {
    const span = w - legW * 2.26;
    const deck = a.board('lower-shelf', '下层储物板', [span, a.t, d - legW * 0.26], [0, h * 0.27, 0], frontOut(), undefined, undefined, a.blueprint.hasGlass ? 'glass' : a.accent ?? a.material);
    a.stage('滑入下层储物板', '由桌前把储物板送进两侧方腿之间并沿接口推平。', '清空下层，托住储物板并向前移出。', '装好后检查四角是否在同一水平面。', task(deck, 'x'));
  }
}

function stepStool(a: Assembly) {
  const { w, h, d, t } = a;
  const sideT = Math.max(t, Math.min(0.029, w * 0.10));
  const treadT = t * 1.3;
  const sideH = h - treadT;
  const inside = w - 2 * sideT;
  const sideX = (w - sideT) / 2;
  const topD = d * 0.63;
  const topZ = -d * 0.10;
  const railH = Math.min(0.054, h * 0.16);
  const lowerY = h * 0.42;
  const profile: [number, number][] = [
    [-sideH / 2, -d / 2], [sideH / 2, -d * 0.42], [sideH / 2, d * 0.22],
    [lowerY + t / 2 - sideH / 2, d * 0.43], [-sideH / 2, d / 2],
  ];
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右梯形侧框' : '左梯形侧框', [sideT, sideH, d], [s * sideX, sideH / 2, 0], lateral(s), {
    outline: profile, rotation: new THREE.Euler(0, 0, Math.PI / 2),
  }, undefined, a.accent ?? a.material));
  const rails = [
    a.board('rail-rear', '后侧承重横档', [inside, railH, t * 1.4], [0, h * 0.34, -d * 0.29]),
    a.board('rail-front', '前侧承重横档', [inside, railH, t * 1.4], [0, lowerY - (railH + t) / 2, d * 0.21]),
  ];
  const foot = a.board('lower-tread', '下踏板', [inside, t, d * 0.37], [0, lowerY, d * 0.22], frontOut());
  const top = a.shape('top-tread', '带提手孔的上踏板', [w, treadT, topD], [0, h - treadT / 2, topZ], () => {
    const chamfer = Math.min(treadT / 7, 0.0015);
    const face = createRoundedRectShape(w - 2 * chamfer, topD - 2 * chamfer, 0.008);
    const grip = createRoundedRectShape(Math.min(0.13, w * 0.36), Math.min(0.032, topD * 0.26), 0.012);
    face.holes.push(new THREE.Path(grip.getPoints(8)));
    const geometry = new THREE.ExtrudeGeometry(face, {
      depth: treadT - 2 * chamfer, bevelEnabled: true, bevelSize: chamfer, bevelThickness: chamfer,
      bevelSegments: 2, curveSegments: 12,
    });
    geometry.translate(0, 0, -(treadT - 2 * chamfer) / 2);
    return [{ geometry: geometry.rotateX(-Math.PI / 2) }];
  });
  const pins = [
    a.dowel('tread-dowel-left', sides[0], foot, foot.spec.assembledPos, 'x'),
    a.dowel('tread-dowel-right', foot, sides[1], foot.spec.assembledPos, 'x'),
  ];
  pins[0].spec.approachOffset = [0.06, 0, 0];
  const screws = sides.flatMap((side, i) => rails.map((rail, j) =>
    a.screw(`screw-${i}-${j}`, side, rail, rail.spec.assembledPos, 'x', signs[i])));
  a.stage('立起两片梯形侧框', '把宽边朝下放在软垫上，检查左右侧框是否相对。', '扶住侧框并从横档两端拆开。', '宽底端向下，孔位应处在同一高度。', task(sides, 'y'));
  a.stage('装两道承重横档', '把前后横档送进侧框之间，再将两枚圆木销敲入下踏板定位孔。', '托住横档，逐根沿侧框接缝移开。', '较高的一道横档托住下踏板。', task(rails, 'x'), task(pins));
  a.stage('对称锁紧四颗螺丝', '四颗先起牙，再逐对交替收紧。', '按对角线松开四颗螺丝并收好。', '检查两片侧框没有被拉歪。', task(screws));
  a.stage('安放上下踏板', '将下踏板落在前横档上，上踏板放平后检查两侧接缝。', '先抬离上踏板，再托住下踏板移出。', '每块踏板就位后检查四角受力是否均匀。', task([top, foot], 'x'));
}

function cubeGrid(a: Assembly) {
  const { w, h, d, t } = a;
  const frame = Math.min(0.038, w * 0.10, h * 0.10);
  const span = w - frame * 2;
  const available = h - frame * 2;
  const cols = count(a.blueprint.cols, 2, 1, Math.max(1, Math.min(6, Math.floor(span / 0.055))));
  const rows = count(a.blueprint.rows, 2, 1, Math.max(1, Math.min(6, Math.floor(available / 0.055))));
  const cellW = (span - (cols - 1) * t) / cols;
  const cellH = (available - (rows - 1) * t) / rows;
  const top = a.board('top', '厚顶框', [w, frame, d], [0, h - frame / 2, 0]);
  const base = a.board('bottom', '厚底框', [w, frame, d], [0, frame / 2, 0]);
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右厚框板' : '左厚框板', [frame, available, d], [s * (w - frame) / 2, h / 2, 0], lateral(s), undefined, undefined, a.accent ?? a.material));
  const horizontals = Array.from({ length: rows - 1 }, (_, r) => a.board(`horizontal-${r}`, `贯通横隔板 ${r + 1}`,
    [span, t, d - 0.004], [0, frame + (r + 1) * (cellH + t) - t / 2, 0], frontOut(0.19 + r * 0.02), undefined, undefined, a.shelfSurface));
  const verticals = Array.from({ length: rows }, (_, r) => Array.from({ length: cols - 1 }, (_, c) => a.board(
    `vertical-${r}-${c}`, `第 ${r + 1} 层竖隔板 ${c + 1}`, [t, cellH, d - 0.004],
    [-span / 2 + (c + 1) * (cellW + t) - t / 2, frame + r * (cellH + t) + cellH / 2, 0],
    frontOut(0.29 + c * 0.055), undefined, undefined, a.accent ?? a.material,
  ))).flat();
  const dowels = horizontals.length
    ? horizontals.flatMap((board, i) => [
        a.dowel(`dowel-${i}-left`, sides[0], board, board.spec.assembledPos, 'x'),
        a.dowel(`dowel-${i}-right`, board, sides[1], board.spec.assembledPos, 'x'),
      ])
    : verticals.length
      ? verticals.flatMap((board, i) => [
          a.dowel(`dowel-${i}-bottom`, base, board, board.spec.assembledPos, 'y'),
          a.dowel(`dowel-${i}-top`, board, top, board.spec.assembledPos, 'y'),
        ])
      : sides.map((side, i) => a.dowel(`dowel-${i}`, base, side, side.spec.assembledPos, 'y'));
  const screws = [base, top].flatMap((panel, i) => sides.flatMap((side, j) => signs.map((s, z) =>
    a.screw(`screw-${i}-${j}-${z}`, panel, side, [side.spec.assembledPos[0], 0, s * d * 0.30], 'y', signs[i], '#104322'))));
  a.stage('摆好底框', '将厚底板平放，辨认两端的锁紧沉孔。', '从平面抬起最后一块底板，护好边角。', '柜体在软垫上拼装时更容易扶稳。', task(base, 'x'));
  if (verticals.length || horizontals.length) {
    a.stage('搭出横竖分格', '依次对称布置横隔板和各层竖隔板，对齐前缘。', '托住每层隔板，从最上层开始按倒序收好。', '相邻分格应等宽，先校对接缝再落板。', task([...horizontals, ...verticals], 'y'));
  }
  a.stage('装入定位木销', '沿孔轴压入定位木销，露出的一半连接外框。', '沿孔轴收起木销，紧销可以原位包好。', '木销不要敲偏；对不上先核对板件。', task(dowels));
  a.stage('合上侧框和顶框', '让左右厚侧板接住隔板，再用顶框盖合。', '平抬顶框，再托住两片侧板沿横向退开。', '顶底面对齐后再锁螺丝。', task(sides, 'y'), task(top, 'x'));
  a.stage('交叉锁紧八颗外框螺丝', '先将顶底螺丝逐颗用手找正，再沿两端交叉锁紧。', '平放柜体，依次松开顶部和底部螺丝。', '螺丝头收进沉孔即可停手。', task(screws));
}

function tallBookcase(a: Assembly) {
  const { w, h, d, t } = a;
  const inner = w - t * 2;
  const kickH = Math.min(0.065, h * 0.13);
  const backZ = -d / 2 + 0.012;
  const grooveW = 0.0048;
  const grooveD = 0.0045;
  const topY = h - t / 2;
  const baseY = kickH + t / 2;
  const shelfCount = count(a.blueprint.shelves, h < 1.2 ? 3 : h < 1.8 ? 4 : 5, 1, Math.max(1, Math.min(8, Math.floor(h / 0.09))));
  function groove(sign: Sign): [number, number][] {
    const points: [number, number][] = [
      [-t / 2, -d / 2], [t / 2, -d / 2], [t / 2, backZ - grooveW / 2],
      [t / 2 - grooveD, backZ - grooveW / 2], [t / 2 - grooveD, backZ + grooveW / 2],
      [t / 2, backZ + grooveW / 2], [t / 2, d / 2], [-t / 2, d / 2],
    ];
    return sign === 1 ? points : points.map(([x, z]): [number, number] => [-x, z]).reverse();
  }
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右高侧板' : '左高侧板', [t, h, d],
    [s * (w - t) / 2, h / 2, 0], lateral(s), { outline: groove(s === 1 ? -1 : 1) }, undefined, a.accent ?? a.material));
  const rotation = new THREE.Euler(0, 0, Math.PI / 2);
  const base = a.board('bottom', '柜体底板', [inner, t, d], [0, baseY, 0], {}, { outline: groove(1), rotation });
  const top = a.board('top', '柜体顶板', [inner, t, d], [0, topY, 0], {}, { outline: groove(-1), rotation });
  const kick = a.board('kick', '内缩前踢脚板', [inner, kickH, t], [0, kickH / 2, d / 2 - t * 1.45], frontOut(0.13));
  const span = h - kickH - t * 2;
  const fixedIndex = Math.floor(shelfCount / 2);
  const shelves = Array.from({ length: shelfCount }, (_, i) => a.board(`shelf-${i}`, `搁板 ${i + 1}`,
    [inner - (i === fixedIndex ? 0 : 0.002), t, d - 0.027],
    [0, kickH + t + span * (i + 1) / (shelfCount + 1), 0.008],
    frontOut(0.20 + i * 0.045), undefined, undefined, i === fixedIndex ? a.material : a.shelfSurface));
  const pegs = shelves.filter((_, i) => i !== fixedIndex).flatMap((shelf, i) =>
    sides.flatMap((side, j) => [-d * 0.27, d * 0.27].map((z, k) => {
      const innerFace = -signs[j] as Sign;
      const x = signs[j] * inner / 2;
      const y = shelf.spec.assembledPos[1] - t / 2 - 0.00275;
      const at: Vec3 = [x, y, z];
      for (const offset of [-0.024, 0, 0.024]) {
        a.bore(side, [x, y + offset, z], 'x', innerFace, [[0, 0.003], [0.006, 0.003], [0.006, 0]]);
      }
      return a.shape(`shelf-peg-${i}-${j}-${k}`, '金属层板托钉', [0.011, 0.0055, 0.0055], at, () => [{
        geometry: new THREE.CylinderGeometry(0.00275, 0.00275, 0.011, 16).rotateZ(Math.PI / 2),
      }], { category: 'hardware', iconKind: 'dowel', material: '镀锌钢', approachOffset: [innerFace * 0.03, 0, 0] }, 'metal');
    })));
  const backH = h - kickH - t * 2 + 0.008;
  const back = a.board('back', '滑入式薄背板', [inner + 0.008, backH, 0.0035],
    [0, (topY + baseY) / 2, backZ], {
      iconKind: 'back-panel', explodeOffset: [0, 0.10, -0.18], approachOffset: [0, Math.min(0.5, h * 0.35), 0],
    });
  const middle = shelves[Math.floor(shelfCount / 2)];
  const screws = [base, middle, top].flatMap((panel, i) => sides.map((side, j) =>
    a.screw(`screw-${i}-${j}`, side, panel, panel.spec.assembledPos, 'x', signs[j], '#118331')));
  a.stage('合起左右侧板和下部框架', '让后槽朝向同一侧，从底板下装踢脚板，对齐左右高侧板。', '平放柜体后分离左右长板，包住底板和踢脚板。', '带长槽的一边始终在柜后。', task([base, kick], 'x'), task(sides, 'y'));
  a.stage('沿后槽滑入背板', '使背板左右同时入槽，推到底板槽口。', '揭开顶板后，沿槽平直抽出背板。', '薄背板遇到阻力时先退一下再对齐。', task(back, 'y', 'slide-track'));
  a.stage('合上顶板和中层隔板', '抬平顶板扣住后槽，把中层隔板滑进对应锁孔。', '先提离顶板，再托住中层隔板从前方取出。', '中层孔位锁紧前应与两侧齐平。', task([top, middle], 'x'));
  a.stage('锁紧柜体偏心轮', '将偏心轮的箭头对准连接销，再逐个转到止位。', '先清空书架，再放到垫布上回转释放六枚偏心轮。', '按实物安装说明完成墙面防倾倒固定后再使用。', task(screws));
  const adjustable = shelves.filter((shelf) => shelf !== middle);
  if (adjustable.length) {
    a.stage('逐层放入搁板', '由下至上将剩余搁板放平并检查前缘。', '将剩余搁板从高到低依次向前抬出。', '四角应在同一水平线上。', task(pegs, undefined, 'click-latch'), ...adjustable.map((shelf) => task(shelf)));
  } else {
    // Keep low-count layouts at five guide steps by separating the two frame-closing operations.
    const closing = a.stages.splice(2, 1)[0];
    a.stages.splice(2, 0,
      { ...closing, label: '合上顶板', tasks: [task(top, 'x')] },
      { ...closing, label: '安放中层隔板', tasks: [task(middle, 'x')] },
    );
  }
}

function drawer(
  a: Assembly, key: string, name: string, w: number, height: number, depth: number,
  at: Vec3, delta: number,
) {
  const thin = Math.min(0.009, w * 0.08, height * 0.13);
  const frontT = Math.min(0.017, depth * 0.13);
  const handleD = Math.min(0.006, frontT / 2);
  const bodyW = w - 0.018;
  const bodyD = depth - frontT - handleD;
  const bodyH = height * 0.72;
  const underside = -height / 2 + thin;
  const bottomSize: Vec3 = [bodyW, thin, bodyD];
  const frontZ = depth / 2 - handleD - frontT / 2;
  const bodyZ = -depth / 2 + bodyD / 2;
  return a.shape(key, name, [w, height, depth], at, () => [
    { geometry: beveled([w, height, frontT], 0.006), at: [0, 0, frontZ] },
    box(bottomSize, [0, underside + thin / 2, bodyZ], 'matteWhite'),
    ...signs.map((s) => box([thin, bodyH, bodyD], [s * (bodyW - thin) / 2, underside + thin + bodyH / 2, bodyZ], 'matteWhite')),
    box([bodyW - 2 * thin, bodyH, thin], [0, underside + thin + bodyH / 2, bodyZ - (bodyD - thin) / 2], 'matteWhite'),
    { geometry: beveled([w * 0.39, Math.min(0.011, height * 0.21), handleD], 0.0032),
      at: [0, height * 0.16, depth / 2 - handleD / 2], surface: 'metal' },
    ...signs.map((s) => box([0.004, 0.006, bodyD * 0.86], [s * (bodyW / 2 + 0.002), underside + thin + bodyH * 0.45, bodyZ], 'metal')),
  ], frontOut(delta), a.accent ?? a.material);
}

function caseBox(a: Assembly, floor = 0, railHeights: number[] = [], slideBack = false) {
  const { w, d, h, t } = a;
  const span = w - t * 2;
  const hSide = h - floor - t * 2;
  const sidePosY = floor + t + hSide / 2;
  const backZ = -d / 2 + 0.011;
  const groove = (inward: Sign): Profile => {
    const x = t / 2;
    const rear = backZ - 0.0023;
    const front = backZ + 0.0023;
    const outline: [number, number][] = [
      [-x, -d / 2], [x, -d / 2], [x, rear], [x - 0.0045, rear],
      [x - 0.0045, front], [x, front], [x, d / 2], [-x, d / 2],
    ];
    return { outline: inward === 1 ? outline : outline.map(([px, z]): [number, number] => [-px, z]).reverse() };
  };
  const base = a.board('bottom', '柜体底板', [w, t, d], [0, floor + t / 2, 0]);
  const top = a.board('top', '柜体顶板', [w, t, d], [0, h - t / 2, 0]);
  const sides = signs.map((s, i) => a.board(`side-${i}`, i ? '右侧板' : '左侧板',
    [t, hSide, d], [s * (w - t) / 2, sidePosY, 0], lateral(s), slideBack ? groove(s === 1 ? -1 : 1) : undefined,
    () => railHeights.map((y) => box([0.0055, 0.008, d * 0.78], [-s * (t / 2 + 0.00275), y - sidePosY, 0], 'metal')),
  ));
  const back = a.board('back', '柜体背板', [span + (slideBack ? 0.008 : 0), hSide, slideBack ? 0.0035 : 0.006],
    [0, sidePosY, slideBack ? backZ : -(d - 0.006) / 2], {
      iconKind: 'back-panel', explodeOffset: [0, 0.03, -0.17], approachOffset: slideBack ? [0, Math.min(0.45, h * 0.52), 0] : [0, 0, -0.13],
    });
  const screws = [base, top].flatMap((panel, i) => sides.map((side, j) =>
    a.screw(`screw-${i}-${j}`, panel, side, [side.spec.assembledPos[0], 0, d * 0.20], 'y', signs[i], '#118331', '偏心锁扣')));
  return { span, hSide, base, top, sides, back, screws, sidePosY };
}

function drawerChest(a: Assembly) {
  const { h, d, w, t } = a;
  const n = count(a.blueprint.drawers, h < 0.56 ? 3 : h < 0.85 ? 4 : h < 1.15 ? 5 : 6, 1, Math.max(1, Math.min(8, Math.floor((h - 2 * t) / 0.046))));
  const clear = 0.004;
  const usable = h - 2 * t - (n + 1) * clear;
  const heights = Array.from({ length: n }, (_, i) => i === n - 1 && n > 2 ? 0.78 : 1);
  const weights = heights.reduce((sum, v) => sum + v, 0);
  const rows = heights.map((v, i) => {
    const height = v / weights * usable;
    const low = t + clear * (i + 1) + heights.slice(0, i).reduce((sum, weight) => sum + weight, 0) / weights * usable;
    const thin = Math.min(0.009, (w - t * 2 - 0.004) * 0.08, height * 0.13);
    return { y: low + height / 2, height, rail: low + thin * 2 + height * 0.72 * 0.45 };
  });
  const shell = caseBox(a, 0, rows.map(({ rail }) => rail));
  const drawers = rows.map(({ y, height }, i) => drawer(a, `drawer-${i}`, `第 ${i + 1} 层抽屉`,
    shell.span - 0.004, height, d - 0.022, [0, y, 0.011], 0.22 + i * 0.085));
  a.stage('摆好底板', '在软垫上放平底板，沉孔朝向柜体外侧。', '托住底板平移出来，保护四角。', '先确认前后方向。', task(shell.base, 'x'));
  a.stage('合起带轨侧板', '左右轨口都朝前，分别对准底板端孔。', '沿侧板的定位方向拉开接缝。', '同一层的滑轨应在同一高度。', task(shell.sides, 'y'));
  a.stage('安放背板和顶板', '把背板送进两侧之间，再盖合顶板。', '揭开顶板，托住背板从后面平移退出。', '不要让背板高出侧板顶面。', task([shell.back, shell.top], 'x'));
  a.stage('旋紧四枚柜体偏心轮', '让上下四枚偏心轮对准连接销，逐个转到止位。', '把柜体放稳后回转释放上下偏心轮。', '接缝齐平后再把螺丝头收进沉孔。', task(shell.screws));
  const split = Math.max(1, Math.ceil(n / 2));
  const firstDrawers = n === 1 ? [] : drawers.slice(0, split);
  if (firstDrawers.length) {
    a.stage('从下方滑入深抽屉', '托住抽屉底部，让两侧同时进入下面的轨道。', '空抽屉平拉至止挡，松开卡扣后抽出。', '轨道一侧卡住就退出重新对正。', ...firstDrawers.map((piece) => task(piece, undefined, 'slide-track')));
  } else {
    // A single drawer still has a distinct alignment stage. Split the rail sides into two stages.
    const rails = a.stages[1];
    a.stages.splice(1, 1,
      { ...rails, label: '装左侧滑轨板', tasks: [task(shell.sides[0], 'y')] },
      { ...rails, label: '装右侧滑轨板', tasks: [task(shell.sides[1], 'y')] },
    );
  }
  a.stage('滑入其余抽屉并试拉', '从较低的空位开始滑入抽屉，依次检查止挡和闭合缝。', '从最高一只开始拉出，托住抽屉再松开左右卡扣。', '搬家前清空抽屉，每只单独包好。', ...drawers.slice(firstDrawers.length).map((piece) => task(piece, undefined, 'slide-track')));
}

function cabinetDoor(a: Assembly) {
  const { w, h, d, t } = a;
  const feetH = Math.min(0.065, h * 0.18);
  const footW = Math.min(0.048, w * 0.14, d * 0.14);
  const shell = caseBox(a, feetH, [], true);
  const feet = legs(w, d, footW * 0.82).map(({ x, z }, i) =>
    a.shape(`foot-${i}`, `短柜脚 ${i + 1}`, [footW, feetH, footW], [x, feetH / 2, z], () => [{
      geometry: new THREE.CylinderGeometry(footW / 2, footW * 0.43, feetH - 0.004, 20),
      at: [0, 0.002, 0],
    }, {
      geometry: new THREE.CylinderGeometry(footW * 0.43, footW * 0.43, 0.004, 20),
      at: [0, (0.004 - feetH) / 2, 0], surface: 'rubber',
    }], { category: 'leg', iconKind: 'foot', explodeOffset: [Math.sign(x) * 0.08, -0.065, Math.sign(z) * 0.08], approachOffset: [0, -0.06, 0] }));
  const shelf = a.board('shelf', '内部分隔层板', [shell.span, t, d - 0.055],
    [0, shell.sidePosY, 0], frontOut(), undefined, undefined, a.shelfSurface);
  const doors = count(a.blueprint.doors, w < 0.56 ? 1 : 2, 1, Math.max(1, Math.min(4, Math.floor(shell.span / 0.12))));
  const reveal = 0.003;
  const doorW = (shell.span - (doors + 1) * reveal) / doors;
  const handleD = Math.min(0.008, d * 0.035);
  const doorHeight = shell.hSide - reveal * 2;
  const doorPieces = Array.from({ length: doors }, (_, i) => {
    const x = -shell.span / 2 + reveal + doorW / 2 + (doorW + reveal) * i;
    const knob = new THREE.Euler(Math.PI / 2, 0, 0);
    return a.shape(`door-${i}`, `柜门 ${i + 1}`, [doorW, doorHeight, t], [x, shell.sidePosY, d / 2 - t / 2 - handleD], () => {
      const frame = Math.min(0.019, doorW * 0.13);
      const hingeX = doorW * (i % 2 ? 0.39 : -0.39);
      const glazing = a.blueprint.hasGlass ? [
        ...signs.map((side) => box([frame, doorHeight, t], [side * (doorW - frame) / 2, 0, 0])),
        ...signs.map((side) => box([doorW - 2 * frame, frame, t], [0, side * (doorHeight - frame) / 2, 0])),
        box([doorW - 2 * frame, doorHeight - 2 * frame, t * 0.40], [0, 0, 0], 'glass'),
      ] : [{ geometry: beveled([doorW, doorHeight, t], 0.004) }];
      const gripX = doorW * (i % 2 ? -1 : 1) * (a.blueprint.hasGlass ? 0.5 - frame / (2 * doorW) : 0.31);
      return [
        ...glazing,
        {
          geometry: new THREE.CylinderGeometry(0.0055, 0.0065, handleD, 18).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(knob)),
          surface: 'metal', at: [gripX, 0, t / 2 + handleD / 2],
        },
        ...signs.map((end) => box([0.019, 0.020, 0.006], [hingeX, end * doorHeight * 0.28, -t / 2 - 0.003], 'steel')),
      ];
    }, frontOut(0.24 + i * 0.058), a.accent ?? a.material);
  });
  a.stage('放置四脚和底板', '在软垫上对准柜脚，在四脚上安放底板。', '依次取下四个柜脚，和底板分开包好。', '柜脚高度一致，防止柜体晃动。', task(feet, undefined, 'click-latch'), task(shell.base, 'x'));
  a.stage('装侧板和内隔板', '让侧板的锁孔朝外，将隔板放在柜身中部。', '托住隔板退出，再沿两侧连接处拆开。', '隔板应比柜体前缘略缩进，给门板留出位置。', task(shell.sides, 'y'), task(shelf));
  a.stage('合上背板和顶板', '从后侧送入背板，对齐后盖上顶板。', '移开顶板，扶住背板从后侧抽出。', '接缝不齐时先调整一侧的板位。', task(shell.back, 'y', 'slide-track'), task(shell.top, 'x'));
  a.stage('扣紧柜体外框偏心轮', '将上下四枚偏心轮对准定位标记，逐个旋转至止位。', '柜门拆除并清空后，将柜身平放再回转偏心轮。', '别用螺丝强拉歪斜的缝。', task(shell.screws));
  a.stage('挂合门板', '逐扇对齐门板，检查留缝和开闭。', '扶住门板解除连接，按左右编号保护饰面。', '门钮朝前，多扇门从同一侧开始找齐缝隙。', ...doorPieces.map((p) => task(p, 'y', 'click-latch')));
}

function roundTrayTable(a: Assembly) {
  const { w, h, d, t } = a;
  const trayT = t;
  const rimH = Math.min(0.023, h * 0.10);
  const rimW = Math.min(0.006, w * 0.035, d * 0.035);
  const radiusScale = Math.min(w, d);
  const railR = Math.min(0.009, radiusScale * 0.037);
  const trayY = h - rimH - trayT / 2;
  const legW = railR * 1.7;
  const frameRx = (w / 2 - railR) / 1.05;
  const frameRz = (d / 2 - railR) / 1.05;
  const frameY = h - rimH - trayT - railR;
  const topLeg = frameY - railR;
  const tray = a.shape('tray', '带翻边圆托盘', [w, trayT + rimH, d], [0, trayY, 0], () => {
    const outer = new THREE.Shape();
    outer.absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2);
    const inner = new THREE.Path();
    inner.absellipse(0, 0, w / 2 - rimW, d / 2 - rimW, 0, Math.PI * 2, true);
    outer.holes.push(inner);
    const lip = new THREE.ExtrudeGeometry(outer, { depth: rimH, bevelEnabled: false, curveSegments: 36 });
    lip.rotateX(-Math.PI / 2);
    lip.translate(0, trayT / 2, 0);
    const base = new THREE.CylinderGeometry(1, 1, trayT, 72).scale(w / 2, 1, d / 2);
    return [{ geometry: base, surface: a.blueprint.hasGlass ? 'glass' : a.material }, { geometry: lip }];
  }, { iconKind: 'panel' });
  const ring = a.shape('rim-support', '圆圈承托架', [w - railR, railR * 2, d - railR], [0, frameY, 0], () => {
    const tube = new THREE.TorusGeometry(1, 0.05, 16, 72);
    tube.rotateX(-Math.PI / 2);
    tube.scale(frameRx, railR / 0.05, frameRz);
    return [{ geometry: tube }];
  }, { category: 'rail', iconKind: 'rail-pair' }, 'metal');
  const railT = Math.min(0.016, t);
  const rails = (['x', 'z'] as const).map((axis, i) => {
    const length = (axis === 'x' ? frameRx : frameRz) * 2 - legW;
    const size: Vec3 = axis === 'x' ? [length, railT, legW] : [legW, railT, length];
    const y = h * 0.40 + i * railT;
    return a.board(`cross-frame-${i}`, i ? '纵向交叉腿架' : '横向交叉腿架', size, [0, y, 0],
      { iconKind: 'leg', category: 'leg', ...lateral(i ? 1 : -1) }, undefined, () =>
        signs.flatMap((s) => {
          const offset = along(axis, s * (axis === 'x' ? frameRx : frameRz));
          const height = topLeg - railT / 2 - y;
          const flex = Math.min(0.011, height * 0.14);
          const inward = (vertical: number, bend = 0) => new THREE.Vector3(
            offset[0] - (axis === 'x' ? s * bend : 0), vertical - y,
            offset[2] - (axis === 'z' ? s * bend : 0),
          );
          const entry = y + railT / 2;
          const path = new THREE.CurvePath<THREE.Vector3>();
          path.add(new THREE.LineCurve3(inward(0.008), inward(entry)));
          const mid = entry + height / 2;
          path.add(new THREE.CubicBezierCurve3(
            inward(entry), inward(entry + height * 0.20), inward(mid - height * 0.12, flex), inward(mid, flex),
          ));
          path.add(new THREE.CubicBezierCurve3(
            inward(mid, flex), inward(mid + height * 0.12, flex), inward(topLeg - height * 0.20), inward(topLeg),
          ));
          const tube = new THREE.TubeGeometry(path, 28, legW / 2, 16, false);
          const caps = [
            new THREE.CircleGeometry(legW / 2, 16).rotateX(Math.PI / 2).translate(...inward(0.008).toArray()),
            new THREE.CircleGeometry(legW / 2, 16).rotateX(-Math.PI / 2).translate(...inward(topLeg).toArray()),
          ];
          const geometry = mergeGeometries([tube, ...caps]);
          [tube, ...caps].forEach((mesh) => mesh.dispose());
          return [
            { geometry },
            { geometry: new THREE.CylinderGeometry(legW * 0.51, legW * 0.51, 0.008, 20),
              at: [offset[0], 0.004 - y, offset[2]] as Vec3, surface: 'rubber' as const },
          ];
        }), a.accent ?? a.material);
  });
  const lock = a.screw('center-lock', rails[0], rails[1], origin, 'y', -1, '#105251', '中央锁紧螺栓');
  const lower = a.blueprint.hasLowerShelf
    ? a.shape('lower-tray', '可拆卸下层圆搁盘', [frameRx * 1.6, trayT, frameRz * 1.6],
      [0, rails[1].spec.assembledPos[1] + (railT + trayT) / 2, 0], () => [{
        geometry: new THREE.CylinderGeometry(1, 1, trayT, 64).scale(frameRx * 0.8, 1, frameRz * 0.8),
      }], undefined, a.shelfSurface)
    : undefined;
  a.stage('交叉安放两组腿架', '将横向和纵向腿架交叠，中段锁孔对正。', '托住两组腿架，从中段连接处平移分开。', '先检查四条腿都贴在平面。', task(rails, 'y'));
  a.stage('拧紧中心锁紧螺栓', '从交叉连接处的底面拧入螺栓。', '在软垫上放倒腿架，再从底面取出螺栓。', '锁紧时让四脚之间的夹角保持均匀。', task(lock));
  a.stage('搭上金属圆圈', '让圆圈均匀落在四个端部。', '双手平举移走金属圈。', '轻按四角确认圆圈与支点贴合。', ...(lower ? [task(lower, undefined, 'click-latch')] : []), task(ring, 'x'));
  a.stage('安放带翻边托盘', '平放托盘，使边沿均匀超出圆圈。', '从托盘两侧托起后单独包好。', '先取走托盘上的物品再移动桌子。', task(tray, 'x', 'click-latch'));
}

function utilityCart(a: Assembly) {
  const { w, d, h, t } = a;
  const tubeR = Math.min(0.010, w / 17, d / 17);
  const wheelR = Math.min(0.027, h * 0.095, d * 0.13);
  const stemH = tubeR * 1.5;
  const baseY = wheelR * 2 + stemH;
  const tubeX = w / 2 - tubeR;
  const tubeZ = d / 2 - Math.max(tubeR, wheelR);
  const bend = Math.min(tubeZ * 0.32, 0.036);
  const topY = h - tubeR;
  const railT = Math.min(0.016, t);
  const basketT = Math.min(0.019, t * 1.35);
  const basketRim = Math.min(0.057, h * 0.09);
  const basketW = w - 4 * tubeR - 2 * railT;
  const basketD = (tubeZ - tubeR) * 2;
  const shelves = count(a.blueprint.shelves, 3, 2, Math.min(5, Math.floor(h / 0.08)));
  const trayYs = Array.from({ length: shelves }, (_, i) =>
    baseY + (h - baseY - basketRim - tubeR * 2) * (i + 0.40) / shelves);
  const frames = signs.map((s, i) => a.shape(`tube-frame-${i}`, i ? '右 U 形管架' : '左 U 形管架',
    [tubeR * 2, h - baseY, tubeZ * 2 + tubeR * 2], [s * tubeX, 0, 0], () => {
      const p = (y: number, z: number) => new THREE.Vector3(0, y, z);
      const path = new THREE.CurvePath<THREE.Vector3>();
      path.add(new THREE.LineCurve3(p(baseY, -tubeZ), p(topY - bend, -tubeZ)));
      path.add(new THREE.QuadraticBezierCurve3(p(topY - bend, -tubeZ), p(topY, -tubeZ), p(topY, -tubeZ + bend)));
      path.add(new THREE.LineCurve3(p(topY, -tubeZ + bend), p(topY, tubeZ - bend)));
      path.add(new THREE.QuadraticBezierCurve3(p(topY, tubeZ - bend), p(topY, tubeZ), p(topY - bend, tubeZ)));
      path.add(new THREE.LineCurve3(p(topY - bend, tubeZ), p(baseY, tubeZ)));
      const tube = new THREE.TubeGeometry(path, 64, tubeR, 16, false);
      const caps = signs.map((end) => new THREE.CircleGeometry(tubeR, 16)
        .rotateX(Math.PI / 2).translate(0, baseY, end * tubeZ));
      const geometry = mergeGeometries([tube, ...caps]);
      [tube, ...caps].forEach((mesh) => mesh.dispose());
      return [{ geometry }];
    }, { ...lateral(s), category: 'frame', iconKind: 'leg' }, a.accent ?? a.material));
  const wheels = signs.flatMap((s, i) => signs.map((z, j) => {
    const wheelWidth = Math.min(tubeR * 2, 0.020);
    const x = s * (w / 2 - wheelWidth / 2);
    return a.shape(`wheel-${i}-${j}`, '底部万向滚轮', [wheelWidth, baseY, wheelR * 2], [x, wheelR, z * tubeZ], () => [{
      geometry: new THREE.CylinderGeometry(wheelR, wheelR, wheelWidth, 24).rotateZ(Math.PI / 2),
      surface: 'rubber',
    }, {
      geometry: new THREE.CylinderGeometry(tubeR * 0.78, tubeR * 0.78, stemH, 16),
      surface: 'metal', at: [s * tubeX - x, wheelR + stemH / 2, 0],
    }], { category: 'hardware', iconKind: 'foot', material: '金属 · 哑光轮面', approachOffset: [0, -0.06, 0] });
  }));
  const trays = trayYs.map((y, i) => a.board(`basket-${i}`, `第 ${i + 1} 层围边托盘`, [basketW, basketT, basketD],
    [0, y, 0], { ...frontOut(0.17 + i * 0.09), approachOffset: [0, 0.16 + i * 0.03, 0] }, undefined, () => {
      const lip = Math.min(0.007, t / 2);
      const rimH = Math.min(0.008, basketRim * 0.33);
      const rimY = basketT / 2 + basketRim - rimH / 2;
      const postH = basketRim - rimH;
      const postY = basketT / 2 + postH / 2;
      const postW = Math.min(0.004, lip);
      const positions = (span: number) => {
        const n = Math.max(4, Math.ceil(span / 0.029));
        return Array.from({ length: n }, (_, i) => -span / 2 + postW / 2 + i * (span - postW) / (n - 1));
      };
      return [
        ...signs.flatMap((s) => [
          box([basketW, rimH, lip], [0, rimY, s * (basketD - lip) / 2]),
          ...positions(basketW).map((x) => box([postW, postH, postW], [x, postY, s * (basketD - lip) / 2])),
          box([lip, rimH, basketD - 2 * lip], [s * (basketW - lip) / 2, rimY, 0]),
          ...positions(basketD - 2 * lip).map((z) => box([postW, postH, postW], [s * (basketW - lip) / 2, postY, z])),
        ]),
      ];
    }));
  const rails = trayYs.map((y, i) => signs.map((s, j) => a.board(`rail-${i}-${j}`, '托盘支撑条', [railT, basketT, basketD],
    [s * (basketW / 2 + railT / 2), y, 0], { ...lateral(s), category: 'rail', iconKind: 'rail-pair' }, undefined, undefined, 'metal')));
  const screws = [0, shelves - 1].flatMap((row) => rails[row].map((rail, j) =>
    a.screw(`screw-${row}-${j}`, rail, trays[row], [0, trayYs[row], 0], 'x', signs[j])));
  a.stage('摆稳两侧 U 形金属框', '让两边管框开口朝下，支撑点朝内。', '将两侧管框分开包好，避免金属之间摩擦。', '左右管架顶把手同向。', task(frames, 'y'));
  a.stage('装上底部滚轮', '分别把四枚滚轮抵到管框下端。', '将小车放倒在软垫上，托住轮座取出。', '安上后检查滚轮方向和四脚是否齐平。', task(wheels, 'x', 'click-latch'));
  a.stage('安放各层承托条', '逐层装入左右承托条，保持同层高度一致。', '托住承托条，沿管框内侧退出。', '同一高度的两条支撑先配成一对。', task(rails.flat(), 'y'));
  a.stage('放入围边托盘', '由下而上将有围边的一面朝上装进管框。', '清空托盘并从最高一层开始取出。', '托盘边缘应贴合承托条。', ...trays.map((tray) => task(tray, undefined, 'slide-track')));
  a.stage('锁紧四颗固定螺丝', '在最上层和最下层锁紧两侧螺丝。', '托住托盘，分别松开上下两层侧面的螺丝。', '接缝贴合后停手，检查滚轮顺畅。', task(screws));
}

function officeDesk(a: Assembly) {
  const { w, d, h, t } = a;
  const desktopT = Math.min(0.032, h * 0.13);
  const legH = h - desktopT;
  const legW = Math.min(0.054, w * 0.145, d * 0.1);
  const capT = Math.max(t, 0.013);
  const endDepth = d - legW * 0.64;
  const inset = legW * 0.38;
  const pedestalW = Math.min(w * 0.42, 0.39);
  const drawerCount = count(a.blueprint.drawers, 0, 0, Math.min(6, Math.floor(legH / 0.08)));
  const desktop = a.board('top', '长桌面', [w, desktopT, d], [0, h - desktopT / 2, 0], {
    tip: '先在软垫上确认桌下孔位，留出背面走线方向。',
  }, roundedProfile(w, d, Math.min(0.013, w / 20, d / 20)));
  const capY = legH - capT / 2;
  const leftX = -w / 2 + inset + legW / 2;
  const rightX = w / 2 - inset - (drawerCount ? pedestalW : legW) / 2;
  const padH = 0.004;
  const endPosts = () => signs.flatMap((s) => [
    box([legW, legH - capT - padH, legW], [0, (-legH + padH) / 2, s * (endDepth - legW) / 2], a.supportSurface),
    box([legW, padH, legW], [0, padH / 2 - capY, s * (endDepth - legW) / 2], 'rubber'),
  ]);
  const left = a.board('left-frame', '左侧桌腿架', [legW, capT, endDepth], [leftX, capY, 0],
    { ...lateral(-1), iconKind: 'leg', category: 'frame' }, undefined, endPosts, a.supportSurface);
  const innerCabinetH = legH - capT - t;
  const drawerHeight = (innerCabinetH - (drawerCount + 1) * 0.004) / Math.max(drawerCount, 1);
  const drawerWidth = pedestalW - t * 2 - 0.003;
  const drawerLows = Array.from({ length: drawerCount }, (_, i) => t + 0.004 + (drawerHeight + 0.004) * i);
  const right = a.board('right-frame', drawerCount ? '右侧抽屉边柜框' : '右侧桌腿架',
    [drawerCount ? pedestalW : legW, capT, endDepth], [rightX, capY, 0],
    { ...lateral(1), iconKind: drawerCount ? 'cube' : 'leg', category: 'frame' }, undefined, () => {
      if (!drawerCount) return endPosts();
      return [
        box([pedestalW, t - padH, endDepth], [0, (t + padH) / 2 - capY, 0]),
        ...legs(pedestalW, endDepth, Math.min(0.020, pedestalW * 0.16)).map(({x, z}) =>
          box([0.012, padH, 0.012], [x, padH / 2 - capY, z], 'rubber')),
        ...signs.map((s) => box([t, innerCabinetH, endDepth], [s * (pedestalW - t) / 2, t + innerCabinetH / 2 - capY, 0])),
        box([pedestalW - t * 2, innerCabinetH, t], [0, t + innerCabinetH / 2 - capY, -(endDepth - t) / 2]),
        ...drawerLows.flatMap((low) => {
          const base = Math.min(0.009, drawerWidth * 0.08, drawerHeight * 0.13);
          return signs.map((s) => box([0.0055, 0.008, endDepth * 0.75], [
            s * (pedestalW / 2 - t - 0.00275), low + base * 2 + drawerHeight * 0.72 * 0.45 - capY, 0,
          ], 'metal'));
        }),
      ];
    }, a.supportSurface);
  const x0 = leftX + legW / 2;
  const x1 = rightX - (drawerCount ? pedestalW : legW) / 2;
  const braceHeight = Math.min(0.095, h * 0.19);
  const brace = a.board('rear-brace', '后侧加固横梁', [x1 - x0, braceHeight, legW], [(x0 + x1) / 2, h * 0.59, -(endDepth - legW) / 2], {
    iconKind: 'rail-pair', category: 'rail', explodeOffset: [0, 0.055, -0.16], approachOffset: [0, 0, -0.13],
  }, undefined, undefined, a.supportSurface);
  const screws = [left, right].flatMap((frame, i) => signs.map((s, j) => a.screw(`screw-${i}-${j}`, frame, desktop,
    [frame.spec.assembledPos[0], 0, d * 0.20 * s], 'y', -1, i === 1 && drawerCount ? '#118331' : '#105251')));
  const drawers = drawerLows.map((low, i) => drawer(a, `drawer-${i}`, `边柜抽屉 ${i + 1}`,
    drawerWidth, drawerHeight, endDepth - t - 0.014,
    [rightX, low + drawerHeight / 2, (t + 0.014) / 2], 0.22 + i * 0.065));
  a.stage('立好左右桌腿架', '让左右支架的桌面接合面朝上。', '分别托住两个支架，从中央分开包好。', '带抽屉边柜的一侧先认准前后。', task(left, 'y'), task(right, 'y'));
  a.stage('接入后部横梁', '把加固横梁放在桌后连接左右支架。', '托住横梁从桌后平移退出。', '横梁应留在桌后，不占用前部坐姿空间。', task(brace, 'x'));
  a.stage('安装长桌面', '两人抬平桌面，把桌底孔分别对齐两端支架。', '松完锁紧螺栓后抬走桌面，竖放时护住边角。', '较长桌面两端同时落下。', task(desktop, 'x'));
  a.stage('拧紧四颗桌面锁紧螺栓', '从桌面下部依次起牙，两侧对称拧紧。', '托住桌面，再由下向上松开螺栓。', '检查桌面与支架的接口齐平。',
    ...(drawerCount ? [task(screws.slice(0, 2)), task(screws.slice(2))] : [task(screws)]));
  if (drawers.length) {
    a.stage('滑入边柜抽屉', '从最下格开始将抽屉顺轨道滑入。', '取空抽屉，再从上至下逐个拔出。', '两侧导轨同时接入，遇阻就退出重对。', ...drawers.map((p) => task(p, undefined, 'slide-track')));
  } else {
    const frames = a.stages.shift()!;
    a.stages.unshift({ ...frames, label: '摆放左侧腿架', tasks: [task(left, 'y')] }, { ...frames, label: '对齐右侧腿架', tasks: [task(right, 'y')] });
  }
}

function seatingChair(a: Assembly) {
  const { h, w, d, t } = a;
  const backrest = a.blueprint.hasBackrest ?? true;
  const armrests = a.blueprint.hasArmrests === true;
  const chairFrame = a.material === 'linen' ? a.accent ?? 'birch' : a.material;
  const seatT = Math.min(0.028, h * 0.125);
  const padded = a.blueprint.accentFinish === 'linen' || a.blueprint.finish === 'linen' ||
    /软包|软垫|布艺|亚麻|织物/.test(a.item.cnName + a.item.material);
  const padH = Math.min(0.032, h * 0.10);
  const seatY = backrest ? h * 0.51 : armrests ? h * 0.72 : h - (padded ? padH : 0);
  const seatBase = seatY - seatT;
  const plateT = Math.max(t, 0.013);
  const legH = seatBase - plateT;
  const legW = Math.min(0.034, w * 0.14, d * 0.14);
  const extension = Math.min(0.026, w * 0.095);
  const inset = legW * 0.70 + 0.013;
  const seat = a.board('seat', '圆角椅座', [w, seatT, d], [0, seatY - seatT / 2, 0],
    { iconKind: 'chair' }, roundedProfile(w, d, Math.min(0.021, w / 12, d / 12)), undefined,
    !padded ? a.accent ?? chairFrame : chairFrame);
  const mounts = legs(w, d, inset).map(({ x, z }, i) => {
    const sx = Math.sign(x);
    const sz = Math.sign(z);
    const capX = x - sx * extension / 2;
    const cap = a.board(`leg-${i}`, `微外八椅腿 ${i + 1}`, [legW + extension, plateT, legW],
      [capX, seatBase - plateT / 2, z], {
        category: 'leg', iconKind: 'leg', explodeOffset: [sx * 0.12, -0.03, sz * 0.12], approachOffset: [0, -0.095, 0],
      }, undefined, () => {
        const leg = beveled([legW, legH, legW], 0.005);
        const position = leg.attributes.position;
        for (let p = 0; p < position.count; p++) {
          const slope = THREE.MathUtils.clamp((legH / 2 - position.getY(p)) / legH, 0, 1);
          position.setX(p, position.getX(p) + sx * 0.012 * slope);
          position.setZ(p, position.getZ(p) + sz * 0.010 * slope);
        }
        leg.computeVertexNormals();
        return [{ geometry: leg, at: [x - capX, -(legH + plateT) / 2, 0] }];
      }, chairFrame);
    return { cap, anchor: [x - sx * (legW + extension) / 2, 0, z] as Vec3 };
  });
  const locks = mounts.map(({ cap, anchor }, i) => a.screw(`seat-screw-${i}`, cap, seat, anchor, 'y', -1));
  const upper: Piece[] = [];
  const cushions: Piece[] = [];
  const backT = Math.min(0.016, d * 0.11);
  const lean = Math.min(0.075, d * 0.18);
  const lowZ = -d / 2 + lean + backT * 0.75;
  const highZ = lowZ - lean;
  if (padded) {
    const rear = backrest ? lowZ + backT / 2 + 0.006 : -d * 0.37;
    const front = d * 0.40;
    const padWidth = Math.min(w * 0.84, w - (armrests ? 2 * (Math.min(0.026, w * 0.10) + 0.004) : 0));
    cushions.push(a.shape('seat-cushion', '圆角亚麻坐垫', [padWidth, padH, front - rear],
      [0, seatY + padH / 2, (front + rear) / 2], () => [{
        geometry: beveled([padWidth, padH, front - rear], 0.018),
      }], { iconKind: 'chair' }, 'linen'));
  }
  if (backrest) {
    const exposed = h - seatY;
    const back = a.shape('backrest', '向后倾斜的靠背', [w * 0.84, exposed, backT], [0, seatY, 0], () => {
      const supportH = exposed * 0.47;
      const topShape = beveled([w * 0.84, exposed - supportH, backT], 0.008);
      topShape.translate(0, (supportH + exposed) / 2, lowZ);
      const uprights = signs.map((s) => {
        const part = beveled([t, supportH, backT], 0.004);
        part.translate(s * w * 0.27, supportH / 2, lowZ);
        return { geometry: part };
      });
      for (const mesh of [{ geometry: topShape }, ...uprights]) {
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + (highZ - lowZ) * THREE.MathUtils.clamp(pos.getY(i) / exposed, 0, 1));
        mesh.geometry.computeVertexNormals();
      }
      return [{ geometry: topShape }, ...uprights];
    }, { iconKind: 'back-panel', explodeOffset: [0, 0.10, -0.15], approachOffset: [0, 0.10, 0] }, !padded ? a.accent ?? chairFrame : chairFrame);
    upper.push(back);
    if (padded) {
      const padHeight = exposed * 0.45;
      const y = exposed * 0.73;
      const z = lowZ + (highZ - lowZ) * y / exposed + (backT + padH) / 2;
      cushions.push(a.shape('back-cushion', '亚麻靠背软垫', [w * 0.76, padHeight, padH], [0, seatY + y, z], () => {
        const geometry = beveled([w * 0.76, padHeight, padH], 0.012);
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          positions.setZ(i, positions.getZ(i) + (highZ - lowZ) * positions.getY(i) / exposed);
        }
        geometry.computeVertexNormals();
        return [{ geometry }];
      }, { iconKind: 'chair' }, 'linen'));
    }
  }
  if (armrests) {
    const armTop = backrest ? h * 0.78 : h;
    const armH = armTop - seatY;
    const armW = Math.min(0.026, w * 0.10);
    const armT = Math.min(t, armH / 4);
    const armD = d * 0.66;
    const armZ = d * 0.06;
    upper.push(...signs.map((s, i) => a.shape(`arm-${i}`, i ? '右扶手' : '左扶手',
      [armW, armH, armD], [s * (w / 2 - armW / 2), seatY, armZ], () => [
        { geometry: beveled([armW, armT, armD], 0.008), at: [0, armH - armT / 2, 0] },
        ...signs.map((end) => box([armW, armH - armT, armW],
          [0, (armH - armT) / 2, end * armD * 0.36])),
      ], { ...lateral(s), iconKind: 'leg' }, chairFrame)));
  }
  a.stage('认准圆角椅座底面', '把椅座放在软垫上，找到四个支架锁孔。', '将椅座正面朝上包好，再搬运。', '安装前区分座面前后。', task(seat, 'x'));
  a.stage('安装两条前腿', '把前腿接合片指向椅座下部，椅脚微向外张开。', '托住前腿并分开接合片。', '椅腿前后位置相同，倾角应左右对称。', task(mounts.slice(2).map(({ cap }) => cap), 'z'));
  a.stage('对齐两条后腿', '把后腿接合片放到剩余孔位，与前腿保持同一高度。', '从下方扶住后腿再移开。', '锁螺丝前检查底面四脚共面。', task(mounts.slice(0, 2).map(({ cap }) => cap), 'x'));
  a.stage('锁紧座面下四颗螺丝', '从下方沿孔轴旋入四颗螺丝，逐颗交替收紧。', '将椅面倒扣并软垫保护，从下方逐颗退钉。', '收紧后逐角轻压检查椅腿。', task(locks));
  if (upper.length || cushions.length) {
    a.stage('安装上部组件', '先将靠背和扶手对正接口，再扣合对应的软垫。', '先松开软垫扣合点，再托住上部构件逐件取下。', '靠背向后微倾，扶手须左右同高。', ...upper.map((p) => task(p, 'y')),
      ...cushions.map((p) => task(p, undefined, 'click-latch')));
  }
}

const builders: Record<FurnitureArchetype, (assembly: Assembly) => void> = {
  'step-stool': stepStool, 'four-leg-table': fourLegTable, 'round-tray-table': roundTrayTable,
  'cube-grid-shelf': cubeGrid, 'tall-bookcase': tallBookcase, 'drawer-chest': drawerChest,
  'cabinet-door': cabinetDoor, 'utility-cart': utilityCart, 'office-desk': officeDesk,
  'seating-chair': seatingChair,
};

function fitCamera(w: number, d: number, h: number, hero = false) {
  const target: Vec3 = [0, h * 0.50, 0];
  const diagonal = Math.hypot(w, d);
  const direction = new THREE.Vector3(hero ? 0.61 : 0.72, THREE.MathUtils.clamp(diagonal / h * 0.32, 0.17, 0.64), 1).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const slope = Math.tan(THREE.MathUtils.degToRad(35 / 2));
  const margin = hero ? 0.86 : 0.80;
  let distance = 0;
  for (const x of signs) for (const y of signs) for (const z of signs) {
    const point = new THREE.Vector3(x * w / 2, y * h / 2, z * d / 2);
    const needed = Math.max(Math.abs(point.dot(up)), Math.abs(point.dot(right)) / 0.77);
    distance = Math.max(distance, point.dot(direction) + needed / (margin * slope));
  }
  const pos = direction.multiplyScalar(distance).add(new THREE.Vector3(...target)).toArray() as Vec3;
  return { pos, target };
}

export function createParametricFurnitureModel(item: IkeaCatalogItem): FurnitureModelDefinition {
  const defaults = defaultBlueprints[item.category] ?? defaultBlueprints.storage;
  const blueprint = item.blueprint ?? defaults;
  const minHeight = blueprint.archetype === 'step-stool' ? 12 : blueprint.archetype === 'seating-chair' || blueprint.archetype === 'four-leg-table' ? 18 : 22;
  const [w, d, h] = ([0, 1, 2] as const).map((index) =>
    bounded(blueprint.dimsCm?.[index], defaults.dimsCm[index], [20, 18, minHeight][index], [300, 180, 260][index]) / 100);
  const a = new Assembly(item, blueprint, w, d, h);
  (builders[blueprint.archetype] ?? builders[defaults.archetype])(a);
  const view = fitCamera(w, d, h);
  const hero = fitCamera(w, d, h, true);
  const buildTasks: BuildTask[] = [];
  const steps: StepSpec[] = a.stages.map(({ label, direction, undo, tip, tasks }, index) => {
    const stageParts = tasks.flatMap(({ pieces }) => pieces.map(({ spec }) => spec));
    const hardware = new Map<string, number>();
    stageParts.forEach((p) => {
      p.stepIndex = index;
      if (p.category !== 'hardware') return;
      const key = p.ikeaCode ?? p.name;
      hardware.set(key, (hardware.get(key) ?? 0) + 1);
    });
    for (const [i, { pieces, align, interaction }] of tasks.entries()) {
      const primary = pieces.find(({ spec }) => Boolean(spec.screwAxis)) ?? pieces[0];
      if (align) {
        primary.spec.buildRotateAxis = align;
        primary.spec.buildRotationSteps = 2;
      }
      const kind = interaction ?? (primary.spec.ikeaCode === '#118331' ? 'cam-lock'
        : primary.spec.ikeaCode === '#101350' ? 'tap-hammer'
          : primary.spec.screwAxis ? 'screw' : 'snap');
      buildTasks.push({
        id: `${item.id}-task-${index + 1}-${i + 1}`,
        label: tasks.length === 1 ? label : primary.spec.name,
        sublabel: kind === 'cam-lock' ? '转动偏心锁扣至止位'
          : kind === 'screw' ? '长按拧紧，检查孔轴对齐'
            : align ? '旋转至接口和孔位对正' : direction,
        interaction: kind, ...(kind === 'tap-hammer' ? { tapCount: 3 } : {}),
        partIds: pieces.map(({ spec }) => spec.id), needsAlignment: Boolean(align),
        primaryPartId: primary.spec.id, hardwareHint: primary.spec.ikeaCode,
      });
    }
    return {
      index, title: label, disassembleTitle: undo.split('。')[0],
      description: direction, disassembleDescription: undo, tip,
      partIds: stageParts.map((part) => part.id),
      hardwareSummary: hardware.size ? [...hardware].map(([key, n]) => `${key} × ${n}`).join(' · ') : `构件 × ${stageParts.length}`,
      usesAllenKey: stageParts.some((p) => Boolean(p.screwAxis && p.ikeaCode !== '#118331')),
      cameraPos: view.pos, cameraTarget: view.target,
    };
  });
  const parts = a.pieces.map(({ spec }) => spec);
  const hardwareCount = parts.filter(({ category }) => category === 'hardware').length;
  return {
    meta: {
      id: item.id, series: item.series, cnName: item.cnName,
      subtitle: item.categoryLabel, articleNumber: item.articleNumber,
      category: item.category, categoryLabel: item.categoryLabel,
      dimensions: item.dimensions, materialSummary: item.material, difficulty: item.difficulty,
      estimatedMinutes: item.estimatedMinutes, partCount: parts.length - hardwareCount,
      hardwareCount, tagline: item.summary, swatchHex: item.swatchHex, ikeaUrl: item.ikeaCnUrl,
      floorRingRadius: Math.hypot(w, d) / 2 + Math.max(0.045, Math.min(w, d) * 0.13),
      defaultCameraPos: view.pos, defaultCameraTarget: view.target,
      heroCameraPos: hero.pos, heroCameraTarget: hero.target,
    },
    parts, steps, buildTasks,
    buildParts: () => {
      const palette = createStudioMaterialPalette();
      return new Map(a.pieces.map(({ spec, make }) => [spec.id, make(palette)]));
    },
  };
}
